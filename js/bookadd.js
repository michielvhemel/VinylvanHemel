// Boek toevoegen aan je collectie of wishlist: zoeken op titel, schrijver of ISBN, of zelf invullen. De tegenhanger van js/add.js.
import { h, icon, recHalf, debounce, loader, emptyState, toast, searchField, recentList } from './util.js';
import { state, onChange, newBook, addBook, bookById, haveBook, addBookWish, onBookWishlist, addRecent } from './store.js';
import { openSheet, actionSheet } from './sheet.js';
import { storeImage } from './api.js';
import { searchBooks, isISBN } from './bookfind.js';
import { bookCover, changeBookCover, openBook, openBookWish, ratioOf } from './books.js';
import { failed, wishBtn } from './add.js';
import { onWishlistTab, buyBook } from './panorama.js';
import { openCamera } from './camera.js';

// Twee keer tikken terwijl het boek nog wordt opgehaald, geeft toch één boek
const adding = new Map();
export function addResult(r, kind) {
  if (!adding.has(r.key)) adding.set(r.key, fetchAndAdd(r, kind).finally(() => adding.delete(r.key)));
  return adding.get(r.key);
}
/** Vraagt of een boek dat er al is er nog een keer bij mag. Geeft true bij ja. */
export async function askDoubleBook(b) {
  return await actionSheet({ title: 'Je hebt dit boek al', message: `${b.title} van ${b.artist} staat in je collectie.`, actions: [
    { label: 'Toch toevoegen' }, { label: 'Bekijk je boek', bold: true, fn: () => openBook(b.id) }] }) === 0;
}
async function fetchAndAdd(r, kind) {
  // Doet de omslag het niet, dan die van een andere uitgave
  let img = {};
  for (const x of [r, ...(r.others || []).slice(0, 2)]) { if (x.cover) img = await storeImage(x.cover); if (img.blobId) break; }
  const pick = ({ title, artist, year, genre, url, appleBookId, olKey, isbn, publisher, pages, lang }) => ({ title, artist, year, genre, url, appleBookId, olKey, isbn, publisher, lang, pages: isbn ? pages : undefined });
  const fields = { ...pick(r), coverBlobId: img.blobId, coverUrl: img.blobId ? undefined : r.cover, coverSource: r.source, ratio: img.blobId ? await ratioOf(img.blobId) : undefined };
  const book = await (kind === 'w' ? addBookWish(fields) : addBook(newBook(fields)));
  navigator.storage?.persist?.().catch(() => {});
  return book;
}

const rows = new Set();
onChange((what) => {
  if (!['books', 'bookWishes', 'all'].includes(what)) return;
  for (const ref of rows) { const draw = ref.deref(); if (draw) draw(); else rows.delete(ref); }
});
/** Resultaatregel met knoppen Collectie / Wishlist, net als bij platen. */
export function bookRow(r, { onAdded, tag } = {}) {
  const acts = h('div', { class: 'acts' });
  let busy = false, mine;
  const draw = () => {
    if (busy) return;
    const b = bookById(mine) || haveBook(r.title, r.artist), w = onBookWishlist(r.title, r.artist), here = onWishlistTab();
    const done = (text, onclick) => h('button', { class: 'done', onclick }, text);
    if (b) acts.replaceChildren(done('✓ In collectie', () => openBook(b.id)));
    else if (w) {
      const got = h('button', { class: `btn ${here ? 'soft' : 'gold'}`, onclick: () => buyBook(w) }, 'Gekocht'), on = done('✓ Op wishlist', () => openBookWish(w.id));
      acts.replaceChildren(...(here ? [on, got] : [got, on]));
    } else {
      acts.replaceChildren(...(here
        ? [wishBtn('Wishlist', () => run('w')), h('button', { class: 'have', 'aria-label': 'Heb ik al, zet in collectie', onclick: () => run('c') }, 'Heb ik al')]
        : [h('button', { class: 'btn gold', 'aria-label': `Zet ${r.title} in je collectie`, onclick: () => run('c') }, 'Collectie'), h('button', { class: 'btn soft', 'aria-label': `Zet ${r.title} op je wishlist`, onclick: () => run('w') }, 'Wishlist')]));
    }
  };
  const run = async (kind) => {
    busy = true;
    acts.replaceChildren(h('div', { class: 'riser', style: 'transform:scale(.7)' }, recHalf(48, 26, '#E9B44C')));
    try { const b = await addResult(r, kind); if (kind === 'c') mine = b.id; toast(`${b.title} staat ${kind === 'c' ? 'in je collectie' : 'op je wishlist'}`); onAdded?.(); } catch (e) { console.error(e); if (!e.told) toast('Dat lukte niet. Probeer het opnieuw.'); }
    busy = false; draw();
  };
  draw();
  acts.draw = draw;
  rows.add(new WeakRef(draw));
  return h('div', { class: 'rrow' }, bookCover({ coverUrl: r.thumb || r.cover }),
    h('div', { class: 'txt' }, h('b', { class: 'one' }, r.title), h('span', { class: 'one' }, [tag, r.artist, r.year].filter(Boolean).join(' · ')),
      r.isbn && h('span', { class: 'one' }, [r.publisher, r.lang].filter(Boolean).join(' · '))), acts);
}

export function openBookAdd(initial = '') {
  let input;
  openSheet((s) => {
    input = h('input', { type: 'search', placeholder: 'Titel, schrijver of ISBN', 'aria-label': 'Zoek een boek', enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off' });
    const field = searchField(input);
    const out = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
    let seq = 0, asked = '';
    const remember = (q) => { if (!isISBN(q)) addRecent(q, 'books'); };
    const again = (q) => { input.value = q; input.dispatchEvent(new Event('input')); input.blur(); go(q); remember(q); };
    const scan = (mode) => { s.close(); openCamera(mode, 'boek'); };
    const idle = () => out.replaceChildren(
      ...recentList(state.recentBooks, again),
      h('div', { class: 'tiles2' },
        h('button', { class: 'bigtile dark', onclick: () => scan('barcode') }, icon('barcode'), 'Scan barcode'),
        h('button', { class: 'bigtile', onclick: () => scan('hoes') }, icon('camera'), 'Foto van omslag')),
      h('p', { class: 'hint', style: 'margin:0' }, onWishlistTab()
        ? 'Zoek of scan een boek en zet het op je wishlist. Staat het al in je kast? Tik dan op ‘Heb ik al’.'
        : 'Typ een titel of schrijver, of scan de barcode achterop. Daarna kies je: in je collectie of op je wishlist.'));
    const label = (t) => h('span', { class: 'seclabel' }, t);
    const card = (list, q) => h('div', { class: 'card' }, ...list.map((r) => bookRow(r, { onAdded: () => remember(q) })));
    const go = async (q) => {
      q = asked = q.trim();
      const my = ++seq;
      if (q.length < 2) { idle(); return; }
      const own = h('button', { class: 'btn soft', onclick: () => { s.close(); openBookManual({ title: isISBN(q) ? '' : q }); } }, 'Zelf toevoegen');
      let shown = 0;
      const show = ({ results, author, count, fixed, busy, partial }) => {
        if (my !== seq) return;
        shown = results.length;
        const main = author ? results.slice(0, count) : results, rest = author ? results.slice(count) : [];
        out.replaceChildren(
          fixed && h('p', { class: 'hint', style: 'margin:0' }, `Bedoelde je ‘${fixed}’? Dit zijn die resultaten.`),
          label(author ? `Boeken van ${author}` : isISBN(q) ? 'Gevonden op ISBN' : 'Boeken'), card(main, q),
          rest.length && label('Ook gevonden'), rest.length && card(rest, q),
          h('p', { class: 'hint', role: 'status', style: 'margin:0' }, busy ? 'Ik zoek nog even verder in Open Library…'
            : partial ? 'Eén van de zoekdiensten gaf geen antwoord. Zoek zo nog eens als je boek er niet bij staat.' : 'Resultaten uit Apple Books en Open Library. Een andere omslag kies je later met het potlood.'),
          label('Staat het er niet bij?'), own);
      };
      out.replaceChildren(loader('Zoeken…'));
      try {
        const found = await searchBooks(q, show);
        if (my !== seq) return;
        if (found.results.length) show(found);
        else {
          out.replaceChildren(emptyState({ title: 'Niets gevonden', text: isISBN(q) ? 'Dit ISBN is niet bekend. Zoek op titel, of voeg het boek zelf toe.' : 'Probeer alleen de titel of alleen de schrijver, of scan de barcode.', button: 'Scan barcode', onclick: () => scan('barcode') }), own);
        }
      } catch (e) {
        console.error(e);
        if (my === seq && !shown) out.replaceChildren(failed(() => go(input.value), e), own);
      }
    };
    const deb = debounce(() => { if (input.value.trim() !== asked) go(input.value); }, 450);
    input.addEventListener('input', () => { if (input.value) deb(); else go(''); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); if (input.value.trim() !== asked) go(input.value); if (input.value.trim().length > 1) remember(input.value); } });
    s.body.append(h('div', { class: 'bar' }, h('h2', null, onWishlistTab() ? 'Boek op je wishlist' : 'Boek toevoegen'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))), field, out);
    if (initial) again(initial); else idle();
  }, { cls: 'white' });
  if (!initial) input.focus({ preventScroll: true });
}

/** Zelf een boek invullen, voor als geen enkele bron het kent. */
export function openBookManual({ title = '', isbn } = {}) {
  let cover = {}, busy = false;
  openSheet((s) => {
    const inp = {};
    const fld = (label, key, val = '', attrs = {}) => {
      inp[key] = h('input', { value: val, 'aria-label': label, autocomplete: 'off', autocorrect: 'off', ...attrs });
      return h('div', { class: 'fld' }, h('label', null, label), inp[key]);
    };
    const box = h('div', { class: 'alb-cover bk-cover', style: '--bh:170px' }, bookCover());
    const set = (c) => { cover = c; box.replaceChildren(bookCover({ coverBlobId: c.blobId, coverUrl: c.url, ratio: c.ratio })); };
    const add = async (kind) => {
      if (busy) return;
      const t = inp.title.value.trim(), artist = inp.artist.value.trim();
      if (!t || !artist) { toast(t ? 'Vul ook de schrijver in' : 'Vul ook de titel in'); (t ? inp.artist : inp.title).focus(); return; }
      if (kind === 'w' && onBookWishlist(t, artist)) { toast(`${t} staat al op je wishlist`); return; }
      busy = true;
      try {
        const have = haveBook(t, artist);
        if (have && !await askDoubleBook(have)) { busy = false; return; }
        const fields = { title: t, artist, year: parseInt(inp.year.value, 10) || undefined, isbn, coverBlobId: cover.blobId, coverUrl: cover.url, coverSource: cover.src, ratio: cover.ratio };
        if (kind === 'w') { await addBookWish(fields); s.close(); toast(`${t} staat op je wishlist`); return; }
        const b = await addBook(newBook(fields));
        s.close(); openBook(b.id); toast(`${b.title} staat in je collectie`);
      } catch (e) { console.error(e); busy = false; if (!e.told) toast('Dat lukte niet. Probeer het opnieuw.'); }
    };
    s.body.append(
      h('div', { class: 'bar' }, h('h2', null, onWishlistTab() ? 'Boek op je wishlist' : 'Zelf toevoegen'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))),
      h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px' }, box,
        h('button', { class: 'link', style: 'min-height:44px', onclick: () => changeBookCover(set, () => ({ title: inp.title.value.trim(), artist: inp.artist.value.trim() })) }, 'Omslag toevoegen')),
      h('div', { class: 'form' }, fld('Titel', 'title', title), fld('Schrijver', 'artist'), fld('Jaar', 'year', '', { inputmode: 'numeric', maxlength: '4' })),
      ...(onWishlistTab()
        ? [wishBtn('Zet op wishlist', () => add('w')), h('button', { class: 'have', onclick: () => add('c') }, 'Heb ik al, zet in collectie')]
        : [h('button', { class: 'btn gold', onclick: () => add('c') }, 'Zet in collectie'), h('button', { class: 'btn soft', onclick: () => add('w') }, 'Zet op wishlist')]),
      h('p', { class: 'hint', style: 'margin:0' }, 'Genre en uitgave vul je later aan met het potlood bij het boek.'));
  }, { cls: 'grey' });
}
