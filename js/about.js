// Korte Nederlandse beschrijving bij een plaat, het liefst uit een recensie van een liefhebber.
// Bekende platen staan met de hand vertaald in data/beschrijvingen.json; de rest vertaalt het toestel zelf (translate.js).
// De licenties staan vertalen toe, mits we dat vermelden en de vertaling dezelfde licentie houdt.
// Alleen teksten met een vrije licentie: CritiqueBrainz (recensies van leden en van de BBC) en anders Wikipedia.
// Citaten uit andere bladen slaan we over, want die vallen niet onder die licentie.
import { h, norm, nowISO, sleep } from './util.js';
import { state, albumById, saveAlbum } from './store.js';
import { mbAlbumId, nameKey } from './api.js';
import { canTranslate, translate } from './translate.js';

export const MAX_WORDS = 50;
const RETRY_DAYS = 30;
const CB = 'https://critiquebrainz.org';
const WD = 'https://www.wikidata.org/w/api.php';

async function getJSON(url, params) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(`${url}?${new URLSearchParams(params)}`, { signal: ctl.signal, credentials: 'omit' });
    if (!res.ok) throw new Error(`beschrijving-${res.status}`);
    const d = await res.json();
    if (d.error) throw new Error(`beschrijving-${d.error.code || 'fout'}`);
    return d;
  } finally { clearTimeout(t); }
}
const wiki = (url, params) => getJSON(url, { format: 'json', formatversion: '2', origin: '*', ...params });

// ---------- Het mooiste stukje kiezen ----------
// Alleen kleine letters: met een hoofdletter is het meestal een woord uit een titel.
const STRONG = /\b(masterpieces?|masterful|beaut(?:iful|ifully|y)|gorgeous(?:ly)?|brillian(?:t|tly|ce)|wonder(?:ful|fully)|perfect(?:ly|ion)?|genius|magic(?:al)?|timeless|stunning(?:ly)?|glorious(?:ly)?|irresistibl[ey]|thrilling|exhilarating|unforgettable|sublime|greatest|finest|breathtaking(?:ly)?|triumph(?:ant)?|astonishing(?:ly)?|extraordinary|majestic|landmark|dazzling|spellbinding|flawless|peerless|unparalleled|miraculous|exquisite(?:ly)?|euphoric|hypnotic|staggering(?:ly)?|astounding|mesmeri[sz]ing|enchanting|bewitching|ecstatic|never d(?:ie|ated?)|never wears|ageless|meesterwerk|prachtige?|mooiste|schitterende?|geweldige?|tijdlo(?:os|ze)|hoogtepunt|invloedrijkste)\b/g;
const WARM = /\b(love|loved|lovely|classics?|essential|joy|joyous|joyful|best|favou?rites?|passion(?:ate)?|soulful|heartfelt|heartbreaking|warmth|remarkable|remarkably|influential|acclaimed|superb|excellent|great|terrific|delight(?:ful)?|special|world class|angels|changed (?:the|music)|enduring|warm|tender|elegan(?:t|ce)|inspired|addictive|klassieker|geliefde?|beste|iconische?|invloedrijke?|succesvolste)\b/g;
const SOUR = /\b(disappoint\w*|dull|bor(?:ing|ed)|weak(?:er|est|ness)?|fail(?:s|ed|ure)?|unfortunately|sadly|worst|mediocre|forgettable|tedious|bland|filler|lacks?|lacking|tired|poor|pointless|gripes?|hate|barely|hardly|criticis\w*|sceptics?|despite|flaw(?:s|ed)|struggl\w*|suffer\w*|ominous|monoton\w*|confus\w*|dour|came to nothing|cutting out|skippable|(?:not|isn['’]t|wasn['’]t|doesn['’]t|never) (?:quite|really|all|that|a|as|the|so|much|always|exactly|very|good|great|perfect|essential|sound)|could have|should have|would have|teleurstell\w*|matige?|zwak(?:ke|ker)?|saaie?|helaas)\b/gi;
const WHOLE = /\b(albums?|records?|LP|debut|songs|collection|masterpiece|finest hour|plaat|elpee|nummers)\b/;
const EXTRA = /\b(re-?issue\w*|re-?master\w*|outtakes?|bonus|dis[ck]s? (?:\d|one|two|three)|box ?set|DVD|deluxe|demos?|compilation|follow-up|predecessor|previous (?:album|record))\b/i; // gaat over een heruitgave of een andere plaat
const count = (s, re) => (s.match(re) || []).length;
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, ' ')
  .replace(/^\s*(#+|>|[-*])\s+/gm, '').replace(/[*_`]{1,3}/g, '').replace(/[ \t]+/g, ' ');
const ABBR = /(?:\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|No|Vol|feat|ft|etc|o\.a|d\.w\.z|bijv|nr)|\b\p{Lu})\.$/u;
/** Hele zinnen, per alinea */
export function sentences(text) {
  return plain(text).split(/\n+/).map((par) => {
    const out = [];
    for (const piece of par.trim().split(/(?<=[.!?…]["”’')]?)\s+(?=["“‘'(]?[\p{Lu}\p{N}])/u)) {
      if (out.length && ABBR.test(out[out.length - 1])) out[out.length - 1] += ` ${piece}`; else if (piece) out.push(piece);
    }
    return out.filter((s) => /[.!?…]["”’')]?$/.test(s)); // kopjes en losse regels doen niet mee
  }).filter((p) => p.length);
}
/** Hoe bevlogen een tekst is; 0 of minder als het niet over liefde voor de muziek gaat. */
const warmth = (s) => Math.min(6, count(s, STRONG) * 2 + count(s, WARM)) - count(s, SOUR) * 4;
/** De bevlogen stukjes van hele zinnen die binnen de limiet passen, de beste voorop. */
export function passages(text, title, { quotes = true } = {}) {
  const found = [];
  let n = 0;
  const pars = sentences(text), last = pars[pars.length - 1], known = norm(title);
  for (const par of pars) {
    for (let i = 0; i < par.length; i++) {
      n++;
      for (let j = i; j < par.length; j++) {
        const s = par.slice(i, j + 1).join(' '), w = words(s);
        if (w > MAX_WORDS) break;
        if (w < 9 || (!quotes && /["“”„«»]/.test(s))) continue;
        const warm = warmth(s), named = norm(s).includes(known);
        // Het moet over de hele plaat gaan, niet over één nummer of een ander album
        const about = (WHOLE.test(s) ? 1.5 : 0) + (named ? 1.5 : 0);
        if (warm < (named ? 1 : 2) || !about) continue;
        // Begint het met een verwijzing naar een eerdere zin, dan leest het los niet lekker
        const loose = /^(but|so|yet|however|also|then|these|those|he|she|they|his|her|their|elsewhere|maar|en|ook|deze|hij|zij|ze)\b/i.test(s) ? 2 : /^(and|en)\b/i.test(s) ? 0.5 : 0;
        // Veel namen achter elkaar is een opsomming van nummers of muzikanten
        const names = Math.max(0, (s.match(/(?<=[\p{L},;:)’'] ?)\s\p{Lu}[\p{L}’']+/gu) || []).filter((x) => !known.includes(norm(x))).length - 1);
        const score = warm + about - loose - names * 0.4 - (EXTRA.test(s) ? 3 : 0) - (/\b(track|song|single|chorus)\b/.test(s) ? 1 : 0) + (last === par && j === par.length - 1 ? 1 : 0) - (s.includes('?') ? 1 : 0) + Math.min(w, 32) / 16 - Math.min(n, 30) / 60;
        found.push({ text: s, score });
      }
    }
  }
  return found.sort((a, b) => b.score - a.score);
}
/** De eerste hele zinnen die passen */
export function opening(text) {
  let out = '';
  for (const s of sentences(text)[0] || []) {
    if (words(`${out} ${s}`) > MAX_WORDS) break;
    out = `${out} ${s}`.trim();
  }
  return out || null;
}

// ---------- Bronnen ----------
const SA = { license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' };
const LICENSES = [
  [/^CC BY-SA 4/i, SA],
  [/^CC BY-SA 3/i, { license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/' }],
  [/^CC BY-NC-SA 3/i, { license: 'CC BY-NC-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/3.0/' }],
];
const review = (r, lic) => ({ by: r.by, source: r.bbc ? 'BBC Music' : 'CritiqueBrainz', url: `${CB}/review/${r.id}`, ...lic });

// Met de hand vertaald: [artiest, album, tekst, schrijver, BBC?, recensie, licentie, MusicBrainz-nummer]
const BY_HAND = new URL('../data/beschrijvingen.json', import.meta.url).href;
let byHand;
async function handmade() {
  if (!byHand) {
    byHand = fetch(BY_HAND).then((res) => { if (!res.ok) throw new Error(`beschrijving-${res.status}`); return res.json(); }).then((list) => {
      const map = new Map();
      for (const [artist, title, text, by, bbc, id, lic, rgId] of list) {
        const about = { text, how: 'vertaald', ...review({ by, bbc, id }, lic === 'nc' ? LICENSES[2][1] : LICENSES[1][1]) };
        map.set(rgId, about);
        map.set(nameOf({ artist, title }), about);
      }
      return map;
    });
    byHand.catch(() => { byHand = null; });
  }
  return byHand;
}

/** Vertaalt het eerste stukje waar een nette vertaling van komt. */
async function inDutch(list, album) {
  if (!canTranslate()) return null;
  const names = [album.artist, album.title].map(norm).filter(Boolean);
  for (const { text, ...rest } of list.slice(0, 4)) {
    const nl = await translate(text), size = words(nl) / words(text);
    // Namen moeten blijven staan (Queen is geen koningin), en haperende of afgekapte zinnen slaan we over
    if (names.some((x) => norm(text).includes(x) && !norm(nl).includes(x))) continue;
    if (size < 0.6 || size > 1.6 || words(nl) > MAX_WORDS || /(\p{L}{3,})[\s,]+\1(?!\p{L})/iu.test(nl)) continue;
    return { ...rest, text: nl, orig: text, how: 'automatisch vertaald' };
  }
  return null;
}

async function fromReviews(rgId, album) {
  const d = await getJSON(`${CB}/ws/1/review/`, { entity_id: rgId, entity_type: 'release_group', review_type: 'review', limit: '50' });
  const dutch = [], english = [];
  for (const r of d.reviews || []) {
    const lic = LICENSES.find(([re]) => re.test(r.license_id || ''))?.[1];
    const by = r.user?.display_name;
    if (!lic || !by || !r.text || !/^(nl|en)$/.test(r.language || '') || (r.rating && r.rating < 4)) continue;
    // Een recensie die vooral moppert, is niet van iemand die van de plaat houdt
    if (count(r.text, SOUR) > count(r.text, STRONG) + count(r.text, WARM)) continue;
    const about = review({ by, bbc: r.source === 'BBC', id: r.id }, lic);
    for (const p of passages(r.text, album.title)) {
      // Wat vertaald moet worden, moet echt over de plaat jubelen; anders is een feitelijke tekst van Wikipedia beter
      if (r.language === 'nl') dutch.push({ ...p, ...about }); else if (p.score >= 5) english.push({ ...p, ...about });
    }
  }
  const pick = (list) => list.sort((a, b) => b.score - a.score).map(({ score, ...x }) => x);
  return pick(dutch)[0] || inDutch(pick(english), album);
}
async function fromWikipedia(rgId, album) {
  const found = await wiki(WD, { action: 'query', list: 'search', srlimit: '1', srprop: '', srsearch: `haswbstatement:P436=${rgId}` });
  const id = found.query.search[0]?.title;
  if (!id) return null;
  const links = (await wiki(WD, { action: 'wbgetentities', props: 'sitelinks', sitefilter: 'nlwiki|enwiki', ids: id })).entities[id]?.sitelinks || {};
  for (const lang of ['nl', 'en']) {
    const title = links[`${lang}wiki`]?.title;
    if (!title) continue;
    const base = `https://${lang}.wikipedia.org`;
    const page = (await wiki(`${base}/w/api.php`, { action: 'query', prop: 'extracts', explaintext: '1', titles: title })).query.pages[0];
    if (!page?.extract) continue;
    const list = [...passages(page.extract, album.title, { quotes: false }).slice(0, 3).map((p) => p.text), opening(page.extract)].filter(Boolean)
      .map((text) => ({ text, source: 'Wikipedia', url: `${base}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, ...SA }));
    const hit = lang === 'nl' ? list[0] : await inDutch(list, album);
    if (hit) return hit;
  }
  return null;
}

// ---------- Ophalen en bewaren ----------
const nameOf = (a) => `${nameKey(a.artist)}|${nameKey(a.title)}`;
/** De bewaarde beschrijving, zolang die nog bij deze artiest en titel hoort. */
const saved = (a) => (a.about?.of === nameOf(a) ? a.about : null);
const due = (a) => { const s = saved(a); return !a.check && (!s || (!s.text && Date.now() - Date.parse(s.at) > RETRY_DAYS * 864e5)); };
const busy = new Map();
/** Zoekt de beschrijving bij een plaat op en bewaart die. Geeft null als er geen is. */
function fetchAbout(id) {
  if (!busy.has(id)) busy.set(id, look(id).finally(() => busy.delete(id)));
  return busy.get(id);
}
async function look(id) {
  const a = albumById(id), of = nameOf(a);
  const ours = await handmade();
  let hit = ours.get(of) || ours.get(a.mbReleaseGroupId);
  if (!hit) {
    const rgId = a.mbReleaseGroupId || await mbAlbumId(a.artist, a.title);
    hit = rgId ? ours.get(rgId) || await fromReviews(rgId, a) || await fromWikipedia(rgId, a) : null;
  }
  const now = albumById(id);
  if (!now || nameOf(now) !== of) return null; // intussen verwijderd of hernoemd
  now.about = { of, at: nowISO(), ...hit };
  await saveAlbum(now, { silent: true });
  return hit;
}
let running = false;
/** Haalt op de achtergrond rustig de ontbrekende beschrijvingen op, één plaat tegelijk. */
export async function fetchAbouts() {
  if (running) return;
  running = true;
  let failed = 0;
  try {
    for (const { id } of [...state.albums]) {
      const a = albumById(id);
      if (!a || !due(a)) continue;
      try { await fetchAbout(id); failed = 0; } catch (e) {
        console.warn('beschrijving', e);
        if (++failed >= 3) break; // geen verbinding of te druk: volgende keer verder
      }
      await sleep(3000); // het zoeken in de app gaat voor
    }
  } finally { running = false; }
}

// ---------- Op de albumpagina ----------
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
function draw(box, about) {
  const text = h('p', null, about.text);
  const source = h('p', { class: 'src' }, about.by ? `${about.by}, ` : null, link(about.url, about.source), ' · ', link(about.licenseUrl, about.license), ` · ${about.how ? `${about.how} en ` : ''}ingekort`);
  const more = h('button', { 'aria-expanded': 'false', onclick: () => {
    const open = box.classList.toggle('open');
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Lees minder' : 'Lees meer';
  } }, 'Lees meer');
  box.replaceChildren(text, source, more);
  box.hidden = false;
}
/** Blijft onzichtbaar tot er een beschrijving is. */
export function aboutEl(album) {
  const box = h('div', { class: 'about', hidden: true });
  const s = saved(album);
  if (s?.text) draw(box, s);
  else if (due(album)) fetchAbout(album.id).then((hit) => { if (hit && box.isConnected) draw(box, hit); }).catch((e) => console.warn('beschrijving', e));
  return box;
}
