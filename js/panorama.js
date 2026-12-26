// Hoofdscherm: panorama Boeken › Albums › Artiesten › Wishlist › Instellingen
import { h, svg, icon, mark, recHalf, clamp, reduceMotion, sleep, emptyState, plural, toast } from './util.js';
import { state, onChange, setSettings, albumsSorted, artistsWithCounts, latestAlbumOf, wishSorted, wishById, wishToAlbum, undoBuy, booksSorted, haveBook, bookWishesSorted, bookWishById, wishToBook, undoBuyBook, saveAlbum, albumById, inCollection, delBlob, sizeFor } from './store.js';
import { coverEl, thumbEl, imgInto } from './common.js';
import { pressable, holdable } from './press.js';
import { openAlbum, askDropAlbum, dropWish } from './album.js';
import { showBought } from './bought.js';
import { actionSheet } from './sheet.js';
import { openArtist } from './artist.js';
import { openAdd, askDouble } from './add.js';
import { openCamera } from './camera.js';
import { openSearch } from './search.js';
import { mountSettings } from './settings.js';
import { mountFab, vinylPlus } from './fab.js';
import { mountBookFab, bookPlus } from './bookfab.js';
import { bookCover, openBook, askDropBook, dropBookWish } from './books.js';
import { openBookAdd, askDoubleBook } from './bookadd.js';
import { mountGuide } from './guide.js';
import { layoutTiles } from './tiles.js';
import { fetchTracksFor, storeImage, appleCover } from './api.js';
import { fetchArtistPhotos } from './artistphoto.js';

const NAMES = ['Boeken', 'Albums', 'Artiesten', 'Wishlist', 'Instellingen'];
const BOOKS = 0, ALBUMS = 1, ARTISTS = 2, WISH = 3, SETTINGS = 4, LAST = 4;
let els = {};
let cur = 0;
let drawSettings;
export const onWishlistTab = () => cur === WISH;
export const onBooksTab = () => cur === BOOKS;

export function mountPanorama(root) {
  const pano = h('div', { class: 'pano hide-sb' });
  const title = h('h1', { class: 'big-title', 'aria-hidden': 'true' }, 'ShelfCare');
  const panels = NAMES.map((n, i) => h('section', { class: 'panel hide-sb', 'aria-label': n, id: 'p' + i },
    h('div', { class: 'ptr', 'aria-hidden': 'true' }, h('div', { class: 'clip' }, recHalf(52, 28))),
    h('div', { class: 'panel-inner' })));
  pano.append(h('div', { class: 'pano-inner' }, ...panels));

  const mkTabs = () => NAMES.map((n, i) => h('button', { class: 'tab', onclick: () => go(i) }, n, h('span', { class: 'ind' })));
  const trow = h('div', { class: 'trow' }, ...mkTabs());
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Panelen' }, trow);
  const bar = h('div', { class: 'topbar', 'aria-hidden': 'true' }, h('i'));
  const tint = h('div', { class: 'skytint', 'aria-hidden': 'true' });
  const fab = mountFab({ onToggle: (on) => guide.step(on), onPick: endGuide });
  const bfab = mountBookFab({ onToggle: bookGuideStep, onPick: endBookGuide });
  const plus = vinylPlus({ 'aria-label': 'Plaat toevoegen', onclick: () => openAdd() });
  const bplus = bookPlus({ 'aria-label': 'Boek toevoegen', onclick: () => openBookAdd() });

  // Liggend: alles in één lage balk, zodat er hoogte overblijft voor de platen
  const ltabs = h('nav', { class: 'ltabs', 'aria-label': 'Panelen' }, ...mkTabs());
  const lbar = h('div', { class: 'lbar' },
    h('div', { class: 'name' }, mark(28, 17), h('span', null, 'ShelfCare')), ltabs,
    h('div', { class: 'acts' },
      h('button', { class: 'rbtn find', 'aria-label': 'Zoeken', onclick: () => openSearch() }, icon('search')),
      h('div', { class: 'pluses' }, plus, bplus)));

  root.append(pano, bar, tint, title, tabs, fab.el, bfab.el, lbar);
  els = { root, pano, title, panels, tabs, trow, bar, ltabs, lbar, pluses: [[fab, plus], [bfab, bplus]], fab, bfab };

  if (SDA) root.classList.add('sda');
  pano.addEventListener('scroll', schedule, { passive: true });
  panels.forEach((p, i) => {
    p.addEventListener('scroll', () => { tops[i] = p.scrollTop; markSoon(i); schedule(); pullIndicator(p); }, { passive: true });
    if (i === ALBUMS || i === ARTISTS) p.addEventListener('touchend', () => { if (p.scrollTop < -72) pullRefresh(); });
  });
  addEventListener('resize', () => requestAnimationFrame(measure));

  // Laatste paneel: zoeken in je eigen platen, een nieuwe plaat zoeken of scannen, en alle instellingen
  inner(SETTINGS).classList.add('setpanel');
  drawSettings = mountSettings(inner(SETTINGS), [
    h('span', { class: 'seclabel' }, 'Je collectie'),
    h('button', { class: 'searchfield', onclick: () => openSearch() }, icon('search'), 'Zoek in je platen en boeken'),
    h('span', { class: 'seclabel' }, 'Nieuwe plaat'),
    h('button', { class: 'searchfield', onclick: () => openAdd() }, icon('search'), 'Zoek een nieuwe plaat'),
    h('div', { class: 'tiles2' },
      h('button', { class: 'bigtile dark', onclick: () => openCamera('barcode') }, icon('barcode'), 'Scan barcode'),
      h('button', { class: 'bigtile', onclick: () => openCamera('hoes') }, icon('camera'), 'Foto van hoes')),
    h('span', { class: 'seclabel' }, 'Nieuw boek'),
    h('button', { class: 'searchfield', onclick: () => openBookAdd() }, icon('search'), 'Zoek een nieuw boek'),
    h('div', { class: 'tiles2' },
      h('button', { class: 'bigtile dark', onclick: () => openCamera('barcode', 'boek') }, icon('barcode'), 'Scan barcode'),
      h('button', { class: 'bigtile', onclick: () => openCamera('hoes', 'boek') }, icon('camera'), 'Foto van omslag'))]);
  renderAll();
  onChange((what) => {
    if (what === 'albums' || what === 'all' || what === 'artists') { renderAlbums(); renderArtists(); }
    if (what !== 'recent' && what !== 'artists') drawSettings();
    if (['albums', 'wishlist', 'bookWishes', 'all'].includes(what)) renderWish();
    if (what === 'books' || what === 'all') renderBooks();
  });
  requestAnimationFrame(measure);
  document.fonts?.ready?.then(() => requestAnimationFrame(measure));
}

let PW = 352, IW = 0, RUN = 0, OFFS = [0, 92, 204, 306, 400];
// Scroll-gestuurde animatie (Safari 26+): titel en kopjes schuiven bij het vegen op de GPU, zonder JavaScript per frame.
const SDA = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timeline: --a') && CSS.supports('timeline-scope: --a');
// Ruim scherm (zelfde grens als in app.css): titel en kopjes passen helemaal en schuiven niet mee
const ROOMY = matchMedia('(min-width: 600px) and (min-height: 601px)');
const pw = () => PW;
function measure() {
  const old = PW, turned = innerWidth !== IW;
  PW = els.panels[0].offsetWidth || 352;
  IW = innerWidth;
  // Na kantelen op hetzelfde paneel blijven
  if (PW !== old) els.pano.scrollTo({ left: cur * PW, behavior: 'instant' });
  const btns = [...els.trow.children];
  if (btns[0].offsetWidth > 0) { // liggend zijn deze kopjes verborgen
    const base = btns[0].offsetLeft;
    OFFS = btns.map((b) => (ROOMY.matches ? 0 : b.offsetLeft - base));
    // De naam schuift precies zo ver mee dat zijn einde bij het laatste paneel rechts in beeld staat
    RUN = Math.max(0, els.title.offsetWidth + 40 - PW);
    if (SDA) els.root.style.setProperty('--run', `${RUN}px`);
    if (SDA) OFFS.forEach((o, k) => els.root.style.setProperty(`--o${k}`, `${-o}px`));
  }
  if (artistCols && albumCols() !== artistCols) renderArtists();
  if (turned) els.panels.forEach((p, i) => restore(i));
  onPano(true);
}
// Bij kantelen past er een ander aantal platen op een rij. Onthoud welke plaat bovenaan stond, zodat
// je daarna op dezelfde plek in je collectie bent. Pas na zelf scrollen telt een nieuwe plaat.
const marks = NAMES.map(() => null);
let markTimer, restored = 0;
const tilesOf = (i) => [...els.panels[i].querySelectorAll('.tile,.atile')];
const topLine = (i) => els.panels[i].getBoundingClientRect().top + els.bar.offsetHeight; // onderkant van de kop
function markSoon(i) {
  if (performance.now() - restored < 400) return;
  clearTimeout(markTimer);
  markTimer = setTimeout(() => {
    if (innerWidth !== IW) return;
    const y = topLine(i) + 24;
    const n = els.panels[i].scrollTop > 0 ? tilesOf(i).findIndex((t) => t.getBoundingClientRect().bottom > y) : -1;
    marks[i] = n < 0 ? null : n;
  }, 100);
}
function restore(i) {
  clearTimeout(markTimer);
  const all = tilesOf(i), t = marks[i] == null ? null : all[marks[i]];
  if (!t) return;
  restored = performance.now();
  const p = els.panels[i];
  const y = t.getBoundingClientRect().top;
  const firstRow = y - all[0].getBoundingClientRect().top < 1; // dan gewoon helemaal bovenaan
  p.scrollTo({ top: firstRow ? 0 : p.scrollTop + y - topLine(i) - 8, behavior: 'instant' });
  tops[i] = p.scrollTop;
}
export function go(i) {
  els.pano.scrollTo({ left: i * pw(), behavior: reduceMotion() ? 'auto' : 'smooth' });
}
let ticking = false;
function schedule() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => { ticking = false; onPano(); });
}
function onPano(force) {
  if (force !== true && innerWidth !== IW) { measure(); return; }
  const x = els.pano.scrollLeft;
  const f = clamp(x / PW, 0, LAST);
  if (!SDA) {
    const i = Math.floor(f), t = f - i;
    const off = OFFS[i] + ((OFFS[Math.min(i + 1, LAST)] - OFFS[i]) * t);
    els.title.style.transform = `translate3d(${-RUN * f / LAST}px,0,0)`;
    els.trow.style.transform = `translate3d(${-off}px,0,0)`;
    els.bar.firstChild.style.transform = `translate3d(${-f * PW}px,0,0)`;
  }
  const idx = Math.round(f);
  if (idx !== cur || force === true) {
    cur = idx;
    [els.trow, els.ltabs].forEach((row) => [...row.children].forEach((b, k) => {
      if (k === idx) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }));
  }
  movePlus(f);
  rewind(x);
  // Glas alleen als er iets onder de kop schuift; aan- of uitgaan zie je niet, want de kleur is gelijk
  els.bar.classList.toggle('on', tops.some((t, i) => t && Math.abs(f - i) < 1 && !els.panels[i].classList.contains('cf-on')));
  els.lbar.classList.toggle('on', tops[cur] > 40 && !els.panels[cur].classList.contains('cf-on'));
}
// De plaat hoort bij Albums, het boek bij Boeken; Wishlist heeft eigen plusjes. Vanaf 40% van de weg naar een ander tabblad zakt de
// knop in het tempo van je vinger uit beeld, en terug komt hij net zo weer omhoog. Tussen Boeken en Albums
// wisselen ze elkaar halverwege af. Zelfde stappen als vvhPlus en vvhBook in app.css.
let gone = '';
function movePlus(f) {
  const away = (n) => clamp((Math.abs(f - n) - 0.4) / 0.6, 0, 1);
  const swap = f > BOOKS && f < ALBUMS;
  const q = [swap ? clamp((0.9 - f) / 0.4, 0, 1) : f <= BOOKS ? 1 : away(ALBUMS), swap ? clamp((f - 0.1) / 0.4, 0, 1) : f >= ALBUMS ? 1 : 0];
  if (gone === q.join()) return;
  gone = q.join();
  els.pluses.forEach(([fab, plus], i) => {
    const out = q[i] > 0.99;
    if (!SDA) fab.el.style.transform = `translate3d(0,calc(${q[i]} * var(--drop)),0)`;
    plus.style.opacity = 1 - q[i]; // liggend staat hij in de balk en vervaagt hij
    fab.el.classList.toggle('weg', out);
    plus.classList.toggle('weg', out);
    if (out) fab.shut(true); // pas dicht als hij uit beeld is
  });
}
// Elk tabblad begint weer bovenaan. Dat gebeurt pas als het helemaal uit beeld is, dus je ziet het
// nooit verspringen; een veeg die je halverwege terugneemt, laat alles staan.
function rewind(x) {
  els.panels.forEach((p, i) => {
    if (!tops[i] || ((i + 1) * PW > x + 1 && i * PW < x + IW - 1)) return;
    p.scrollTo({ top: 0, behavior: 'instant' });
    tops[i] = 0;
  });
}

const tops = NAMES.map(() => 0);
function pullIndicator(p) {
  const ptr = p.firstChild;
  const pull = -p.scrollTop;
  if (pull <= 0) { if (ptr._on) { ptr._on = false; ptr.style.opacity = 0; } return; }
  ptr._on = true;
  const k = clamp(pull / 72, 0, 1);
  ptr.style.opacity = k;
  ptr.querySelector('svg').style.transform = `translateY(${(1 - k) * 28}px)`;
}
let refreshing = false;
async function pullRefresh() {
  if (refreshing) return;
  refreshing = true;
  toast('Covers en foto’s bijwerken…');
  let n = 0;
  try {
    for (const a of [...state.albums]) {
      if (a.coverBlobId) continue;
      const url = a.coverUrl || await appleCover(a.artist, a.title);
      if (!url) continue;
      const s = await storeImage(url);
      if (!albumById(a.id) || a.coverBlobId) { if (s.blobId) await delBlob(s.blobId); continue; } // intussen verwijderd of zelf een hoes gekozen
      if (s.blobId) { a.coverBlobId = s.blobId; delete a.coverUrl; a.coverSource = a.coverSource || 'apple'; n++; await saveAlbum(a, { silent: true }); }
      else if (!a.coverUrl) { a.coverUrl = s.url; await saveAlbum(a, { silent: true }); n++; }
    }
    n += await fetchArtistPhotos({ force: true });
  } finally { refreshing = false; }
  renderAlbums(); renderArtists();
  toast(n ? `Bijgewerkt: ${n}` : 'Alles is al bij');
}

function renderAll() { renderBooks(); renderAlbums(); renderArtists(); renderWish(); drawSettings(); }
const inner = (i) => els.panels[i].querySelector('.panel-inner');

// Eén keer uitleg over de plusknop; na de eerste keuze komt hij niet meer terug
const guide = mountGuide(() => { endGuide(); els.fab.shut(); });
const guideSeen = () => state.settings.guideSeen >= 2; // 2: de uitleg van 1.0.58, die iedereen nog één keer ziet
function endGuide() {
  if (guideSeen()) return;
  setSettings({ guideSeen: 2 }).catch(console.error);
  if (!albumsSorted().length) renderAlbums();
}

// Boeken heeft zijn eigen uitleg, los van die bij Albums. Staan er al boeken, dan ligt hij eroverheen en is hij
// ook klaar zodra je de knop weer sluit; anders zou hij je boeken blijven bedekken.
const bookGuide = mountGuide(() => { endBookGuide(); els.bfab.shut(); }, 'boek');
const bookGuideSeen = () => state.settings.bookGuideSeen >= 1;
function endBookGuide() {
  if (bookGuideSeen()) return;
  setSettings({ bookGuideSeen: 1 }).catch(console.error);
  if (!booksSorted().length) renderBooks(); else bookGuide.el.classList.add('done');
}
function bookGuideStep(open) {
  if (!open && bookGuide.el.classList.contains('over')) endBookGuide();
  if (!bookGuideSeen()) bookGuide.step(open);
}
function showBookGuide(filled) {
  if (bookGuideSeen()) { if (!bookGuide.el.classList.contains('done')) bookGuide.el.remove(); return; }
  bookGuide.over(filled);
  (filled ? els.pano.firstChild : inner(BOOKS)).append(bookGuide.el);
}

export function renderAlbums() {
  const list = albumsSorted();
  const box = inner(ALBUMS);
  if (!list.length) {
    box.replaceChildren(h('span', { class: 'subline' }, '0 platen'),
      emptyState({ title: 'Je collectie is nog leeg', text: 'Voeg je eerste plaat toe met de camera of zoek hem op.', button: 'Eerste plaat toevoegen', onclick: () => openAdd() }));
    // Liggend staat de plus in de balk en blijft het gewone lege scherm staan (app.css)
    if (!guideSeen()) box.append(guide.el);
    return;
  }
  const grid = h('div', { class: 'grid3' });
  for (const a of list) {
    const t = h('button', { class: 'tile', 'aria-label': `${a.title} van ${a.artist}` },
      thumbEl(a), h('span', { class: 't one' }, a.title), h('span', { class: 'a one' }, a.artist));
    pressable(t, () => openAlbum(a.id));
    holdable(t, () => askDropAlbum(a));
    grid.append(t);
  }
  box.replaceChildren(h('span', { class: 'subline' }, plural(list.length, 'plaat', 'platen')), grid);
}

// Evenveel kolommen als het albumrooster: drie op een staande telefoon, meer op een breder scherm
function albumCols() {
  const g = inner(ALBUMS).querySelector('.grid3');
  const n = g ? getComputedStyle(g).gridTemplateColumns.split(' ').filter((v) => v.endsWith('px')).length : 0;
  return Math.max(3, n);
}
let artistCols = 0;

export function renderBooks() {
  const list = booksSorted(), box = inner(BOOKS);
  if (!list.length) {
    box.replaceChildren(h('span', { class: 'subline' }, '0 boeken'),
      emptyState({ title: 'Nog geen boeken', text: 'Zoek je eerste boek op, of scan de barcode achterop.', button: 'Eerste boek toevoegen', onclick: () => openBookAdd() }));
    showBookGuide(false);
    return;
  }
  const grid = h('div', { class: 'grid3 books3' });
  for (const b of list) {
    const t = h('button', { class: 'tile', 'aria-label': `${b.title} van ${b.artist}` },
      bookCover(b, { size: true }), h('span', { class: 't one' }, b.title), h('span', { class: 'a one' }, b.artist));
    pressable(t, () => openBook(b.id));
    holdable(t, () => askDropBook(b));
    grid.append(t);
  }
  box.replaceChildren(h('span', { class: 'subline' }, plural(list.length, 'boek', 'boeken')), grid);
  showBookGuide(true);
}

export function renderArtists() {
  const list = artistsWithCounts();
  const box = inner(ARTISTS);
  if (!list.length) {
    box.replaceChildren(h('span', { class: 'subline' }, '0 artiesten'), h('p', { class: 'hint' }, 'Zodra je platen toevoegt, verschijnen hier je artiesten. Hoe meer platen, hoe groter de tegel.'));
    return;
  }
  artistCols = albumCols();
  const col = box.clientWidth / artistCols;
  const grid = h('div', { class: 'agrid', style: `--cols:${artistCols}` });
  for (const { i, size, x, y } of layoutTiles(list.map((a) => a.count), artistCols).tiles) {
    const a = list[i];
    const t = h('button', { class: `atile s${size}`, style: `grid-area:${y + 1}/${x + 1}/span ${size}/span ${size}`, 'aria-label': `${a.name}, ${plural(a.count, 'plaat', 'platen')}` });
    if (!imgInto(t, a.photoBlobId, a.photoUrl, sizeFor(col * size))) {
      const l = latestAlbumOf(a.id);
      if (!(l && imgInto(t, l.coverBlobId, l.coverUrl, sizeFor(col * size)))) t.append(h('span', { style: 'position:absolute;left:25%;top:10%;width:50%;height:50%', html: '' }, icon('person')));
    }
    t.append(h('span', { class: 'lbl glass' }, h('b', { class: 'one' }, a.name), h('span', { class: 'one' }, plural(a.count, 'plaat', 'platen'))));
    pressable(t, () => openArtist(a.id));
    grid.append(t);
  }
  box.replaceChildren(h('span', { class: 'subline' }, plural(list.length, 'artiest', 'artiesten')), h('div', { class: 'awrap' }, grid));
}

// Twee lijsten onder elkaar: eerst de boeken, dan de platen. Elk kopje heeft zijn eigen plus: het boekje en
// het plaatje van de tabbladen Boeken en Albums.
export function renderWish() {
  const books = bookWishesSorted(), albums = wishSorted();
  const head = (text, plus) => h('div', { class: 'wishhead' }, h('h2', null, text), plus);
  const empty = (text, label, onclick) => h('div', { class: 'card', style: 'padding:24px 16px;text-align:center' },
    h('p', { class: 'hint', style: 'margin:0' }, text), h('button', { class: 'btn soft sm', style: 'margin:12px auto 0', onclick }, label));
  const card = (list, kind) => h('div', { class: 'card wishes' }, ...list.map((w) => wishRow(w, kind)));
  inner(WISH).replaceChildren(
    head('Boeken wishlist', bookPlus({ 'aria-label': 'Boek op je wishlist zetten', onclick: () => openBookAdd() })),
    books.length ? card(books, BOOK_WISH) : empty('Nog geen boeken op je wishlist.', 'Boek zoeken', () => openBookAdd()),
    head('Albums wishlist', vinylPlus({ 'aria-label': 'Plaat op je wishlist zetten', onclick: () => openAdd() })),
    albums.length ? card(albums, ALBUM_WISH) : empty('Nog geen albums op je wishlist.', 'Plaat zoeken', () => openAdd()));
}
const ALBUM_WISH = { cover: (w) => thumbEl(w), buy: (w) => buy(w), drop: (w) => dropWish(w), it: 'hem' };
const BOOK_WISH = { cover: (w) => bookCover(w, { size: true }), buy: (w) => buyBook(w), drop: (w) => dropBookWish(w), it: 'het' };

// Een open rondje; pas bij gekocht loopt het vol en verschijnt het vinkje
const RING = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle class="ring" cx="12" cy="12" r="11.1" stroke-width="1.8"/><path class="sign" d="M7.6 12.5l3 3L16.4 9.2" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Het rondje is de knop voor gekocht; de rest van de rij doet hetzelfde. Ingedrukt houden: van de wishlist halen.
function wishRow(w, K) {
  const row = h('button', { class: 'row wish', 'aria-label': `${w.title} van ${w.artist}. Tik als je ${K.it} gekocht hebt. Houd ingedrukt om ${K.it} te verwijderen.`, onclick: async () => {
    if (buying) return;
    row.classList.add('got');
    await sleep(reduceMotion() ? 0 : 260); // even zien dat hij is afgevinkt
    await K.buy(w);
  } },
    h('span', { class: 'buybtn' }, svg(RING)), K.cover(w),
    h('span', { class: 'txt' }, h('b', { class: 'one' }, w.title), h('span', { class: 'one' }, w.artist)));
  holdable(row, () => { if (!buying) actionSheet({ title: w.title, message: w.artist, actions: [{ label: 'Verwijder van wishlist', danger: true, fn: () => K.drop(w).catch(console.error) }] }); });
  return row;
}

let buying = false;
/** Zet iets van de wishlist in de collectie. Geeft niets terug als het niet doorging. */
async function moveToShelf(have, ask, move) {
  buying = true;
  try {
    if (have && !await ask(have)) { renderWish(); return null; } // het vinkje gaat weer weg
    return await move();
  } catch (e) {
    console.error(e); renderWish();
    if (!e.told) toast('Dat lukte niet. Probeer het opnieuw.');
    return null;
  } finally { buying = false; }
}
export async function buyBook(w) {
  if (buying || !bookWishById(w.id)) return;
  const book = await moveToShelf(haveBook(w.title, w.artist), askDoubleBook, () => wishToBook(w));
  if (!book) return;
  showBought(book, { book: true, onView: () => openBook(book.id), onUndo: () => undoBuyBook(w, book.id).catch(console.error) });
}
export async function buy(w) {
  if (buying || !wishById(w.id)) return;
  const album = await moveToShelf(inCollection(w.title, w.artist), askDouble, () => wishToAlbum(w));
  if (!album) return;
  showBought(album, {
    onView: () => openAlbum(album.id),
    onUndo: () => undoBuy(w, album.id).catch(console.error),
  });
  if (!album.tracks?.length) {
    const found = await fetchTracksFor(album);
    const fresh = albumById(album.id);
    if (found && fresh && !fresh.tracks?.length) { Object.assign(fresh, found); await saveAlbum(fresh, { quiet: true }); }
  }
}
