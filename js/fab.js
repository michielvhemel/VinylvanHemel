// Plusknop: een plaat die openvouwt. Hij splitst door het midden en de helften rollen in een halve
// cirkel naar links (zoeken) en rechts (camera). Het kruisje rolt hem weer dicht. Open houdt hij niets
// tegen: scrollen en albums openen werken gewoon door.
import { h, icon, svg } from './util.js';
import { openAdd } from './add.js';
import { openCamera } from './camera.js';

const GROOVES = '<g class="groove" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width=".9"><circle cx="26" cy="26" r="22"/><circle cx="26" cy="26" r="18.4"/><circle cx="26" cy="26" r="14.8"/></g>';
// Elke helft is getekend zoals hij landt, met de bolle kant onder, en staat dicht een kwartslag gedraaid.
// Lijntjes en icoon zitten dus vast op de plaat: ze bewegen mee en verspringen nergens.
const turned = (left, inner) => `<g transform="translate(26 26) rotate(${left ? 90 : -90})">${inner}</g>`;
const SHINE = '<path d="M-20.4 8.9A21.8 21.8 0 0 0 -13.1 17.3M13.1 17.3A21.8 21.8 0 0 0 20.4 8.9" fill="none" stroke="#8E8E93" stroke-width="1.5" stroke-linecap="round"/>';
const disc = (inner = '') => svg(`<svg class="disc" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="26" fill="#1D1D1F"/>${GROOVES}${turned(true, SHINE)}${turned(false, SHINE)}${inner}</svg>`);
const half = (left) => {
  const c = left ? 'l' : 'r', x = left ? 0 : 25.7;
  // De lijst is links iets lichter getekend en staat daarom een haar naar links
  const art = `<g class="art" transform="translate(${left ? -7.97 : -7.7} 3.7) scale(.55)" fill="none" stroke="#E9B44C" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${icon(left ? 'list' : 'camera').innerHTML}</g>`;
  return svg(`<svg class="half" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true"><clipPath id="fab-${c}"><path d="M${x} 0h26.3v52H${x}z"/></clipPath><g clip-path="url(#fab-${c})"><circle cx="26" cy="26" r="26" fill="#1D1D1F"/>${GROOVES}</g>${turned(left, SHINE + art)}</svg>`);
};

/** Losse plaatknop, voor de lage balk in liggende stand. */
export const vinylPlus = (props) => h('button', { ...props, class: 'vplus' }, disc('<path d="M26 17v18M17 26h18" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'));

/** Kleine plaat met een vinkje, in dezelfde stijl als de plusknop. De kleuren staan bij .wish in css/app.css. Met één groef: in een lijst staan er veel onder elkaar. */
export const vinylCheck = () => svg(`<svg width="28" height="28" viewBox="0 0 52 52" aria-hidden="true"><circle class="plate" cx="26" cy="26" r="26"/><circle class="line" cx="26" cy="26" r="21.8" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.3"/><g class="line">${turned(true, SHINE)}${turned(false, SHINE)}</g><path class="sign" d="M17 27l6.3 6.3L35.5 20.5" fill="none" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`);

export function mountFab() {
  const pick = (cls, label, fn) => h('button', { class: `pick ${cls}`, 'aria-label': label, tabindex: '-1', onclick: () => { set(false); fn(); } });
  const list = pick('l', 'Zoek een plaat', () => openAdd());
  const photo = pick('r', 'Scan de hoes of barcode', () => openCamera('hoes'));
  const main = h('button', { class: 'core', 'aria-label': 'Plaat toevoegen', 'aria-expanded': 'false', onclick: () => set(!open) },
    svg('<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>'));
  const el = h('div', { class: 'fab' },
    h('div', { class: 'pill glass' }),
    h('div', { class: 'arm l' }, half(true)), h('div', { class: 'arm r' }, half(false)), disc(),
    list, main, photo);
  let open = false;
  function set(on) {
    if (on === open) return;
    open = on;
    el.classList.toggle('open', on);
    main.setAttribute('aria-expanded', String(on));
    main.setAttribute('aria-label', on ? 'Sluiten' : 'Plaat toevoegen');
    for (const b of [list, photo]) b.setAttribute('tabindex', on ? '0' : '-1');
  }
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { set(false); main.focus(); } });
  addEventListener('resize', () => set(false));
  return { el, shut: () => set(false) };
}
