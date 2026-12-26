// De schrijver op de boekpagina: foto, 'Jouw smaak' en leestip. De opmaak komt van js/artist.js en js/tastecard.js.
import { h, svg, nowISO, sleep } from './util.js';
import { state, bookById, authorOf, booksOfAuthor, bookWishesOfAuthor, latestBookOf, saveAuthor, authorsChanged, onBookWishlist, delBlob } from './store.js';
import { storeImage } from './api.js';
import { addResult } from './bookadd.js';
import { bookCover, openBookWish, askDropBook } from './books.js';
import { photoMenu } from './artist.js';
import { entities, values, photoInfo, best, get, WD } from './artistphoto.js';
import { oeuvre, knownOeuvre, savedOeuvre, analyseBooks } from './oeuvre.js';
import { flat, samePerson } from './names.js';

// Een staand boekje: gevuld als je het hebt, een omtrek als je het mist
const spine = ({ owned, tip }) => svg(owned
  ? '<svg viewBox="0 0 20 20" aria-hidden="true"><rect class="v" x="4" y="1.500" width="12" height="17" rx="2"/><path class="g" d="M7 1.500v17"/><rect class="l" x="9.500" y="5" width="4" height="2.500" rx=".6"/></svg>'
  : `<svg viewBox="0 0 20 20" class="${tip ? 'tip' : 'no'}" aria-hidden="true"><rect class="o" x="4.600" y="2.100" width="10.800" height="15.800" rx="2"/>${tip ? '<rect class="l" x="8" y="5.500" width="4" height="2.500" rx=".6"/>' : ''}</svg>`);

const who = (name) => (booksOfAuthor({ name }).length ? state.authors.find((a) => samePerson(a.name, name)) || { name } : null);
const BOOKS = {
  who, skip: () => false, load: oeuvre, known: knownOeuvre, analyse: analyseBooks, mark: spine,
  wish: (tip, name) => onBookWishlist(tip.title, name), openWish: (id) => openBookWish(id),
  cover: (tip, wish) => bookCover(wish || { coverUrl: tip.thumb }),
  add: (tip, author) => addResult({ key: tip.id, olKey: tip.id, source: 'openlibrary', url: `https://openlibrary.org${tip.id}`, title: tip.title, artist: author.name, year: tip.year, cover: tip.cover }, 'w'),
  busy: (name) => `Alle boeken van ${name} erbij zoeken…`, count: (have, n) => `${have} van ${n} bekendste boeken`, mine: 'jouw boeken', service: 'Open Library',
  credit: () => ['Berekend uit onderwerpen en beoordelingen van ', h('a', { href: 'https://openlibrary.org', target: '_blank', rel: 'noopener' }, 'Open Library')],
};
export const AUTHOR = {
  of: (bookId) => authorOf(bookById(bookId)), id: (a) => a.name, taste: BOOKS,
  mine: booksOfAuthor, wishes: bookWishesOfAuthor, latest: latestBookOf,
  saved: savedOeuvre, analyse: analyseBooks, cover: (b) => bookCover(b, { size: true }), drop: (b) => askDropBook(b), openWish: (id) => openBookWish(id), changePhoto,
  words: ['boek', 'boeken'], now: 'Dit boek', photo: 'Wijzig foto van de schrijver', empty: 'Vul via het potlood een schrijver in, dan zie je hier je andere boeken.',
};

// ---------- Foto ----------
// Open Library kent het Wikidata-nummer van de schrijver; zo is het altijd de juiste persoon.
// Daarna gelden dezelfde regels als bij artiesten: alleen vrije foto's, met vermelding.
const RETRY_DAYS = 30;
function changePhoto(author, redraw) {
  photoMenu({ title: 'Foto van de schrijver', art: author, cover: 'Gebruik omslag', redraw, get: () => who(author.name), save: saveAuthor, find: () => findPhoto(author, true) });
}
async function findPhoto(author, replace) {
  const d = await oeuvre(author);
  let q = d.wikidata;
  if (!q && d.id) q = (await get(WD, { action: 'query', list: 'search', srlimit: '1', srprop: '', srsearch: `haswbstatement:P648=${d.id}` })).query.search[0]?.title;
  const files = q ? (await entities([q])).flatMap((e) => values(e, 'P18')) : [];
  const pick = files.length ? best(files, await photoInfo(files)) : null;
  const patch = { photoCheckedAt: nowISO() };
  if (pick) {
    const s = await storeImage(pick.url, 960);
    if (!s.blobId) throw new Error('foto'); // volgende keer opnieuw
    Object.assign(patch, { photoBlobId: s.blobId, photoCredit: pick.credit, useCover: false });
  } else if (replace) return 0;
  // Intussen kan het boek weg zijn, of de schrijver een eigen foto hebben gekregen
  const now = who(author.name);
  if (!now || (!replace && (now.photoBlobId || now.useCover))) { if (patch.photoBlobId) await delBlob(patch.photoBlobId); return 0; }
  await saveAuthor({ ...now, ...patch }, { silent: true });
  if (patch.photoBlobId && now.photoBlobId) await delBlob(now.photoBlobId);
  if (pick) authorsChanged();
  return pick ? 1 : 0;
}
let running = false;
/** Haalt op de achtergrond de ontbrekende foto's op, één schrijver tegelijk. */
export async function fetchAuthorPhotos() {
  if (running) return;
  running = true;
  const done = new Set();
  try {
    for (const b of [...state.books]) {
      const a = authorOf(b), k = a && flat(a.name);
      if (!a || done.has(k)) continue;
      done.add(k);
      if (a.photoBlobId || a.useCover || (a.photoCheckedAt && Date.now() - Date.parse(a.photoCheckedAt) < RETRY_DAYS * 864e5)) continue;
      await findPhoto(a);
      await sleep(1000);
    }
  } catch (e) { console.warn('schrijversfoto', e); } // geen verbinding of te druk: volgende keer verder
  running = false;
}
