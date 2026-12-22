// Sheets, schermen en action sheets.
import { h, reduceMotion } from './util.js';

const layers = () => document.getElementById('layers');
const stack = [];
export const topLayer = () => stack[stack.length - 1];
export const layerBelow = (api) => stack[stack.indexOf(api) - 1];

function frame(cb) { requestAnimationFrame(() => requestAnimationFrame(cb)); }

/**
 * Sheet die van onder opkomt. Veeg omlaag (vanaf bovenkant) om te sluiten.
 * opts: { cls: 'white'|'grey', onClose, scrim: true }
 * Geeft { el, body, close } terug.
 */
export function openSheet(build, opts = {}) {
  const scrim = h('div', { class: 'scrim' });
  const body = h('div', { class: 'body' });
  const sheet = h('div', { class: 'sheet ' + (opts.cls || ''), role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'grab', 'aria-hidden': 'true' }), body);
  const layer = h('div', { style: 'position:absolute;inset:0' }, scrim, sheet);
  let closed = false;
  const api = {
    el: sheet, body, layer,
    close(result) {
      if (closed) return; closed = true;
      sheet.classList.remove('on'); scrim.classList.remove('on');
      layer.style.pointerEvents = 'none'; // tijdens het wegschuiven meteen verder kunnen
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      setTimeout(() => layer.remove(), reduceMotion() ? 0 : 380);
      opts.onClose && opts.onClose(result);
    },
  };
  const opened = performance.now();
  scrim.addEventListener('click', () => { if (performance.now() - opened > 400) api.close(); }); // dubbeltik sluit niet meteen
  build(api);
  layers().append(layer);
  stack.push(api);
  frame(() => { sheet.classList.add('on'); scrim.classList.add('on'); });
  dragToClose(sheet, body, api);
  return api;
}

function dragToClose(sheet, body, api) {
  let y0 = null, dy = 0, t0 = 0, active = false;
  sheet.addEventListener('touchstart', (e) => {
    if (e.target.closest('input,textarea,.etrk .hd,.noswipe')) return;
    if (body.scrollTop > 0) return;
    y0 = e.touches[0].clientY; t0 = performance.now(); dy = 0; active = false;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (!active && dy > 8 && body.scrollTop <= 0) { active = true; sheet.classList.add('drag'); }
    if (active) {
      e.preventDefault();
      sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
    }
  }, { passive: false });
  const end = () => {
    if (y0 == null) return;
    const v = dy / Math.max(1, performance.now() - t0);
    sheet.classList.remove('drag');
    sheet.style.transform = '';
    if (active && (dy > 120 || v > 0.6)) api.close();
    y0 = null; active = false;
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}

/** Schermvullende laag (bijv. zoeken, camera). mode: 'slide' | 'fade' */
export function openFull(build, { mode = 'fade', onClose } = {}) {
  const el = h('div', { class: 'full ' + (mode === 'fade' ? 'fade' : ''), role: 'dialog', 'aria-modal': 'true' });
  let closed = false;
  const api = {
    el,
    close(result) {
      if (closed) return; closed = true;
      el.classList.remove('on');
      el.style.pointerEvents = 'none';
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      setTimeout(() => el.remove(), reduceMotion() ? 0 : 350);
      onClose && onClose(result);
    },
  };
  build(api);
  layers().append(el);
  stack.push(api);
  frame(() => el.classList.add('on'));
  return api;
}

/** iOS-achtige action sheet. actions: [{label, danger, bold, fn}] */
export function actionSheet({ title, message, actions, cancel = 'Annuleer' }) {
  return new Promise((resolve) => {
    const scrim = h('div', { class: 'scrim' });
    const grp = h('div', { class: 'grp' });
    if (title || message) grp.append(h('div', { class: 'msg' }, title ? h('b', null, title) : null, message || ''));
    const box = h('div', { class: 'asheet', role: 'alertdialog' }, grp);
    const layer = h('div', { style: 'position:absolute;inset:0;z-index:40' }, scrim, box);
    const close = (val) => {
      box.classList.remove('on'); scrim.classList.remove('on');
      layer.style.pointerEvents = 'none';
      setTimeout(() => layer.remove(), 300);
      resolve(val);
    };
    actions.forEach((a, i) => grp.append(h('button', { class: (a.danger ? 'danger ' : '') + (a.bold ? 'bold' : ''), onclick: () => { close(i); a.fn && a.fn(); } }, a.label)));
    if (cancel) box.append(h('div', { class: 'grp' }, h('button', { class: 'bold', onclick: () => close(-1) }, cancel)));
    scrim.addEventListener('click', () => close(-1));
    layers().append(layer);
    frame(() => { box.classList.add('on'); scrim.classList.add('on'); });
  });
}

export function closeAll() { [...stack].reverse().forEach((s) => s.close()); }
