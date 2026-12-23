// Plusknop: een plaat die openvouwt. Hij splitst door het midden en de helften rollen in een halve
// cirkel naar links (zoeken) en rechts (camera). Kruisje, tik ernaast of vegen: hij rolt weer dicht.
import { h, icon, svg } from './util.js';
import { openAdd } from './add.js';
import { openCamera } from './camera.js';

const GROOVES = '<g fill="none" stroke="#fff" stroke-opacity=".2" stroke-width=".9"><circle cx="26" cy="26" r="22"/><circle cx="26" cy="26" r="18.4"/><circle cx="26" cy="26" r="14.8"/></g><path d="M9.5 16.5A19 19 0 0 1 16.5 9.5M42.5 35.5A19 19 0 0 1 35.5 42.5" fill="none" stroke="#8E8E93" stroke-width="1.5" stroke-linecap="round"/>';
const disc = (inner = '') => svg(`<svg class="disc" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="26" fill="#1D1D1F"/>${GROOVES}${inner}</svg>`);
// Een halve plaat, voor onderweg
const half = (left) => {
  const c = left ? 'l' : 'r', x = left ? 0 : 25.7;
  return svg(`<svg class="half" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true"><clipPath id="fab-${c}"><path d="M${x} 0h26.3v52H${x}z"/></clipPath><g clip-path="url(#fab-${c})"><circle cx="26" cy="26" r="26" fill="#1D1D1F"/><g class="groove">${GROOVES}</g></g></svg>`);
};
// Eenmaal geland is elke helft het logo: een opkomende plaat boven de horizon, met het icoon als gouden label
const RISEN = '<svg class="risen" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><path d="M3.4 45a28.6 28.6 0 0 1 57.2 0z" fill="#1D1D1F"/><path d="M9.6 35.2A24 24 0 0 1 17.6 26M46.4 26A24 24 0 0 1 54.4 35.2" fill="none" stroke="#8E8E93" stroke-width="1.6" stroke-linecap="round"/><rect x="3.4" y="46.3" width="57.2" height="3.2" rx="1.6" fill="#1D1D1F"/></svg>';

/** Losse plaatknop, voor de lage balk in liggende stand. */
export const vinylPlus = (props) => h('button', { ...props, class: 'vplus' }, disc('<path d="M26 17v18M17 26h18" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'));

export function mountFab() {
  const pick = (cls, label, name, fn) => h('button', { class: `pick ${cls}`, 'aria-label': label, tabindex: '-1', onclick: () => { set(false); fn(); } }, svg(RISEN), icon(name));
  const list = pick('l', 'Zoek een plaat', 'list', () => openAdd());
  const photo = pick('r', 'Scan de hoes of barcode', 'camera', () => openCamera('hoes'));
  const main = h('button', { class: 'core', 'aria-label': 'Plaat toevoegen', 'aria-expanded': 'false', onclick: () => set(!open) },
    svg('<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>'));
  const away = h('div', { class: 'away', 'aria-hidden': 'true', onclick: () => set(false) });
  const el = h('div', { class: 'fab' }, away,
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
  for (const t of ['touchmove', 'wheel']) away.addEventListener(t, () => set(false), { passive: true });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { set(false); main.focus(); } });
  addEventListener('resize', () => set(false));
  return { el, shut: () => set(false) };
}
