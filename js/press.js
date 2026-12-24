// Indrukeffect: een tegel zakt onder je vinger even in en veert terug als hij opengaat.
import { reduceMotion } from './util.js';

const HOLD = 50;    // ms wachten na aanraken, zodat vegen en scrollen niets indrukken
const DEPTH = 85;   // ms tot de tegel helemaal is ingezakt (gelijk aan .tile.press in app.css)
const SLOP = 8;     // px die een vinger mag trillen

let scrolled = -1e4;
addEventListener('scroll', () => { scrolled = performance.now(); }, { capture: true, passive: true });

/** Maakt el indrukbaar; open() volgt zodra de tegel is ingezakt, dus na hooguit DEPTH ms. */
export function pressable(el, open) {
  let timer, x0 = 0, y0 = 0, downAt = 0, opening = false;
  const down = () => { clearTimeout(timer); if (!downAt) { downAt = performance.now(); el.classList.add('press'); } };
  const up = () => { clearTimeout(timer); if (!opening) { downAt = 0; el.classList.remove('press'); } };

  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || opening) return;
    x0 = e.clientX; y0 = e.clientY;
    clearTimeout(timer);
    // Een vinger die een rollende lijst stilzet, drukt niets in
    if (performance.now() - scrolled > 100) timer = setTimeout(down, HOLD);
  });
  el.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > SLOP) up(); });
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') up(); });
  // De klik komt vlak na het loslaten; blijft hij uit, dan veert de tegel gewoon terug
  el.addEventListener('pointerup', () => { clearTimeout(timer); timer = setTimeout(up, 60); });
  el.addEventListener('click', () => {
    if (opening) return;
    down();
    opening = true;
    const wait = reduceMotion() ? 0 : Math.max(0, DEPTH - (performance.now() - downAt));
    setTimeout(() => { opening = false; up(); open(); }, wait);
  });
}

const LONG = 500; // ms, zoals iOS

/** Ingedrukt houden roept fn(e) aan, met e van het neerzetten van de vinger. De klik bij het loslaten telt niet mee, ook niet op wat er intussen onder je vinger is verschenen. */
export function holdable(el, fn) {
  let timer, x0 = 0, y0 = 0;
  const stop = () => clearTimeout(timer);
  const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const released = () => {
    for (const t of ['pointerup', 'pointercancel']) removeEventListener(t, released, true);
    setTimeout(() => removeEventListener('click', eat, true), 80); // de klik komt vlak na het loslaten
  };
  el.addEventListener('pointerdown', (e) => {
    stop();
    if (!e.isPrimary || e.button) return;
    x0 = e.clientX; y0 = e.clientY;
    timer = setTimeout(() => {
      addEventListener('click', eat, true);
      for (const t of ['pointerup', 'pointercancel']) addEventListener(t, released, true);
      fn(e);
    }, LONG);
  });
  el.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > SLOP) stop(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
