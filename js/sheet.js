// Sheets, schermen en action sheets.
import { h, reduceMotion } from './util.js';

const layers = () => document.getElementById('layers');
const stack = [];
export const topLayer = () => stack[stack.length - 1];
export const layerBelow = (api) => stack[stack.indexOf(api) - 1];

// Ligt er een venster stil bovenop, dan hoeft het glas eronder niet te rekenen (.under in css/app.css).
// Zodra het venster beweegt, staat het glas er weer.
const settled = new Set();
function settle(api, still) {
  if (still) settled.add(api); else settled.delete(api);
  document.getElementById('app').classList.toggle('under', settled.size > 0);
}

function frame(cb) { requestAnimationFrame(() => requestAnimationFrame(cb)); }

/**
 * Sheet die van onder opkomt. Veeg omlaag om te sluiten: vanaf het grijze balkje altijd,
 * elders als de inhoud helemaal bovenaan staat.
 * opts: { cls: 'white'|'grey', onClose, beforeClose }
 * `beforeClose` geldt als de gebruiker zelf sluit (ernaast tikken, omlaag vegen, `dismiss`): geeft hij false, dan blijft de sheet open.
 * Geeft { el, body, close } terug.
 */
export function openSheet(build, opts = {}) {
  const scrim = h('div', { class: 'scrim' });
  const body = h('div', { class: 'body' });
  const sheet = h('div', { class: 'sheet ' + (opts.cls || ''), role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'grab', 'aria-hidden': 'true' }), body);
  const layer = h('div', { style: 'position:absolute;inset:0' }, scrim, sheet);
  let closed = false, rest;
  const api = {
    el: sheet, body, layer,
    /** Het venster komt in beweging, of schuift naar zijn plek en ligt daarna stil */
    moving() { clearTimeout(rest); settle(api, false); },
    landing() { clearTimeout(rest); rest = setTimeout(() => settle(api, true), 420); },
    close(result) {
      if (closed) return; closed = true;
      api.moving();
      sheet.classList.remove('on'); scrim.classList.remove('on');
      layer.style.pointerEvents = 'none'; // tijdens het wegschuiven meteen verder kunnen
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      setTimeout(() => layer.remove(), reduceMotion() ? 0 : 380);
      opts.onClose && opts.onClose(result);
    },
  };
  api.dismiss = () => { if (!opts.beforeClose || opts.beforeClose()) api.close(); };
  const opened = performance.now();
  scrim.addEventListener('click', () => { if (performance.now() - opened > 400) api.dismiss(); }); // dubbeltik sluit niet meteen
  build(api);
  layers().append(layer);
  stack.push(api);
  frame(() => { sheet.classList.add('on'); scrim.classList.add('on'); });
  api.landing();
  dragToClose(sheet, body, api);
  return api;
}

const GRAB_ZONE = 44; // px vanaf de bovenrand; ruim genoeg voor een vinger op het grijze balkje

function dragToClose(sheet, body, api) {
  let y0 = null, dy = 0, t0 = 0, active = false, grabbed = false;
  sheet.addEventListener('touchstart', (e) => {
    y0 = null;
    if (e.touches.length > 1 || e.target.closest('.etrk .hd,.noswipe')) return;
    const y = e.touches[0].clientY;
    grabbed = y - sheet.getBoundingClientRect().top <= GRAB_ZONE;
    if (!grabbed && (body.scrollTop > 0 || e.target.closest('input,textarea'))) return;
    y0 = y; t0 = performance.now(); dy = 0; active = false;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (grabbed && !active) {
      if (dy < 0 && body.scrollTop > 0) { y0 = null; return; } // omhoog vegen blijft gewoon scrollen
      if (dy > 0 && e.cancelable) e.preventDefault(); // meteen, anders begint de inhoud te scrollen
    }
    if (!active && dy > 8 && (grabbed || body.scrollTop <= 0)) { active = true; api.moving(); sheet.classList.add('drag'); }
    if (active) {
      if (e.cancelable) e.preventDefault();
      sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
    }
  }, { passive: false });
  const end = () => {
    if (y0 == null) return;
    const v = dy / Math.max(1, performance.now() - t0);
    sheet.classList.remove('drag');
    sheet.style.transform = '';
    if (active) {
      api.landing(); // ook als sluiten niet doorgaat; sluit hij wel, dan zet close() dit weer uit
      if (dy > 120 || v > 0.6) api.dismiss();
    }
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

/** Pop-up midden op het scherm. Tik ernaast om te sluiten. */
export function openPop(build) {
  const scrim = h('div', { class: 'scrim' });
  const el = h('div', { class: 'pop', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
  const layer = h('div', { class: 'poplayer' }, scrim, el);
  let closed = false;
  const api = {
    el,
    close() {
      if (closed) return; closed = true;
      el.classList.remove('on'); scrim.classList.remove('on');
      layer.style.pointerEvents = 'none';
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      setTimeout(() => layer.remove(), reduceMotion() ? 0 : 300);
    },
  };
  const opened = performance.now();
  scrim.addEventListener('click', () => { if (performance.now() - opened > 400) api.close(); }); // dubbeltik sluit niet meteen
  build(api);
  document.activeElement?.blur?.(); // toetsenbord weg
  layers().append(layer);
  stack.push(api);
  frame(() => { el.classList.add('on'); scrim.classList.add('on'); el.focus({ preventScroll: true }); });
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
