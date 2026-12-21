// Volledige backup (.vvh = zip), herstel (alles vervangen) en Excel-export
import { state, replaceAll, setSettings } from './store.js';
import { db } from './db.js';
import { buildXlsx } from './xlsx.js';
import { fmtDate, collator, nowISO } from './util.js';

export const BACKUP_VERSION = 1;

export function loadFflate() {
  if (window.fflate) return Promise.resolve(window.fflate);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/fflate.js'; s.onload = () => res(window.fflate); s.onerror = rej;
    document.head.append(s);
  });
}
const stamp = () => new Date().toISOString().slice(0, 10);

export async function makeBackup() {
  const { zipSync, strToU8 } = await loadFflate();
  const [albums, artists, wishlist, blobs] = await Promise.all([db.all('albums'), db.all('artists'), db.all('wishlist'), db.all('blobs')]);
  const coverIds = new Set([...albums, ...wishlist].map((x) => x.coverBlobId).filter(Boolean));
  const photoIds = new Set(artists.map((x) => x.photoBlobId).filter(Boolean));
  const files = {};
  let nCovers = 0;
  for (const b of blobs) {
    const folder = coverIds.has(b.id) ? 'covers' : photoIds.has(b.id) ? 'artists' : null;
    if (!folder) continue;
    files[`${folder}/${b.id}.jpg`] = [new Uint8Array(await b.blob.arrayBuffer()), { level: 0 }];
    nCovers++;
  }
  const createdAt = nowISO();
  const manifest = { app: 'Vinyl van Hemel', version: BACKUP_VERSION, createdAt, counts: { albums: albums.length, wishlist: wishlist.length, artists: artists.length, images: nCovers } };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['data.json'] = strToU8(JSON.stringify({ albums, artists, wishlist, settings: state.settings, recent: state.recent }));
  const zip = zipSync(files, { level: 6 });
  const name = `Vinyl van Hemel – ${stamp()}.vvh`;
  return { file: new File([zip], name, { type: 'application/octet-stream' }), manifest };
}

/** Deelmenu (Bewaar in Bestanden). Geeft true als gedeeld/bewaard. Gooit 'needs-tap' als iOS een nieuwe tik wil. */
export async function shareFile(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name }); return true; } catch (e) {
      if (e.name === 'AbortError') return false;
      if (e.name === 'NotAllowedError') { const err = new Error('needs-tap'); err.code = 'needs-tap'; throw err; }
      throw e;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

export async function markBackedUp() { await setSettings({ lastBackupAt: nowISO() }); }

export async function readBackup(file) {
  const { unzipSync, strFromU8 } = await loadFflate();
  let files;
  try { files = unzipSync(new Uint8Array(await file.arrayBuffer())); } catch { throw new Error('Dit is geen backup van Vinyl van Hemel.'); }
  if (!files['manifest.json'] || !files['data.json']) throw new Error('Dit is geen backup van Vinyl van Hemel.');
  const manifest = JSON.parse(strFromU8(files['manifest.json']));
  if (manifest.app !== 'Vinyl van Hemel') throw new Error('Dit is geen backup van Vinyl van Hemel.');
  if (manifest.version > BACKUP_VERSION) throw new Error('Deze backup komt uit een nieuwere versie van de app.');
  const data = JSON.parse(strFromU8(files['data.json']));
  const blobs = [];
  for (const [path, u8] of Object.entries(files)) {
    const m = /^(covers|artists)\/(.+)\.jpg$/.exec(path);
    if (m) blobs.push({ id: m[2], blob: new Blob([u8], { type: 'image/jpeg' }), type: 'image/jpeg' });
  }
  return { manifest, data, blobs };
}

/** Herstel: eerst automatisch de huidige stand bewaren (lokaal), dan alles vervangen. */
export async function restore({ data, blobs }) {
  const pre = await makeBackup();
  await db.kvSet('preRestore', { at: nowISO(), file: new Blob([await pre.file.arrayBuffer()], { type: 'application/octet-stream' }), name: pre.file.name, counts: pre.manifest.counts });
  const keepToken = state.settings.discogsToken;
  const settings = { ...(data.settings || {}) };
  if (!settings.discogsToken && keepToken) settings.discogsToken = keepToken;
  await replaceAll({ albums: data.albums || [], artists: data.artists || [], wishlist: data.wishlist || [], settings, recent: data.recent || [], blobs });
}
export async function preRestoreInfo() { return db.kvGet('preRestore', null); }

export async function exportExcel() {
  await loadFflate();
  const albums = [...state.albums].sort((a, b) => collator.compare(a.artist, b.artist) || (a.year || 0) - (b.year || 0));
  const coll = [['Artiest', 'Album', 'Jaar', 'Genre', 'Rating', 'Aankoopdatum', 'Aankoopplek', 'Prijs (€)', 'Label', 'Catalogusnr.', 'Land', 'Persjaar', 'Aantal nummers', 'Notities', 'Toegevoegd']];
  for (const a of albums) {
    const p = a.pressing || {};
    coll.push([a.artist, a.title, a.year ?? '', a.genre ?? '', a.rating || '', a.purchaseDate ? fmtDate(a.purchaseDate) : '', a.purchasePlace ?? '', a.price ?? '',
      p.label ?? '', p.catno ?? '', p.country ?? '', p.year ?? '', a.tracks?.length || 0, a.notes ?? '', fmtDate(a.addedAt)]);
  }
  const wish = [['Artiest', 'Album', 'Jaar', 'Prioriteit', 'Toegevoegd']];
  for (const w of [...state.wishlist].sort((a, b) => collator.compare(a.artist, b.artist))) wish.push([w.artist, w.title, w.year ?? '', w.priority || 'ooit', fmtDate(w.addedAt)]);
  const u8 = buildXlsx([
    { name: 'Collectie', rows: coll, widths: [24, 32, 7, 16, 7, 14, 20, 9, 18, 14, 12, 9, 9, 40, 14] },
    { name: 'Wishlist', rows: wish, widths: [24, 32, 7, 11, 14] },
  ]);
  return new File([u8], `Vinyl van Hemel – ${stamp()}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
