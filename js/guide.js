// Uitleg bij de plusknop, zolang je collectie leeg is. Stap 1 wijst naar de dichte knop, stap 2 hoort bij
// de open knop en laat zien wat je kunt doen. Kies je een van de opties, dan is de uitleg voorgoed klaar.
import { h, svg } from './util.js';
import { openAdd } from './add.js';
import { openCamera } from './camera.js';

const LINE = 'fill="none" stroke="#1D1D1F" stroke-linecap="round" stroke-linejoin="round"';
const GOLD = 'fill="none" stroke="#C8901A" stroke-linecap="round" stroke-linejoin="round"';
const corners = (x, y, w, t) => `<path d="M${x} ${y + 9}v-9h9M${x + w - 9} ${y}h9v9M${x + w} ${y + t - 9}v9h-9M${x + 9} ${y + t}h-9v-9" ${GOLD} stroke-width="2.4"/>`;
const sleeve = (inner) => `<rect x="10" y="10" width="102" height="102" rx="4" fill="#FDF7E9" stroke="#1D1D1F" stroke-width="2.2"/>${inner}`;
const phone = (inner) => `<g transform="translate(92 34) rotate(7)"><rect width="62" height="106" rx="12" fill="#fff" stroke="#1D1D1F" stroke-width="2.2"/><path d="M26 7.500h10" ${LINE} stroke-width="2.2"/>${inner}</g>`;
/** Streepjescode: [breedte van het streepje, wit erna] */
const bars = (x, y, w, t) => {
  const code = [[2, 1], [1, 1], [1, 2], [3, 1], [1, 1], [1, 2], [2, 1], [1, 1], [3, 2], [1, 1], [2, 1], [1, 2], [1, 1], [2, 0]];
  const s = w / code.reduce((n, [a, b]) => n + a + b, 0);
  let d = '';
  for (const [a, b] of code) { d += `M${x.toFixed(2)} ${y}h${(a * s).toFixed(2)}v${t}h${(-a * s).toFixed(2)}z`; x += (a + b) * s; }
  return `<path d="${d}" fill="#1D1D1F"/>`;
};
const picture = (inner) => svg(`<svg viewBox="4 4 160 146" aria-hidden="true">${inner}</svg>`);
const FRONT = sleeve(`<path d="M31 75a27 27 0 0 1 54 0z" fill="#E9B44C"/><path d="M58 38V28M33 48l-7-7M22 75h70M34 89h42" ${LINE} stroke-width="2"/>`)
  + phone(`${corners(9, 23, 44, 44)}<rect x="15" y="29" width="32" height="32" rx="1.500" fill="#FDF7E9" stroke="#1D1D1F" stroke-width="1.500"/><path d="M22.500 50a8.500 8.500 0 0 1 17 0z" fill="#E9B44C"/><path d="M20 50h22M25 55.500h12" ${LINE} stroke-width="1.400"/><circle cx="31" cy="85" r="8.500" ${LINE} stroke-width="1.900"/><circle cx="31" cy="85" r="5" fill="#1D1D1F"/>`);
const BACK = sleeve(`<path d="M22 26h34M22 36h44M22 46h28M22 56h38" fill="none" stroke="#8E8E93" stroke-width="2" stroke-linecap="round"/><rect x="20" y="78" width="48" height="25" rx="1.500" fill="#fff" stroke="#1D1D1F" stroke-width="1.400"/>${bars(26, 83, 36, 15)}`)
  + phone(`${corners(8, 25, 46, 42)}${bars(15, 32, 32, 28)}<path d="M4.500 46h53" ${GOLD} stroke-width="2.600"/><path d="M23.500 85l5.500 5.500L39.500 78" ${GOLD} stroke-width="3"/>`);

// Zoeken: een telefoon met een zoekveld en gevonden platen, de middelste aangetikt
const hit = (y, art, len) => `<rect x="47" y="${y}" width="17" height="17" rx="2.500" fill="${art}" stroke="#1D1D1F" stroke-width="1.500"/><path d="M71 ${y + 5.5}h${len}" ${LINE} stroke-width="2"/><path d="M71 ${y + 11.5}h${len - 9}" fill="none" stroke="#8E8E93" stroke-width="2" stroke-linecap="round"/>`;
const LIST = `<rect x="37" y="8" width="94" height="138" rx="16" fill="#fff" stroke="#1D1D1F" stroke-width="2.200"/><path d="M78 16h12" ${LINE} stroke-width="2.200"/>`
  + `<rect x="45" y="25" width="78" height="19" rx="9.500" fill="#FDF7E9" stroke="#C8901A" stroke-width="2.200"/><circle cx="55.500" cy="34" r="3.500" ${LINE} stroke-width="1.600"/><path d="M58.200 36.700l2.600 2.600M66 34.500h24" ${LINE} stroke-width="1.600"/><path d="M95 30v9" ${GOLD} stroke-width="1.800"/>`
  + `<rect x="42" y="77" width="84" height="25" rx="6" fill="#F7E3B8"/>${hit(54, '#E9B44C', 38)}${hit(81, '#1D1D1F', 32)}${hit(108, '#F7C9A0', 40)}<path d="M114 90l3 3 5.500-6.500" ${GOLD} stroke-width="2.400"/>`;

// Pijltjes staan op vaste afstand van de knop; pathLength 1 laat ze zichzelf tekenen (app.css)
const arrow = (line, head) => `<path class="shaft" pathLength="1" d="${line}"/><path class="head" d="${head}"/>`;
const arrows = (inner) => svg(`<svg class="arrows" width="390" height="240" viewBox="0 0 390 240" ${GOLD} stroke-width="3" aria-hidden="true">${inner}</svg>`);

/** onDone: er is een optie gekozen. */
export function mountGuide(onDone) {
  const option = (cls, go, art, title, text) => h('button', { class: `gopt ${cls}`, onclick: () => { onDone(); go(); } },
    picture(art), h('b', null, title), h('span', null, text));
  const el = h('div', { class: 'guide' },
    h('div', { class: 'gstep one-tap' },
      h('div', { class: 'glow' },
        arrows(arrow('M284 90C312 112 302 176 243 194', 'M259 177L242 194.500L264 203')),
        h('p', { class: 'gnote' }, 'Tik op de plus', h('br'), 'voor je eerste plaat'))),
    // Elke kolom staat boven zijn eigen helft van de knop: links zoeken, rechts de camera
    h('div', { class: 'gstep two-pick' },
      h('div', { class: 'gup' }, h('h3', null, 'Pak je eerste plaat erbij'),
        h('div', { class: 'gduo' },
          option('big', () => openAdd(), LIST, 'Zoek in de lijst', 'Typ de artiest of het album en tik op je plaat.'),
          h('div', { class: 'gcam' },
            option('', () => openCamera('hoes'), FRONT, 'Fotografeer de hoes', 'Voorkant recht in het kader.'),
            option('', () => openCamera('barcode'), BACK, 'Of scan de barcode', 'Achterop, hij leest vanzelf.')))),
      h('div', { class: 'glow' },
        arrows(arrow('M104 128C104 148 117 161 137 168', 'M127 154L138 168.500L120 172') + arrow('M286 128C286 148 273 161 253 168', 'M263 154L252 168.500L270 172')))));
  return { el, step: (open) => el.classList.toggle('open', open) };
}
