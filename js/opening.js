// Openingsscherm: de plaat komt op als de zon (4,8 s) en de app verschijnt eronder. De opmaak staat in index.html.
const DURATION = 4850;
const el = document.querySelector('.opening');
const from = el ? -parseFloat(el.style.getPropertyValue('--from') || 0) : 0;

/** Hoe ver de opening is in ms, of null als hij voorbij is. */
export function openingAt() {
  const a = el?.isConnected && !el.style.opacity && el.querySelector('.base').getAnimations()[0];
  return a ? from + (a.currentTime || 0) : null;
}
export function playOpening() {
  if (!el) return;
  const t = setTimeout(() => el.remove(), DURATION - (openingAt() ?? 0));
  el.addEventListener('click', () => {
    clearTimeout(t);
    el.style.transition = 'opacity .2s'; el.style.opacity = 0;
    setTimeout(() => el.remove(), 220);
  });
}
/** Herlaadt de app voor een nieuwe versie; de opening gaat verder op `at` ms, of blijft weg bij 'skip'. */
export function reloadAt(at) {
  sessionStorage.setItem('vvh-opening', at === 'skip' ? at : String(Math.round(at)));
  location.reload();
}
