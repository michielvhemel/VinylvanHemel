// Korte beschrijving op het tabblad Boek: het begin van het Wikipedia-artikel over dit boek, Nederlands als het er is.
// Flapteksten van uitgevers en winkels slaan we over, want die zijn niet vrij te gebruiken.
import { h, nowISO, sleep } from './util.js';
import { state, bookById, saveBook, authorOf, titleKey } from './store.js';
import { flat } from './names.js';
import { wiki, WD, SA, opening, link } from './about.js';
import { oeuvre, workOf } from './oeuvre.js';

const RETRY_DAYS = 30;
const nameOf = (b) => `${flat(b.artist)}|${titleKey(b.title)}`;
const saved = (b) => (b.about?.of === nameOf(b) ? b.about : null);
const due = (b) => { const s = saved(b); return !!authorOf(b) && (!s || (!s.text && Date.now() - Date.parse(s.at) > RETRY_DAYS * 864e5)); };

const search = async (q, n) => (await wiki(WD, { action: 'query', list: 'search', srlimit: String(n), srprop: '', srsearch: q })).query.search.map((x) => x.title);
/** Titels van de artikelen over dit boek. Eerst op het nummer van Open Library, anders op titel én schrijver. */
async function articles(b) {
  const d = await oeuvre(authorOf(b)), w = workOf(b, d);
  const keys = [...new Set([b.olKey, ...(w?.keys || [])])].filter(Boolean).slice(0, 5).map((k) => k.split('/').pop());
  let ids = keys.length ? await search(`haswbstatement:${keys.map((k) => `P648=${k}`).join('|')}`, 3) : [];
  let sure = ids.length > 0;
  if (!sure && d.wikidata) ids = await search(`haswbstatement:P50=${d.wikidata} ${titleKey(b.title)}`, 5);
  if (!ids.length) return {};
  const found = (await wiki(WD, { action: 'wbgetentities', props: 'sitelinks|labels|aliases', languages: 'nl|en', sitefilter: 'nlwiki|enwiki', ids: ids.join('|') })).entities;
  const names = new Set([titleKey(b.title), ...(w?.names || [])]);
  const hit = ids.map((i) => found[i]).find((e) => e && (sure || [...Object.values(e.labels || {}), ...Object.values(e.aliases || {}).flat()].some((l) => names.has(titleKey(l.value)))));
  return { nl: hit?.sitelinks?.nlwiki?.title, en: hit?.sitelinks?.enwiki?.title };
}
async function lead(lang, title) {
  if (!title) return null;
  const base = `https://${lang}.wikipedia.org`;
  const page = (await wiki(`${base}/w/api.php`, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', titles: title })).query.pages[0];
  const text = page?.extract && opening(page.extract);
  return text ? { text, lang, source: 'Wikipedia', url: `${base}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, ...SA } : null;
}
const busy = new Map();
function fetchAbout(id) {
  if (!busy.has(id)) busy.set(id, look(id).finally(() => busy.delete(id)));
  return busy.get(id);
}
async function look(id) {
  const b = bookById(id), of = nameOf(b), pages = await articles(b);
  const hit = await lead('nl', pages.nl) || await lead('en', pages.en);
  const now = bookById(id);
  if (!now || nameOf(now) !== of) return null; // intussen verwijderd of hernoemd
  now.about = { of, at: nowISO(), ...hit };
  await saveBook(now, { silent: true, quiet: true });
  return hit;
}
let running = false;
/** Haalt op de achtergrond rustig de ontbrekende beschrijvingen op, één boek tegelijk. */
export async function fetchBookAbouts() {
  if (running) return;
  running = true;
  let failed = 0;
  for (const { id } of [...state.books]) {
    const b = bookById(id);
    if (!b || !due(b)) continue;
    try { await fetchAbout(id); failed = 0; } catch (e) { console.warn('boekbeschrijving', e); if (++failed >= 3) break; }
    await sleep(3000);
  }
  running = false;
}

/** Het vak met de beschrijving; zonder beschrijving blijft het weg. */
export function bookAbout(book) {
  const box = h('div', { class: 'card bookabout', hidden: true });
  const draw = (a) => {
    box.replaceChildren(h('p', { lang: a.lang }, a.text), h('p', { class: 'src' }, link(a.url, a.source), ' · ', link(a.licenseUrl, a.license), ' · fragment'));
    box.hidden = false;
  };
  const s = saved(book);
  if (s?.text) draw(s);
  else if (due(book)) fetchAbout(book.id).then((hit) => { if (hit && box.isConnected) draw(hit); }).catch((e) => console.warn('boekbeschrijving', e));
  return box;
}
