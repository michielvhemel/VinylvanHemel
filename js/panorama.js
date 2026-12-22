// Hoofdscherm: panorama Albums › Artiesten › Wishlist › Toevoegen
import { h, icon, mark, recHalf, clamp, reduceMotion, emptyState, plural, toast } from './util.js';
import { state, onChange, albumsSorted, artistsWithCounts, latestAlbumOf, wishSorted, wishToAlbum, saveAlbum, albumById } from './store.js';
import { coverEl, thumbEl, imgInto } from './common.js';
import { openAlbum, openWish } from './album.js';
import { openArtist } from './artist.js';
import { openAdd } from './add.js';
import { openCamera } from './camera.js';
import { openSearch } from './search.js';
import { openSettings } from './settings.js';
import { fetchTracksFor, fetchArtistPhotos, storeImage, appleCover } from './api.js';

const NAMES = ['Albums', 'Artiesten', 'Wishlist', 'Toevoegen'];
let els = {};
let cur = 0;
let collapsed = false;

export function mountPanorama(root) {
  const pano = h('div', { class: 'pano hide-sb' });
  const title = h('div', { class: 'big-title', 'aria-hidden': 'true' }, h('span', { class: 'mark' }, mark(56, 34)), h('h1', null, 'Vinyl van Hemel'));
  const panels = NAMES.map((n, i) => h('section', { class: 'panel hide-sb', 'aria-label': n, id: 'p' + i },
    h('div', { class: 'ptr', 'aria-hidden': 'true' }, h('div', { class: 'clip' }, recHalf(52, 28))),
    h('div', { class: 'panel-inner' })));
  pano.append(h('div', { class: 'pano-inner' }, title, ...panels));

  const mkTabs = () => NAMES.map((n, i) => h('button', { class: 'tab', onclick: () => go(i) }, n, h('span', { class: 'ind' })));
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Panelen' }, ...mkTabs());
  const crow = h('div', { class: 'trow' }, ...mkTabs());
  const coll = h('div', { class: 'collapsed glass', 'aria-hidden': 'true' },
    h('div', { class: 'name' }, mark(28, 17), 'Vinyl van Hemel'), h('div', { class: 'ctabs' }, crow));
  const search = h('button', { class: 'searchbtn rbtn glass', 'aria-label': 'Zoeken', onclick: () => openSearch() }, icon('search'));
  const fab = h('div', { class: 'fab glass' },
    h('button', { class: 'plus', 'aria-label': 'Plaat toevoegen', onclick: () => openAdd() }, icon('plus')),
    h('button', { class: 'more', 'aria-label': 'Meer: backup en instellingen', onclick: () => openSettings() }, icon('more')));

  // Liggend: alles in één lage balk, zodat er hoogte overblijft voor de platen
  const ltabs = h('nav', { class: 'ltabs', 'aria-label': 'Panelen' }, ...mkTabs());
  const lbar = h('div', { class: 'lbar' },
    h('div', { class: 'name' }, mark(28, 17), h('span', null, 'Vinyl van Hemel')), ltabs,
    h('div', { class: 'acts' },
      h('button', { class: 'rbtn', 'aria-label': 'Zoeken', onclick: () => openSearch() }, icon('search')),
      h('button', { class: 'rbtn', 'aria-label': 'Meer: backup en instellingen', onclick: () => openSettings() }, icon('more')),
      h('button', { class: 'rbtn add', 'aria-label': 'Plaat toevoegen', onclick: () => openAdd() }, icon('plus'))));

  root.append(pano, tabs, coll, search, fab, lbar);
  els = { root, pano, title, panels, tabs, crow, coll, ltabs, lbar };

  if (SDA) root.classList.add('sda');
  pano.addEventListener('scroll', onPanoEvent, { passive: true });
  panels.forEach((p, i) => {
    p.addEventListener('scroll', () => { if (i === cur) updateCollapsed(); pullIndicator(p); }, { passive: true });
    if (i < 2) p.addEventListener('touchend', () => { if (p.scrollTop < -72) pullRefresh(); });
  });
  addEventListener('resize', () => requestAnimationFrame(measure));

  renderAll();
  onChange((what) => {
    if (what === 'albums' || what === 'all' || what === 'artists') { renderAlbums(); renderArtists(); }
    if (what === 'wishlist' || what === 'all') renderWish();
    if (what === 'recent' || what === 'all') renderAdd();
    if (what === 'albums' || what === 'wishlist' || what === 'all') renderWish();
  });
  requestAnimationFrame(measure);
  document.fonts?.ready?.then(() => requestAnimationFrame(measure));
}

let PW = 352, IW = 0, OFFS = [0, 92, 204, 306];
// Scroll-gestuurde animatie (Safari 26+): titel en kopjes bewegen op de GPU, zonder JavaScript per frame.
const SDA = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timeline: --a') && CSS.supports('timeline-scope: --a');
const pw = () => PW;
function measure() {
  const old = PW;
  PW = els.panels[0].offsetWidth || 352;
  IW = innerWidth;
  // Na kantelen op hetzelfde paneel blijven
  if (PW !== old) els.pano.scrollTo({ left: cur * PW, behavior: 'instant' });
  const btns = [...els.tabs.children];
  if (btns[0].offsetWidth) { // liggend zijn deze kopjes verborgen
    const base = btns[0].offsetLeft;
    OFFS = btns.map((b) => b.offsetLeft - base);
    if (SDA) OFFS.forEach((o, k) => els.root.style.setProperty(`--o${k}`, `${-o}px`));
  }
  onPano(true);
}
// Het paneel waarop het vegen tot rust kwam (Cover Flow hoort alleen bij Albums)
let settled = 0, settleTimer;
const settleFns = new Set();
export const currentPanel = () => settled;
export const onPanel = (fn) => settleFns.add(fn);
function settle(i) {
  if (i === settled) return;
  settled = i;
  settleFns.forEach((fn) => fn(i));
}
export function go(i) {
  if (i) settle(i); // Cover Flow meteen weg, zodat je het paneel ziet schuiven
  els.pano.scrollTo({ left: i * pw(), behavior: reduceMotion() ? 'auto' : 'smooth' });
}
let ticking = false;
function onPanoEvent() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => settle(cur), 140);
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
    const tr = `translate3d(${-off}px,0,0)`;
    els.tabs.style.transform = tr;
    els.crow.style.transform = tr;
    els.title.style.transform = `translate3d(${x * 0.45}px,0,0)`;
  }
  const idx = Math.round(f);
  if (idx !== cur || force === true) {
    cur = idx;
    [els.tabs, els.crow, els.ltabs].forEach((row) => [...row.children].forEach((b, k) => {
      if (k === idx) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }));
    updateCollapsed();
  }
}
function updateCollapsed() {
  const c = els.panels[cur].scrollTop > 40;
  if (c === collapsed) return;
  collapsed = c;
  els.coll.classList.toggle('on', c);
  els.lbar.classList.toggle('on', c);
  els.coll.setAttribute('aria-hidden', String(!c));
  els.title.style.opacity = c ? 0 : 1;
  els.tabs.style.opacity = c ? 0 : 1;
  els.tabs.style.pointerEvents = c ? 'none' : '';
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
    for (const a of state.albums) {
      if (a.coverBlobId) continue;
      const url = a.coverUrl || await appleCover(a.artist, a.title);
      if (!url) continue;
      const s = await storeImage(url);
      if (s.blobId) { a.coverBlobId = s.blobId; delete a.coverUrl; a.coverSource = a.coverSource || 'apple'; n++; await saveAlbum(a, { silent: true }); }
      else if (!a.coverUrl) { a.coverUrl = s.url; await saveAlbum(a, { silent: true }); n++; }
    }
    n += await fetchArtistPhotos({ force: true });
  } finally { refreshing = false; }
  renderAlbums(); renderArtists();
  toast(n ? `Bijgewerkt: ${n}` : 'Alles is al bij');
}

function renderAll() { renderAlbums(); renderArtists(); renderWish(); renderAdd(); }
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
    grid.append(h('button', { class: 'tile', onclick: () => openAlbum(a.id), 'aria-label': `${a.title} van ${a.artist}` },
      thumbEl(a), h('span', { class: 't one' }, a.title), h('span', { class: 'a one' }, a.artist)));
  }
  box.replaceChildren(h('span', { class: 'subline' }, plural(list.length, 'plaat', 'platen')), grid);
}

export function renderArtists() {
  const list = artistsWithCounts();
  const box = inner(1);
  if (!list.length) {
    box.replaceChildren(h('span', { class: 'subline' }, '0 artiesten'), h('p', { class: 'hint' }, 'Zodra je platen toevoegt, verschijnen hier je artiesten. Hoe meer platen, hoe groter de tegel.'));
    return;
  }
  const grid = h('div', { class: 'agrid' });
  for (const a of list) {
    const size = a.count >= 6 ? 's3' : a.count >= 3 ? 's2' : 's1';
    const t = h('button', { class: 'atile ' + size, onclick: () => openArtist(a.id), 'aria-label': `${a.name}, ${plural(a.count, 'plaat', 'platen')}` });
    if (!imgInto(t, a.photoBlobId, a.photoUrl)) {
      const l = latestAlbumOf(a.id);
      if (!(l && imgInto(t, l.coverBlobId, l.coverUrl))) t.append(h('span', { style: 'position:absolute;right:10px;top:10px;width:64px;height:64px', html: '' }, icon('person')));
    }
    t.append(h('span', { class: 'lbl glass' }, h('b', { class: 'one' }, a.name), h('span', { class: 'one' }, plural(a.count, 'plaat', 'platen'))));
    grid.append(t);
  }
  box.replaceChildren(h('span', { class: 'subline' }, plural(list.length, 'artiest', 'artiesten')), grid);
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
  const album = await wishToAlbum(w);
  toast(`Gekocht: ${album.title} staat in je collectie`, { label: 'Bekijk', fn: () => openAlbum(album.id) });
  if (!album.tracks?.length) {
    const tracks = await fetchTracksFor(album);
    const fresh = albumById(album.id);
    if (tracks.length && fresh && !fresh.tracks.length) { fresh.tracks = tracks; fresh.trackSource = album.discogsMasterId ? 'discogs' : 'apple'; await saveAlbum(fresh); }
  }
}

export function renderAdd() {
  const box = inner(3);
  box.classList.add('addpanel');
  const recent = state.recent.length
    ? h('div', { class: 'card' }, ...state.recent.map((r) => h('button', { class: 'lrow', onclick: () => openAdd(r) }, h('span', { class: 'one' }, r))))
    : h('p', { class: 'hint', style: 'margin:0' }, 'Nog niets gezocht.');
  box.replaceChildren(
    h('button', { class: 'searchfield', onclick: () => openAdd() }, icon('search'), 'Zoek een plaat'),
    h('div', { class: 'tiles2' },
      h('button', { class: 'bigtile dark', onclick: () => openCamera('barcode') }, icon('barcode'), 'Scan barcode'),
      h('button', { class: 'bigtile', onclick: () => openCamera('hoes') }, icon('camera'), 'Foto van hoes')),
    h('span', { class: 'subline', style: 'margin-top:8px' }, 'Recent gezocht'), h('div', { class: 'recent' }, recent));
}
