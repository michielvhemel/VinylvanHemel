// Zoeken: lokaal in albums, artiesten, nummers en wishlist. Vanaf Instellingen ook meteen online (js/searchonline.js).
import { h, plural, emptyState, collator, searchField, recentList } from './util.js';
import { state, artistsWithCounts, latestAlbumOf, authorsWithCounts, latestBookOf, sizeFor, addRecent } from './store.js';
import { flat, words, like } from './names.js';
import { openFull } from './sheet.js';
import { coverEl, thumbEl, imgInto } from './common.js';
import { openAlbum, openWish, openArtist } from './album.js';
import { openCamera } from './camera.js';
import { openAdd } from './add.js';
import { bookCover, openBook, openBookWish, openAuthor } from './books.js';
import { openBookAdd } from './bookadd.js';
import { onBooksTab } from './panorama.js';
import { mountOnline } from './searchonline.js';

/** `online`: zoek ook naar boeken en platen die je nog niet hebt. `q`: begin met deze zoekvraag. */
export function openSearch({ online = false, q: start = '' } = {}) {
  let input;
  openFull((f) => {
    input = h('input', { type: 'search', placeholder: online ? 'Titel, artiest, schrijver of ISBN' : 'Albums, artiesten, nummers, boeken', 'aria-label': online ? 'Zoek een boek of plaat' : 'Zoek in je collectie', enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off' });
    const res = h('div', { class: online ? 'found' : 'results' });
    const web = online && mountOnline(() => f.close());
    f.el.classList.add('search');
    f.el.append(h('div', { class: 'sbar' }, searchField(input),
      h('button', { class: 'cancel', onclick: () => f.close() }, 'Annuleer')), online ? h('div', { class: 'results' }, res, web.el) : res);
    const fill = (q) => { input.value = q; input.dispatchEvent(new Event('input')); addRecent(q); web?.now(); };
    const go = () => { const own = render(res, input.value, f, fill, online); web?.ask(input.value, own); };
    input.addEventListener('input', go);
    input.addEventListener('change', () => { if (input.value.trim().length > 1) addRecent(input.value); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); addRecent(input.value); web?.now(); } });
    if (start) fill(start); else go();
  });
  if (!start) input.focus({ preventScroll: true });
}

// ---------- Vergelijken ----------
// Elk zoekwoord moet ergens in artiest, titel, genre of jaar staan. Kleine woordjes tellen niet mee.
const SMALL = new Set(['the', 'and', 'en', 'n', 'de', 'het']);
const cache = new Map();
/** Een tekst klaar om in te zoeken; onthouden, want dit gebeurt bij elke letter die je typt */
function prep(s) {
  let p = cache.get(s);
  if (!p) {
    if (cache.size > 30000) cache.clear();
    const text = flat(s);
    p = { text, glued: text.replace(/ /g, ''), words: words(text) };
    cache.set(s, p);
  }
  return p;
}
function matcher(q) {
  const text = flat(q), all = words(text), glued = text.replace(/ /g, '');
  const main = all.filter((w) => !SMALL.has(w));
  const qw = main.length ? main : all;
  const whole = (s) => { const p = prep(String(s || '')); return p.text.includes(text) || (glued.length > 3 && p.glued.includes(glued)); }; // "ac dc" en "acdc"
  const every = (list, test) => qw.every((w) => list.some((s) => test(prep(String(s || '')), w)));
  return {
    whole,
    has: (...list) => list.some(whole) || every(list, (p, w) => p.text.includes(w)),
    almost: (...list) => every(list, (p, w) => p.words.some((x) => like(w, x))),
    /** Nummers: minstens één woord uit de titel, de rest mag de artiest zijn */
    song: (title, artist) => whole(title) || (!every([artist], (p, w) => p.text.includes(w)) && every([title, artist], (p, w) => p.words.some((x) => x.startsWith(w)))),
  };
}

/** Geeft true als er iets uit je eigen kast bij staat */
function render(res, q, f, fill, online) {
  const n = flat(q);
  if (!n) {
    res.replaceChildren(...recentList(state.recent.slice(0, 5), fill), h('p', { class: 'hint' }, online
      ? 'Zoekt in je eigen kast en meteen ook naar boeken en platen die je nog niet hebt.'
      : 'Zoekt tegelijk in albums, artiesten, nummers, wishlist en boeken.'));
    return false;
  }
  const m = matcher(q);
  const fields = (a) => [a.title, a.artist, a.genre, a.year];
  // Staat je hele zoekzin in de titel of artiest, dan komt de plaat bovenaan
  const first = (a) => (m.whole(a.title) || m.whole(a.artist) ? 0 : 1);
  const pick = (list, name, test) => list.filter((x) => test(...name(x)));
  let albums = pick(state.albums, fields, m.has);
  let artists = pick(artistsWithCounts(), (a) => [a.name], m.has);
  let authors = pick(authorsWithCounts(), (a) => [a.name], m.has);
  let wishes = pick(state.wishlist, (w) => [w.title, w.artist], m.has);
  let books = pick(state.books, fields, m.has);
  let bookWishes = pick(state.bookWishes, fields, m.has);
  const tracks = [];
  for (const a of state.albums) for (const t of a.tracks || []) if (m.song(t.title, a.artist)) tracks.push({ t, a });
  // Niets gevonden: misschien een tikfout
  const guess = !albums.length && !artists.length && !wishes.length && !tracks.length && !books.length && !authors.length && !bookWishes.length;
  if (guess) {
    albums = pick(state.albums, fields, m.almost);
    artists = pick(artistsWithCounts(), (a) => [a.name], m.almost);
    authors = pick(authorsWithCounts(), (a) => [a.name], m.almost);
    wishes = pick(state.wishlist, (w) => [w.title, w.artist], m.almost);
    books = pick(state.books, fields, m.almost);
    bookWishes = pick(state.bookWishes, fields, m.almost);
  }
  albums = albums.sort((a, b) => first(a) - first(b) || collator.compare(a.title, b.title)).slice(0, 50);
  const out = [], booksFirst = online || onBooksTab();
  // Komt er nog een lijst uit de winkel onder, dan blijven lange lijsten uit je kast eerst kort
  const card = (rows) => {
    const box = h('div', { class: 'card' }, ...rows);
    if (online && rows.length > 5) {
      const all = h('button', { class: 'lrow rest', onclick: () => box.replaceChildren(...rows) }, `Toon alle ${rows.length}`);
      box.replaceChildren(...rows.slice(0, 4), all);
    }
    return box;
  };
  const close = (fn) => () => { f.close(); fn(); };
  const found = (fn) => close(() => { addRecent(q); fn(); });
  if (guess && (albums.length || artists.length || wishes.length || books.length || authors.length || bookWishes.length)) out.push(h('p', { class: 'hint', style: 'margin:0' }, 'Bedoelde je een van deze?'));
  const shelf = books.length ? [h('span', { class: 'seclabel' }, 'Boeken'), card(books.sort((a, b) => first(a) - first(b) || collator.compare(a.title, b.title)).slice(0, 50).map((b) =>
    h('button', { class: 'row', onclick: found(() => openBook(b.id)) }, bookCover(b, { size: true }), h('span', { class: 'txt' }, h('b', { class: 'one' }, b.title), h('span', { class: 'one' }, [b.artist, b.year].filter(Boolean).join(' · '))))))] : [];
  const people = (label, list, latest, words, open) => (list.length ? [h('span', { class: 'seclabel' }, label), h('div', { class: 'hscroll hide-sb' }, ...list.map((a) => {
    const t = h('button', { class: 'atile', onclick: found(() => open(a)) });
    const l = latest(a);
    if (!imgInto(t, a.photoBlobId, a.photoUrl, sizeFor(120)) && l) imgInto(t, l.coverBlobId, l.coverUrl, sizeFor(120));
    t.append(h('span', { class: 'lbl glass' }, h('b', { class: 'one' }, a.name), h('span', null, plural(a.count, ...words))));
    return t;
  }))] : []);
  shelf.push(...people('Schrijvers', authors, latestBookOf, ['boek', 'boeken'], openAuthor));
  if (booksFirst) out.push(...shelf);
  if (albums.length) out.push(h('span', { class: 'seclabel' }, 'Albums'), card(albums.map((a) =>
    h('button', { class: 'row', onclick: found(() => openAlbum(a.id)) }, thumbEl(a), h('span', { class: 'txt' }, h('b', { class: 'one' }, a.title), h('span', { class: 'one' }, [a.artist, a.year].filter(Boolean).join(' · ')))))));
  out.push(...people('Artiesten', artists, (a) => latestAlbumOf(a.id), ['plaat', 'platen'], (a) => openArtist(a.id)));
  if (tracks.length) out.push(h('span', { class: 'seclabel' }, 'Nummers'), card(tracks.slice(0, 40).map(({ t, a }) =>
    h('button', { class: 'row', style: 'min-height:56px', onclick: found(() => openAlbum(a.id)) }, h('span', { class: 'txt' }, h('b', { class: 'one' }, t.title), h('span', { class: 'one' }, `op ${a.title}${t.side ? ' · Kant ' + t.side : ''}`))))));
  const wished = (list, cover, open) => list.map((w) => h('button', { class: 'row', onclick: found(() => open(w.id)) }, cover(w),
    h('span', { class: 'txt' }, h('b', { class: 'one' }, w.title), h('span', { class: 'one' }, `${w.artist} · nog niet in je collectie`))));
  if (wishes.length || bookWishes.length) out.push(h('span', { class: 'seclabel' }, 'Op je wishlist'), card([
    ...wished(bookWishes, (w) => bookCover(w, { size: true }), openBookWish), ...wished(wishes, (w) => thumbEl(w), openWish)]));
  if (!booksFirst) out.push(...shelf);
  const own = out.length > 0;
  if (online) { if (own) out.unshift(h('h2', { class: 'part' }, 'In je kast')); } else if (!out.length) {
    const book = onBooksTab();
    out.push(emptyState({ title: 'Niets gevonden', text: book ? 'Niet in je collectie. Zoek het online of scan het boek.' : 'Niet in je collectie. Zoek hem online of scan de plaat.', button: 'Zoek online', onclick: close(() => (book ? openBookAdd : openAdd)(q)) }),
      h('button', { class: 'link', style: 'align-self:center;min-height:44px', onclick: close(() => openCamera('barcode', book ? 'boek' : 'plaat')) }, 'Scan in plaats daarvan'));
  }
  res.replaceChildren(...out);
  return own;
}
