// Platen vinden: vraagt de bronnen, zet de beste overeenkomst bovenaan en vergeeft kleine spelfouten.
import { norm, sleep, toast } from './util.js';
import {
  appleSearch, appleSongAlbums, appleArtistAlbums, appleUPC, applePauseLeft, arrange, mbSearch, mbBarcode,
  discogsSearch, discogsBarcode, hasToken, DiscogsError,
} from './api.js';
import { nameKey, words, like, albumKey, splitEdition } from './names.js';

// ---------- Vergelijken ----------
/** Zoekwoorden, ook die tussen haakjes: "fleetwood mac (blues)" */
const queryKey = (q) => nameKey(q.replace(/[()[\]]/g, ' '));
/** Titel zonder toevoeging als "(Remastered 2011)" of "- Deluxe Edition" */
const titleKey = (t) => nameKey((t || '').replace(/\s[-–:]\s[^-–:]*(remaster|deluxe|edition|version).*$/i, '')) || norm(t);
const EDITION = /remaster|deluxe|edition|version|expanded|anniversary|bonus|mono|stereo|^\d{4}$/i;
/** Een remix of samenwerking met dezelfde titel is niet de plaat zelf */
const plainTitle = (t) => [...(t || '').matchAll(/[([](.*?)[)\]]/g)].every((m) => EDITION.test(m[1]));

// Cijfers en Romeinse cijfers zijn gelijk: "led zeppelin 4" is Led Zeppelin IV
const ROMAN = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9' };
const terms = (s) => words(s).map((w) => ROMAN[w] || w);
// Platen die iedereen anders noemt dan ze heten
const NICKNAMES = [
  [/^((the )?beatles )?(the )?white album( (the )?beatles)?$/, 'the beatles white album'],
  [/^ziggy( stardust)?$/, 'david bowie ziggy stardust'],
  [/^doe maar virus$/, 'doe maar 4us'],
];
const realName = (q) => NICKNAMES.find(([re]) => re.test(norm(q).trim()))?.[1] || q;
const share = (list, other) => (list.length ? list.filter((w) => other.some((o) => like(w, o))).length / list.length : 0);

/** Hoe goed past een resultaat bij de zoekwoorden? `exact`: dit is vrijwel zeker de gevraagde plaat. */
function rate(qw, r, pos) {
  const artist = terms(nameKey(r.artist)), title = terms(titleKey(r.title));
  const covered = share(qw, [...artist, ...title, ...terms(queryKey(r.title))]), inTitle = share(title, qw), inArtist = share(artist, qw);
  const fake = /karaoke|tribute|made famous|lullab/i.test(`${r.title} ${r.artist}`);
  return {
    score: 2 * covered + inTitle + 0.5 * inArtist + 0.12 * Math.log2(1 + (r.hits || 0)) - (r.single ? 0.8 : 0) - (fake ? 1 : 0) - 0.002 * pos,
    exact: covered === 1 && inTitle === 1 && !r.single && !r.ep && !fake && plainTitle(r.title),
  };
}
const albumId = (r) => `${nameKey(r.artist)}|${norm(r.title)}`;

/** Van dezelfde plaat komt de gewone uitgave vóór de heruitgaven, tenzij je naar zo'n uitgave zoekt. */
function plainFirst(q, list) {
  if (splitEdition(`x (${q})`).edition) return list;
  const groups = new Map();
  list.forEach((r, i) => {
    const k = `${albumKey(r.title, r.artist)}|${!!r.single}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  });
  const out = [...list];
  const extra = (i) => (splitEdition(list[i].title).edition || '').length;
  for (const at of groups.values()) [...at].sort((a, b) => extra(a) - extra(b)).forEach((from, n) => { out[at[n]] = list[from]; });
  return out;
}

/** Sorteert op overeenkomst en haalt dubbele weg: { results, sure } */
export function rank(q, list) {
  const qw = terms(queryKey(q));
  const seen = new Set();
  const rated = list.map((r, i) => ({ r, ...rate(qw, r, i) })).sort((a, b) => b.score - a.score)
    .filter(({ r }) => { const k = albumId(r); if (seen.has(k)) return false; seen.add(k); return true; });
  return { results: plainFirst(q, rated.map((x) => x.r)).slice(0, 25), sure: rated.some((x) => x.exact) };
}

// ---------- Zoeken op naam ----------
async function findApple(q) {
  // Apples lijst met albums is niet compleet. Via de nummers komen de ontbrekende albums wel mee.
  const viaSongs = await appleSongAlbums(q);
  const qw = words(queryKey(q));
  const total = viaSongs.reduce((n, r) => n + r.hits, 0);
  const byArtist = viaSongs.filter((r) => { const a = words(nameKey(r.artist)); return qw.every((w) => a.includes(w)); }).reduce((n, r) => n + r.hits, 0);
  const isArtist = total > 0 && byArtist / total > 0.4;
  const first = rank(q, viaSongs);
  if (first.sure && !isArtist) return first;
  // Een artiest, of nog niets overtuigends: dan ook de albums. Lukt dat niet, dan hebben we de eerste lijst nog.
  let albums = [];
  try { albums = await appleSearch(q); } catch (e) { if (!viaSongs.length) throw e; }
  if (isArtist) {
    const known = new Set(albums.map((r) => r.key));
    const a = arrange(queryKey(q), [...albums, ...viaSongs.filter((r) => !known.has(r.key))]);
    if (a.artist) return { ...a, results: [...plainFirst(q, a.results.slice(0, a.count)), ...plainFirst(q, a.results.slice(a.count))], artistKey: a.results[0].artistKey, sure: true };
  }
  return rank(q, [...viaSongs, ...albums]);
}

/**
 * Zoekt op artiest en/of album. Geeft { source, results, artist, artistKey, count, sure, more }.
 * `sure`: de plaat staat er duidelijk tussen. `more()`: { results, sure } met wat MusicBrainz verder nog kent.
 */
export const searchOnline = (q) => within(12000, search(realName(q)));
/** Geeft op als er na `ms` nog geen antwoord is */
function within(ms, promise) {
  let t;
  const late = new Promise((_, reject) => { t = setTimeout(() => reject(new Error('traag')), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(t));
}
async function search(q) {
  const wrap = (source, r) => ({ source, artist: null, count: 0, ...r, more: source === 'MusicBrainz' ? null : () => findMore(q, r.results) });
  if (hasToken()) {
    try {
      const list = await discogsSearch(q);
      if (list.length) return wrap('Discogs', { ...arrange(q, list), sure: true });
    } catch (e) {
      if (e instanceof DiscogsError && e.message === 'token-ongeldig') toast('Discogs-token werkt niet. Ik zoek via Apple.');
      else console.warn('discogs', e);
    }
  }
  try {
    const r = await findApple(q);
    if (r.results.length) return wrap('Apple Music', r);
  } catch (e) { console.warn('apple', e); }
  return wrap('MusicBrainz', rank(q, await mbSearch(q)));
}
async function findMore(q, have) {
  const key = (r) => `${nameKey(r.artist)}|${titleKey(r.title)}`;
  // Een remix of single met dezelfde naam mag de echte plaat niet verbergen
  const seen = new Set(have.filter((r) => !r.single && !r.ep && plainTitle(r.title)).map(key));
  const { results, sure } = rank(q, (await mbSearch(q)).filter((r) => !seen.has(key(r))));
  return { results: results.slice(0, 10), sure };
}

/** Alle albums van een artiest, oudste eerst, zonder singles. */
export async function albumsOf(artistKey) {
  const seen = new Set();
  return (await appleArtistAlbums(artistKey)).filter((r) => {
    const k = norm(r.title);
    if (r.single || r.ep || seen.has(k)) return false;
    seen.add(k); return true;
  }).sort((a, b) => (a.year || 9999) - (b.year || 9999));
}

// ---------- Zoeken op barcode ----------
/** Vraagt de bronnen tegelijk; de eerste met een antwoord wint. Gooit alleen een fout als een bron niet antwoordde. */
export const searchBarcode = (code, onWait) => within(20000, askBarcode(code, onWait));
async function askBarcode(code, onWait) {
  const apple = async () => {
    try { return await appleUPC(code); } catch {
      onWait?.();
      await sleep(Math.min(Math.max(applePauseLeft(), 1500), 12000));
      return appleUPC(code);
    }
  };
  const asks = [apple(), mbBarcode(code)];
  if (hasToken()) asks.unshift(discogsBarcode(code));
  const hit = asks.map((p) => p.then((r) => { if (!r.length) throw new Error('leeg'); return r; }));
  try { return await Promise.any(hit); } catch {
    const failed = (await Promise.allSettled(asks)).find((x) => x.status === 'rejected');
    if (failed) throw failed.reason;
    return [];
  }
}
