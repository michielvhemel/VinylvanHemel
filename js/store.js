// Gegevens in het geheugen + opslag in IndexedDB.
import { db } from './db.js';
import { uuid, norm, nowISO, todayISO, collator, sleep, toast } from './util.js';
import { albumKey, flat, mainAuthor, samePerson } from './names.js';
import { openingDone } from './opening.js';

export const state = {
  albums: [], artists: [], wishlist: [], books: [], bookWishes: [], authors: [],
  settings: { coverFlow: true, discogsToken: '', lastBackupAt: null },
  recent: [], recentBooks: [],
  loose: [], // nummers uit een Excel-backup waar nog een plaat bij gezocht moet worden
};
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = (what) => listeners.forEach((fn) => fn(what));

/** Meldt dat bewaren niet lukte. `e.told` voorkomt een tweede melding. */
function tell(e) {
  const full = e?.name === 'QuotaExceededError';
  toast(full ? 'Je iPhone heeft geen ruimte meer. Dit is niet bewaard.' : 'Bewaren lukte niet. Probeer het opnieuw.', null, 6000);
  if (e) e.told = true;
}

export async function load() {
  const [albums, artists, wishlist, settings, recent, loose, books, bookWishes, recentBooks, authors] = await Promise.all([
    db.all('albums'), db.all('artists'), db.all('wishlist'), db.kvGet('settings', null), db.kvGet('recent', []), db.kvGet('loose', []), db.kvGet('books', []), db.kvGet('bookWishes', []), db.kvGet('recentBooks', []), db.kvGet('authors', []),
  ]);
  Object.assign(state, { albums, artists, wishlist, recent, loose, books, bookWishes, recentBooks, authors });
  if (settings) Object.assign(state.settings, settings);
  await rescueNote().catch(console.warn);
}

// Een notitie waar je nog aan typt, staat ook meteen in dit geheugen. Sluit de app halverwege, dan is hij er de volgende keer nog.
const DRAFT = 'vvh-notitie';
/** Onthoudt wat er getypt is; zonder `id` is alles bewaard en mag het weg. */
export function draftNote(id, notes) {
  try { if (id) localStorage.setItem(DRAFT, JSON.stringify({ id, notes })); else localStorage.removeItem(DRAFT); } catch {}
}
async function rescueNote() {
  const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
  const a = d && albumById(d.id), b = d && bookById(d.id);
  if (a && a.notes !== d.notes) { a.notes = d.notes; await saveAlbum(a, { silent: true, quiet: true }); }
  if (b && b.notes !== d.notes) { b.notes = d.notes; await saveBook(b, { silent: true, quiet: true }); }
  draftNote();
}

// ---------- Blobs (covers en foto's) ----------
// Maten: false = origineel, true = miniatuur voor roosters en lijsten, een getal = kortste zijde in pixels.
const urlCache = new Map();
const keyFor = (id, size) => (size ? `${id}:${size === true ? 't' : size}` : id);
const SIZES = [360, 720];
/** De kleinste maat die op dit scherm scherp blijft voor een afbeelding van `css` punten breed. */
export function sizeFor(css) {
  const need = css * Math.min(devicePixelRatio || 1, 3);
  return SIZES.find((px) => need <= px * 1.05) || false;
}
async function shrink(blob, scaleOf, quality) {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, scaleOf(bmp));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return { s, blob: await new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', quality)) };
}
// Kleine versie (360 px) voor roosters en lijsten: scrollt veel soepeler dan de grote cover.
async function makeThumb(blob) {
  try { return (await shrink(blob, (b) => 360 / Math.max(b.width, b.height), 0.85)).blob; } catch { return null; }
}
export async function putBlob(blob, id = uuid()) {
  const thumb = await makeThumb(blob);
  await db.put('blobs', { id, blob, type: blob.type, thumb: thumb || undefined });
  return id;
}
function keepURL(key, blob) {
  if (!urlCache.has(key)) urlCache.set(key, URL.createObjectURL(blob));
  return urlCache.get(key);
}
export async function blobURL(id, size = false) {
  if (!id) return null;
  const key = keyFor(id, size);
  if (urlCache.has(key)) return urlCache.get(key);
  if (typeof size === 'number') {
    const rec = await db.get('blobs', key);
    if (rec?.blob) return keepURL(key, rec.blob);
    if (!rec) makeLater(id, size); // deze keer nog het origineel
    return blobURL(id);
  }
  const rec = await db.get('blobs', id);
  if (!rec) return null;
  let b = rec.blob;
  if (size) {
    if (!rec.thumb) { rec.thumb = await makeThumb(rec.blob); if (rec.thumb) await db.put('blobs', rec); }
    b = rec.thumb || rec.blob;
  }
  return keepURL(key, b);
}
export const cachedURL = (id, size = false) => urlCache.get(keyFor(id, size));

// Ontbrekende maten één voor één maken: na de opening, en alleen als er even niets wordt aangeraakt.
// Ze staan los van het origineel in de opslag.
const todo = new Map();
let making = false, touched = 0;
for (const type of ['touchstart', 'touchmove', 'scroll', 'wheel', 'keydown']) addEventListener(type, () => { touched = performance.now(); }, { capture: true, passive: true });
const calm = async () => { while (performance.now() - touched < 1000) await sleep(300); };
async function makeLater(id, size) {
  todo.set(keyFor(id, size), [id, size]);
  if (making) return;
  making = true;
  await openingDone;
  await sleep(Math.max(0, 6000 - performance.now()));
  for (const [key, [parent, px]] of todo) {
    await calm();
    try {
      const rec = await db.get('blobs', parent);
      if (rec) {
        const { s, blob } = await shrink(rec.blob, (b) => px / Math.min(b.width, b.height), 0.88);
        // Scheelt het nauwelijks, dan onthouden we alleen dat het origineel volstaat
        const small = blob && s < 0.85 ? blob : undefined;
        if (await db.putWith('blobs', parent, { id: key, blob: small, type: 'image/jpeg' }) && small) keepURL(key, small);
      }
    } catch (e) { console.warn('maat', e); }
    todo.delete(key);
    await sleep(60); // het scherm gaat voor
  }
  making = false;
}

/** Zet de maat voor de albumpagina en Cover Flow vast klaar voor elke hoes die hem nog mist. */
export async function prepareCovers() {
  const size = sizeFor(144);
  if (!size) return;
  const have = new Set(await db.keys('blobs'));
  for (const { coverBlobId: id } of [...state.albums, ...state.books]) if (have.has(id) && !have.has(keyFor(id, size))) makeLater(id, size);
}

// Miniaturen in groepjes laden, de bovenste platen eerst. Zo blijft de opening ook met honderden platen soepel.
const waiting = new Map();
let loading = false;
export function thumbURL(id) {
  const u = cachedURL(id, true);
  if (u) return Promise.resolve(u);
  if (!waiting.has(id)) {
    let done;
    const promise = new Promise((res) => { done = res; });
    waiting.set(id, { promise, done });
  }
  const { promise } = waiting.get(id);
  if (!loading) { loading = true; queueMicrotask(loadThumbs); }
  return promise;
}
async function loadThumbs() {
  for (let n = 40; waiting.size; n = 24) {
    const group = [...waiting].slice(0, n);
    const recs = await db.getMany('blobs', group.map(([id]) => id)).catch(() => []);
    group.forEach(([id, { done }], i) => {
      waiting.delete(id);
      done(recs[i]?.thumb ? keepURL(keyFor(id, true), recs[i].thumb) : blobURL(id, true).catch(() => null));
    });
    await sleep(16);
  }
  loading = false;
}
export async function delBlob(id) {
  if (!id) return;
  const keys = [false, true, ...SIZES].map((size) => keyFor(id, size));
  for (const k of keys) { const u = urlCache.get(k); if (u) URL.revokeObjectURL(u); urlCache.delete(k); }
  await db.delMany('blobs', keys);
}
export function resetBlobCache() { for (const u of urlCache.values()) URL.revokeObjectURL(u); urlCache.clear(); }

// ---------- Sorteren / opvragen ----------
export const albumsSorted = () => [...state.albums].sort((a, b) => collator.compare(a.title, b.title) || collator.compare(a.artist, b.artist));
export const albumById = (id) => state.albums.find((a) => a.id === id);
export const artistById = (id) => state.artists.find((a) => a.id === id);
export const wishById = (id) => state.wishlist.find((w) => w.id === id);
export const albumsOfArtist = (artistId) => state.albums.filter((a) => a.artistId === artistId)
  .sort((a, b) => (a.year || 9999) - (b.year || 9999) || collator.compare(a.title, b.title));
export const wishesOfArtist = (artist) => state.wishlist.filter((w) => norm(w.artist) === norm(artist.name));
export function artistsWithCounts() {
  const counts = new Map();
  for (const a of state.albums) counts.set(a.artistId, (counts.get(a.artistId) || 0) + 1);
  return state.artists.filter((a) => counts.get(a.id))
    .map((a) => ({ ...a, count: counts.get(a.id) }))
    .sort((a, b) => collator.compare(a.name, b.name));
}
export function latestAlbumOf(artistId) {
  return state.albums.filter((a) => a.artistId === artistId && (a.coverBlobId || a.coverUrl))
    .sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''))[0];
}
// Dezelfde naam gaat voor, anders telt ook een andere uitgave: "Rumours (Deluxe Edition)" is dezelfde plaat als "Rumours"
const lookup = (list, title, artist) => list.find((x) => norm(x.title) === norm(title) && norm(x.artist) === norm(artist))
  || list.find((x) => albumKey(x.title, x.artist) === albumKey(title, artist));
export const inCollection = (title, artist) => lookup(state.albums, title, artist);
export const onWishlist = (title, artist) => lookup(state.wishlist, title, artist);

// ---------- Artiesten ----------
export const cleanArtistName = (n) => (n || '').replace(/\s*\(\d+\)$/, '').replace(/\*$/, '').trim();
export async function ensureArtist(name, discogsArtistId) {
  name = cleanArtistName(name) || 'Onbekende artiest';
  let a = state.artists.find((x) => norm(x.name) === norm(name));
  if (!a) {
    a = { id: uuid(), name, discogsArtistId: discogsArtistId || undefined };
    state.artists.push(a);
    await db.put('artists', a);
  } else if (discogsArtistId && !a.discogsArtistId) {
    a.discogsArtistId = discogsArtistId;
    await db.put('artists', a);
  }
  return a;
}
export async function saveArtist(a, { silent } = {}) {
  const i = state.artists.findIndex((x) => x.id === a.id);
  if (i >= 0) state.artists[i] = a; else state.artists.push(a);
  await db.put('artists', a);
  if (!silent) emit('artists');
}
export const artistsChanged = () => emit('artists');
async function cleanupArtists() {
  const used = new Set(state.albums.map((a) => a.artistId));
  const orphans = state.artists.filter((a) => !used.has(a.id));
  for (const o of orphans) {
    await db.del('artists', o.id);
    if (o.photoBlobId) await delBlob(o.photoBlobId);
  }
  state.artists = state.artists.filter((a) => used.has(a.id));
}

// ---------- Albums ----------
export function newAlbum(fields = {}) {
  const t = nowISO();
  return {
    id: uuid(), title: '', artist: '', artistId: '', tracks: [], rating: 0, notes: '',
    addedAt: t, updatedAt: t, ...fields,
  };
}
/** Zet een nieuwe plaat in de collectie. */
export const addAlbum = (album) => store(album, true, {});
/**
 * Bewaart een bestaande plaat. Is die intussen verwijderd, dan gebeurt er niets en komt er null terug:
 * werk op de achtergrond kan een verwijderde plaat dus nooit terugzetten.
 * `quiet`: geen melding als het bewaren mislukt.
 */
export const saveAlbum = (album, opts = {}) => store(album, false, opts);
async function store(album, fresh, { silent, quiet }) {
  if (!fresh && !albumById(album.id)) return null;
  const artist = await ensureArtist(album.artist, album._discogsArtistId);
  delete album._discogsArtistId;
  album.artist = artist.name;
  album.artistId = artist.id;
  album.updatedAt = nowISO();
  const i = state.albums.findIndex((a) => a.id === album.id);
  if (i < 0 && !fresh) { await cleanupArtists(); return null; }
  if (i >= 0) state.albums[i] = album; else state.albums.push(album);
  try { await db.put('albums', album); } catch (e) {
    if (i < 0) state.albums = state.albums.filter((x) => x !== album);
    if (!quiet) tell(e);
    throw e;
  }
  await cleanupArtists();
  if (!silent) emit('albums');
  return album;
}
export async function deleteAlbum(id, { keepCover } = {}) {
  const a = albumById(id);
  if (!a) return;
  state.albums = state.albums.filter((x) => x.id !== id);
  await db.del('albums', id);
  if (a.coverBlobId && !keepCover) await delBlob(a.coverBlobId);
  await cleanupArtists();
  emit('albums');
}
/** Haalt een plaat uit de collectie en geeft een functie terug die dat ongedaan maakt, met hoes, artiest en artiestfoto. */
export async function removeAlbum(id) {
  const a = albumById(id);
  if (!a) return null;
  const artist = artistById(a.artistId);
  // Bij de laatste plaat van een artiest verdwijnen ook de artiest en zijn foto
  const blobs = (await Promise.all([a.coverBlobId, artist?.photoBlobId].map((b) => (b ? db.get('blobs', b) : null)))).filter(Boolean);
  await deleteAlbum(id);
  return async () => {
    const gone = artist && !state.artists.some((x) => x.id === artist.id || norm(x.name) === norm(artist.name));
    for (const b of blobs) if (gone || b.id === a.coverBlobId) await db.put('blobs', b);
    if (gone) await saveArtist(artist, { silent: true });
    await addAlbum(a);
  };
}

// ---------- Wishlist ----------
export const addWish = (w) => storeWish(w, true, {});
/** Bewaart een plaat die op de wishlist staat; staat hij er niet meer op, dan gebeurt er niets. */
export const saveWish = (w, opts = {}) => storeWish(w, false, opts);
async function storeWish(w, fresh, { quiet }) {
  const i = state.wishlist.findIndex((x) => x.id === w.id);
  if (i < 0 && !fresh) return null;
  if (i >= 0) state.wishlist[i] = w; else state.wishlist.push(w);
  try { await db.put('wishlist', w); } catch (e) {
    if (i < 0) state.wishlist = state.wishlist.filter((x) => x !== w);
    if (!quiet) tell(e);
    throw e;
  }
  emit('wishlist');
  return w;
}
export async function deleteWish(id, { keepCover } = {}) {
  const w = wishById(id);
  if (!w) return;
  state.wishlist = state.wishlist.filter((x) => x.id !== id);
  await db.del('wishlist', id);
  if (w.coverBlobId && !keepCover) await delBlob(w.coverBlobId);
  emit('wishlist');
}
/** Haalt een plaat van de wishlist en geeft een functie terug die dat ongedaan maakt, met hoes en al. */
export async function removeWish(id) {
  const w = wishById(id);
  if (!w) return null;
  const cover = w.coverBlobId ? await db.get('blobs', w.coverBlobId) : null;
  await deleteWish(id);
  return async () => {
    if (cover) await db.put('blobs', cover);
    await addWish(w);
  };
}
export const wishSorted = () => [...state.wishlist].sort((a, b) =>
  (b.addedAt || '').localeCompare(a.addedAt || ''));

// Gekocht: wish -> album met aankoopdatum vandaag
export async function wishToAlbum(w, extra = {}) {
  const album = newAlbum({
    title: w.title, artist: w.artist, year: w.year, genre: w.genre,
    coverBlobId: w.coverBlobId, coverUrl: w.coverUrl, coverSource: w.coverSource,
    discogsMasterId: w.discogsMasterId, appleId: w.appleId, appleUrl: w.appleUrl, mbReleaseGroupId: w.mbReleaseGroupId,
    ...(w.edition ? { pressing: { edition: w.edition } } : {}),
    purchaseDate: todayISO(), ...extra,
  });
  // Eerst de plaat bewaren: gaat dat mis, dan staat hij nog gewoon op de wishlist
  await addAlbum(album);
  await deleteWish(w.id, { keepCover: true });
  return album;
}
/** Zet een net gekochte plaat terug op de wishlist. */
export async function undoBuy(w, albumId) {
  const a = albumById(albumId);
  if (!a) return;
  // De hoes kan intussen vervangen zijn door een scherpere
  await addWish({ ...w, coverBlobId: a.coverBlobId, coverUrl: a.coverUrl, coverSource: a.coverSource });
  await deleteAlbum(albumId, { keepCover: true });
}

// ---------- Boeken ----------
// De boeken staan samen als één lijst in de opslag; hun omslagen staan bij de hoezen. `artist` is de schrijver,
// zodat omslagen, kleuren en lijsten van platen ook voor boeken werken.
export const booksSorted = () => [...state.books].sort((a, b) => collator.compare(a.title, b.title) || collator.compare(a.artist, b.artist));
export const bookById = (id) => state.books.find((b) => b.id === id);
export const titleKey = (t) => flat((t || '').replace(/\s*[([].*?[)\]]/g, '').split(/\s*:\s/)[0]) || flat(t);
const sameBook = (list, title, artist) => list.find((b) => titleKey(b.title) === titleKey(title) && flat(b.artist).split(' ').pop() === flat(artist).split(' ').pop());
/** Heb je dit boek al? De ondertitel telt niet mee, en van de schrijver alleen de achternaam. */
export const haveBook = (title, artist) => sameBook(state.books, title, artist);
export const newBook = (fields = {}) => ({ id: uuid(), title: '', artist: '', rating: 0, notes: '', addedAt: nowISO(), updatedAt: nowISO(), ...fields });
export const addBook = (b) => storeBook('books', b, true, {});
/** Bewaart een bestaand boek. Is het intussen verwijderd, dan gebeurt er niets. */
export const saveBook = (b, opts = {}) => storeBook('books', b, false, opts);
// `kind` is de lijst: 'books' (je kast) of 'bookWishes' (je wishlist)
async function storeBook(kind, b, fresh, { silent, quiet }) {
  const i = state[kind].findIndex((x) => x.id === b.id);
  if (i < 0 && !fresh) return null;
  b.updatedAt = nowISO();
  if (i >= 0) state[kind][i] = b; else state[kind].push(b);
  try { await db.kvSet(kind, state[kind]); } catch (e) {
    if (i < 0) state[kind] = state[kind].filter((x) => x !== b);
    if (!quiet) tell(e);
    throw e;
  }
  if (!silent) emit(kind);
  return b;
}
/** Haalt een boek uit de collectie en geeft een functie terug die dat ongedaan maakt, met omslag en al. */
export const removeBook = (id) => takeBook('books', id);
async function takeBook(kind, id, { keepCover } = {}) {
  const b = state[kind].find((x) => x.id === id);
  if (!b) return null;
  const cover = b.coverBlobId && !keepCover ? await db.get('blobs', b.coverBlobId) : null;
  state[kind] = state[kind].filter((x) => x.id !== id);
  await db.kvSet(kind, state[kind]);
  if (b.coverBlobId && !keepCover) await delBlob(b.coverBlobId);
  emit(kind);
  return async () => {
    if (cover) await db.put('blobs', cover);
    await storeBook(kind, b, true, {});
  };
}

// ---------- Schrijvers ----------
// Een schrijver is de naam op een boek; `authors` bewaart alleen wat daar niet bij past, zoals de foto.
const NOBODY = /^(onbekende? (schrijver|auteur)|unknown|anoniem|anonymous|diverse( auteurs| schrijvers)?|verschillende auteurs|various( authors)?)$/;
export const authorOf = (book) => {
  const name = mainAuthor(book?.artist);
  if (!name || NOBODY.test(flat(name))) return null;
  return state.authors.find((a) => samePerson(a.name, name)) || { name };
};
const byYear = (a, b) => (a.year || 9999) - (b.year || 9999) || collator.compare(a.title, b.title);
export const booksOfAuthor = (author) => state.books.filter((b) => samePerson(mainAuthor(b.artist), author.name)).sort(byYear);
export const bookWishesOfAuthor = (author) => state.bookWishes.filter((b) => samePerson(mainAuthor(b.artist), author.name)).sort(byYear);
export const latestBookOf = (author) => booksOfAuthor(author).filter((b) => b.coverBlobId || b.coverUrl).sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''))[0];
/** Alle schrijvers in je kast, met hun aantal boeken */
export function authorsWithCounts() {
  const list = [];
  for (const b of state.books) {
    const a = authorOf(b), hit = a && list.find((x) => samePerson(x.name, a.name));
    if (hit) hit.count++; else if (a) list.push({ ...a, count: 1 });
  }
  return list.sort((a, b) => collator.compare(a.name, b.name));
}
export async function saveAuthor(author, { silent } = {}) {
  const i = state.authors.findIndex((a) => samePerson(a.name, author.name));
  if (i >= 0) state.authors[i] = author; else state.authors.push(author);
  await db.kvSet('authors', state.authors);
  if (!silent) emit('authors');
}
export const authorsChanged = () => emit('authors');
/** Gegevens en foto's weg van schrijvers die nergens meer in je kast of op je wishlist staan */
export async function cleanupAuthors() {
  const gone = state.authors.filter((a) => !booksOfAuthor(a).length && !bookWishesOfAuthor(a).length);
  if (!gone.length) return;
  state.authors = state.authors.filter((a) => !gone.includes(a));
  await db.kvSet('authors', state.authors);
  for (const a of gone) if (a.photoBlobId) await delBlob(a.photoBlobId);
}

// ---------- Boeken op de wishlist ----------
export const bookWishById = (id) => state.bookWishes.find((w) => w.id === id);
export const onBookWishlist = (title, artist) => sameBook(state.bookWishes, title, artist);
export const bookWishesSorted = () => [...state.bookWishes].sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
export const addBookWish = (fields) => storeBook('bookWishes', { id: uuid(), addedAt: nowISO(), ...fields }, true, {});
export const removeBookWish = (id) => takeBook('bookWishes', id);
/** Gekocht: van de wishlist naar je kast, met aankoopdatum vandaag. */
export async function wishToBook({ id, addedAt, updatedAt, ...fields }) {
  // Eerst het boek bewaren: gaat dat mis, dan staat het nog gewoon op de wishlist
  const book = await addBook(newBook({ ...fields, purchaseDate: todayISO() }));
  await takeBook('bookWishes', id, { keepCover: true });
  return book;
}
/** Zet een net gekocht boek terug op de wishlist. */
export async function undoBuyBook(w, bookId) {
  const b = bookById(bookId);
  if (!b) return;
  // De omslag kan intussen veranderd zijn
  await addBookWish({ ...w, coverBlobId: b.coverBlobId, coverUrl: b.coverUrl, coverSource: b.coverSource, ratio: b.ratio });
  await takeBook('books', bookId, { keepCover: true });
}

// ---------- Instellingen / recent ----------
export async function setSettings(patch) {
  Object.assign(state.settings, patch);
  await db.kvSet('settings', state.settings);
  emit('settings');
}
/** `kind` 'books' houdt de zoekopdrachten naar boeken apart van die naar platen. */
export async function addRecent(q, kind) {
  q = q.trim();
  if (!q) return;
  const list = kind === 'books' ? 'recentBooks' : 'recent';
  state[list] = [q, ...state[list].filter((r) => norm(r) !== norm(q))].slice(0, 5);
  await db.kvSet(list, state[list]);
  emit('recent');
}

export async function setLoose(list) {
  state.loose = list;
  await db.kvSet('loose', list);
  emit('settings');
}

/** Zonder `books`, `bookWishes` of `authors` (een oudere backup) blijven die staan, met hun omslagen en foto's. */
export async function replaceAll({ albums, artists, wishlist, books, bookWishes, authors, settings, recent, blobs, loose = [] }) {
  const stay = [...(books ? [] : state.books), ...(bookWishes ? [] : state.bookWishes)];
  const stayIds = [...stay.map((b) => b.coverBlobId), ...(authors ? [] : state.authors.map((a) => a.photoBlobId))].filter(Boolean);
  if (stayIds.length) {
    const keep = (await db.getMany('blobs', stayIds)).filter(Boolean);
    const ids = new Set(blobs.map((b) => b.id));
    blobs = [...blobs, ...keep.filter((b) => !ids.has(b.id))];
  }
  await db.replace({ albums, artists, wishlist, blobs });
  if (books) await db.kvSet('books', books);
  if (bookWishes) await db.kvSet('bookWishes', bookWishes);
  if (authors) await db.kvSet('authors', authors);
  resetBlobCache();
  Object.assign(state, { albums, artists, wishlist, ...(books ? { books } : {}), ...(bookWishes ? { bookWishes } : {}), ...(authors ? { authors } : {}) });
  await setLoose(loose);
  if (settings) await setSettings(settings);
  if (recent) { state.recent = recent; await db.kvSet('recent', recent); }
  emit('all');
}

export const refresh = () => emit('all');
