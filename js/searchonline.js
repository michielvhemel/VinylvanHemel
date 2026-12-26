// Online zoeken naar boeken én platen tegelijk, voor de ene zoekbalk en de camera bij Instellingen.
import { h, debounce } from './util.js';
import { haveBook, onBookWishlist, inCollection, onWishlist, addRecent } from './store.js';
import { actionSheet } from './sheet.js';
import { searchOnline } from './find.js';
import { searchBooks, isISBN } from './bookfind.js';
import { resultRow, openAdd, openManual, failed } from './add.js';
import { bookRow, openBookAdd, openBookManual } from './bookadd.js';
import { openCamera } from './camera.js';

const SHORT = 4;     // zoveel resultaten per soort; de rest staat achter 'Meer'
const PATIENCE = 2500; // zo lang wacht de ene soort op de andere

const KINDS = [
  { id: 'boek', label: 'Boeken', more: 'Meer boeken', search: (q, first) => searchBooks(q, first), row: bookRow, open: openBookAdd,
    known: (r) => haveBook(r.title, r.artist) || onBookWishlist(r.title, r.artist) },
  { id: 'plaat', label: 'Platen', more: 'Meer platen', search: (q) => (isISBN(q) ? { results: [], sure: false } : searchOnline(q)), row: resultRow, open: openAdd,
    known: (r) => inCollection(r.title, r.artist) || onWishlist(r.title, r.artist) },
];

/** Zelf invullen: eerst kiezen wat het is. */
export const askKind = (title = '') => actionSheet({ title: 'Wat wil je toevoegen?', actions: [
  { label: 'Een boek', fn: () => openBookManual({ title }) }, { label: 'Een plaat', fn: () => openManual({ title }) }] });

/** Het deel van het zoekscherm met wat je nog niet hebt: { el, ask(q, own), now() } */
export function mountOnline(close) {
  const el = h('div', { class: 'found' });
  let seq = 0, asked = null, wanted = '', hasOwn = false;
  const now = () => { if (wanted !== asked && wanted.length > 1) run(wanted); };
  const soon = debounce(now, 600);
  const leave = (fn) => () => { close(); fn(); };

  function run(q) {
    asked = q;
    const my = ++seq;
    const added = new Set(), order = []; // wat er staat, blijft op zijn plek
    const got = KINDS.map((K) => ({ K, done: false, error: null, found: null }));
    let waited = false;
    // Wat je al hebt staat hierboven bij je kast en hoeft hier niet nog eens. Staat daar niets, dan laten we alles zien.
    const list = (x) => (x.found?.results || []).filter((r) => !hasOwn || added.has(r.key) || !x.K.known(r));
    const part = (x, other) => {
      const rows = list(x).slice(0, !x.found.sure && other.found?.sure ? 2 : SHORT);
      return [h('span', { class: 'seclabel' }, x.K.label),
        h('div', { class: 'card' }, ...rows.map((r) => x.K.row(r, { onAdded: () => { added.add(r.key); if (!isISBN(q)) addRecent(q); } }))),
        h('button', { class: 'btn soft', onclick: leave(() => x.K.open(q)) }, x.K.more)];
    };
    const draw = () => {
      if (my !== seq) return;
      const busy = got.some((x) => !x.done), other = (x) => got.find((y) => y !== x);
      // Wat zeker past staat bovenaan, bij gelijke stand de boeken, net als bij de tabbladen. Kan de andere soort er nog
      // boven komen, dan wachten we daar even op, zodat er niets verspringt.
      got.filter((x) => !order.includes(x) && list(x).length && ((x === got[0] && x.found.sure) || other(x).done || order.length || waited))
        .sort((a, b) => !!b.found.sure - !!a.found.sure).forEach((x) => order.push(x));
      const shown = order.filter((x) => list(x).length);
      const errors = got.filter((x) => x.error);
      if (!busy && errors.length === got.length) { el.replaceChildren(failed(() => run(q), errors[0].error)); return; }
      const nothing = !busy && !shown.length;
      const note = busy ? (shown.length ? 'Ik zoek nog even verder…' : 'Zoeken naar boeken en platen…')
        : errors.length ? `${errors[0].K.label} zoeken lukte nu niet. Probeer het zo nog eens.`
          : nothing ? `${hasOwn ? 'Verder niets' : 'Niets'} gevonden. Probeer een andere spelling, of scan de barcode.` : null;
      el.replaceChildren(h('h2', { class: 'part' }, 'Online gevonden'),
        ...shown.flatMap((x) => part(x, other(x))),
        note && h('p', { class: 'hint', role: 'status', style: 'margin:0' }, note),
        nothing && h('button', { class: 'btn soft', onclick: leave(() => openCamera('barcode', 'alles')) }, 'Scan barcode'),
        !busy && h('button', { class: 'btn soft', onclick: leave(() => askKind(isISBN(q) ? '' : q)) }, 'Zelf toevoegen'));
    };
    draw();
    setTimeout(() => { waited = true; if (got.some((x) => !x.done)) draw(); }, PATIENCE);
    for (const x of got) {
      Promise.resolve(x.K.search(q, (r) => { x.found = r; draw(); }))
        .then((r) => { x.found = r; }, (e) => { console.warn(x.K.id, e); x.error = e; })
        .then(() => { x.done = true; draw(); });
    }
  }
  return {
    el, now,
    ask(q, own) {
      wanted = q.trim();
      hasOwn = own;
      if (wanted === asked) return;
      seq++; asked = null; // het vorige antwoord hoort niet meer bij wat er nu staat
      if (wanted.length < 2) { el.replaceChildren(); return; }
      el.replaceChildren(h('p', { class: 'hint', role: 'status', style: 'margin:0' }, 'Zoeken naar boeken en platen…'));
      soon();
    },
  };
}

/** Voor de camera: boeken en platen om en om in één lijst. Is de ene soort zeker, dan wachten we niet lang op de andere. */
export async function searchBoth(q) {
  const res = [null, null], errors = [];
  await new Promise((ready) => {
    let left = 2;
    [searchBooks(q), searchOnline(q)].forEach((p, i) => p.then((r) => { res[i] = r; if (r.sure) setTimeout(ready, PATIENCE); }, (e) => { console.warn(e); errors.push(e); })
      .then(() => { if (!--left) ready(); }));
  });
  if (errors.length === 2) throw errors[0];
  const [books, albums] = [(res[0]?.results || []).slice(0, 12).map((r) => ({ ...r, isBook: true })), (res[1]?.results || []).slice(0, 12)];
  const results = [];
  for (let i = 0; i < Math.max(books.length, albums.length); i++) results.push(...[books[i], albums[i]].filter(Boolean));
  return { results, sure: !!(res[0]?.sure || res[1]?.sure), more: res[1]?.more, failed: errors.length > 0 };
}
