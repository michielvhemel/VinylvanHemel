// Meet hoe vlot de app opent, voor Ontwikkelaarsinfo.
export const startup = { ready: 0, hitch: 0 };

/** Houdt de langste hapering tijdens de opening bij, in ms. */
export function watchHitches(until = 11500) {
  let last = 0;
  const tick = (now) => {
    if (document.hidden) return; // op de achtergrond staat alles stil, dat is geen hapering
    if (last) startup.hitch = Math.max(startup.hitch, now - last);
    last = now;
    if (now < until) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
/** Aanroepen zodra de platen getekend zijn. */
export const markReady = () => requestAnimationFrame(() => { startup.ready = performance.now(); });
