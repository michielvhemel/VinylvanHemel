// Het werk van een schrijver en wat jou daarin aanspreekt. De tegenhanger van js/taste.js.
// Titels, onderwerpen en beoordelingen komen van Open Library. De lijst blijft bewaard; de analyse wordt steeds
// opnieuw berekend uit de boeken van dat moment.
import { state, authorOf, booksOfAuthor, onBookWishlist, titleKey } from './store.js';
import { flat, samePerson } from './names.js';
import { olGet, olCover, JUNK } from './bookfind.js';
import { average, cosine, and, cap } from './taste.js';
import { db } from './db.js';
import { sleep } from './util.js';

const KEEP_DAYS = 45, RETRY_DAYS = 3, DAY = 864e5;
const MOST = 24; // de bekendste boeken; de rest is vaak een bundel of een losse herdruk

// ---------- Welke boeken schreef deze schrijver? ----------
const cache = new Map(), busy = new Map();
const keyOf = (author) => `oeuvre:${flat(author.name)}`;
const LATIN = /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{S}\s]+$/u;
const BUNDLE = /\b(omnibus|box(ed)? ?set|verzameld\w*|collected|complete|collection|works|novels|selected|anthology|estuche|obras?|set)\b|\s\/\s|;/i;
function titleOf(d) {
  const e = d.editions?.docs?.[0], lang = e?.language || [];
  const best = [lang.includes('dut') && e.title, d.title, e?.title].find((t) => t && LATIN.test(t)) || '';
  const short = best.replace(/\s*[([].*?[)\]]/g, '').split(/\s*:\s|\s\/\s/)[0].replace(/[\s.=]+$/, '').trim() || best;
  return short.length > 4 && short === short.toUpperCase() ? (short[0] + short.slice(1).toLowerCase()).replace(/ [ivx]+$/, (n) => n.toUpperCase()) : short;
}
/** Het nummer van de schrijver bij Open Library. Bij naamgenoten wint wie de meeste uitgaven heeft, tenzij jouw boek van de ander is. */
async function whoIs(author) {
  const d = await olGet(`/search.json?author=${encodeURIComponent(`"${author.name}"`)}&limit=50&fields=key,title,edition_count,author_name,author_key`, 25000);
  const mine = booksOfAuthor(author), votes = new Map();
  for (const x of d?.docs || []) {
    const i = (x.author_name || []).findIndex((n) => samePerson(n, author.name)), id = x.author_key?.[i];
    if (!id) continue;
    const sure = mine.some((b) => b.olKey === x.key), alike = mine.some((b) => titleKey(b.title) === titleKey(x.title));
    votes.set(id, (votes.get(id) || 0) + (x.edition_count || 1) * (alike ? 3 : 1) + (sure ? 1e5 : 0));
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
}
async function download(author) {
  const id = await whoIs(author);
  if (!id) return { at: Date.now(), works: [], asked: [] };
  const fields = 'key,title,first_publish_year,subject,ratings_average,ratings_count,edition_count,cover_i,language,author_name,author_key,editions,editions.title,editions.language,editions.cover_i';
  const d = await olGet(`/search.json?author_key=${id}&sort=editions&limit=100&lang=nl&fields=${fields}`, 25000);
  // Een schoon jaartal: Open Library kent soms een 'eerste uitgave' van ver voor de geboorte
  const about = await olGet(`/authors/${id}.json`, 25000).catch(() => null);
  const born = +(/\d{4}/.exec(about?.birth_date || '')?.[0] || 0);
  const works = new Map();
  for (const x of (d?.docs || []).filter((y) => y.author_key?.[0] === id)) {
    const e = x.editions?.docs?.[0], title = titleOf(x), k = titleKey(title);
    if (!title || JUNK.test(`${x.title} ${title}`) || BUNDLE.test(x.title) || BUNDLE.test(title) || flat(title).includes(flat(author.name))) continue;
    const w = {
      id: x.key, keys: [x.key], names: [...new Set([k, titleKey(x.title), titleKey(e?.title)])].filter(Boolean), title, year: x.first_publish_year > (born ? born + 14 : 0) ? x.first_publish_year : undefined, kinds: kindsIn(x.subject), rating: x.ratings_average || 0, votes: x.ratings_count || 0,
      editions: x.edition_count || 0, dutch: !!x.language?.includes('dut'), nl: !!e?.language?.includes('dut'), cover: (e?.language?.includes('dut') && e.cover_i) || x.cover_i,
    };
    // Een vertaling die los in de lijst staat, zoals een Turkse, is geen boek dat je mist
    if (x.language?.length && !x.language.some((l) => l === 'dut' || l === 'eng')) continue;
    const had = [...works.values()].find((o) => o.names.some((n) => w.names.includes(n)));
    if (!had) { works.set(k, w); continue; }
    // Hetzelfde boek staat er soms dubbel in: de bekendste telt, aangevuld met wat de andere weet
    had.keys.push(x.key);
    had.names = [...new Set([...had.names, ...w.names])];
    had.dutch ||= w.dutch; had.nl ||= w.nl; had.cover ||= w.cover;
    if (!Object.keys(had.kinds).length) had.kinds = w.kinds;
    if (w.year) had.year = Math.min(w.year, had.year || w.year);
  }
  const wikidata = /^Q\d+$/.exec(about?.remote_ids?.wikidata || '')?.[0];
  return { at: Date.now(), id, wikidata, works: [...works.values()], asked: [] };
}
/** Boeken uit je kast die een andere titel hebben dan in de lijst, zoals een vertaling: één keer navragen welk werk het is. */
async function placeMine(author, d) {
  let changed = false;
  for (const b of booksOfAuthor(author)) {
    const k = titleKey(b.title);
    if (!d.id || !k || d.asked.includes(k) || d.works.some((w) => w.keys.includes(b.olKey) || w.names.includes(k))) continue;
    const hit = (await olGet(`/search.json?title=${encodeURIComponent(b.title.split(/\s*:\s/)[0])}&author_key=${d.id}&limit=1&fields=key`))?.docs?.[0];
    const w = hit && d.works.find((x) => x.keys.includes(hit.key));
    if (w) w.names.push(k);
    d.asked.push(k); changed = true;
  }
  return changed;
}
const fresh = (d) => Date.now() - d.at < (d.works.length ? KEEP_DAYS : RETRY_DAYS) * DAY;
export const knownOeuvre = (author) => cache.get(keyOf(author));
/** Alleen wat er al bewaard is, zonder internet: meteen, of een belofte als het nog gelezen moet worden. */
export function savedOeuvre(author) {
  const key = keyOf(author);
  if (cache.has(key)) return cache.get(key);
  return db.kvGet(key, null).then((d) => { if (d && !cache.has(key)) cache.set(key, d); return cache.get(key) || null; }).catch(() => null);
}
/** De bewaarde lijst, of een nieuwe. Zonder verbinding is een oude beter dan geen. */
export function oeuvre(author) {
  const key = keyOf(author);
  if (!busy.has(key)) {
    busy.set(key, (async () => {
      const old = await savedOeuvre(author);
      try {
        const again = old && fresh(old), d = again ? old : await download(author);
        const placed = await placeMine(author, d).catch(() => false);
        if (again && !placed) return old;
        cache.set(key, d);
        await db.kvSet(key, d).catch(() => {});
        return d;
      } catch (e) { if (old?.works.length) return old; throw e; }
    })().finally(() => busy.delete(key)));
  }
  return busy.get(key);
}
let warming = false;
/** Haalt op de achtergrond rustig op wat nog ontbreekt, zodat alles klaarstaat als je een boek opent. */
export async function prepareOeuvres() {
  if (warming) return;
  warming = true;
  let failed = 0;
  for (const b of [...state.books]) {
    const author = authorOf(b), known = author && await savedOeuvre(author);
    if (!author || (known && fresh(known) && (workOf(b, known) || !known.id || known.asked.includes(titleKey(b.title))))) continue;
    try { await oeuvre(author); failed = 0; } catch { if (++failed === 3) break; } // te druk of geen verbinding: volgende keer verder
    await sleep(failed ? 15000 : 3000);
  }
  warming = false;
}

// ---------- Wat voor boeken zijn het? ----------
// [herkenning in de onderwerpen, naam, "de … kant", waar het om draait]
const TRAITS = {
  crime: [/thriller|myster|detective|crime|espionage|suspense|murder|\bspy|\bspies/, 'Spannend', 'spannende kant', 'spanning'],
  history: [/histor|world war|holocaust|middle ages|german occupation|war stories/, 'Historisch', 'historische kant', 'geschiedenis'],
  fantasy: [/fantasy|fantastic|\bmagic|wizard|witch|dragon|supernatural|mytholog|fairy tale/, 'Magisch', 'magische kant', 'magie'],
  future: [/science fiction|dystop|totalitarian|time travel|space|robots|artificial intelligence/, 'Futuristisch', 'futuristische kant', 'toekomstbeelden'],
  horror: [/horror|ghost|vampire|haunted|occult/, 'Duister', 'duistere kant', 'horror'],
  love: [/romance|love stor|^love\b|marriage|man-woman|courtship|erotic/, 'Romantisch', 'romantische kant', 'liefde'],
  mind: [/psycholog|identity|loneliness|grief|guilt|existential|alienation|memory|mental/, 'Psychologisch', 'psychologische kant', 'psychologie'],
  close: [/famil|mothers|fathers|brothers|sisters|coming of age|bildungsroman|friendship|domestic/, 'Persoonlijk', 'persoonlijke kant', 'familie en vriendschap'],
  humor: [/humor|humour|satire|comic/, 'Grappig', 'grappige kant', 'humor'],
  ideas: [/philosoph|religio|politic|ethic|essay|sociolog|econom|civilization|technology/, 'Beschouwend', 'beschouwende kant', 'grote ideeën'],
  real: [/biograph|memoir|\bdiar(y|ies)\b|correspondence|true crime/, 'Waargebeurd', 'waargebeurde kant', 'echte levens'],
  young: [/juvenile|children's|young adult|picture book/, 'Jeugdig', 'jeugdige kant', 'jeugdverhalen'],
  verse: [/poetry|poems|\bdrama\b|\bplays\b|theater/, 'Poëtisch', 'poëtische kant', 'poëzie en toneel'],
  quest: [/adventure|voyages|survival|sea stories|quests/, 'Avontuurlijk', 'avontuurlijke kant', 'avontuur'],
};
const NOISE = /criticism|translat|large type|study and teaching|language|literature|works by one author|bestseller|award|reading level|protected|accessible/;
/** Telt per eigenschap de onderwerpen die erbij horen */
function kindsIn(subjects = []) {
  const out = {};
  for (const raw of subjects.slice(0, 80)) {
    const s = raw.toLowerCase();
    if (NOISE.test(s)) continue;
    for (const [k, [re]] of Object.entries(TRAITS)) if (re.test(s)) out[k] = Math.min(4, (out[k] || 0) + 1); // veel synoniemen maken een boek niet spannender
  }
  return out;
}
/** Aandeel per eigenschap, van 0 tot 1; null als er te weinig over het boek bekend is */
function soundOf(w) {
  const total = Object.values(w.kinds).reduce((n, c) => n + c, 0);
  return total < 2 ? null : { kind: Object.fromEntries(Object.entries(w.kinds).map(([k, c]) => [k, c / total])) };
}
const top = (kind) => Object.keys(kind).sort((a, b) => kind[b] - kind[a]);
const CLEAR = 0.18; // vanaf dit aandeel is een eigenschap duidelijk aanwezig in een boek
const has = (k) => (x) => (x.sound.kind[k] || 0) >= CLEAR;
const topic = (k) => TRAITS[k][3];

/** Het werk bij Open Library dat bij een boek uit de kast hoort */
export const workOf = (book, d) => d?.works.find((w) => w.keys.includes(book.olKey)) || d?.works.find((w) => w.names.includes(titleKey(book.title)));

function pickTip(author, missing, mine, profile) {
  const most = Math.max(1, ...missing.map((w) => w.votes + w.editions));
  const rated = missing.map((w) => {
    const sound = soundOf(w), wish = onBookWishlist(w.title, author.name);
    const fit = sound && mine.length ? cosine(profile, sound.kind) : 0.4;
    const liked = ((w.rating * w.votes + 3.5 * 5) / (w.votes + 5) - 3) / 1.5; // weinig stemmen tellen minder zwaar
    return { w, sound, score: 0.4 * fit + 0.3 * liked + 0.2 * (Math.log1p(w.votes + w.editions) / Math.log1p(most)) + (w.dutch ? 0.15 : 0) + (wish ? 0.05 : 0) };
  }).sort((a, b) => b.score - a.score);
  const tip = rated[0];
  if (!tip) return null;
  const why = [];
  const twin = tip.sound && mine.map((x) => ({ ...x, near: cosine(x.sound.kind, tip.sound.kind) })).sort((a, b) => b.near - a.near)[0];
  if (twin?.near >= 0.6) {
    const shared = top(tip.sound.kind).filter((k) => twin.sound.kind[k]).slice(0, 1).map(topic);
    why.push(`Net als ${twin.b.title} een boek met ${and(shared)}.`);
  }
  if (tip.w.votes >= 5) why.push(`Krijgt gemiddeld ${tip.w.rating.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} van de 5 bij Open Library (${tip.w.votes} stemmen).`);
  if (!why.length) why.push(tip.w.editions >= 10 ? `Een van de bekendste boeken van ${author.name} die je nog niet hebt.` : 'Dit boek staat nog niet in je collectie.');
  return { id: tip.w.id, title: tip.w.title, year: tip.w.year, cover: olCover(tip.w.cover, 'L'), thumb: olCover(tip.w.cover, 'M'), why: why.join(' ') };
}

/** De analyse, of null als er te weinig bekend is. Zelfde vorm als `analyse` in js/taste.js. */
export function analyseBooks(author, d) {
  const collection = booksOfAuthor(author);
  if (!d?.works.length || !collection.length) return null;
  const owned = new Map(), lost = [];
  for (const b of collection) { const w = workOf(b, d); if (!w) lost.push(b); else if (!owned.has(w)) owned.set(w, b); }
  if (!owned.size) return null;
  const known = [...d.works].filter((w) => w.editions >= 3 || w.votes || w.dutch).sort((a, b) => (b.editions + 3 * b.votes) - (a.editions + 3 * a.votes)).slice(0, MOST);
  const list = [...new Set([...known, ...owned.keys()])].sort((a, b) => (a.year || 9999) - (b.year || 9999));
  // Een boek dat we niet konden plaatsen, kan best een van de 'ontbrekende' zijn: van datzelfde jaar raden we niets aan,
  // en alleen iets met een Nederlandse titel, want een vertaling met een andere naam zou je al kunnen hebben
  const missing = known.filter((w) => !owned.has(w) && !lost.some((b) => b.year && b.year === w.year)), sure = lost.length ? missing.filter((w) => w.nl) : missing;
  const hear = (w, b) => ({ w, b, sound: soundOf(w), weight: b?.rating ? 0.4 + b.rating * 0.25 : 1 });
  const mine = [...owned].map(([w, b]) => hear(w, b)).filter((x) => x.sound), rest = missing.map((w) => hear(w)).filter((x) => x.sound);
  const profile = average(mine), other = average(rest), strongest = top(profile);
  const all = owned.size === list.length && list.length >= 3, more = [];
  const compare = mine.length >= 3 && rest.length >= 3;
  let head, intro, bars = [];
  const names = (xs) => and(xs.map((x) => x.b?.title || x.w.title));
  const best = (xs, k, n) => [...xs].sort((a, b) => (b.sound.kind[k] || 0) - (a.sound.kind[k] || 0)).slice(0, n);
  if (!mine.length) {
    head = 'Nog te weinig bekend';
    intro = `Over de inhoud van je ${collection.length === 1 ? 'boek' : 'boeken'} van ${author.name} is te weinig bekend voor een eerlijk oordeel.`;
  } else if (compare) {
    const lift = (k) => (profile[k] || 0) - (other[k] || 0);
    const up = Object.keys(profile).filter((k) => lift(k) >= 0.08 && profile[k] >= 0.15 && mine.filter(has(k)).length >= mine.length / 2).sort((a, b) => lift(b) - lift(a));
    const down = Object.keys(other).filter((k) => lift(k) <= -0.08 && other[k] >= 0.15 && rest.filter(has(k)).length >= 2).sort((a, b) => lift(a) - lift(b));
    if (up.length) {
      const k = up[0], n = mine.filter(has(k)).length, m = rest.filter(has(k)).length;
      head = `${mine.length >= 4 && lift(k) >= 0.12 ? 'Je valt voor' : 'Je lijkt te vallen voor'} de ${TRAITS[k][2]}`;
      intro = n / mine.length - m / rest.length >= 0.25
        ? `${cap(topic(k))} vind je duidelijk terug in ${n === mine.length ? `al je ${n} boeken` : `${n} van je ${mine.length} boeken`}, tegen ${m} van de ${rest.length} die je niet hebt.`
        : `${cap(topic(k))} ${/ en |ideeën|beelden|levens|verhalen/.test(topic(k)) ? 'wegen' : 'weegt'} in jouw boeken zwaarder dan in de boeken die je niet hebt.`;
      more.push(`Het sterkst merk je dat in ${names(best(mine, k, 2))}.`);
      if (up[1]) more.push(`Ook de ${TRAITS[up[1]][2]} komt bij jou sterker terug, bijvoorbeeld in ${names(best(mine, up[1], 1))}.`);
    } else {
      head = 'Je kiest in de volle breedte';
      intro = `Je boeken lijken samen op het hele werk van ${author.name}. Eén kant springt er niet uit.`;
    }
    if (down.length) more.push(`Wat je liet staan leunt meer op ${topic(down[0])}, zoals ${names(best(rest, down[0], 2))}.`);
    bars = [...new Set([...up.slice(0, 2), ...down.slice(0, 1), ...strongest])].slice(0, 3);
  } else {
    const what = and(strongest.slice(0, 2).map(topic).sort((a, b) => a.includes(' en ') - b.includes(' en ')));
    head = all ? 'De bekendste boeken in huis' : mine.length < 3 ? 'Een eerste indruk' : `Veel van de ${TRAITS[strongest[0]][2]}`;
    intro = mine.length === 1 ? `${names(mine)} draait vooral om ${what}.` : `Je boeken draaien samen vooral om ${what}.`;
    if (!all && mine.length < 3) more.push(`Met ${mine.length === 1 ? 'één boek' : 'twee boeken'} is het te vroeg om iets over je smaak te zeggen. Vanaf drie boeken vergelijkt de app ze met wat je niet hebt.`);
    bars = strongest.slice(0, 3);
  }
  const stars = collection.filter((b) => b.rating).sort((a, b) => b.rating - a.rating);
  if (stars.length >= 2 && stars[0].rating > stars[1].rating) more.push(`Je hoogste waardering gaat naar ${stars[0].title}. Boeken die jij hoger waardeert, tellen hier zwaarder mee.`);
  const tip = pickTip(author, sure, mine, profile);
  return {
    head, intro, more, all, tip, have: owned.size,
    short: !mine.length ? '' : !all && mine.length < 3 ? intro : `${head}.`,
    discs: list.map((w) => ({ title: owned.get(w)?.title || w.title, year: w.year, owned: owned.has(w), tip: w.id === tip?.id })),
    bars: bars.filter((k) => (profile[k] || 0) + (other[k] || 0) > 0.05).map((k) => ({ label: TRAITS[k][1], mine: profile[k] || 0, rest: compare ? other[k] || 0 : null })),
  };
}
