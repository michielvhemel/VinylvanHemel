// Boekknop: de plusknop van het tabblad Boeken. Tik en het boek slaat open: de kaft gaat voorop, twee
// bladen buigen erachteraan en landen zacht. Links zoeken, rechts de camera, in de vouw het kruisje.
// De stand van elk deel is vooraf uitgerekend en speelt als animatie af; dichtgaan is dezelfde film terug.
import { h, icon, svg, reduceMotion } from './util.js';
import { openBookAdd } from './bookadd.js';
import { openCamera } from './camera.js';

const SHUT = 34, W = 46, H = 44; // breedte van het dichte boek en van een open bladzijde, en de hoogte
const STRIPS = 4;         // een blad bestaat uit smalle stroken, zodat het kan buigen
const MS = 950, STEPS = 30;
const GREY = 'fill="none" stroke="#8E8E93" stroke-width="1.5" stroke-linecap="round"';
const FRONT = 'M0 3A3 3 0 0 1 3 0H29.500A4.500 4.500 0 0 1 34 4.500V39.500A4.500 4.500 0 0 1 29.500 44H3A3 3 0 0 1 0 41z';
const COVER = `<path d="${FRONT}" fill="#1D1D1F"/><path d="M5.500 0V44" stroke="#fff" stroke-opacity=".28" stroke-width="1"/>`;
// Rechterbladzijde: links de welving naar de vouw, rechts ronde hoeken. De linker is het spiegelbeeld.
const PAGE = 'M0 5.500C5.500 3.500 12 2.500 20 2.500H41.500A4.500 4.500 0 0 1 46 7V36A4.500 4.500 0 0 1 41.500 40.500H20C12 40.500 5.500 41.500 0 43.500z';
// De kaft is breder getekend: dicht staat het boek in de breedte ingedrukt, en bij het openen komt het op maat
const wide = (inner) => `<g transform="scale(${W / SHUT} 1)">${inner}</g>`;
const mirror = (inner) => `<g transform="matrix(-1 0 0 1 ${W} 0)">${inner}</g>`;
const page = (fill, extra = '') => `<path d="${PAGE}" fill="${fill}"/>${extra}<path class="light" d="${PAGE}" fill="#fff" opacity="0"/>`;
const marks = `<path d="M42 10V15.500M42 27.500V33" ${GREY}/>`;
const art = (name, x) => `<g transform="translate(${x - 6.6} 14.900) scale(.55)" fill="none" stroke="#E9B44C" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round">${icon(name).innerHTML}</g>`;
const LEFT = mirror(page('#1D1D1F', marks)) + art('list', W - 25), RIGHT = page('#1D1D1F', marks) + art('camera', 25);
/** Een stukje van een tekening: `w` breed vanaf `x` */
const cut = (cls, inner, x = 0, w = W) => svg(`<svg class="${cls}" width="${w}" height="${H}" viewBox="${x} 0 ${w} ${H}" aria-hidden="true">${inner}</svg>`);

/** Los boekje, voor de lage balk in liggende stand. */
export const bookPlus = (props) => h('button', { ...props, class: 'vplus book' },
  svg(`<svg width="40" height="40" viewBox="-6 -1 46 46" aria-hidden="true">${COVER}<path d="M19.500 15v14M12.500 22h14" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/></svg>`));

function leaf(front, back) {
  const s = W / STRIPS, strips = [];
  for (let k = 0; k < STRIPS; k++) {
    const more = k < STRIPS - 1 ? 0.4 : 0; // een haar overlap, anders zie je de naden
    const el = h('div', { class: 'strip', style: `left:${k ? s : 0}px;width:${s}px` },
      cut('f', front, k * s, s + more), cut('b', back, W - (k + 1) * s - more, s + more));
    strips[k - 1]?.append(el);
    strips.push(el);
  }
  return strips;
}

const ease = (t) => { t = Math.min(1, Math.max(0, t)); return 0.5 - Math.cos(Math.PI * t) / 2; };
const film = (el, at) => {
  const a = el.animate(Array.from({ length: STEPS + 1 }, (_, i) => at(i / STEPS)), { duration: MS, fill: 'both' });
  a.pause();
  return a;
};

/** onToggle(open) bij open- en dichtgaan, onPick als er een van de twee bladzijden gekozen is. */
export function mountBookFab({ onToggle, onPick } = {}) {
  const pick = (cls, label, fn) => h('button', { class: `pick ${cls}`, 'aria-label': label, tabindex: '-1', onclick: () => { onPick?.(); set(false); fn(); } });
  const list = pick('l', 'Zoek een boek', () => openBookAdd()), photo = pick('r', 'Scan de omslag of barcode', () => openCamera('barcode', 'boek'));
  const main = h('button', { class: 'core', 'aria-label': 'Boek toevoegen', 'aria-expanded': 'false', onclick: () => set(!open) },
    svg('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>'));
  const pill = h('div', { class: 'pill glass' });
  const right = h('div', { class: 'side3' }, cut('f', RIGHT));
  const cover = h('div', { class: 'side3' }, cut('f', wide(COVER + `<path class="light" d="${FRONT}" fill="#fff" opacity="0"/>`)), cut('b', mirror(page('#1D1D1F'))));
  const leaves = [leaf(page('#29292C'), mirror(page('#1D1D1F'))), leaf(page('#29292C'), LEFT)];
  const book = h('div', { class: 'book3' }, right, ...leaves.map((l) => l[0]).reverse(), cover);
  const el = h('div', { class: 'fab bfab' }, pill, h('div', { class: 'scene' }, book), list, main, photo);

  // Draaiing van 0 (dicht) tot 1 (open): eerst de kaft, dan de bladen, en de buitenkant van een blad komt als laatste mee
  const COVERS = (t) => ease(t / 0.74);
  const turn = (n, k) => (t) => ease((t - 0.09 - n * 0.08 - k * 0.022) / 0.74);
  const films = [
    film(book, (t) => ({ transform: `translateX(${ease(t / 0.8) * 17}px) scale(${SHUT / W + (1.2 - SHUT / W) * ease(t / 0.8)},${1 + 0.2 * ease(t / 0.8)})` })),
    film(cover, (t) => ({ transform: `rotateY(${-180 * COVERS(t)}deg) translateZ(.9px)` })),
    film(right, (t) => ({ visibility: t > 0 ? 'visible' : 'hidden' })),
    film(main.firstChild, (t) => { const p = ease(t / 0.8); return { transform: `translateX(${2.5 * (1 - p)}px) rotate(${45 * p}deg) scale(${1 - 0.15 * p})` }; }),
  ];
  // Licht strijkt over papier dat overeind staat
  const light = (node, angle, max) => node.querySelectorAll(':scope > svg .light').forEach((p) => films.push(film(p, (t) => ({ opacity: max * Math.sin(Math.PI * angle(t)) }))));
  light(cover, COVERS, 0.2);
  leaves.forEach((strips, n) => strips.forEach((s, k) => {
    const me = turn(n, k), before = k ? turn(n, k - 1) : () => 0;
    films.push(film(s, (t) => ({ transform: `rotateY(${-180 * (me(t) - before(t))}deg)${k ? '' : ` translateZ(${0.6 - n * 0.3}px)`}`, visibility: t > 0 ? 'visible' : 'hidden' })));
    light(s, me, 0.3);
  }));

  let open = false;
  function set(on, now) {
    if (on !== open) {
      open = on;
      el.classList.toggle('open', on);
      main.setAttribute('aria-expanded', String(on));
      main.setAttribute('aria-label', on ? 'Sluiten' : 'Boek toevoegen');
      for (const b of [list, photo]) b.setAttribute('tabindex', on ? '0' : '-1');
      for (const a of films) { a.playbackRate = on ? 1 : -1; a.play(); }
      onToggle?.(on);
    }
    if (now || reduceMotion()) for (const a of films) if (a.playState === 'running') a.finish();
  }
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { set(false); main.focus(); } });
  addEventListener('resize', () => set(false, true));
  return { el, shut: (now) => set(false, now) };
}
