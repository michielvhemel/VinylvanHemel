// Volledige backup (een gewoon Excel-bestand) en herstel (alles vervangen).
// Backups van vóór versie 1.0.30 (.vvh) blijven te herstellen.
import { state, replaceAll, setSettings } from './store.js';
import { db } from './db.js';
import { buildXlsx, readXlsx } from './xlsx.js';
import { toSheets, fromSheets } from './backupsheets.js';
import { nowISO } from './util.js';

const OLD_VERSION = 1; // van de .vvh-backups
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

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
  await loadFflate();
  const [albums, artists, wishlist, blobs] = await Promise.all([db.all('albums'), db.all('artists'), db.all('wishlist'), db.all('blobs')]);
  const { sheets, manifest } = await toSheets({ albums, artists, wishlist, blobs, books: state.books, bookWishes: state.bookWishes, authors: state.authors, loose: state.loose, settings: state.settings, recent: state.recent, createdAt: nowISO() });
  return { file: new File([buildXlsx(sheets)], `Vinyl van Hemel - ${stamp()}.xlsx`, { type: XLSX_TYPE }), manifest };
}

// Alleen in de app op het beginscherm van een iPhone of iPad (navigator.standalone bestaat alleen daar).
// Een download opent er een voorbeeldscherm zonder weg terug, dus daar gaat bewaren via het deelmenu.
export const viaShare = () => navigator.standalone === true && !!navigator.canShare;

/** Bewaart een bestand: gewone download, of het deelmenu (zie viaShare). Geeft true als het gelukt is. Gooit 'needs-tap' als iOS een nieuwe tik wil. */
export async function saveFile(file) {
  if (viaShare() && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) {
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
  if (Object.keys(files).some((f) => /(^|\/)workbook\.xml$/.test(f))) {
    let book;
    try { book = readXlsx(files); } catch (e) { console.warn(e); throw new Error('Dit Excel-bestand kan de app niet lezen.'); }
    const [albums, artists, wishlist, blobs] = await Promise.all([db.all('albums'), db.all('artists'), db.all('wishlist'), db.all('blobs')]);
    return fromSheets(book, { albums, artists, wishlist, books: state.books, bookWishes: state.bookWishes, blobs });
  }
  if (!files['manifest.json'] || !files['data.json']) throw new Error('Dit is geen backup van Vinyl van Hemel.');
  const manifest = JSON.parse(strFromU8(files['manifest.json']));
  if (manifest.app !== 'Vinyl van Hemel') throw new Error('Dit is geen backup van Vinyl van Hemel.');
  if (manifest.version > OLD_VERSION) throw new Error('Deze backup komt uit een nieuwere versie van de app.');
  const data = JSON.parse(strFromU8(files['data.json']));
  const blobs = [];
  for (const [path, u8] of Object.entries(files)) {
    const m = /^(covers|artists)\/(.+)\.jpg$/.exec(path);
    if (m) blobs.push({ id: m[2], blob: new Blob([u8], { type: 'image/jpeg' }), type: 'image/jpeg' });
  }
  return { manifest, data, blobs, warnings: [], unclear: 0 };
}

/** Herstel: eerst automatisch de huidige stand bewaren (lokaal), dan alles vervangen. */
export async function restore({ data, blobs }) {
  const pre = await makeBackup();
  await db.kvSet('preRestore', { at: nowISO(), file: new Blob([await pre.file.arrayBuffer()], { type: pre.file.type }), name: pre.file.name, counts: pre.manifest.counts });
  const keepToken = state.settings.discogsToken;
  const settings = { ...(data.settings || {}) };
  if (!settings.discogsToken && keepToken) settings.discogsToken = keepToken;
  await replaceAll({ albums: data.albums || [], artists: data.artists || [], wishlist: data.wishlist || [], books: data.books, bookWishes: data.bookWishes, authors: data.authors, loose: data.loose || [], settings, recent: data.recent, blobs });
}
export async function preRestoreInfo() { return db.kvGet('preRestore', null); }
