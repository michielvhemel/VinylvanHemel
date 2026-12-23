// Hoofdscherm: panorama Albums › Artiesten › Wishlist › Instellingen
import { h, icon, mark, recHalf, clamp, reduceMotion, emptyState, plural, toast } from './util.js';
import { state, onChange, albumsSorted, artistsWithCounts, latestAlbumOf, wishSorted, wishToAlbum, undoBuy, saveAlbum, albumById, inCollection, delBlob, sizeFor } from './store.js';
import { coverEl, thumbEl, imgInto } from './common.js';
import { pressable } from './press.js';
import { openAlbum, openWish } from './album.js';
import { openArtist } from './artist.js';
import { openAdd, askDouble } from './add.js';
import { openCamera } from './camera.js';
import { openSearch } from './search.js';
import { mountSettings } from './settings.js';
import { mountFab, vinylPlus } from './fab.js';
import { layoutTiles } from './tiles.js';
import { fetchTracksFor, storeImage, appleCover } from './api.js';
import { fetchArtistPhotos } from './artistphoto.js';

const NAMES = ['Albums', 'Artiesten', 'Wishlist', 'Instellingen'];
let els = {};
let cur = 0;
let drawSettings;
export const onWishlistTab = () => cur === 2;

export function mountPanorama(root) {
  const pano = h('div', { class: 'pano hide-sb' });
  const title = h('div', { class: 'big-title', 'aria-hidden': 'true' },
    h('span', { class: 'mark' }, mark(56, 34)), h('h1', null, 'Vinyl van Hemel'));
  const panels = NAMES.map((n, i) => h('section', { class: 'panel hide-sb', 'aria-label': n, id: 'p' + i },
    h('div', { class: 'ptr', 'aria-hidden': 'true' }, h('div', { class: 'clip' }, recHalf(52, 28))),
    h('div', { class: 'panel-inner' })));
  pano.append(h('div', { class: 'pano-inner' }, ...panels));

  const mkTabs = () => NAMES.map((n, i) => h('button', { class: 'tab', onclick: () => go(i) }, n, h('span', { class: 'ind' })));
  const trow = h('div', { class: 'trow' }, ...mkTabs());
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Panelen' }, trow);
  const bar = h('div', { class: 'topbar glass', 'aria-hidden': 'true' });
  const search = h('button', { class: 'searchbtn rbtn glass', 'aria-label': 'Zoeken', onclick: () => openSearch() }, icon('search'));
  const fab = mountFab();

  // Liggend: alles in één lage balk, zodat er hoogte overblijft voor de platen
  const ltabs = h('nav', { class: 'ltabs', 'aria-label': 'Panelen' }, ...mkTabs());
  const lbar = h('div', { class: 'lbar' },
    h('div', { class: 'name' }, mark(28, 17), h('span', null, 'Vinyl van Hemel')), ltabs,
    h('div', { class: 'acts' },
      h('button', { class: 'rbtn find', 'aria-label': 'Zoeken', onclick: () => openSearch() }, icon('search')),
      vinylPlus({ 'aria-label': 'Plaat toevoegen', onclick: () => openAdd() })));

  root.append(pano, bar, title, tabs, search, fab.el, lbar);
  els = { root, pano, title, panels, tabs, trow, bar, search, fab, ltabs, lbar };
  [els.mark, els.h1] = title.children;

  if (SDA) root.classList.add('sda');
  pano.addEventListener('scroll', schedule, { passive: true });
  panels.forEach((p, i) => {
    p.addEventListener('scroll', () => { tops[i] = p.scrollTop; markSoon(i); schedule(); pullIndicator(p); snapSoon(i); }, { passive: true });
    p.addEventListener('touchstart', () => { touching = true; clearTimeout(snapTimer); }, { passive: true });
    for (const t of ['touchend', 'touchcancel']) p.addEventListener(t, () => { touching = false; snapSoon(i); }, { passive: true });
    if (i < 2) p.addEventListener('touchend', () => { if (p.scrollTop < -72) pullRefresh(); });
  });
  addEventListener('resize', () => requestAnimationFrame(measure));

  // Laatste paneel: een plaat zoeken of scannen, en alle instellingen
  inner(3).classList.add('setpanel');
  drawSettings = mountSettings(inner(3), [
    h('button', { class: 'searchfield', onclick: () => openAdd() }, icon('search'), 'Zoek een plaat'),
    h('div', { class: 'tiles2' },
      h('button', { class: 'bigtile dark', onclick: () => openCamera('barcode') }, icon('barcode'), 'Scan barcode'),
      h('button', { class: 'bigtile', onclick: () => openCamera('hoes') }, icon('camera'), 'Foto van hoes'))]);
  renderAll();
  onChange((what) => {
    if (what === 'albums' || what === 'all' || what === 'artists') { renderAlbums(); renderArtists(); }
    if (what !== 'recent' && what !== 'artists') drawSettings();
    if (what === 'albums' || what === 'wishlist' || what === 'all') renderWish();
  });
  requestAnimationFrame(measure);
  document.fonts?.ready?.then(() => requestAnimationFrame(measure));
}

let PW = 352, IW = 0, OFFS = [0, 92, 204, 306];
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
  portrait = btns[0].offsetWidth > 0; // liggend zijn deze kopjes verborgen
  if (portrait) {
    const base = btns[0].offsetLeft;
    OFFS = btns.map((b) => (ROOMY.matches ? 0 : b.offsetLeft - base));
    if (SDA) OFFS.forEach((o, k) => els.root.style.setProperty(`--o${k}`, `${-o}px`));
  }
  if (artistCols && albumCols() !== artistCols) renderArtists();
  if (turned) els.panels.forEach((p, i) => restore(i));
  onPano(true);
}
// Bij kantelen past er een ander aantal platen op een rij. Onthoud welke plaat bovenaan stond, zodat
// je daarna op dezelfde plek in je collectie bent. Pas na zelf scrollen telt een nieuwe plaat.
const marks = [null, null, null, null];
let markTimer, restored = 0;
const tilesOf = (i) => [...els.panels[i].querySelectorAll('.tile,.atile')];
const topLine = (i) => els.panels[i].getBoundingClientRect().top + (portrait ? 57 : 60); // onderkant van de balk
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
  const f = clamp(x / PW, 0, 3);
  if (!SDA) {
    const i = Math.floor(f), t = f - i;
    const off = OFFS[i] + ((OFFS[Math.min(i + 1, 3)] - OFFS[i]) * t);
    slide = { off, first: Math.min(1, f) };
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
  drawHeader(x, f, force === true);
}
// De plusknop hoort bij Albums en Wishlist. Vanaf 40% van de weg naar een ander tabblad zakt hij in het
// tempo van je vinger uit beeld, en terug komt hij net zo weer omhoog. Zelfde stappen als vvhPlus in app.css.
let gone = -1;
function movePlus(f) {
  const q = clamp((Math.abs(f - 2 * Math.round(f / 2)) - 0.4) / 0.6, 0, 1);
  if (q === gone) return;
  gone = q;
  if (!SDA) els.fab.el.style.transform = `translate3d(0,calc(${q} * var(--drop)),0)`;
  els.lbar.style.setProperty('--plus', 1 - q); // liggend staat hij in de balk en vervaagt hij
  const out = q > 0.99;
  els.root.classList.toggle('elsewhere', out);
  if (out) els.fab.shut(); // pas dicht als hij uit beeld is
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

// ---------- Krimpende kop ----------
// De kop volgt de vinger: elke stand hoort bij een scrollpositie, dus er is geen omslagpunt.
// Tijdens het vegen tussen twee panelen loopt hij vloeiend van de ene stand naar de andere.
const SHRINK = 112;           // zoveel scrollen tot de kop klein is
const BAR = 120;             // zoveel schuift de onderkant van de balk mee omhoog
const BESIDE = 38;            // ruimte voor het plaatje links van de kopjes
const tops = [0, 0, 0, 0];
let portrait = true, drawn = '', slide = { off: 0, first: 0 };
const mix = (a, b, t) => a + (b - a) * t;
const glassAt = (top) => clamp((top - 100) / 36, 0, 1);

function drawHeader(x, f, force) {
  els.lbar.classList.toggle('on', tops[cur] > 40 && !els.panels[cur].classList.contains('cf-on'));
  if (!portrait) return;
  const i = Math.min(Math.floor(f), 2), t = f - i;
  let top = mix(clamp(tops[i], 0, BAR), clamp(tops[i + 1], 0, BAR), t);
  if (reduceMotion()) top = top > BAR / 2 ? BAR : 0;
  // Zolang er platen onder de kopjes door schuiven, blijft het glas dekkend
  const glass = Math.max(glassAt(tops[i]) * Math.min(1, 2 - 2 * t), glassAt(tops[i + 1]) * Math.min(1, 2 * t));
  const p = Math.min(1, top / SHRINK);

  // Met SDA loopt het opzij schuiven via CSS; --reach bepaalt hieronder alleen hoe ver
  if (!SDA) els.title.style.transform = `translate3d(${ROOMY.matches ? 0 : -0.55 * x * (1 - p)}px,0,0)`;

  // Het plaatje hoort bij Albums: ze schuiven bij het vegen samen naar links weg, tot voorbij de schermrand.
  // De ruimte ernaast verdwijnt mee, zodat elk volgend kopje gewoon links begint.
  const beside = BESIDE * Math.min(1, p / 0.6), fixed = ROOMY.matches;
  const size = mix(1, 0.5, p), away = fixed ? 0 : -((OFFS[1] + BESIDE) * p) / size;
  if (!SDA) {
    els.trow.style.transform = `translate3d(${beside * (fixed ? 1 : 1 - slide.first) - slide.off}px,0,0)`;
    els.mark.firstChild.style.transform = `translate3d(${away * slide.first}px,0,0)`;
  }

  const key = `${top.toFixed(2)}|${glass.toFixed(3)}`;
  if (key === drawn && !force) return;
  drawn = key;
  if (SDA) {
    els.title.style.setProperty('--reach', (1 - p).toFixed(4));
    els.title.style.setProperty('--away', `${away.toFixed(2)}px`);
    els.trow.style.setProperty('--beside', `${beside.toFixed(2)}px`);
    els.trow.style.setProperty('--stay', `${fixed ? beside.toFixed(2) : 0}px`);
  }
  // De naam en de zoekknop verdwijnen, het plaatje komt links naast de kopjes te staan
  els.mark.style.transform = `translate3d(0,${mix(12, -36, p)}px,0) scale(${size})`;
  els.h1.style.transform = `translate3d(${mix(68, 35, p)}px,${mix(0, -36.5, p)}px,0) scale(${mix(1, 0.3, p)})`;
  els.h1.style.opacity = clamp((0.55 - p) / 0.4, 0, 1);
  els.search.style.opacity = clamp((0.45 - p) / 0.35, 0, 1);
  els.search.style.visibility = p < 0.45 ? '' : 'hidden';
  els.tabs.style.transform = `translate3d(0,${-SHRINK * p}px,0)`;
  els.bar.style.transform = `translate3d(0,${-top}px,0)`;
  els.bar.style.opacity = glass;
  els.bar.classList.toggle('on', glass > 0);
}

// Nooit halverwege blijven hangen: na het loslaten schuift de kop rustig open of dicht
let touching = false, snapTimer;
function snapSoon(i) {
  clearTimeout(snapTimer);
  if (!touching && portrait) snapTimer = setTimeout(() => snap(i), 110);
}
function snap(i) {
  const p = els.panels[i], top = p.scrollTop;
  if (touching || !portrait || i !== cur || top <= 0 || top >= BAR) return;
  const fits = p.scrollHeight - p.clientHeight >= BAR;
  p.scrollTo({ top: fits && top > BAR / 2 ? BAR : 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
}
function pullIndicator(p) {
  const ptr = p.firstChild;
  const pull = -p.scrollTop;
  if (pull <= 0) { if (ptr._on) { ptr._on = false; ptr.style.opacity = 0; p.style.background = ''; } return; }
  ptr._on = true;
  const k = clamp(pull / 72, 0, 1);
  ptr.style.opacity = k;
  ptr.style.transform = `translateY(${-p.scrollTop * 0.4}px)`;
  ptr.querySelector('svg').style.transform = `translateY(${(1 - k) * 28}px)`;
  p.style.background = `linear-gradient(180deg, rgba(252,241,243,${k * 0.9}) 0%, rgba(254,244,236,${k * 0.6}) 30%, transparent 60%)`;
  if (pull < 2) p.style.background = '';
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

function renderAll() { renderAlbums(); renderArtists(); renderWish(); drawSettings(); }
const inner = (i) => els.panels[i].querySelector('.panel-inner');

export function renderAlbums() {
  const list = albumsSorted();
  const box = inner(0);
  if (!list.length) {
    box.replaceChildren(h('span', { class: 'subline' }, '0 platen'),
      emptyState({ title: 'Je collectie is nog leeg', text: 'Voeg je eerste plaat toe met de camera of zoek hem op. De zon komt vanzelf op.', button: 'Eerste plaat toevoegen', onclick: () => openAdd() }));
    return;
  }
  const grid = h('div', { class: 'grid3' });
  for (const a of list) {
    const t = h('button', { class: 'tile', 'aria-label': `${a.title} van ${a.artist}` },
      thumbEl(a), h('span', { class: 't one' }, a.title), h('span', { class: 'a one' }, a.artist));
    pressable(t, () => openAlbum(a.id));
    grid.append(t);
  }
  box.replaceChildren(h('span', { class: 'subline' }, plural(list.length, 'plaat', 'platen')), grid);
}

// Evenveel kolommen als het albumrooster: drie op een staande telefoon, meer op een breder scherm
function albumCols() {
  const g = inner(0).querySelector('.grid3');
  const n = g ? getComputedStyle(g).gridTemplateColumns.split(' ').filter((v) => v.endsWith('px')).length : 0;
  return Math.max(3, n);
}
let artistCols = 0;

export function renderArtists() {
  const list = artistsWithCounts();
  const box = inner(1);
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

export function renderWish() {
  const list = wishSorted();
  const box = inner(2);
  if (!list.length) {
    box.replaceChildren(
      h('div', { class: 'card', style: 'padding:24px 16px;text-align:center' },
        h('p', { class: 'hint', style: 'margin:0' }, 'Nog niets op je wishlist. Zoek een plaat en kies “Wishlist”.'),
        h('button', { class: 'btn soft sm', style: 'margin:12px auto 0', onclick: () => openAdd() }, 'Plaat zoeken')));
    return;
  }
  const card = h('div', { class: 'card wishes' });
  for (const w of list) card.append(wishRow(w));
  box.replaceChildren(card);
}

function wishRow(w) {
  const rise = recHalf(26, 14, '#ffffff');
  const bg = h('div', { class: 'bg', 'aria-hidden': 'true' }, h('span', { class: 'riseclip' }, rise), 'Gekocht');
  const row = h('button', { class: 'row', onclick: (e) => { if (moved) { e.preventDefault(); return; } openWish(w.id); }, 'aria-label': `${w.title} van ${w.artist}. Veeg naar rechts als je hem gekocht hebt.` },
    thumbEl(w), h('span', { class: 'txt' }, h('b', { class: 'one' }, w.title), h('span', { class: 'one' }, w.artist, ' · ', w.priority || 'ooit')));
  const wrap = h('div', { class: 'swipe' }, bg, row);
  let x0, y0, dx = 0, lock = null, moved = false;
  rise.style.transform = 'translateY(14px)';
  row.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; lock = null; moved = false; row.style.transition = 'none'; }, { passive: true });
  row.addEventListener('touchmove', (e) => {
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!lock && (Math.abs(mx) > 3 || Math.abs(my) > 3)) lock = Math.abs(mx) > Math.abs(my) && mx > 0 ? 'x' : 'y';
    if (lock !== 'x') return;
    if (e.cancelable) e.preventDefault();
    moved = true;
    dx = Math.max(0, mx);
    row.style.transform = `translateX(${dx}px)`;
    const k = clamp(dx / (row.offsetWidth * 0.45), 0, 1);
    rise.style.transform = `translateY(${(1 - k) * 14}px)`;
  }, { passive: false });
  const end = async () => {
    if (lock !== 'x') return;
    row.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1)';
    if (dx > row.offsetWidth * 0.45) {
      row.style.transform = `translateX(${row.offsetWidth}px)`;
      rise.style.transform = 'translateY(0)';
      setTimeout(() => buy(w), 320);
    } else {
      row.style.transform = '';
      rise.style.transform = 'translateY(14px)';
    }
    setTimeout(() => { moved = false; }, 50);
  };
  row.addEventListener('touchend', end);
  row.addEventListener('touchcancel', end);
  return wrap;
}

export async function buy(w) {
  const have = inCollection(w.title, w.artist);
  if (have && !await askDouble(have)) { renderWish(); return; } // de weggeveegde rij komt terug
  const album = await wishToAlbum(w);
  toast(`Gekocht: ${album.title}`, [
    { label: 'Bekijk', fn: () => openAlbum(album.id) },
    { label: 'Herstel', fn: () => undoBuy(w, album.id).catch(console.error) }]);
  if (!album.tracks?.length) {
    const found = await fetchTracksFor(album);
    const fresh = albumById(album.id);
    if (found && fresh && !fresh.tracks?.length) { Object.assign(fresh, found); await saveAlbum(fresh, { quiet: true }); }
  }
}
