// Boeken: de boekpagina, bewerken en verwijderen. Zelfde opbouw als js/album.js.
import { h, svg, icon, ratingEl, fmtDate, fmtPrice, toast, pickFile, parsePrice, loader } from './util.js';
import { bookById, saveBook, removeBook, bookWishById, removeBookWish, putBlob, delBlob, blobURL, sizeFor, onChange, draftNote } from './store.js';
import { coverEl } from './common.js';
import { openSheet, actionSheet } from './sheet.js';
import { downscale, storeImage } from './api.js';
import { searchBooks } from './bookfind.js';
import { openBookAdd } from './bookadd.js';
import { tint } from './color.js';
import { buyBook } from './panorama.js';

/** Omslag in zijn eigen verhouding. Is die nog niet bekend, dan volgt hij zodra de afbeelding er is. */
export function bookCover(b = {}, opts) {
  const el = coverEl(b, opts);
  el.classList.add('bk');
  if (b.ratio) el.style.setProperty('--ar', b.ratio);
  else el.addEventListener('load', ({ target: i }) => { if (i.naturalHeight > 1) el.style.setProperty('--ar', shape(i.naturalWidth, i.naturalHeight)); }, true);
  return el;
}
const shape = (w, hh) => Math.min(1.1, Math.max(0.5, +(w / hh).toFixed(3)));
/** Breedte gedeeld door hoogte van een bewaarde omslag */
export async function ratioOf(blobId) {
  const i = new Image();
  i.src = await blobURL(blobId, true);
  try { await i.decode(); return shape(i.naturalWidth, i.naturalHeight); } catch { return undefined; }
}

// Een opengeslagen boekje: de tegenhanger van het halve plaatje. Omslag, blad en leeslint.
const OPEN_BOOK = '<svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true"><path d="M16.200 4C13 1.300 8 .6 3.500 1.500A2 2 0 0 0 2 3.500V14.800C7 13.900 12.700 14.500 16.200 17.200zM17.800 4C21 1.300 26 .6 30.500 1.500A2 2 0 0 1 32 3.500V14.800C27 13.900 21.300 14.500 17.800 17.200z" fill="#1D1D1F"/><path d="M22.500 1.600L26.500 1.200V9L24.500 7.400L22.500 9.200z" fill="#C8901A"/></svg>';
/** Vijf boekjes met halve punten; de bediening is die van de plaatjes. */
function bookRating(value, onchange) {
  const el = ratingEl(value, onchange);
  el.classList.add('books');
  el.querySelectorAll('.disc').forEach((d) => { d.firstChild.replaceWith(svg(OPEN_BOOK)); d.lastChild.replaceChildren(svg(OPEN_BOOK)); });
  return el;
}

let lastTab = 0;
export function openBook(id) {
  if (!bookById(id)) return;
  let off;
  openSheet((s) => {
    const render = () => {
      const b = bookById(id);
      if (!b) { s.close(); return; }
      s.body.replaceChildren(...bookView(b, s, render));
      tint(s.el, b);
    };
    render();
    off = onChange(() => { if (!bookById(id)) s.close(); });
  }, { cls: 'wide', onClose: () => off?.() });
}

function bookView(b, s, rerender) {
  const bar = h('div', { class: 'bar' },
    h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten (of veeg omlaag)', onclick: () => s.close() }, icon('down')),
    h('span', { style: 'display:flex;gap:8px' },
      h('button', { class: 'rbtn glass', 'aria-label': 'Delen', onclick: () => share(b) }, icon('share')),
      h('button', { class: 'rbtn glass', 'aria-label': 'Alles van dit boek bewerken', onclick: () => openBookEdit(b.id, rerender) }, icon('pencil'))));
  const head = headOf(b);
  const rating = bookRating(b.rating, (v) => { const f = bookById(b.id); if (f) { f.rating = v; saveBook(f, { silent: true }).catch(console.error); } });
  const names = ['Info', 'Notities', 'Uitgave'];
  const content = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const seg = h('div', { class: 'seg', role: 'tablist' });
  const pick = (i) => {
    lastTab = i;
    [...seg.children].forEach((x, k) => x.setAttribute('aria-selected', String(k === i)));
    content.replaceChildren(...[infoTab, notesTab, editionTab][i](bookById(b.id) || b));
  };
  names.forEach((n, i) => seg.append(h('button', { role: 'tab', onclick: () => pick(i) }, n)));
  pick(lastTab);
  return [h('div', { class: 'side' }, bar, h('div', { class: 'alb-cover bk-cover' }, bookCover(b, { alt: `Omslag van ${b.title}`, size: sizeFor(125) })), head, rating),
    h('div', { class: 'main' }, seg, content)];
}
/** Titel, schrijver, genre en jaar, met de link naar de bron */
function headOf(b) {
  const text = [b.genre, b.year].filter(Boolean).join(' · ');
  return h('div', { class: 'alb-head' },
    h('h1', { class: 'one' }, b.title || 'Zonder titel'),
    h('button', { class: 'artist one', 'aria-label': `Zoek boeken van ${b.artist}`, onclick: () => openBookAdd(b.artist) }, b.artist),
    h('span', { class: 'muted', style: 'font-size:13px' }, b.url && text ? text + ' · ' : text || (b.url ? null : ' '),
      b.url && h('a', { class: 'amlink', href: b.url, target: '_blank', rel: 'noopener', 'aria-label': `${b.title} openen in ${siteOf(b)}` }, `${siteOf(b)} ↗`)));
}
const siteOf = (b) => (/apple\.com/.test(b.url) ? 'Apple Books' : 'Open Library');
function share(b) {
  const text = `${b.artist} – ${b.title}`;
  if (navigator.share) navigator.share({ title: b.title, text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast('Gekopieerd'));
}

const kv = (rows) => h('div', { class: 'card' }, ...rows.map(([k, v]) => h('div', { class: 'kv' }, h('span', { class: 'k' }, k), h('span', { class: 'v one' }, v || '–'))));
const infoTab = (b) => [kv([['Jaar', b.year], ['Genre', b.genre], ['Aankoopdatum', fmtDate(b.purchaseDate)], ['Aankoopplek', b.purchasePlace], ['Prijs', fmtPrice(b.price)], ['Toegevoegd', fmtDate(b.addedAt)]])];
const editionTab = (b) => [kv([['Uitgeverij', b.publisher], ['Taal', b.lang], ['Pagina’s', b.pages], ['ISBN', b.isbn]]),
  h('div', { class: 'hint' }, 'Uitgave is optioneel. Scan bij het toevoegen de barcode en de app vult in wat bekend is, of doe het zelf met het potlood.')];
function notesTab(b) {
  const ta = h('textarea', { class: 'note', 'aria-label': 'Notities', placeholder: 'Schrijf iets over dit boek…' });
  ta.value = b.notes || '';
  const hint = h('div', { class: 'hint', role: 'status' }, 'Wordt automatisch bewaard.');
  let timer, dirty = false;
  const save = async () => {
    clearTimeout(timer);
    const f = bookById(b.id);
    if (!dirty || !f) return;
    dirty = false;
    f.notes = ta.value;
    try {
      await saveBook(f, { silent: true });
      if (!dirty) draftNote();
      hint.textContent = 'Wordt automatisch bewaard.';
    } catch (e) {
      console.error(e);
      dirty = true;
      hint.textContent = 'Nog niet bewaard. Maak ruimte vrij op je iPhone en typ daarna verder.';
    }
  };
  ta.addEventListener('input', () => { dirty = true; draftNote(b.id, ta.value); clearTimeout(timer); timer = setTimeout(save, 400); });
  ta.addEventListener('blur', save);
  return [ta, hint];
}

// ---------- Omslag kiezen ----------
/** Omslagen van alle uitgaven die online te vinden zijn; onPick krijgt { cover } van je keuze. */
function chooseCover(title, artist, onPick) {
  openSheet((s) => {
    const box = h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, loader('Omslagen zoeken…'));
    s.body.append(h('div', { class: 'bar' }, h('h2', { class: 'one' }, 'Kies een omslag'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))), box);
    searchBooks(`${title} ${artist}`).then(({ results }) => {
      const all = results.slice(0, 4).flatMap((r) => [r, ...r.others]).filter((r) => r.cover).slice(0, 24);
      box.replaceChildren(all.length ? h('div', { class: 'pickcover' }, ...all.map((r) => h('button', { 'aria-label': `Omslag van ${r.title}`, onclick: () => { s.close(); onPick(r); } }, bookCover({ coverUrl: r.thumb || r.cover }))))
        : h('p', { class: 'hint', style: 'margin:0' }, 'Geen omslagen gevonden. Maak een foto van je boek.'));
    }).catch((e) => { console.warn(e); box.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, 'De zoekdiensten geven nu geen antwoord. Probeer het zo opnieuw.')); });
  }, { cls: 'white' });
}
/** Vraagt hoe je de omslag wilt vervangen; set krijgt { blobId, ratio } of { url } */
export function changeBookCover(set, about) {
  const photo = async (capture) => {
    const f = await pickFile('image/*', capture);
    if (!f) return;
    try { const blobId = await putBlob(await downscale(f, 1200)); set({ blobId, ratio: await ratioOf(blobId), src: 'foto' }); } catch (e) { console.error(e); toast('Die foto kan ik niet openen'); }
  };
  actionSheet({ title: 'Wijzig omslag', actions: [
    { label: 'Maak foto', fn: () => photo('environment') }, { label: 'Kies foto', fn: () => photo() },
    { label: 'Kies een andere omslag online', fn: () => {
      const { title, artist } = about();
      if (!title) { toast('Vul eerst de titel in'); return; }
      chooseCover(title, artist, async (r) => {
        toast('Omslag ophalen…');
        const st = await storeImage(r.cover);
        set({ ...st, ratio: st.blobId && await ratioOf(st.blobId), src: r.source });
      });
    } }] });
}

// ---------- Bewerken ----------
export function openBookEdit(id, onDone) {
  const b = bookById(id);
  if (!b) return;
  let cover = null, kept = false, busy = false, sheet, done, dirty = () => false;
  const drop = () => { if (cover?.blobId) delBlob(cover.blobId).catch(console.warn); };
  sheet = openSheet((s) => {
    const inp = {};
    const fld = (label, key, attrs = {}, val = b[key]) => {
      inp[key] = h('input', { value: val ?? '', 'aria-label': label, ...attrs });
      return h('div', { class: 'fld' }, h('label', null, label), inp[key]);
    };
    const box = h('div', { class: 'alb-cover bk-cover', style: '--bh:150px' }, bookCover(b));
    const set = (c) => { drop(); cover = c; box.replaceChildren(bookCover({ coverBlobId: c.blobId, coverUrl: c.url, ratio: c.ratio })); };
    const text = (k) => inp[k].value.trim() || undefined, number = (k) => parseInt(inp[k].value, 10) || undefined;
    const form = () => ({
      title: text('title') || 'Zonder titel', artist: text('artist') || 'Onbekende schrijver', year: number('year'), genre: text('genre'),
      purchaseDate: text('purchaseDate'), purchasePlace: text('purchasePlace'), price: parsePrice(inp.price.value),
      publisher: text('publisher'), lang: text('lang'), pages: number('pages'), isbn: text('isbn'),
    });
    let before;
    const changes = () => Object.fromEntries(Object.entries(form()).filter(([k, v]) => v !== before[k]));
    dirty = () => !!cover || Object.keys(changes()).length > 0;
    done = async () => {
      const cur = bookById(id);
      if (busy || !cur) return;
      busy = true;
      const next = changes(), old = cur.coverBlobId;
      if (cover) Object.assign(next, { coverBlobId: cover.blobId, coverUrl: cover.url, coverSource: cover.src, ratio: cover.ratio });
      const undo = Object.fromEntries(Object.keys(next).map((k) => [k, cur[k]]));
      try { await saveBook(Object.assign(cur, next)); } catch (e) { // het venster blijft open, zodat er niets verloren gaat
        console.error(e); Object.assign(cur, undo); busy = false; return;
      }
      kept = true;
      if (cover && old && old !== cover.blobId) await delBlob(old);
      s.close();
      onDone?.();
    };
    s.el.classList.add('grey');
    s.body.append(
      h('div', { class: 'navbar', style: 'padding:0;margin-top:-8px' },
        h('button', { onclick: () => s.dismiss() }, 'Annuleer'), h('span', { class: 'ttl' }, 'Bewerken'), h('button', { class: 'done', onclick: () => done() }, 'Gereed')),
      h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px' }, box,
        h('button', { class: 'link', style: 'min-height:44px', onclick: () => changeBookCover(set, () => ({ title: text('title'), artist: text('artist') || '' })) }, 'Wijzig omslag')),
      h('div', { class: 'form' }, fld('Titel', 'title'), fld('Schrijver', 'artist')),
      h('div', { class: 'form' }, fld('Jaar', 'year', { inputmode: 'numeric' }), fld('Genre', 'genre'),
        fld('Gekocht', 'purchaseDate', { type: 'date' }), fld('Bij', 'purchasePlace'), fld('Prijs (€)', 'price', { inputmode: 'decimal' }, b.price != null ? String(b.price).replace('.', ',') : '')),
      h('div', { class: 'seclabel' }, 'Uitgave (optioneel)'),
      h('div', { class: 'form' }, fld('Uitgeverij', 'publisher'), fld('Taal', 'lang'), fld('Pagina’s', 'pages', { inputmode: 'numeric' }), fld('ISBN', 'isbn', { inputmode: 'numeric' })),
      h('button', { class: 'btn red', style: 'margin-top:12px', onclick: async () => {
        const i = await actionSheet({ message: 'Dit boek met notities en omslag wordt verwijderd.', actions: [{ label: 'Verwijder boek', danger: true }] });
        if (i === 0) { s.close(); await dropBook(b); }
      } }, 'Verwijder boek uit collectie'));
    before = form();
  }, {
    cls: 'grey',
    onClose: () => { if (!kept) drop(); },
    beforeClose: () => {
      if (!dirty()) return true;
      actionSheet({ title: 'Wijzigingen bewaren?', message: 'Je hebt iets aan dit boek aangepast.', cancel: 'Verder bewerken', actions: [
        { label: 'Bewaar', bold: true, fn: () => done() }, { label: 'Niet bewaren', danger: true, fn: () => sheet.close() }] });
      return false;
    },
  });
}

// ---------- Verwijderen ----------
async function dropBook({ id }) {
  const title = bookById(id)?.title;
  const undo = await removeBook(id);
  if (undo) toast(`${title} is uit je collectie verwijderd`, { label: 'Ongedaan maken', fn: () => undo().catch(console.error) });
}
/** Vraagt of het boek weg mag; komt op bij ingedrukt houden. */
export function askDropBook(b) {
  actionSheet({ title: b.title, message: b.artist, actions: [{ label: 'Verwijder uit collectie', danger: true, fn: () => dropBook(b).catch(console.error) }] });
}

// ---------- Op de wishlist ----------
/** Haalt een boek van de wishlist; in de melding maak je dat ongedaan. */
export async function dropBookWish(w) {
  const undo = await removeBookWish(w.id);
  if (undo) toast(`${w.title} is van je wishlist gehaald`, { label: 'Ongedaan maken', fn: () => undo().catch(console.error) });
}
export function openBookWish(id) {
  const w = bookWishById(id);
  if (!w) return;
  openSheet((s) => {
    s.body.append(
      h('div', { class: 'side' }, h('div', { class: 'bar' }, h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('down')), h('span', { class: 'chip', style: 'background:#FCF1F3;color:#1d1d1f' }, 'Op je wishlist')),
        h('div', { class: 'alb-cover bk-cover' }, bookCover(w, { alt: `Omslag van ${w.title}`, size: sizeFor(125) })), headOf(w)),
      h('div', { class: 'main' },
        h('button', { class: 'btn gold', style: 'margin-top:12px', onclick: () => { s.close(); buyBook(w); } }, 'Gekocht: zet in collectie'),
        h('button', { class: 'btn red', onclick: () => { s.close(); dropBookWish(w).catch(console.error); } }, 'Verwijder van wishlist')));
  }, { cls: 'white wide' });
}
