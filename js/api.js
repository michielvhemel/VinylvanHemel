// Online bronnen: Discogs (zoeken, nummers, persing) en Apple iTunes (covers).
import { state, putBlob, cleanArtistName, saveArtist } from './store.js';
import { norm, sleep } from './util.js';
import { nameKey, splitEdition } from './names.js';

const DG = 'https://api.discogs.com';
export const hasToken = () => !!(state.settings.discogsToken || '').trim();

// ---------- Apple iTunes (JSONP: werkt zonder CORS) ----------
let jsonpN = 0;
function jsonp(url, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const cb = `__vvh_cb${Date.now()}_${jsonpN++}`;
    const s = document.createElement('script');
    const done = () => { delete window[cb]; s.remove(); clearTimeout(t); };
    const t = setTimeout(() => { done(); reject(new Error('timeout')); }, timeout);
    window[cb] = (data) => { done(); resolve(data); };
    s.onerror = () => { done(); reject(new Error('netwerk')); };
    s.src = `${url}${url.includes('?') ? '&' : '?'}callback=${cb}`;
    document.head.append(s);
  });
}
const art = (u, size = 1200) => (u ? u.replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, `/${size}x${size}bb.jpg`) : null);
const fromApple = (r) => ({
  source: 'apple', key: 'a' + r.collectionId, appleId: r.collectionId, appleUrl: r.collectionViewUrl,
  artistKey: r.artistId, single: /-\s*Single$/i.test(r.collectionName || ''), ep: /-\s*EP$/i.test(r.collectionName || ''),
  title: (r.collectionName || '').replace(/\s*-\s*(Single|EP)$/i, ''),
  artist: r.artistName, year: r.releaseDate ? +r.releaseDate.slice(0, 4) : undefined,
  genre: r.primaryGenreName, cover: art(r.artworkUrl100), thumb: art(r.artworkUrl100, 200),
});

// Apple: eerst gewone fetch (CORS), anders JSONP. Na een fout even pauze, daarna proberen we het gewoon weer.
let applePause = 0;
const appleCache = new Map(); // antwoorden van deze sessie: Apple staat maar zo'n 20 vragen per minuut toe
export const appleAvailable = () => Date.now() >= applePause;
export const applePauseLeft = () => Math.max(0, applePause - Date.now());
export async function appleGet(url) {
  if (appleCache.has(url)) return appleCache.get(url);
  if (!appleAvailable()) throw new Error('apple-pauze');
  let d, status = 0, slow = false;
  // Weigert Apple even, dan helpt een tweede keer vragen vaak al
  for (let turn = 0; turn < 2 && !d; turn++) {
    if (turn) await sleep(1200);
    const ctl = new AbortController();
    const t = setTimeout(() => { slow = true; ctl.abort(); }, 6000);
    try {
      const res = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
      status = res.status;
      if (res.ok) d = await res.json();
    } catch {} finally { clearTimeout(t); }
    if (status !== 403 && status !== 429) break;
  }
  if (!d) {
    if (slow) { applePause = Date.now() + 30000; throw new Error('traag'); }
    if (status === 403 || status === 429) { applePause = Date.now() + 10000; throw new Error('apple-druk'); }
    try { d = await jsonp(url, 7000); } catch (e) { applePause = Date.now() + 30000; throw e; }
  }
  if (appleCache.size > 60) appleCache.delete(appleCache.keys().next().value);
  appleCache.set(url, d);
  return d;
}
// Let op: geen media=music meesturen. Daarmee stuurt Apple een iPhone door naar de Muziek-app en komt er geen antwoord.
const appleSearchURL = (term, limit, entity = 'album') => `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=${entity}&limit=${limit}&country=NL`;
export async function appleSearch(term, limit = 50) {
  const d = await appleGet(appleSearchURL(term, limit));
  return (d.results || []).filter((r) => r.collectionId).map(fromApple);
}
/** Albums waar de gevonden nummers op staan; `hits` telt hoeveel nummers dat er waren. */
export async function appleSongAlbums(term, limit = 50) {
  const d = await appleGet(appleSearchURL(term, limit, 'song'));
  const albums = new Map();
  for (const s of d.results || []) {
    if (!s.collectionId) continue;
    let a = albums.get(s.collectionId);
    if (!a) {
      // De link van een nummer wijst naar dat nummer; zonder ?i= opent het album
      const url = (s.collectionViewUrl || '').replace(/([?&])i=\d+&?/, '$1').replace(/[?&]$/, '');
      a = { ...fromApple({ ...s, collectionViewUrl: url || undefined, artistName: s.collectionArtistName || s.artistName, artistId: s.collectionArtistId || s.artistId }), hits: 0, dated: new Map() };
      albums.set(s.collectionId, a);
    }
    a.hits++;
    a.dated.set(nameKey(s.trackName), +(s.releaseDate || '').slice(0, 4));
  }
  // Op een verzamelaar heeft elk nummer zijn eigen jaar. Het jaar telt alleen als de meeste gevonden nummers het delen.
  return [...albums.values()].map(({ dated, ...a }) => {
    const count = new Map();
    for (const y of dated.values()) count.set(y, (count.get(y) || 0) + 1);
    const [year, n] = [...count].sort((x, y) => y[1] - x[1])[0];
    return { ...a, year: n > 1 && n > dated.size / 2 ? year || undefined : undefined };
  });
}
export async function appleArtistAlbums(artistId) {
  const d = await appleGet(`https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=album&limit=200&country=NL`);
  return (d.results || []).filter((r) => r.wrapperType === 'collection').map(fromApple);
}
/** Link naar de plaat in Apple Music (alleen als de plaat of de hoes daarvandaan komt). */
export function appleLink(a) {
  if (/^https:\/\/(music|itunes)\.apple\.com\//.test(a.appleUrl || '')) return a.appleUrl;
  if (a.appleId) return `https://music.apple.com/nl/album/${encodeURIComponent(a.appleId)}`;
  if (a.coverSource === 'apple') return `https://music.apple.com/nl/search?term=${encodeURIComponent(`${a.artist} ${a.title}`)}`;
  return null;
}

// ---------- Artiest herkennen ----------
/**
 * Zet de albums van de gezochte artiest bovenaan, in de volgorde van de bron.
 * Geeft { results, artist, count }: de eerste `count` resultaten zijn van `artist`.
 */
export function arrange(q, list) {
  const seen = new Set();
  const uniq = list.filter((r) => {
    const k = `${norm(r.artist)}|${norm(r.title)}`;
    if (r.source !== 'apple') return true;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
  const albums = uniq.filter((r) => !r.single);
  const all = albums.length ? albums : uniq;
  const plain = { results: all.slice(0, 25), artist: null, count: 0 };
  const k = nameKey(q);
  if (!k || !all.length) return plain;
  const id = (r) => r.artistKey || nameKey(r.artist);
  const same = (hit) => all.filter((r) => id(r) === id(hit));
  let hit = all.find((r) => nameKey(r.artist) === k);
  // Een onbekende artiest die toevallig heet zoals een album, telt niet
  if (hit && all[0] !== hit && same(hit).length < 3) hit = null;
  // Deel van de naam ("boudewijn"): alleen als de meeste resultaten van die artiest zijn
  if (!hit && ` ${nameKey(all[0].artist)} `.includes(` ${k} `) && same(all[0]).length > all.length / 2) hit = all[0];
  if (!hit) return plain;
  const top = same(hit).slice(0, 25);
  const rest = all.filter((r) => id(r) !== id(hit)).slice(0, 10);
  return { results: [...top, ...rest], artist: hit.artist, count: top.length };
}
export async function appleUPC(upc) {
  const d = await appleGet(`https://itunes.apple.com/lookup?upc=${encodeURIComponent(upc)}&entity=album&country=NL`);
  return (d.results || []).filter((r) => r.wrapperType === 'collection').map(fromApple);
}
/** Van albumnummers naar { collectionId, artistId, artistName }, in één vraag. */
export async function appleArtistIds(albumIds) {
  const d = await appleGet(`https://itunes.apple.com/lookup?id=${albumIds.map(encodeURIComponent).join(',')}&country=NL`);
  return (d.results || []).filter((r) => r.wrapperType === 'collection' && r.artistId);
}
const appleAlbum = (id) => appleGet(`https://itunes.apple.com/lookup?id=${id}&entity=song&country=NL`);
/** Het jaar van de plaat zelf */
async function appleYear(id) {
  const c = ((await appleAlbum(id)).results || []).find((r) => r.wrapperType === 'collection');
  return c?.releaseDate ? +c.releaseDate.slice(0, 4) : undefined;
}
export async function appleTracks(appleId) {
  const d = await appleAlbum(appleId);
  const songs = (d.results || []).filter((r) => r.wrapperType === 'track')
    .sort((a, b) => (a.discNumber - b.discNumber) || (a.trackNumber - b.trackNumber));
  const discs = [...new Set(songs.map((s) => s.discNumber))];
  const tracks = [];
  discs.forEach((disc, di) => {
    const list = songs.filter((s) => s.discNumber === disc);
    const half = Math.ceil(list.length / 2);
    list.forEach((s, i) => {
      const side = String.fromCharCode(65 + di * 2 + (i < half ? 0 : 1));
      const n = i < half ? i + 1 : i - half + 1;
      tracks.push({ side, position: side + n, title: s.trackName, duration: msToDur(s.trackTimeMillis) });
    });
  });
  return tracks;
}
const msToDur = (ms) => { if (!ms) return ''; const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Beste Apple-cover voor artiest + titel
export async function appleCover(artist, title) {
  try {
    const res = await appleSongAlbums(`${artist} ${title}`, 25);
    const na = nameKey(artist), nt = nameKey(title);
    if (!na || !nt) return null;
    // Alleen een hoes van dezelfde artiest én hetzelfde album, anders liever geen
    const own = res.filter((r) => { const k = nameKey(r.artist); return k.includes(na) || na.includes(k); });
    const hit = own.find((r) => nameKey(r.title) === nt) || own.find((r) => nameKey(r.title).startsWith(nt + ' '));
    return hit ? hit.cover : null;
  } catch { return null; }
}

// ---------- Discogs ----------
export class DiscogsError extends Error {}
async function dg(path, params = {}) {
  const token = (state.settings.discogsToken || '').trim();
  if (!token) throw new DiscogsError('geen-token');
  const qs = new URLSearchParams({ ...params, token });
  let res;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(`${DG}${path}?${qs}`, { headers: { Accept: 'application/vnd.discogs.v2.discogs+json' } });
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  if (res.status === 401 || res.status === 403) throw new DiscogsError('token-ongeldig');
  if (!res.ok) throw new DiscogsError('fout-' + res.status);
  return res.json();
}
const splitTitle = (t) => {
  const i = (t || '').indexOf(' - ');
  return i < 0 ? { artist: '', title: t } : { artist: cleanArtistName(t.slice(0, i)), title: t.slice(i + 3) };
};
const fromDiscogs = (r) => {
  const { artist, title } = splitTitle(r.title);
  const isMaster = r.type === 'master';
  return {
    source: 'discogs', key: (isMaster ? 'm' : 'r') + r.id,
    masterId: isMaster ? r.id : (r.master_id || undefined), releaseId: isMaster ? undefined : r.id,
    title, artist, year: r.year ? +r.year : undefined, genre: (r.genre || [])[0],
    cover: r.cover_image && !r.cover_image.includes('spacer.gif') ? r.cover_image : null,
    thumb: r.thumb || null, format: (r.format || []).join(', '), country: r.country,
  };
};
export async function discogsSearch(q) {
  let d = await dg('/database/search', { q, type: 'master', per_page: 20 });
  let res = (d.results || []).map(fromDiscogs);
  if (!res.length) {
    d = await dg('/database/search', { q, type: 'release', format: 'Vinyl', per_page: 20 });
    res = (d.results || []).map(fromDiscogs);
  }
  return res;
}
export async function discogsBarcode(code) {
  const d = await dg('/database/search', { barcode: code, type: 'release', per_page: 10 });
  return (d.results || []).map(fromDiscogs);
}
export const discogsMaster = (id) => dg(`/masters/${id}`);
export const discogsRelease = (id) => dg(`/releases/${id}`);
export async function testToken(token) {
  const res = await fetch(`${DG}/oauth/identity?token=${encodeURIComponent(token.trim())}`);
  if (!res.ok) return null;
  const j = await res.json();
  return j.username || 'ok';
}

export function mapTracklist(list = []) {
  const flat = [];
  const walk = (arr) => arr.forEach((t) => {
    if (t.type_ === 'track') flat.push(t);
    else if (t.type_ === 'index' && t.sub_tracks) walk(t.sub_tracks);
  });
  walk(list);
  const tracks = flat.map((t) => {
    const m = /^([A-Z])\s*(\d*)/i.exec(t.position || '');
    return { side: m ? m[1].toUpperCase() : '', position: (t.position || '').trim(), title: t.title, duration: t.duration || '' };
  });
  return assignSides(tracks);
}
// Nummers zonder kant: verdeel zelf over A/B (aan te passen in Bewerken)
export function assignSides(tracks) {
  if (!tracks.length || tracks.every((t) => t.side)) return tracks;
  const half = Math.ceil(tracks.length / 2);
  return tracks.map((t, i) => {
    if (t.side) return t;
    const side = i < half ? 'A' : 'B';
    const n = i < half ? i + 1 : i - half + 1;
    return { ...t, side, position: side + n };
  });
}

// ---------- Afbeeldingen ----------
export async function downscale(blob, max = 1200, quality = 0.9) {
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch {
    bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
  }
  const w = bmp.width, hh = bmp.height;
  const s = Math.min(1, max / Math.max(w, hh));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s); c.height = Math.round(hh * s);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b || blob), 'image/jpeg', quality));
}
// Haal een plaatje één keer op en bewaar het lokaal. Lukt dat niet (CORS), dan alleen de link.
export async function storeImage(url, max = 1200) {
  if (!url) return {};
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error(res.status);
    const blob = await downscale(await res.blob(), max);
    return { blobId: await putBlob(blob) };
  } catch {
    return { url };
  }
}

// ---------- Resultaat -> complete plaat ----------
// Geeft velden voor een album (zonder id); haalt nummers, persing en cover op.
export async function resolveResult(r, { full = true } = {}) {
  const out = { title: r.title, artist: r.artist, year: r.year, genre: r.genre, tracks: [] };
  let coverCandidates = [];
  try {
    if (r.source === 'discogs' && full) {
      if (r.releaseId) {
        const rel = await discogsRelease(r.releaseId);
        Object.assign(out, fromRelease(rel));
        if (rel.master_id) out.discogsMasterId = rel.master_id;
        coverCandidates.push(rel.images?.[0]?.uri);
      } else if (r.masterId) {
        const m = await discogsMaster(r.masterId);
        out.discogsMasterId = m.id;
        out.title = m.title || out.title;
        if (m.artists?.[0]) { out.artist = cleanArtistName(m.artists[0].name); out._discogsArtistId = m.artists[0].id; }
        out.year = m.year || out.year;
        out.genre = (m.styles?.[0] && m.genres?.[0] === 'Rock') ? m.styles[0] : (m.genres?.[0] || out.genre);
        out.tracks = mapTracklist(m.tracklist);
        out.trackSource = out.tracks.length ? 'discogs' : undefined;
        coverCandidates.push(m.images?.[0]?.uri);
      }
    } else if (r.source === 'discogs') {
      out.discogsMasterId = r.masterId;
    }
    if (r.source === 'mb') {
      const extra = await mbResolve(r, full);
      for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== '') out[k] = v;
    }
    if (r.source === 'apple') {
      out.appleId = r.appleId;
      out.appleUrl = r.appleUrl;
      if (full) {
        out.tracks = await appleTracks(r.appleId);
        out.trackSource = out.tracks.length ? 'apple' : undefined;
      }
      if (r.hits) out.year = await appleYear(r.appleId) || out.year; // via een nummer gevonden: jaar nog nakijken
    }
  } catch (e) { console.warn('details', e); }
  // Covers: eerst Apple, dan Discogs
  const apple = r.source === 'apple' ? r.cover : await appleCover(out.artist, out.title);
  coverCandidates = [apple, r.cover, ...coverCandidates].filter(Boolean);
  for (const u of coverCandidates) {
    const s = await storeImage(u);
    if (s.blobId) { out.coverBlobId = s.blobId; out.coverSource = u === apple ? 'apple' : r.source === 'mb' ? 'musicbrainz' : 'discogs'; break; }
    if (!out.coverUrl) { out.coverUrl = s.url; out.coverSource = u === apple ? 'apple' : r.source === 'mb' ? 'musicbrainz' : 'discogs'; }
  }
  if (out.coverBlobId) { delete out.coverUrl; out.coverHQ = true; }
  // "(Deluxe Edition)" en dergelijke horen bij de persing, niet in de titel
  const { title, edition } = splitEdition(out.title);
  if (edition) { out.title = title; out.pressing = { ...out.pressing, edition }; }
  return out;
}
function fromRelease(rel) {
  const o = {
    title: rel.title, year: rel.year || undefined,
    genre: (rel.styles?.[0] && rel.genres?.[0] === 'Rock') ? rel.styles[0] : rel.genres?.[0],
    tracks: mapTracklist(rel.tracklist),
    pressing: {
      label: rel.labels?.[0]?.name, catno: rel.labels?.[0]?.catno, country: rel.country,
      year: rel.year || undefined, discogsReleaseId: rel.id,
    },
  };
  o.trackSource = o.tracks.length ? 'discogs' : undefined;
  if (rel.artists?.[0]) { o.artist = cleanArtistName(rel.artists[0].name); o._discogsArtistId = rel.artists[0].id; }
  return o;
}

/** Nummers bijhalen voor een plaat (bijv. na 'Gekocht' van de wishlist): { tracks, trackSource }, of null. */
export async function fetchTracksFor(album) {
  const asks = [
    ['discogs', album.discogsMasterId && hasToken() && (async () => mapTracklist((await discogsMaster(album.discogsMasterId)).tracklist))],
    ['apple', album.appleId && (() => appleTracks(album.appleId))],
    ['musicbrainz', async () => {
      const rgId = album.mbReleaseGroupId || await mbAlbumId(album.artist, album.title);
      return rgId ? (await mbResolve({ rgId }, true)).tracks : [];
    }],
  ];
  for (const [trackSource, ask] of asks) {
    if (!ask) continue;
    try { const tracks = await ask(); if (tracks?.length) return { tracks, trackSource }; } catch (e) { console.warn(e); }
  }
  return null;
}

// ---------- MusicBrainz + Cover Art Archive (gratis, geen account, werkt overal) ----------
const MB = 'https://musicbrainz.org/ws/2';
let mbLast = 0;
export async function mb(path, params = {}, tries = 2) {
  // Elke vraag krijgt een eigen beurt, ook als er meerdere tegelijk komen: MusicBrainz staat er één per seconde toe
  const wait = mbLast + 1100 - Date.now();
  mbLast = Math.max(Date.now(), mbLast + 1100);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const qs = new URLSearchParams({ ...params, fmt: 'json' });
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  let status;
  try {
    const res = await fetch(`${MB}${path}?${qs}`, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctl.signal });
    if (res.ok) return await res.json();
    status = res.status;
  } finally { clearTimeout(t); }
  if (status < 500 || !tries) throw new Error('musicbrainz-' + status);
  await sleep(1500);
  return mb(path, params, tries - 1);
}
const caa = (kind, id, size) => `https://coverartarchive.org/${kind}/${id}/front-${size}`;
const credit = (ac) => cleanArtistName((ac || []).map((a) => a.name + (a.joinphrase || '')).join('').trim());
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const topTag = (x) => cap(([...(x.genres || []), ...(x.tags || [])].sort((a, b) => (b.count || 0) - (a.count || 0))[0] || {}).name);

const mbQuery = (query) => mb('/release-group/', { query: `(${query}) AND (primarytype:album OR primarytype:ep)`, limit: 50 }).then(mbAlbums);
/** Zoekt artiest en album apart en laat per woord een tikfout toe */
export function mbAlike(artist, title) {
  const words = (s) => s.normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 8).map((w) => (w.length > 3 ? `${w}~1` : `"${w}"`)).join(' AND ');
  const a = words(artist), t = words(title);
  return a && t ? mbQuery(`artist:(${a}) AND releasegroup:(${t})`) : Promise.resolve([]);
}
/** Het MusicBrainz-nummer van een plaat, alleen als artiest én titel kloppen. Toevoegingen als (Remastered) tellen niet mee. */
export async function mbAlbumId(artist, title) {
  const t = title.replace(/\s+[-–—]\s+.*(remaster|edition|deluxe|version|expanded|anniversary).*$/i, '').replace(/\s*[([].*?[)\]]/g, '').trim() || title;
  const q = (s) => `"${s.replace(/[\\"]/g, ' ')}"`;
  const na = nameKey(artist), nt = nameKey(t);
  if (!na || !nt) return null;
  const hit = (await mbQuery(`releasegroup:${q(t)} AND artist:${q(artist)}`)).find((r) => {
    const k = nameKey(r.artist);
    return nameKey(r.title) === nt && (k === na || ` ${k} `.includes(` ${na} `) || ` ${na} `.includes(` ${k} `));
  });
  return hit?.rgId || null;
}
export async function mbSearch(q) {
  // Op albumtitel én artiest; de losse woorden vangen "artiest album" samen op. Langere woorden mogen een tikfout hebben.
  const list = norm(q).replace(/[’`]/g, "'").split(/[^\p{L}\p{N}']+/u).filter((w) => /[\p{L}\p{N}]/u.test(w)).slice(0, 10);
  if (!list.length) return [];
  return mbQuery(list.map((w) => {
    const typo = w.length > 4 && !w.includes("'") ? ` OR releasegroup:${w}~1 OR artist:${w}~1` : '';
    return `(releasegroup:"${w}" OR artist:"${w}"${typo})`;
  }).join(' AND '));
}
function mbAlbums(d) {
  const extra = (g) => (g['secondary-types'] || []).length ? 1 : 0; // live en verzamel na de gewone albums
  return (d['release-groups'] || []).sort((a, b) => extra(a) - extra(b)).filter((g) => !g['primary-type'] || ['Album', 'EP'].includes(g['primary-type']))
    .map((g) => ({
      source: 'mb', key: 'g' + g.id, rgId: g.id,
      title: g.title, artist: credit(g['artist-credit']),
      year: g['first-release-date'] ? +g['first-release-date'].slice(0, 4) : undefined,
      genre: topTag(g), cover: caa('release-group', g.id, 1200), thumb: caa('release-group', g.id, 250),
    }));
}
export async function mbBarcode(code) {
  const d = await mb('/release/', { query: `barcode:(${[...new Set([code, code.replace(/^0+/, ''), code.padStart(13, '0')])].join(' OR ')})`, limit: 10 });
  return (d.releases || []).map((r) => ({
    source: 'mb', key: 'r' + r.id, mbReleaseId: r.id, rgId: r['release-group']?.id,
    title: r.title, artist: credit(r['artist-credit']), year: r.date ? +r.date.slice(0, 4) : undefined,
    cover: caa('release', r.id, 1200), thumb: caa('release', r.id, 250),
    format: (r.media || []).map((m) => m.format).filter(Boolean).join(', '),
  }));
}
function mbTracks(media = []) {
  const tracks = [];
  media.forEach((m, mi) => {
    const list = m.tracks || [];
    const half = Math.ceil(list.length / 2);
    list.forEach((t, i) => {
      const num = String(t.number || '');
      let side, position;
      const mm = /^([A-Z])\s*(\d+)/i.exec(num);
      if (mm) { side = mm[1].toUpperCase(); position = side + mm[2]; } else {
        side = String.fromCharCode(65 + mi * 2 + (i < half ? 0 : 1));
        position = side + (i < half ? i + 1 : i - half + 1);
      }
      tracks.push({ side, position, title: t.title, duration: msToDur(t.length) });
    });
  });
  return tracks;
}
async function mbReleaseFull(id) {
  return mb(`/release/${id}`, { inc: 'recordings+labels+release-groups+artist-credits+genres' });
}
async function mbBestRelease(rgId) {
  const d = await mb('/release', { 'release-group': rgId, inc: 'media', limit: 50 });
  const rels = d.releases || [];
  const vinyl = rels.find((r) => (r.media || []).some((m) => /vinyl/i.test(m.format || '')) && r.status === 'Official');
  return (vinyl || rels.find((r) => r.status === 'Official') || rels[0])?.id;
}
/** Velden uit MusicBrainz voor een resultaat */
export async function mbResolve(r, full) {
  const out = {};
  let relId = r.mbReleaseId;
  if (full && !relId && r.rgId) relId = await mbBestRelease(r.rgId);
  if (full && relId) {
    const rel = await mbReleaseFull(relId);
    out.tracks = mbTracks(rel.media);
    out.trackSource = out.tracks.length ? 'musicbrainz' : undefined;
    if (r.mbReleaseId) {
      const li = rel['label-info']?.[0];
      out.pressing = { label: li?.label?.name, catno: li?.['catalog-number'], country: rel.country, year: rel.date ? +rel.date.slice(0, 4) : undefined };
      if (rel['release-group']) { out.year = rel['release-group']['first-release-date'] ? +rel['release-group']['first-release-date'].slice(0, 4) : out.year; out.genre = topTag(rel['release-group']) || out.genre; }
    }
    if (!out.genre) out.genre = topTag(rel);
  }
  out.mbReleaseGroupId = r.rgId;
  return out;
}

// ---------- Verbindingstest ----------
export async function diagnose(report) {
  const t = async (name, fn) => {
    const t0 = performance.now();
    try { const d = await fn(); report(name, true, `${d} · ${Math.round(performance.now() - t0)} ms`); }
    catch (e) { report(name, false, `${e.name}: ${e.message}`.slice(0, 80)); }
  };
  await t('MusicBrainz', async () => { const r = await fetch(`${MB}/release-group/?query=abbey%20road&fmt=json&limit=1`); if (!r.ok) throw new Error('HTTP ' + r.status); await r.json(); return 'werkt'; });
  await t('Apple (fetch)', async () => { const r = await fetch(appleSearchURL('abbey road', 1)); if (!r.ok) throw new Error('HTTP ' + r.status); await r.json(); return 'werkt'; });
  await t('Apple (JSONP)', async () => { await jsonp(appleSearchURL('abbey road', 2), 8000); return 'werkt'; });
  await t('Cover Art Archive', async () => { const r = await fetch('https://coverartarchive.org/release-group/9162580e-5df4-32de-80cc-f45a8d8a9b1d/front-250'); if (!r.ok) throw new Error('HTTP ' + r.status); await r.blob(); return 'werkt'; });
  await t('Artiestfoto’s', async () => { for (const u of ['https://www.wikidata.org/w/api.php?action=wbsearchentities&language=nl&limit=1&search=queen', 'https://commons.wikimedia.org/w/api.php?action=query&meta=siteinfo']) { const r = await fetch(`${u}&format=json&origin=*`); if (!r.ok) throw new Error('HTTP ' + r.status); await r.json(); } return 'werkt'; });
  await t('Discogs', async () => { if (!hasToken()) return 'geen token'; const u = await testToken(state.settings.discogsToken); if (!u) throw new Error('token geweigerd'); return 'werkt'; });
  await t('Barcode-scanner', async () => { const r = await fetch('vendor/zxing/zxing_reader.wasm', { method: 'HEAD' }); if (!r.ok) throw new Error('HTTP ' + r.status); return 'aanwezig'; });
  await t('Camera', async () => { if (!navigator.mediaDevices?.getUserMedia) throw new Error('niet beschikbaar'); return 'beschikbaar'; });
}

// ---------- Covers opwaarderen naar hoge kwaliteit (eenmalig, op de achtergrond) ----------
let upBusy = false;
export async function upgradeCovers(list, save) {
  if (upBusy) return 0;
  upBusy = true;
  let n = 0;
  try {
    for (const a of list) {
      if (a.check) continue; // eerst moet duidelijk zijn welke plaat het is
      if (a.coverSource === 'foto' || (a.coverHQ && (a.coverBlobId || a.coverUrl))) continue;
      const was = { ...a }; // tijdens het ophalen kan de plaat veranderen
      let url = await appleCover(a.artist, a.title);
      if (!url && !appleAvailable()) break; // Apple is even niet bereikbaar: volgende keer verder
      const src = url ? 'apple' : null;
      if (!url && a.mbReleaseGroupId) url = caa('release-group', a.mbReleaseGroupId, 1200);
      if (!url && a.discogsMasterId && hasToken()) {
        try { const m = await discogsMaster(a.discogsMasterId); url = m.images?.[0]?.uri; } catch {}
      }
      if (!url) { await save(was); continue; }
      const s = await storeImage(url);
      if (await save(was, s.blobId, src) && s.blobId) n++;
      await new Promise((r) => setTimeout(r, 4000)); // rustig aan, zodat zoeken altijd voorgaat
    }
  } finally { upBusy = false; }
  return n;
}
