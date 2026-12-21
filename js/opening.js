// Openingsscherm: de plaat komt op als de zon (4,8 s) en de app verschijnt eronder.
import { h, recFull, reduceMotion } from './util.js';

export function playOpening() {
  if (reduceMotion()) return;
  const el = h('div', { class: 'opening', 'aria-hidden': 'true' },
    h('div', { class: 'base' }), h('div', { class: 'sky' }), h('div', { class: 'glow' }),
    h('div', { class: 'recwrap' }, h('div', { class: 'rec' }, recFull(200))),
    h('div', { class: 'hz' }), h('div', { class: 'hz hz2' }),
    h('div', { class: 'word' }, h('span', { style: 'font-weight:800' }, 'Vinyl'), h('span', { style: 'font-weight:400' }, 'van Hemel')));
  document.body.append(el);
  const end = () => { el.style.transition = 'opacity .2s'; el.style.opacity = 0; setTimeout(() => el.remove(), 220); };
  const t = setTimeout(() => el.remove(), 4850);
  el.addEventListener('click', () => { clearTimeout(t); end(); });
}
