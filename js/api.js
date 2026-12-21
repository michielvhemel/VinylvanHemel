// Online bronnen: Discogs (zoeken, nummers, persing, artiestfoto's) en Apple iTunes (covers).
import { state, putBlob, cleanArtistName, saveArtist } from './store.js';
import { norm } from './util.js';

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
const art = (u, size = 600) => (u ? u.replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, `/${size}x${size}bb.jpg`) : null);
const fromApple = (r) => ({
  source: 'apple', key: 'a' + r.collectionId, appleId: r.collectionId,
  title: (r.collectionName || '').replace(/\s*-\s*(Single|EP)$/i, ''),
  artist: r.artistName, year: r.releaseDate ? +r.releaseDate.slice(0, 4) : undefined,
  genre: r.primaryGenreName, cover: art(r.artworkUrl100), thumb: art(r.artworkUrl100, 200),
});

export async function appleSearch(term, limit = 20) {
  const d = await jsonp(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&media=music&limit=${limit}&country=NL`);
  return (d.results || []).filter((r) => r.collectionId).map(fromApple);
}
export async function appleUPC(upc) {
  const d = await jsonp(`https://itunes.apple.com/lookup?upc=${encodeURIComponent(upc)}&entity=album&country=NL`);
  return (d.results || []).filter((r) => r.wrapperType === 'collection').map(fromApple);
}
export async function appleTracks(appleId) {
  const d = await jsonp(`https://itunes.apple.com/lookup?id=${appleId}&entity=song&country=NL`);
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
    const res = await appleSearch(`${artist} ${title}`, 10);
    const nt = norm(title).replace(/\(.*?\)|\[.*?\]/g, '').trim();
    const na = norm(artist);
    const hit = res.find((r) => norm(r.artist).includes(na) && norm(r.title).startsWith(nt))
      || res.find((r) => norm(r.title).startsWith(nt))
      || res.find((r) => norm(r.artist).includes(na));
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
export const discogsArtist = (id) => dg(`/artists/${id}`);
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
export async function downscale(blob, max = 600, quality = 0.85) {
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch {
    bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
  }
  const w = bmp.width, hh = bmp.height;
  const s = Math.min(1, max / Math.max(w, hh));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s); c.height = Math.round(hh * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b || blob), 'image/jpeg', quality));
}
// Haal een plaatje één keer op en bewaar het lokaal. Lukt dat niet (CORS), dan alleen de link.
export async function storeImage(url, max = 600) {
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
    if (r.source === 'apple') {
      out.appleId = r.appleId;
      if (full) {
        out.tracks = await appleTracks(r.appleId);
        out.trackSource = out.tracks.length ? 'apple' : undefined;
      }
    }
  } catch (e) { console.warn('details', e); }
  // Covers: eerst Apple, dan Discogs
  const apple = r.source === 'apple' ? r.cover : await appleCover(out.artist, out.title);
  coverCandidates = [apple, r.cover, ...coverCandidates].filter(Boolean);
  for (const u of coverCandidates) {
    const s = await storeImage(u);
    if (s.blobId) { out.coverBlobId = s.blobId; out.coverSource = u === apple ? 'apple' : 'discogs'; break; }
    if (!out.coverUrl) { out.coverUrl = s.url; out.coverSource = u === apple ? 'apple' : 'discogs'; }
  }
  if (out.coverBlobId) delete out.coverUrl;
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

// Nummers bijhalen voor een plaat (bijv. na 'Gekocht' van de wishlist)
export async function fetchTracksFor(album) {
  try {
    if (album.discogsMasterId && hasToken()) {
      const m = await discogsMaster(album.discogsMasterId);
      if (m.artists?.[0]) album._discogsArtistId = m.artists[0].id;
      return mapTracklist(m.tracklist);
    }
    if (album.appleId) return await appleTracks(album.appleId);
  } catch (e) { console.warn(e); }
  return [];
}

// ---------- Artiestfoto's (Discogs) ----------
let photoBusy = false;
export async function fetchArtistPhotos({ force } = {}) {
  if (photoBusy || !hasToken() || !navigator.onLine) return 0;
  photoBusy = true;
  let n = 0;
  try {
    for (const a of [...state.artists]) {
      if (a.photoBlobId || (a.photoUrl && !force) || a.noPhoto) continue;
      try {
        let id = a.discogsArtistId;
        if (!id) {
          const d = await dg('/database/search', { q: a.name, type: 'artist', per_page: 3 });
          const hit = (d.results || []).find((r) => norm(cleanArtistName(r.title)) === norm(a.name));
          id = hit?.id;
        }
        if (!id) { await saveArtist({ ...a, noPhoto: true }); continue; }
        const info = await discogsArtist(id);
        const img = (info.images || []).find((i) => i.type === 'primary') || info.images?.[0];
        if (!img) { await saveArtist({ ...a, discogsArtistId: id, noPhoto: true }); continue; }
        const s = await storeImage(img.uri, 800);
        await saveArtist({ ...a, discogsArtistId: id, photoBlobId: s.blobId, photoUrl: s.url });
        n++;
      } catch (e) { if (e instanceof DiscogsError && e.message !== 'fout-404') break; }
      await new Promise((r) => setTimeout(r, 1100));
    }
  } finally { photoBusy = false; }
  return n;
}
