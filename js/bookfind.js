// Boeken vinden: vraagt Apple Books en Open Library tegelijk, voegt dezelfde boeken samen en vergeeft spelfouten.
import { appleGet } from './api.js';
import { flat, words, like } from './names.js';
import { AUTHORS } from './bookauthors.js';

const OL = 'https://openlibrary.org';
const FIELDS = 'key,title,author_name,first_publish_year,cover_i,edition_count,ratings_count,number_of_pages_median,editions,editions.key,editions.title,editions.cover_i,editions.language';

// ---------- Bronnen ----------
const text = (s) => (s || '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const DUTCH = new Set('de het een en van is dat niet zijn haar met voor op te er wordt hij zij aan ook door naar bij om uit als deze over'.split(' '));
/** Is dit Nederlands? Telt de kleine woordjes in de beschrijving; undefined bij te weinig tekst. */
function dutch(s) {
  const list = words(flat(text(s))).slice(0, 60);
  return list.length < 8 ? undefined : list.filter((w) => DUTCH.has(w)).length / list.length > 0.17;
}
const art = (u, size) => u?.replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, `/${size}x${size}bb.jpg`);
const EXTRA = /\s*[([](?:[^()[\]]*\b(?:edition|editie|édition|enhanced|illustrated|geïllustreerd|unabridged|annotated|druk)\b[^()[\]]*)[)\]]\s*$/i;
const cleanAuthor = (s) => (s || '').replace(/^\d{4}\s*-\s*(\d{4})?\s*/, '').trim();

function fromApple(r) {
  return {
    source: 'apple', key: `ab${r.trackId}`, appleBookId: r.trackId, url: r.trackViewUrl,
    title: (r.trackName || '').replace(EXTRA, ''), names: cleanAuthor(r.artistName).split(/\s*(?:,| & )\s*/).filter(Boolean),
    genre: r.genres?.find((g) => g !== 'Boeken')?.replace(/ \(.*/, ''), dutch: dutch(r.description),
    cover: art(r.artworkUrl100, 1000), thumb: art(r.artworkUrl100, 200), fans: r.userRatingCount || 0, editions: 0,
  };
}
export const olCover = (id, size) => (id > 0 ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : undefined);
function fromOL(d) {
  const e = d.editions?.docs?.[0], lang = e?.language;
  const nl = lang ? lang.includes('dut') : undefined;
  // De gevonden uitgave past het best bij de zoekvraag; alleen de titel van een andere taal nemen we niet over
  const use = e?.title && (nl || !d.title) ? e : null;
  const cover = (use && e.cover_i) || d.cover_i;
  return {
    source: 'openlibrary', key: d.key, olKey: d.key, url: OL + d.key, title: ((use || d).title || '').replace(EXTRA, ''),
    names: d.author_name || [], year: d.first_publish_year, pages: d.number_of_pages_median, dutch: nl,
    cover: olCover(cover, 'L'), thumb: olCover(cover, 'M'), fans: d.ratings_count || 0, editions: d.edition_count || 0,
  };
}
async function askApple(q, limit = 60) {
  const d = await appleGet(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=ebook&limit=${limit}&country=NL`);
  return (d.results || []).filter((r) => r.trackId && r.trackName).map(fromApple);
}
const cache = new Map();
/** Open Library is soms traag of verbreekt de verbinding; één keer opnieuw vragen helpt dan meestal. */
export async function olGet(path, ms = 15000) {
  if (cache.has(path)) return cache.get(path);
  const until = Date.now() + ms;
  for (;;) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), Math.max(0, until - Date.now()));
    try {
      const res = await fetch(OL + path, { signal: ctl.signal, credentials: 'omit' });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`openlibrary ${res.status}`);
      const d = await res.json();
      if (cache.size > 60) cache.delete(cache.keys().next().value);
      cache.set(path, d);
      return d;
    } catch (e) {
      if (Date.now() > until - 3000) throw e;
      await new Promise((r) => setTimeout(r, 1200));
    } finally { clearTimeout(t); }
  }
}
const askOL = async (q, limit = 25) => ((await olGet(`/search.json?q=${encodeURIComponent(q)}&lang=nl&limit=${limit}&fields=${FIELDS}`))?.docs || []).filter((d) => d.title).map((d, i) => ({ ...fromOL(d), rank: i }));

// ---------- Vergelijken ----------
const SMALL = new Set('de het een the a an en and of van'.split(' '));
const main = (list) => { const m = list.filter((w) => !SMALL.has(w)); return m.length ? m : list; };
/** Losse voorletters worden één woord: "W.F. Hermans" en "wf hermans" zijn dan gelijk */
const terms = (s) => words(flat(s).replace(/\b(\p{L}) (?=\p{L}\b)/gu, '$1'));
/** De woorden van een naam, met ook de voorletters: "Willem Frederik Hermans" levert "wf" op */
function nameTerms(n) {
  const list = terms(n), first = list.slice(0, -1);
  return first.length > 1 ? [...list, first.map((w) => (w.length > 3 ? w[0] : w)).join('')] : list;
}
/** Titel zonder ondertitel: "Sapiens: een kleine geschiedenis" en "Sapiens" zijn hetzelfde boek */
const shortTitle = (t, names = []) => {
  const parts = t.replace(/\s*[([].*?[)\]]/g, '').split(/\s*:|\s[-–—]\s|\. /).map((s) => s.trim()).filter(flat);
  // Soms staat de schrijver voor de titel: "George Orwell – Animal Farm"
  return (parts[1] && names.some((n) => flat(n) === flat(parts[0])) ? parts[1] : parts[0]) || t;
};
export const JUNK = /\b(samenvatting|summary|summaries|study ?guide|sparknotes|cliffsnotes|workbook|werkboek|analysis|analyse van|boekverslag|boekanalyse|uittreksel|in \d+ pages|conversation starters|trivia|unofficial|shortcut edition|supersummary|bright ?summaries|quicklet|lesestoff|book ?rags|dbnl|text copy)\b/i;
const share = (list, other) => (list.length ? list.filter((w) => other.some((o) => like(w, o))).length / list.length : 0);
const surname = (n) => (words(flat(n)).pop() || '').replace(/y/g, 'j'); // Tolstoy en Tolstoj

/** Apple noemt vertalers en schrijvers door elkaar. De schrijver is wie ook los bij andere boeken staat. */
function pickAuthors(list) {
  const seen = new Map();
  for (const r of list) for (const n of r.names) seen.set(flat(n), (seen.get(flat(n)) || 0) + (r.names.length === 1 ? 3 : 1) + (r.source === 'openlibrary' ? 2 : 0));
  for (const r of list) {
    r.artist = r.source === 'openlibrary' ? r.names.slice(0, 2).join(' & ')
      : [...r.names].sort((a, b) => seen.get(flat(b)) - seen.get(flat(a)))[0];
    r.artist ||= 'Onbekende schrijver';
  }
}
function rate(q, r, pos) {
  const all = terms(q), qw = main(all), title = terms(r.title), short = main(terms(shortTitle(r.title, r.names))), names = r.names.flatMap(nameTerms);
  const covered = share(qw, [...title, ...names]), inTitle = share(short, all), byName = Math.max(0, ...r.names.map((n) => share(qw, nameTerms(n))));
  const junk = JUNK.test(`${r.title} ${r.names.join(' ')}`) && !JUNK.test(q);
  const literal = flat(r.title) === flat(q) ? 1 : flat(shortTitle(r.title, r.names)) === flat(q) ? 0.3 : 0;
  // Open Library kent ook andere titels en ondertitels: wat daar bovenaan staat, klopt vaak zonder dat je het in de titel ziet
  const known = r.source === 'openlibrary' && r.rank < 3 && covered >= 0.5 && covered < 1 ? 0.8 : 0;
  const worth = (r.dutch ? 0.5 : r.dutch === false ? -0.1 : 0) + 0.11 * Math.log2(1 + r.fans) + 0.05 * Math.log2(1 + r.editions)
    - (junk ? 3 : 0) - (r.cover ? 0 : 0.5) - 0.008 * pos;
  return {
    worth, score: 3 * covered + 1.2 * inTitle + literal + known + worth,
    exact: covered === 1 && inTitle === 1 && byName < 1 && !junk,
    author: byName === 1 && !junk, covered,
  };
}
const bookKey = (r) => `${flat(shortTitle(r.title, r.names))}|${surname(r.artist)}`;

/** Sorteert op overeenkomst en voegt uitgaven van hetzelfde boek samen. */
export function rankBooks(q, list) {
  pickAuthors(list);
  const rated = list.map((r, i) => ({ r, ...rate(q, r, i) })).filter((x) => x.covered >= 0.5);
  // "Harry Mulisch, De aanslag" door iemand anders is een boekverslag, niet het boek
  const people = list.flatMap((r) => r.names.map(nameTerms));
  for (const x of rated) {
    const lead = x.r.title.includes(',') ? terms(x.r.title.split(',')[0]) : [];
    if (lead.length > 1 && !x.r.names.some((n) => share(lead, nameTerms(n)) === 1) && people.some((p) => share(lead, p) === 1)) { x.score -= 2; x.worth -= 2; x.exact = false; }
  }
  // Zoek je op een schrijver, dan komen de bekendste boeken ván die schrijver eerst en boeken erover later
  const works = new Set(rated.filter((x) => x.author).map((x) => bookKey(x.r)));
  const best = (test) => Math.max(-9, ...rated.filter(test).map((x) => x.worth));
  const isAuthor = works.size >= 3 && (main(terms(q)).length > 1 || best((x) => x.author) > best((x) => x.exact));
  if (isAuthor) for (const x of rated) x.score = x.worth + (x.author ? 9 : 0);
  rated.sort((a, b) => b.score - a.score);
  const groups = new Map();
  for (const x of rated) {
    const k = bookKey(x.r);
    if (groups.has(k)) groups.get(k).push(x); else groups.set(k, [x]);
  }
  const results = [...groups.values()].slice(0, 30).map((g) => {
    // De beste uitgave met omslag, aangevuld met wat de andere bron weet
    const best = (g.find((x) => x.r.cover) || g[0]).r, ol = g.find((x) => x.r.olKey)?.r, apple = g.find((x) => x.r.appleBookId && x.r.dutch === best.dutch)?.r;
    const covers = [];
    for (const { r } of g) if (r.cover && r.cover !== best.cover) covers.push(r);
    return {
      ...best, artist: ol?.artist && ol.artist !== 'Onbekende schrijver' ? ol.artist : best.artist,
      year: ol?.year, pages: ol?.pages, olKey: ol?.olKey, genre: best.genre || apple?.genre || g.find((x) => x.r.genre)?.r.genre,
      appleBookId: best.appleBookId || apple?.appleBookId, url: best.appleBookId ? best.url : apple?.url || best.url, others: covers.slice(0, 11),
    };
  });
  // Kent de bron de schrijver onder een langere naam, dan levert die meer op: "wf hermans" is "Willem Frederik Hermans"
  const full = !isAuthor && rated.filter((x) => x.author).flatMap((x) => x.r.names).filter((n) => share(main(terms(q)), nameTerms(n)) === 1).sort((a, b) => b.length - a.length)[0];
  return { full, results, sure: isAuthor || rated.some((x) => x.exact), author: isAuthor ? results[0].artist : undefined, count: isAuthor ? results.filter((r) => works.has(bookKey(r))).length : 0 };
}

// ---------- Spelfouten ----------
const NAMES = AUTHORS.split(/\s+/);
/** "harry muslisch" wordt "harry mulisch". Geeft undefined als er niets te verbeteren valt. */
function respell(q) {
  let hit = false;
  const out = terms(q).map((w) => {
    if (w.length < 5 || NAMES.includes(w)) return w;
    const n = NAMES.find((x) => x[0] === w[0] && like(w, x));
    if (n) hit = true;
    return n || w;
  });
  return hit ? out.join(' ') : undefined;
}
/** Zoekt opnieuw zonder het langste woord, want daar zit de tikfout meestal; houdt alleen wat er echt op lijkt. */
async function looser(q) {
  const list = terms(q);
  if (list.length < 3) return [];
  const long = [...list].filter((w) => w.length > 4).sort((a, b) => b.length - a.length).slice(0, 2);
  const found = [];
  for (const w of long) {
    const rest = list.filter((x) => x !== w).join(' ');
    found.push(...(await askApple(rest).catch(() => [])));
    if (rankBooks(q, [...found]).sure) break;
  }
  return found;
}

// ---------- ISBN ----------
export const isISBN = (s) => /^(97[89]\d{10}|\d{9}[\dX])$/i.test((s || '').replace(/[\s-]/g, ''));
const LANG = { dut: 'Nederlands', eng: 'Engels', ger: 'Duits', fre: 'Frans', spa: 'Spaans', ita: 'Italiaans' };
/** Precies de uitgave met dit ISBN: { results, sure } */
export async function searchISBN(code) {
  const isbn = code.replace(/[\s-]/g, '').toUpperCase();
  const [ed, found] = await Promise.all([olGet(`/isbn/${isbn}.json`), askOL(`isbn:${isbn}`, 1).catch(() => [])]);
  if (!ed && !found.length) return { results: [], sure: false };
  const base = found[0] || { source: 'openlibrary', names: [], fans: 0, editions: 0 };
  const lang = ed?.languages?.[0]?.key?.split('/').pop();
  const r = {
    ...base, key: `isbn${isbn}`, isbn, title: ed?.title || base.title, artist: base.names.slice(0, 2).join(' & ') || ed?.by_statement || 'Onbekende schrijver',
    url: ed?.key ? OL + ed.key : base.url, publisher: ed?.publishers?.[0], pages: ed?.number_of_pages || base.pages, lang: LANG[lang], others: [],
  };
  const own = olCover(ed?.covers?.[0], 'L');
  if (own) Object.assign(r, { cover: own, thumb: olCover(ed.covers[0], 'M') });
  // Een omslag of genre dat Open Library mist, heeft Apple vaak wel
  const more = await askApple(`${shortTitle(r.title)} ${surname(r.artist)}`, 20).catch(() => []);
  const twin = rankBooks(`${shortTitle(r.title)} ${surname(r.artist)}`, more).results.find((x) => bookKey(x) === bookKey(r));
  if (twin) Object.assign(r, { genre: twin.genre, appleBookId: twin.appleBookId, others: [...(own ? [twin] : []), ...twin.others].slice(0, 11) }, own ? {} : { cover: twin.cover, thumb: twin.thumb });
  return { results: [r], sure: true };
}

/**
 * Zoekt op titel, schrijver of ISBN. Geeft { results, sure, author, fixed }.
 * `onFirst` krijgt wat de snelste bron al heeft, zodat er meteen iets staat.
 */
export async function searchBooks(q, onFirst) {
  if (isISBN(q)) return searchISBN(q);
  let fast = [], slow = [], errors = 0, settled = false;
  const show = () => { const r = rankBooks(q, [...fast, ...slow]); if (!settled && r.results.length && r.sure) onFirst?.({ ...r, busy: true }); };
  await Promise.all([
    askApple(q).then((l) => { fast = l; show(); }, (e) => { console.warn('apple', e); errors++; }),
    askOL(q).then((l) => { slow = l; }, (e) => { console.warn('openlibrary', e); errors++; }),
  ]);
  settled = true;
  let out = rankBooks(q, [...fast, ...slow]);
  if (out.full && flat(out.full) !== flat(q)) {
    const [a, b] = await Promise.all([askApple(out.full).catch(() => []), askOL(out.full).catch(() => [])]);
    const r = rankBooks(q, [...fast, ...slow, ...a, ...b]);
    if (r.author) out = r;
  }
  if (!out.sure) {
    const better = respell(q);
    if (better) {
      const [a, b] = await Promise.all([askApple(better).catch(() => []), askOL(better).catch(() => [])]);
      const r = rankBooks(better, [...a, ...b]);
      if (r.sure) out = { ...r, fixed: better };
    }
    if (!out.sure) {
      const r = rankBooks(q, [...fast, ...slow, ...await looser(q)]);
      if (r.sure || !out.results.length) out = r;
    }
  }
  if (!out.results.length && errors === 2) throw new Error('bronnen');
  return { ...out, partial: errors === 1 };
}
