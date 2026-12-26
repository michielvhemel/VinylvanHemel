// Kleine hulpfuncties: DOM, tekst, iconen, toasts.

// replaceChildren/append zonder lege waarden (null/false)
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  for (const m of ['replaceChildren', 'append', 'prepend']) {
    const orig = proto[m];
    proto[m] = function (...k) { return orig.apply(this, k.filter((x) => x != null && x !== false)); };
  }
}

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const c of kids) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}
export function svg(str) {
  const t = document.createElement('template');
  t.innerHTML = str.trim();
  return t.content.firstChild;
}
export const $ = (s, r = document) => r.querySelector(s);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
export const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const collator = new Intl.Collator('nl', { sensitivity: 'base', numeric: true });
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const nowISO = () => new Date().toISOString();
/** De dag van vandaag volgens de klok van de iPhone zelf */
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  if (isNaN(d)) return iso;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${fmtDate(iso)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export const fmtPrice = (p) => (p == null || p === '' ? '' : '€ ' + Number(p).toLocaleString('nl-NL', { minimumFractionDigits: Number(p) % 1 ? 2 : 0, maximumFractionDigits: 2 }));
/** Leest een getypte prijs: "€ 25", "12,50", "1.250,00" en "1.250". Geeft undefined als er geen bedrag in staat. */
export function parsePrice(text) {
  let s = String(text ?? '').replace(/[^\d.,]/g, '');
  const end = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  // Het laatste teken scheidt de centen, tenzij er drie cijfers achter staan of hetzelfde teken vaker voorkomt
  const cents = end >= 0 && s.length - end - 1 < 3 && s.indexOf(s[end]) === end;
  s = cents ? `${s.slice(0, end).replace(/[.,]/g, '')}.${s.slice(end + 1)}` : s.replace(/[.,]/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? undefined : n;
}
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---------- Iconen ----------
const REC_PATHS = (label) => `<path d="M0 28a26 26 0 0 1 52 0z" fill="#1D1D1F"/><path d="M9.5 18.5A19 19 0 0 1 16.5 11.5M35 17.3A14 14 0 0 1 38.7 22.1" fill="none" stroke="#8E8E93" stroke-width="1.5" stroke-linecap="round"/><path d="M19 28a7 7 0 0 1 14 0z" fill="${label}"/>`;
export const recHalf = (w = 30, hgt = 16, label = '#C8901A') => svg(`<svg width="${w}" height="${hgt}" viewBox="0 0 52 28" aria-hidden="true">${REC_PATHS(label)}</svg>`);
export const mark = (w = 56, hgt = 34, label = 'Vinyl van Hemel') => svg(`<svg width="${w}" height="${hgt}" viewBox="0 0 52 32" role="img" aria-label="${label}">${REC_PATHS('#C8901A')}<rect x="0" y="29" width="52" height="3" rx="1.5" fill="#1D1D1F"/></svg>`);

const I = {
  search: '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l3.5 3.5"/></svg>',
  list: '<svg width="24" height="24" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 7h13M11 14h13M11 21h13M5 7h.01M5 14h.01M5 21h.01"/></svg>',
  down: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#1d1d1f" stroke-width="2" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>',
  back: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#1d1d1f" stroke-width="2" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>',
  close: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="#1d1d1f" stroke-width="2" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>',
  share: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#1d1d1f" stroke-width="1.6" aria-hidden="true"><path d="M8 2v9M4 6l4-4 4 4M3 10v4h10v-4"/></svg>',
  pencil: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#1d1d1f" stroke-width="1.6" aria-hidden="true"><path d="M3 13l1-4 7-7 3 3-7 7z"/></svg>',
  scanText: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1d1d1f" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 9h10M7 12h10M7 15h6"/></svg>',
  barcode: '<svg width="24" height="24" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M20 4h3a1 1 0 0 1 1 1v3M24 20v3a1 1 0 0 1-1 1h-3M8 24H5a1 1 0 0 1-1-1v-3M9 9v10M12 9v10M15 9v10M19 9v10"/></svg>',
  camera: '<svg width="24" height="24" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="7" width="22" height="16" rx="4"/><circle cx="14" cy="15" r="4.5"/><path d="M10 7l1.5-3h5L18 7"/></svg>',
  plus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="10" fill="#FF3B30"/><path d="M6 11h10" stroke="#fff" stroke-width="2"/></svg>',
  handle: '<svg width="18" height="12" viewBox="0 0 18 12" fill="#aeaeb2" aria-hidden="true"><rect y="0" width="18" height="2" rx="1"/><rect y="5" width="18" height="2" rx="1"/><rect y="10" width="18" height="2" rx="1"/></svg>',
  chev: '<svg width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="#c7c7cc" stroke-width="2" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5"/></svg>',
  person: '<svg viewBox="0 0 120 120" fill="#aeaeb2" aria-hidden="true"><circle cx="60" cy="42" r="26"/><path d="M14 120c4-30 22-46 46-46s42 16 46 46z"/></svg>',
  heart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.6C7 16.9 3 13.4 3 9.2A4.8 4.8 0 0 1 7.8 4.4c1.7 0 3.3.9 4.2 2.4.9-1.5 2.5-2.4 4.2-2.4A4.8 4.8 0 0 1 21 9.2c0 4.2-4 7.7-9 11.4z"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 8.5l3.5 3.5L13 4.5"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4"/></svg>',
};
export const icon = (name) => svg(I[name]);

// ---------- Toast ----------
let toastTimer;
/** `action`: { label, fn }, of een lijst daarvan */
export function toast(msg, action, ms = 2600) {
  const t = document.getElementById('toast');
  t.replaceChildren(h('span', null, msg));
  t.classList.toggle('act', !!action);
  for (const a of action ? [action].flat() : []) t.append(h('button', { onclick: () => { hideToast(); a.fn(); } }, a.label));
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 6000 : ms);
}
export function hideToast() { document.getElementById('toast').classList.remove('on'); }

// ---------- Componenten ----------
export function loader(text) {
  return h('div', { class: 'loader', role: 'status' },
    h('div', { class: 'riser' }, recHalf(48, 26, '#E9B44C')), text ? h('span', null, text) : null);
}

export function toggle(on, onchange, label) {
  const b = h('button', { class: 'tgl', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label },
    h('span', { class: 'hz' }),
    svg('<svg width="26" height="14" viewBox="0 0 52 28" aria-hidden="true"><path d="M0 28a26 26 0 0 1 52 0z" fill="#1d1d1f"/><path d="M9.5 18.5A19 19 0 0 1 16.5 11.5M35 17.3A14 14 0 0 1 38.7 22.1" fill="none" stroke="#8e8e93" stroke-width="1.5" stroke-linecap="round"/><path d="M19 28a7 7 0 0 1 14 0z" fill="#C8901A"/></svg>'));
  b.addEventListener('click', () => {
    const v = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(v));
    onchange(v);
  });
  return b;
}

/** Waarde als tekst: 3,5 */
const fmtHalf = (n) => String(n).replace('.', ',');

/** Vijf plaatjes met halve punten: tik op de linker- of rechterhelft, of schuif eroverheen. Nog eens dezelfde tik wist de rating. */
export function ratingEl(value, onchange) {
  const discs = Array.from({ length: 5 }, () => h('span', { class: 'disc' }, recHalf(34, 18), h('span', { class: 'lit' }, recHalf(34, 18))));
  const track = h('div', { class: 'discs', role: 'slider', tabindex: '0', 'aria-label': 'Rating', 'aria-valuemin': '0', 'aria-valuemax': '5' }, discs);
  const label = h('div', { class: 'val', 'aria-hidden': 'true' });
  let cur = value || 0, shown;
  const draw = (v) => {
    if (v === shown) return;
    shown = v;
    discs.forEach((d, i) => {
      const part = Math.min(1, Math.max(0, v - i));
      d.classList.toggle('on', part > 0);
      d.lastChild.style.clipPath = `inset(0 ${100 - part * 100}% 0 0)`;
    });
    label.textContent = v ? `${fmtHalf(v)} van 5` : 'Tik of schuif voor je rating';
    track.setAttribute('aria-valuenow', String(v));
    track.setAttribute('aria-valuetext', v ? `${fmtHalf(v)} van 5` : 'Nog geen rating');
  };
  const set = (v) => { draw(v); if (v !== cur) { cur = v; onchange(v); } };
  const at = (x) => { // helemaal links van de plaatjes is 0
    const r = track.getBoundingClientRect();
    return clamp(Math.ceil((x - r.left) / r.width * 10) / 2, 0, 5);
  };

  let start = null, sliding = false;
  track.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    start = { x: e.clientX, y: e.clientY }; sliding = false;
    track.setPointerCapture(e.pointerId);
  });
  track.addEventListener('pointermove', (e) => {
    if (!start || !e.isPrimary) return;
    const dx = Math.abs(e.clientX - start.x), dy = Math.abs(e.clientY - start.y);
    if (!sliding) {
      if (dy > 8 && dy >= dx) { start = null; return; } // scrollen of het venster sluiten
      if (dx <= 6) return;
      sliding = true;
    }
    draw(at(e.clientX));
  });
  track.addEventListener('pointerup', (e) => {
    if (!start || !e.isPrimary) return;
    const v = at(e.clientX);
    set(sliding ? v : Math.max(0.5, v) === cur ? 0 : Math.max(0.5, v));
    start = null; sliding = false;
  });
  track.addEventListener('pointercancel', () => { start = null; sliding = false; draw(cur); });
  // Tijdens het schuiven beweegt het venster eronder niet mee
  track.addEventListener('touchmove', (e) => { if (sliding) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); } }, { passive: false });
  track.addEventListener('keydown', (e) => {
    const v = { ArrowRight: cur + 0.5, ArrowUp: cur + 0.5, ArrowLeft: cur - 0.5, ArrowDown: cur - 0.5, Home: 0, End: 5 }[e.key];
    if (v == null) return;
    e.preventDefault();
    set(clamp(v, 0, 5));
  });
  draw(cur);
  return h('div', { class: 'rating' }, track, label);
}

export function emptyState({ title, text, button, onclick }) {
  return h('div', { class: 'empty' },
    h('div', { 'aria-hidden': 'true' }, mark(72, 44)),
    h('h3', null, title), h('p', null, text),
    button ? h('button', { class: 'btn gold', onclick }, button) : null);
}

/** Zoekveld met een kruisje dat de tekst in één keer wist. Na wissen blijft het toetsenbord open. */
export function searchField(input) {
  const clear = h('button', { class: 'clear', type: 'button', 'aria-label': 'Wis zoektekst', hidden: true }, h('span', null, icon('close')));
  const show = () => { clear.hidden = !input.value; };
  clear.addEventListener('pointerdown', (e) => e.preventDefault());
  clear.addEventListener('click', (e) => {
    e.preventDefault();
    input.value = '';
    input.dispatchEvent(new Event('input'));
    input.focus({ preventScroll: true });
  });
  input.addEventListener('input', show);
  return h('label', { class: 'searchfield' }, icon('search'), input, clear);
}

/** De laatst gezochte albums en artiesten, of niets als er nog niet gezocht is. */
export function recentList(recent, onpick) {
  return recent.length ? [h('span', { class: 'seclabel' }, 'Recent gezocht'),
    h('div', { class: 'card' }, ...recent.map((r) => h('button', { class: 'lrow recent', onclick: () => onpick(r) }, icon('search'), h('span', { class: 'one' }, r))))] : [];
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function pickFile(accept, capture) {
  return new Promise((resolve) => {
    const i = h('input', { type: 'file', accept, style: 'position:fixed;left:-999px;top:0' });
    if (capture) i.setAttribute('capture', capture);
    i.addEventListener('change', () => { resolve(i.files[0] || null); i.remove(); });
    i.addEventListener('cancel', () => { resolve(null); i.remove(); });
    document.body.append(i);
    i.click();
  });
}
