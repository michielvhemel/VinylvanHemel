// Artiestfoto's van Wikimedia Commons, opgezocht via Wikidata.
// Alleen foto's onder CC BY, CC BY-SA of CC0. "Public domain" slaan we bewust over: dat geldt vaak alleen in Amerika.
import { state, artistById, albumsOfArtist, saveArtist, artistsChanged, delBlob } from './store.js';
import { appleSearch, appleArtistIds, storeImage } from './api.js';
import { nameKey } from './names.js';
import { nowISO, sleep } from './util.js';

export const WD = 'https://www.wikidata.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const BATCH = 12; // de zoekvraag van Wikidata mag niet langer dan 300 tekens zijn
const RETRY_DAYS = 30;

// Artiesten van wie Wikidata alleen foto's met onzekere rechten heeft, met een zelf nagekeken vrije foto
const PICKED = {
  Q1299: ['Televisie-optreden van The Beatles in Treslong te Hillegom vlnr George Harriso, Bestanddeelnr 916-5098.jpg'],
};

export async function get(base, params) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(`${base}?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`, { signal: ctl.signal, credentials: 'omit' });
    if (!res.ok) throw new Error(`wikimedia-${res.status}`);
    const d = await res.json();
    if (d.error) throw new Error(`wikimedia-${d.error.code}`);
    return d;
  } finally { clearTimeout(t); }
}

// ---------- Wie is het? ----------
export const values = (entity, prop) => {
  const list = (entity.claims?.[prop] || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak.datavalue);
  return [...list.filter((c) => c.rank === 'preferred'), ...list.filter((c) => c.rank !== 'preferred')].map((c) => String(c.mainsnak.datavalue.value));
};
export async function entities(ids) {
  if (!ids.length) return [];
  const d = await get(WD, { action: 'wbgetentities', props: 'claims', ids: ids.join('|') });
  return Object.values(d.entities).filter((e) => e.claims);
}
/** Zekerste weg: het nummer van de artiest bij Apple staat ook bij Wikidata. */
async function byAppleId(ids) {
  if (!ids.length) return [];
  const d = await get(WD, { action: 'query', list: 'search', srlimit: '50', srprop: '', srsearch: `haswbstatement:${ids.map((i) => `P2850=${i}`).join('|')}` });
  return entities(d.query.search.map((s) => s.title));
}
/** Anders op naam, maar alleen als er precies één muzikant of band zo heet. */
async function byName(artist, appleId) {
  const d = await get(WD, { action: 'wbsearchentities', language: 'nl', uselang: 'nl', type: 'item', limit: '10', search: artist.name });
  const exact = d.search.filter((s) => nameKey(s.match?.text || s.label) === nameKey(artist.name)).map((s) => s.id);
  const music = (await entities(exact)).filter((e) => values(e, 'P434').length); // P434: staat bij MusicBrainz als artiest
  const discogs = artist.discogsArtistId && music.find((e) => values(e, 'P1953').includes(String(artist.discogsArtistId)));
  if (discogs) return discogs;
  if (music.length !== 1) return null;
  // Kent Wikidata een ander Apple-nummer, dan is het een naamgenoot
  const known = values(music[0], 'P2850');
  return appleId && known.length && !known.includes(String(appleId)) ? null : music[0];
}
/** Apple-nummers van de artiesten, via een plaat uit de collectie. */
async function appleIds(artists) {
  const ids = new Map(artists.filter((a) => a.appleArtistId).map((a) => [a.id, a.appleArtistId]));
  const album = new Map();
  for (const a of artists) {
    const hit = !ids.has(a.id) && albumsOfArtist(a.id).find((x) => x.appleId);
    if (hit) album.set(String(hit.appleId), a);
  }
  if (album.size) {
    for (const r of await appleArtistIds([...album.keys()])) {
      const a = album.get(String(r.collectionId));
      if (a && nameKey(r.artistName) === nameKey(a.name)) ids.set(a.id, r.artistId);
    }
  }
  return ids;
}
async function appleIdByAlbum(artist) {
  const x = albumsOfArtist(artist.id)[0];
  if (!x) return null;
  const hit = (await appleSearch(`${artist.name} ${x.title}`, 10)).find((r) => nameKey(r.artist) === nameKey(artist.name) && nameKey(r.title) === nameKey(x.title));
  return hit?.artistKey || null;
}

// ---------- Welke foto? ----------
const text = (html) => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
const fileKey = (f) => f.replace(/_/g, ' ');
/** Bronvermelding, of null als de foto niet duidelijk vrij te gebruiken is. */
export function creditOf(info) {
  const m = info.extmetadata || {};
  const license = text(m.LicenseShortName?.value);
  const free = /^CC BY(-SA)? \d/i.test(license) || /^CC0\b/i.test(license);
  if (!free || !/^image\/(jpeg|png|webp)$/.test(info.mime || '')) return null;
  const by = text(m.Attribution?.value) || text(m.Artist?.value);
  if (!by && !/^CC0/i.test(license)) return null; // zonder maker kunnen we niet netjes vermelden
  const url = text(m.LicenseUrl?.value).replace(/^http:/, 'https:');
  return {
    by: (by || 'onbekend').slice(0, 120), license,
    licenseUrl: /^https:\/\/creativecommons\.org\//.test(url) ? url : undefined,
    page: /^https:\/\/commons\.wikimedia\.org\//.test(info.descriptionurl || '') ? info.descriptionurl : undefined,
  };
}
export async function photoInfo(files) {
  const out = new Map();
  for (let i = 0; i < files.length; i += 40) {
    const d = await get(COMMONS, {
      action: 'query', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '960',
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Attribution', titles: files.slice(i, i + 40).map((f) => `File:${f}`).join('|'),
    });
    const given = new Map((d.query.normalized || []).map((n) => [n.to, n.from]));
    for (const p of d.query.pages) if (p.imageinfo?.[0]) out.set(fileKey((given.get(p.title) || p.title).replace(/^File:/, '')), p.imageinfo[0]);
  }
  return out;
}
/** De scherpste vrije foto; bij genoeg scherpte de eerste keus van Wikidata. */
export function best(files, info) {
  let pick = null;
  for (const f of files) {
    const i = info.get(fileKey(f));
    const credit = i && creditOf(i);
    if (!credit) continue;
    const size = Math.min(i.width, i.height, 700);
    if (size >= 300 && (!pick || size > pick.size)) pick = { size, credit, url: i.thumburl || i.url };
  }
  return pick;
}

// ---------- Ophalen en bewaren ----------
export const skip = (name) => /^(various|various artists|diverse|diverse artiesten|verschillende artiesten|onbekende artiest|unknown artist|soundtrack)$/.test(nameKey(name));
const fromDiscogs = (a) => !a.photoBlobId && /discogs\.com/.test(a.photoUrl || '');
function wanted(a, force, replace) {
  if (replace) return !skip(a.name);
  if (a.photoBlobId || a.useCover || (a.photoUrl && !fromDiscogs(a)) || skip(a.name)) return false;
  return force || !a.photoCheckedAt || Date.now() - Date.parse(a.photoCheckedAt) > RETRY_DAYS * 864e5;
}
// Intussen kan de artiest weg zijn of een eigen foto hebben gekregen
async function store(id, patch, replace) {
  const a = artistById(id);
  if (!a || (!replace && (a.photoBlobId || a.useCover))) { if (patch.photoBlobId) await delBlob(patch.photoBlobId); return false; }
  if (patch.photoBlobId) patch.useCover = false;
  await saveArtist({ ...a, ...patch }, { silent: true });
  if (patch.photoBlobId && a.photoBlobId) await delBlob(a.photoBlobId);
  return true;
}
async function handle(batch, replace) {
  const apple = await appleIds(batch).catch(() => new Map());
  const found = new Map();
  const match = (list) => {
    for (const a of batch) {
      if (found.has(a.id) || !apple.has(a.id)) continue;
      const e = list.find((x) => values(x, 'P2850').includes(String(apple.get(a.id))));
      if (e) found.set(a.id, e);
    }
  };
  match(await byAppleId([...new Set(apple.values())]));
  for (const a of batch) {
    if (found.has(a.id)) continue;
    let e = await byName(a, apple.get(a.id));
    if (!e && !apple.has(a.id)) {
      const id = await appleIdByAlbum(a).catch(() => null);
      if (id) { apple.set(a.id, id); match(await byAppleId([id])); e = found.get(a.id); }
    }
    if (e) found.set(a.id, e);
    await sleep(200);
  }
  const files = new Map([...found].map(([id, e]) => [id, [...(PICKED[e.id] || []), ...values(e, 'P18')]]));
  const info = await photoInfo([...new Set([...files.values()].flat())]);
  let n = 0;
  for (const a of batch) {
    const patch = { photoCheckedAt: nowISO(), appleArtistId: apple.get(a.id) || a.appleArtistId };
    const pick = best(files.get(a.id) || [], info);
    if (pick) {
      const s = await storeImage(pick.url, 960);
      if (!s.blobId) continue; // volgende keer opnieuw
      Object.assign(patch, { photoBlobId: s.blobId, photoUrl: undefined, photoCredit: pick.credit });
    }
    if (await store(a.id, patch, replace) && pick) n++;
  }
  return n;
}

let running = null;
/** Haalt ontbrekende artiestfoto's op. Geeft het aantal nieuwe foto's. Met `replace` mag een gevonden foto de huidige vervangen. */
export async function fetchArtistPhotos({ force, only, replace } = {}) {
  while (running) await running;
  const job = (async () => {
    const list = state.artists.filter((a) => (!only || a.id === only) && wanted(a, force, replace));
    let n = 0;
    try {
      for (let i = 0; i < list.length; i += BATCH) {
        // Per groepje één keer opnieuw tekenen, in plaats van na elke foto
        try { n += await handle(list.slice(i, i + BATCH), replace); } finally { artistsChanged(); }
      }
    } catch (e) { console.warn('artiestfoto', e); if (only) throw e; } // geen verbinding of te druk: volgende keer verder
    return n;
  })();
  running = job.catch(() => {}).then(() => { running = null; });
  return job;
}
