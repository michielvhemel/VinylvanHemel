// Cover Flow bij liggende iPhone
import { h, clamp } from './util.js';
import { state, albumsSorted, onChange } from './store.js';
import { coverEl, thumbEl } from './common.js';
import { openAlbum } from './album.js';
import { currentPanel, onPanel } from './panorama.js';
import { topLayer } from './sheet.js';

let el = null, items = [], pos = 0;
const mq = matchMedia('(orientation: landscape) and (max-height: 600px)');

export function initCoverFlow() {
  const check = () => {
    const want = mq.matches && state.settings.coverFlow && state.albums.length > 0 && currentPanel() === 0;
    if (want && !el) show(); else if (!want && el) hide();
  };
  mq.addEventListener ? mq.addEventListener('change', check) : mq.addListener(check);
  onPanel(check);
  onChange((w) => { check(); if (el && (w === 'albums' || w === 'all')) build(); });
  check();
}

function show() {
  el = h('div', { class: 'cf', role: 'region', 'aria-label': 'Cover Flow' });
  document.getElementById('app').append(el); // onder de liggende balk en onder alle sheets
  build();
  let x0 = null, p0 = 0, t0 = 0, moved = false;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; p0 = pos; t0 = performance.now(); moved = false; }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (x0 == null) return;
    const dx = e.touches[0].clientX - x0;
    if (Math.abs(dx) > 6) moved = true;
    pos = clamp(p0 - dx / 90, 0, items.length - 1);
    layout(true);
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = (e.changedTouches[0].clientX - x0);
    const v = dx / Math.max(1, performance.now() - t0);
    x0 = null;
    pos = clamp(Math.round(pos - v * 3), 0, items.length - 1);
    layout();
    if (!moved) tap(e.changedTouches[0].clientX);
  });
  el.addEventListener('click', (e) => { if (e.pointerType === 'mouse' || e.detail) tap(e.clientX); });
  addEventListener('keydown', onKey);
}
function onKey(e) {
  if (!el || topLayer()) return;
  if (e.key === 'ArrowRight') { pos = Math.min(items.length - 1, Math.round(pos) + 1); layout(); }
  if (e.key === 'ArrowLeft') { pos = Math.max(0, Math.round(pos) - 1); layout(); }
  if (e.key === 'Enter') tap(innerWidth / 2);
}
let lastTap = 0;
function tap(x) {
  if (performance.now() - lastTap < 400) return;
  lastTap = performance.now();
  const w = el.querySelector('.it')?.offsetWidth || 200;
  if (Math.abs(x - innerWidth / 2) < w / 2) {
    const a = items[Math.round(pos)];
    if (a) openAlbum(a.id);
  }
}
function hide() { el?.remove(); el = null; removeEventListener('keydown', onKey); }

function build() {
  items = albumsSorted();
  pos = clamp(Math.round(pos), 0, Math.max(0, items.length - 1));
  el.replaceChildren(
    h('div', { class: 'stage' }),
    h('div', { class: 'meta' }, h('b', { class: 'one' }), h('span', { class: 'one' })),
    h('div', { class: 'prog' }, h('i')));
  layout();
}

const nodes = new Map();
function layout(dragging) {
  if (!el) return;
  const stage = el.querySelector('.stage');
  const c = pos;
  const W = el.querySelector('.it')?.offsetWidth || Math.min(innerHeight * 0.46, 240);
  const lo = Math.max(0, Math.floor(c) - 7), hi = Math.min(items.length - 1, Math.ceil(c) + 7);
  const keep = new Set();
  for (let i = lo; i <= hi; i++) {
    const a = items[i];
    keep.add(a.id);
    let n = nodes.get(a.id);
    if (!n || !stage.contains(n)) {
      n = h('div', { class: 'it' }, coverEl(a), h('div', { class: 'refl', 'aria-hidden': 'true' }, thumbEl(a)));
      nodes.set(a.id, n);
      stage.append(n);
    }
    const d = i - c;
    const s = Math.sign(d), ad = Math.abs(d);
    const k = Math.min(ad, 1);
    const x = s * (k * W * 0.62 + Math.max(0, ad - 1) * W * 0.26);
    const rot = -s * 60 * k;
    const z = (1 - k) * 90 - Math.max(0, ad - 1) * 2;
    n.style.transition = dragging ? 'none' : '';
    n.style.transform = `translateX(${x}px) translateZ(${z}px) rotateY(${rot}deg)`;
    n.style.zIndex = String(1000 - Math.round(ad * 10));
  }
  for (const [id, n] of nodes) if (!keep.has(id)) { n.remove(); nodes.delete(id); }
  const a = items[Math.round(c)];
  if (a) {
    el.querySelector('.meta b').textContent = a.title;
    el.querySelector('.meta span').textContent = [a.artist, a.year].filter(Boolean).join(' · ');
    el.querySelector('.prog i').style.left = `${items.length > 1 ? (Math.round(c) / (items.length - 1)) * 100 : 50}%`;
  }
}
