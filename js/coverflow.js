// Cover Flow bij liggende iPhone, voor Albums en voor Boeken
import { h, clamp, reduceMotion } from './util.js';
import { state, albumsSorted, booksSorted, onChange, sizeFor } from './store.js';
import { coverEl, thumbEl } from './common.js';
import { openAlbum, askDropAlbum } from './album.js';
import { bookCover, openBook, askDropBook } from './books.js';
import { holdable } from './press.js';
import { topLayer } from './sheet.js';

const mq = matchMedia('(orientation: landscape) and (max-height: 600px)');

/** Liggend staat Cover Flow vast in zijn eigen paneel, in plaats van het raster. Hij schuift dus mee bij het
 *  wisselen van paneel, en je ziet hem alleen op dat tabblad. */
export function initCoverFlow() {
  const flows = [
    coverFlow({ panel: 0, label: 'Cover Flow van je albums', what: 'albums', list: albumsSorted, open: openAlbum, hold: askDropAlbum, cover: coverEl, thumb: thumbEl }),
    coverFlow({ panel: 3, label: 'Cover Flow van je boeken', what: 'books', list: booksSorted, open: openBook, hold: askDropBook, cover: bookCover, thumb: (b) => bookCover(b, { size: true }) }),
  ];
  const check = () => flows.forEach((f) => f.check(mq.matches && state.settings.coverFlow));
  mq.addEventListener ? mq.addEventListener('change', check) : mq.addListener(check);
  // iOS meldt een draai niet altijd als de app op dat moment op de achtergrond stond
  addEventListener('resize', check);
  document.addEventListener('visibilitychange', check);
  onChange((w) => { check(); flows.forEach((f) => f.changed(w)); });
  check();
}

function coverFlow(K) {
  let el = null, items = [], pos = 0;
  const panel = () => document.getElementById(`p${K.panel}`);
  function check(allowed) {
    const want = allowed && K.list().length > 0;
    if (want && !el) show(); else if (!want && el) hide();
  }
  function changed(w) { if (el && (w === K.what || w === 'all')) build(); }
  function show() {
    el = h('div', { class: `cf ${K.what}`, style: `left:calc(var(--pw) * ${K.panel})`, role: 'region', 'aria-label': K.label });
    document.querySelector('.pano-inner').append(el);
    panel().classList.add('cf-on');
    build();
    let x0 = null, p0 = 0, t0 = 0, moved = false, touched = -1e4;
    el.addEventListener('touchstart', (e) => { stopGlide(); x0 = e.touches[0].clientX; p0 = pos; t0 = performance.now(); moved = false; }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (x0 == null) return;
      const dx = e.touches[0].clientX - x0;
      if (!moved && Math.abs(dx) <= 10) return; // een tik met een trillende vinger blijft een tik
      moved = true;
      if (e.cancelable) e.preventDefault(); // de panelen blijven staan
      pos = clamp(p0 - dx / 90, 0, items.length - 1);
      layout(true);
    }, { passive: false });
    el.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const v = (e.changedTouches[0].clientX - x0) / Math.max(1, performance.now() - t0);
      x0 = null;
      touched = performance.now();
      if (!moved) {
        // Zonder preventDefault volgt er nog een click. Die landt op de achtergrond van de net
        // geopende plaat en sluit hem meteen weer.
        if (e.cancelable) e.preventDefault();
        tap(e.changedTouches[0].clientX, e.target);
        return;
      }
      pos = clamp(Math.round(pos - v * 3), 0, items.length - 1);
      layout();
    }, { passive: false });
    // Trackpad of muiswiel bladert door de platen; zonder dit schuift het hele scherm naar het volgende tabblad
    let wheelEnd;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      stopGlide();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      pos = clamp(pos + (e.deltaMode ? d * 16 : d) / 90, 0, items.length - 1);
      layout(true);
      clearTimeout(wheelEnd);
      wheelEnd = setTimeout(() => { if (!el) return; pos = Math.round(pos); layout(); }, 120);
    }, { passive: false });
    el.addEventListener('touchcancel', () => { if (x0 == null) return; x0 = null; pos = Math.round(pos); layout(); });
    // Alleen voor muis en toetsenbordhulp; na een vinger is de tik hierboven al afgehandeld
    el.addEventListener('click', (e) => { if (performance.now() - touched > 500) tap(e.clientX, e.target); });
    holdable(el, (e) => {
      const a = items[hit(e.clientX, e.target)];
      if (!a) return;
      x0 = null; // het loslaten opent de plaat niet meer
      stopGlide(); pos = Math.round(pos); layout();
      K.hold(a);
    });
    addEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (!el || topLayer() || Math.abs(el.getBoundingClientRect().left) > 1) return;
    stopGlide();
    if (e.key === 'ArrowRight') { pos = Math.min(items.length - 1, Math.round(pos) + 1); layout(); }
    if (e.key === 'ArrowLeft') { pos = Math.max(0, Math.round(pos) - 1); layout(); }
    if (e.key === 'Enter') tap(innerWidth / 2);
  }
  /** Welke plaat ligt hier? Geeft -1 als er geen ligt. */
  function hit(x, target) {
    const w = el.querySelector('.it')?.offsetWidth || 200;
    if (Math.abs(x - innerWidth / 2) < w / 2) return Math.round(pos);
    const node = target?.closest('.it');
    return node ? items.findIndex((a) => nodes.get(a.id) === node) : -1;
  }
  function tap(x, target) {
    const i = hit(x, target);
    if (i === Math.round(pos)) { if (items[i]) K.open(items[i].id); }
    else if (i >= 0) glideTo(i); // een plaat opzij: die naar het midden halen
  }
  // Soepel langs de tussenliggende platen schuiven; verder weg duurt iets langer
  let glide = 0;
  function stopGlide() { cancelAnimationFrame(glide); glide = 0; }
  function glideTo(i) {
    stopGlide();
    if (reduceMotion()) { pos = i; layout(); return; }
    const from = pos, ms = Math.min(700, 320 + Math.abs(i - from) * 60), t0 = performance.now();
    const step = (now) => {
      const t = clamp((now - t0) / ms, 0, 1);
      pos = from + (i - from) * (1 - (1 - t) ** 3);
      if (t < 1) { layout(true); glide = requestAnimationFrame(step); } else { pos = i; glide = 0; layout(); }
    };
    glide = requestAnimationFrame(step);
  }
  function hide() { stopGlide(); pos = Math.round(pos); el?.remove(); el = null; panel().classList.remove('cf-on'); removeEventListener('keydown', onKey); }

  function build() {
    stopGlide();
    items = K.list();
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
        n = h('div', { class: 'it' }, K.cover(a, { size: sizeFor(W * 1.12) }), h('div', { class: 'refl', 'aria-hidden': 'true' }, K.thumb(a)));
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
  return { check, changed };
}
