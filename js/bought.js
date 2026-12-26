// Pop-up 'Gekocht': de hoes ligt aan de horizon en de plaat komt erachter op, zoals in het logo.
import { h, svg, icon, reduceMotion } from './util.js';
import { coverEl } from './common.js';
import { bookCover } from './books.js';
import { openPop } from './sheet.js';
import { sizeFor } from './store.js';

const RECORD = '<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="100" fill="#1D1D1F"/><g fill="none" stroke="rgba(255,255,255,.14)"><circle cx="100" cy="100" r="84"/><circle cx="100" cy="100" r="70"/><circle cx="100" cy="100" r="56"/></g><path d="M33.3 61.5A77 77 0 0 1 61.5 33.3M148.3 59.5A63 63 0 0 1 162 89.1" fill="none" stroke="#8E8E93" stroke-width="4" stroke-linecap="round"/><circle cx="100" cy="100" r="28" fill="#C8901A"/></svg>';
// Bij een boek komt de zon zelf op
const SUN = '<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="100" fill="#E9B44C"/><circle cx="100" cy="100" r="74" fill="#F0C56F"/></svg>';
const SINK = 420; // ms waarin de plaat weer ondergaat (gelijk aan .bought.undo in app.css)

/** onView: bekijk de plaat of het boek (`book`). onUndo: zet hem terug op de wishlist. */
export function showBought(album, { onView, onUndo, book }) {
  openPop((p) => {
    let done = false;
    const once = (fn) => () => { if (!done) { done = true; fn(); } };
    p.el.classList.add('bought');
    p.el.setAttribute('aria-label', `Gekocht: ${album.title} van ${album.artist}`);
    p.el.append(
      h('div', { class: 'scene', 'aria-hidden': 'true' },
        h('div', { class: 'glow' }),
        h('div', { class: 'sky' }, h('div', { class: 'rec' }, svg(book ? SUN : RECORD))),
        h('div', { class: 'hz' }),
        h('div', { class: book ? 'sleeve bk-cover' : 'sleeve' }, (book ? bookCover : coverEl)(album, { size: sizeFor(152) }), h('span', { class: 'tick' }, icon('check')))),
      h('div', { class: 'info' },
        h('h2', null, 'Gekocht!'),
        h('b', null, album.title),
        h('span', { class: 'who one' }, album.artist),
        h('span', { class: 'since' }, 'Sinds vandaag in je collectie'),
        h('button', { class: 'btn gold', onclick: once(() => p.close()) }, 'Klaar'),
        h('div', { class: 'alt' },
          h('button', { onclick: once(() => { p.close(); onView(); }) }, book ? 'Bekijk boek' : 'Bekijk plaat'),
          h('button', { onclick: once(() => {
            p.el.classList.add('undo');
            setTimeout(() => { p.close(); onUndo(); }, reduceMotion() ? 0 : SINK);
          }) }, 'Toch niet gekocht'))));
  });
}
