// Smaakanalyse per artiest: vergelijkt de platen in de collectie met de studioalbums die er niet in staan.
// Discografie, genres en beoordelingen komen van MusicBrainz (genres en beoordelingen: CC BY-NC-SA 3.0, dus altijd met bronvermelding).
// De discografie blijft bewaard; de analyse zelf wordt steeds opnieuw berekend uit de collectie van dat moment.
import { state, artistById, albumsOfArtist, onWishlist } from './store.js';
import { mb } from './api.js';
import { nameKey } from './names.js';
import { db } from './db.js';
import { norm, sleep, todayISO } from './util.js';
import { skip } from './artistphoto.js';

const DAY = 864e5;
const KEEP_DAYS = 45, RETRY_DAYS = 3;
const TRIES = 6; // MusicBrainz is geregeld even te druk

// ---------- Discografie ----------
const cache = new Map();
const busy = new Map();
const found = new Map(); // wie het is, zodat een nieuwe poging niet van voren af aan begint
const keyOf = (artist) => `disco:${nameKey(artist.name) || norm(artist.name)}`;
const quote = (s) => `"${s.replace(/["\\]/g, ' ')}"`;

/** De artiest via een plaat uit de collectie, zodat een naamgenoot niet meetelt. */
async function findArtist(artist) {
  const mine = (credits) => (credits || []).find((c) => [c.name, c.artist.name].some((n) => nameKey(n) === nameKey(artist.name)))?.artist.id;
  const albums = albumsOfArtist(artist.id);
  const linked = albums.find((a) => a.mbReleaseGroupId);
  if (linked) {
    const id = mine((await mb(`/release-group/${linked.mbReleaseGroupId}`, { inc: 'artist-credits' }, TRIES))['artist-credit']);
    if (id) return id;
  }
  for (const a of albums.slice(0, 4)) {
    const title = plain(a.title).trim();
    if (!title) continue;
    const d = await mb('/release-group/', { query: `artist:${quote(artist.name)} AND releasegroup:${quote(title)}`, limit: 10 }, TRIES);
    for (const g of d['release-groups'] || []) {
      const id = sameTitle(titleOf(g.title), titleOf(a.title)) && mine(g['artist-credit']);
      if (id) return id;
    }
  }
  return null;
}
async function download(artist) {
  const key = keyOf(artist);
  const mbid = found.get(key) || await findArtist(artist);
  if (!mbid) return { at: Date.now(), albums: [] };
  found.set(key, mbid);
  const list = [];
  for (let offset = 0, total = 1; offset < Math.min(total, 500); offset += 100) {
    const d = await mb('/release-group', { artist: mbid, type: 'album', 'release-group-status': 'website-default', inc: 'genres+ratings', limit: 100, offset }, TRIES);
    total = d['release-group-count'];
    list.push(...d['release-groups']);
  }
  return {
    at: Date.now(), mbid,
    albums: list.filter((g) => g['first-release-date']).map((g) => ({
      id: g.id, title: g.title, date: g['first-release-date'], year: +g['first-release-date'].slice(0, 4),
      studio: !(g['secondary-types'] || []).length,
      genres: (g.genres || []).map((x) => [x.name, x.count]), rating: g.rating?.value || 0, votes: g.rating?.['votes-count'] || 0,
    })),
  };
}
const fresh = (d) => Date.now() - d.at < (d.albums.length ? KEEP_DAYS : RETRY_DAYS) * DAY;
export const knownDiscography = (artist) => cache.get(keyOf(artist));
/** Alleen wat er al bewaard is, zonder internet: meteen, of een belofte als het nog gelezen moet worden. */
export function savedDiscography(artist) {
  const key = keyOf(artist);
  if (cache.has(key)) return cache.get(key);
  return db.kvGet(key, null).then((d) => { if (d && !cache.has(key)) cache.set(key, d); return cache.get(key) || null; }).catch(() => null);
}
/** Bewaarde discografie, of een nieuwe. Zonder verbinding is een oude beter dan geen. */
export function discography(artist) {
  const key = keyOf(artist);
  if (!busy.has(key)) {
    busy.set(key, (async () => {
      const old = cache.get(key) || await db.kvGet(key, null).catch(() => null);
      if (old) cache.set(key, old);
      if (old && fresh(old)) return old;
      try {
        const d = await download(artist);
        cache.set(key, d);
        await db.kvSet(key, d).catch(() => {});
        return d;
      } catch (e) { if (old?.albums.length) return old; throw e; }
    })().finally(() => busy.delete(key)));
  }
  return busy.get(key);
}

let warming = false, again = false;
/** Haalt op de achtergrond rustig op wat nog ontbreekt, zodat de analyse klaarstaat als je een plaat opent. */
export async function prepareTaste() {
  if (warming) { again = true; return; }
  warming = true;
  do {
    again = false;
    let failed = 0;
    for (const { id } of [...state.artists]) {
      const artist = artistById(id);
      if (!artist || skip(artist.name)) continue;
      const known = cache.get(keyOf(artist)) || await db.kvGet(keyOf(artist), null).catch(() => null);
      if (known && fresh(known)) continue;
      try { await discography(artist); failed = 0; } catch { if (++failed === 3) break; } // te druk of geen verbinding: volgende keer verder
      await sleep(failed ? 20000 : 4000); // zoeken gaat voor
    }
  } while (again);
  warming = false;
}

// ---------- Welke platen staan in de collectie? ----------
const plain = (t) => (t || '').replace(/\s*[([][^)\]]*(remaster|deluxe|edition|version|expanded|anniversary|bonus|mono|stereo|\d{4})[^)\]]*[)\]]/gi, '')
  .replace(/\s[-–:]\s[^-–:]*(remaster|deluxe|edition|version).*$/i, '');
// Ook titels die alleen uit een teken bestaan, zoals ÷ en ×
const titleOf = (t) => nameKey(plain(t)) || norm(plain(t)).replace(/×/g, 'x').replace(/[−–]/g, '-').replace(/\s/g, '');
const sameTitle = (a, b) => a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ');

function split(all, mine) {
  const owned = new Map(), left = [];
  const free = (g) => !owned.has(g);
  const nearest = (list, a) => list.sort((x, y) => y.studio - x.studio || Math.abs(x.year - (a.year || x.year)) - Math.abs(y.year - (a.year || y.year)))[0];
  const steps = [
    (a) => all.find((g) => g.id === a.mbReleaseGroupId),
    (a) => nearest(all.filter((g) => free(g) && titleOf(g.title) === titleOf(a.title)), a),
    // Langere of kortere titel, of een titel zonder letters (★): alleen als het jaar ook klopt
    (a) => nearest(all.filter((g) => free(g) && Math.abs(g.year - a.year) <= 1 && sameTitle(titleOf(g.title), titleOf(a.title))), a),
    (a) => { const l = all.filter((g) => free(g) && g.studio && g.year === a.year && !nameKey(g.title)); return l.length === 1 ? l[0] : null; },
  ];
  let todo = mine;
  for (const step of steps) {
    todo = todo.filter((a) => { const g = step(a); if (g && free(g)) owned.set(g, a); return !g; });
  }
  left.push(...todo);
  const studio = all.filter((g) => g.studio && g.date <= todayISO() && !g.genres.some(([n]) => n === 'spoken word' && g.genres.length < 4))
    .sort((a, b) => a.date.localeCompare(b.date));
  // Een plaat die we niet konden plaatsen, kan best een van de 'ontbrekende' zijn: die raden we dan niet aan
  const unsure = (g) => left.some((a) => a.year === g.year || sameTitle(titleOf(g.title), titleOf(a.title)));
  return { owned, studio, missing: studio.filter((g) => !owned.has(g) && !unsure(g)) };
}

// ---------- Wat voor muziek is het? ----------
// [herkenning, naam, "de … kant van"]
const TRAITS = {
  hard: [/hard rock|metal|punk|grunge|garage|arena|industrial|stoner/, 'Stevig', 'stevige kant'],
  wide: [/progressive|\bprog\b|art rock|art pop|psychedeli|experimental|avant|symphonic|krautrock|rock opera|space rock/, 'Avontuurlijk', 'avontuurlijke kant'],
  glam: [/glam|music hall|baroque pop|cabaret|vaudeville/, 'Theatraal', 'theatrale kant'],
  pop: [/^pop$|pop rock|soft rock|power pop|piano rock|\baor\b|britpop|nederpop|dance-pop|europop|teen pop|sophisti|country pop|beat music|merseybeat|pop soul/, 'Melodieus', 'melodieuze kant'],
  folk: [/folk|singer-songwriter|acoustic|country|americana|chanson|kleinkunst|bluegrass/, 'Akoestisch', 'akoestische kant'],
  blues: [/blues|rock and roll|rockabilly|boogie/, 'Bluesy', 'bluesy kant'],
  soul: [/soul|r&b|gospel|motown/, 'Soulvol', 'soulvolle kant'],
  groove: [/funk|disco|dance-rock|^dance$|reggae|ska\b|latin|afrobeat|worldbeat/, 'Dansbaar', 'dansbare kant'],
  synth: [/electro|synth|new wave|ambient|techno|house|drum and bass|jungle|trip hop|downtempo|new romantic|alternative dance|dark wave/, 'Elektronisch', 'elektronische kant'],
  jazz: [/jazz|bebop|swing|bossa/, 'Jazzy', 'jazzy kant'],
  rap: [/hip hop|\brap\b|trap|boom bap|grime/, 'Hiphop', 'hiphopkant'],
  alt: [/alternative rock|indie|post-punk|dream pop|shoegaze|lo-fi|bedroom pop|alternative pop/, 'Alternatief', 'alternatieve kant'],
  classic: [/classical|orchestral|soundtrack/, 'Klassiek', 'klassieke kant'],
};
const kinds = new Map();
function kindsOf(genre) {
  if (!kinds.has(genre)) kinds.set(genre, Object.keys(TRAITS).filter((k) => TRAITS[k][0].test(genre)));
  return kinds.get(genre);
}
/** Aandeel per eigenschap en per genre, van 0 tot 1. Null als er te weinig stemmen zijn. 'Rock' zegt te weinig en telt niet mee. */
function soundOf(g) {
  const used = g.genres.filter(([n]) => kindsOf(n).length);
  const total = used.reduce((n, [, c]) => n + c, 0);
  if (total < 2) return null;
  const kind = {}, genre = {};
  for (const [n, c] of used) {
    genre[n] = c / total;
    for (const k of kindsOf(n)) kind[k] = (kind[k] || 0) + c / total / kindsOf(n).length;
  }
  return { kind, genre };
}
export function average(list) {
  const out = {};
  const total = list.reduce((n, x) => n + x.weight, 0) || 1;
  for (const { sound, weight } of list) for (const [k, v] of Object.entries(sound.kind)) out[k] = (out[k] || 0) + (v * weight) / total;
  return out;
}
export function cosine(a, b) {
  let dot = 0, x = 0, y = 0;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const p = a[k] || 0, q = b[k] || 0; dot += p * q; x += p * p; y += q * q; }
  return dot / Math.sqrt(x * y || 1);
}
/** Het genre binnen een eigenschap dat deze platen het meest delen */
function mainGenre(list, kind) {
  const sum = {};
  for (const { sound } of list) for (const [n, v] of Object.entries(sound.genre)) if (kindsOf(n).includes(kind)) sum[n] = (sum[n] || 0) + v;
  return Object.entries(sum).sort((a, b) => b[1] - a[1])[0]?.[0];
}

// ---------- Tekst ----------
export const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} en ${list[list.length - 1]}` : list[0]);
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const CLEAR = 0.15; // vanaf dit aandeel is een eigenschap duidelijk aanwezig op een plaat
const has = (kind) => (x) => (x.sound.kind[kind] || 0) >= CLEAR;
/** De platen waarop een genre het sterkst aanwezig is */
const topOf = (list, genre, n) => list.filter((x) => x.sound.genre[genre]).sort((a, b) => b.sound.genre[genre] - a.sound.genre[genre]).slice(0, n);
/** Eigen platen heten zoals in de collectie, dus Blackstar in plaats van ★ */
const nameOf = (g, a) => (a && plain(a.title).trim()) || g.title;
const titles = (list) => and(list.map((x) => nameOf(x.g, x.a)));

/** Kortste periode met minstens driekwart van de eigen platen, als die er echt uitspringt. */
function period(studio, owned) {
  const years = studio.filter((g) => owned.has(g)).map((g) => g.year);
  const need = Math.ceil(years.length * 0.75);
  if (need < 4 || studio.length - years.length < 3) return null;
  let best = null;
  for (let i = 0; i + need <= years.length; i++) {
    const from = years[i], to = years[i + need - 1];
    if (!best || to - from < best.to - best.from) best = { from, to };
  }
  const inside = (y) => y >= best.from && y <= best.to;
  const n = years.filter(inside).length, all = studio.filter((g) => inside(g.year)).length;
  const span = studio[studio.length - 1].year - studio[0].year;
  if (best.to - best.from > span * 0.45 || n / all < (1.4 * years.length) / studio.length) return null;
  return { ...best, n, of: years.length };
}

function pickTip(artist, missing, mine, profile) {
  const top = Math.max(1, ...missing.map((g) => g.votes));
  const rated = missing.map((g) => {
    const sound = soundOf(g);
    const fit = sound && mine.length ? cosine(profile, sound.kind) : 0.4;
    const liked = ((g.rating * g.votes + 3.5 * 5) / (g.votes + 5) - 3) / 1.5; // weinig stemmen tellen minder zwaar
    const wish = onWishlist(g.title, artist.name);
    return { g, sound, wish, score: 0.5 * fit + 0.3 * liked + 0.2 * (Math.log1p(g.votes) / Math.log1p(top)) + (wish ? 0.05 : 0) };
  }).filter((x) => x.sound || x.g.votes).sort((a, b) => b.score - a.score);
  const tip = rated[0];
  if (!tip) return null;
  const why = [];
  const twin = tip.sound && mine.map((x) => ({ ...x, near: cosine(x.sound.kind, tip.sound.kind) })).sort((a, b) => b.near - a.near)[0];
  if (twin && twin.near >= 0.6) {
    const shared = Object.keys(tip.sound.genre).filter((n) => twin.sound.genre[n])
      .sort((a, b) => Math.min(tip.sound.genre[b], twin.sound.genre[b]) - Math.min(tip.sound.genre[a], twin.sound.genre[a])).slice(0, 2);
    why.push(shared.length ? `Net als ${nameOf(twin.g, twin.a)} een plaat met ${and(shared)}.` : `Ligt qua stijl dicht bij ${nameOf(twin.g, twin.a)}.`);
  }
  if (tip.g.votes >= 5) why.push(`Krijgt gemiddeld ${tip.g.rating.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} van de 5 bij MusicBrainz (${tip.g.votes} stemmen).`);
  if (!why.length) {
    const what = tip.sound && and(Object.entries(tip.sound.genre).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n));
    why.push(what ? `Een plaat met ${what} die je nog niet hebt.` : 'Deze staat nog niet in je collectie.');
  }
  return { id: tip.g.id, title: tip.g.title, year: tip.g.year, why: why.join(' '), genre: tip.sound && cap(Object.entries(tip.sound.genre).sort((a, b) => b[1] - a[1])[0][0]) };
}

/**
 * De analyse, of null als er over deze artiest te weinig bekend is.
 * { head, intro, short, more[], discs[{ title, year, owned, tip }], have, bars[{ label, mine, rest }], tip, all }
 */
export function analyse(artist, disco) {
  const collection = albumsOfArtist(artist.id);
  if (!disco?.albums.length || !collection.length) return null;
  const { owned, studio, missing } = split(disco.albums, collection);
  if (!owned.size) return null;
  const hear = (g, a) => ({ g, a, sound: soundOf(g), weight: a?.rating ? 0.4 + a.rating * 0.25 : 1 });
  const mine = [...owned].map(([g, a]) => hear(g, a)).filter((x) => x.sound);
  const rest = missing.map((g) => hear(g)).filter((x) => x.sound);
  const profile = average(mine), other = average(rest);
  const have = studio.filter((g) => owned.has(g)).length;
  const tip = pickTip(artist, missing, mine, profile);
  const all = studio.length > 0 && have === studio.length;
  const more = [];
  let head, intro, bars = [];

  const strongest = Object.keys(profile).sort((a, b) => profile[b] - profile[a]);
  const lift = (k) => (profile[k] || 0) - (other[k] || 0);
  const compare = mine.length >= 3 && rest.length >= 3;
  if (!mine.length) {
    head = 'Nog te weinig bekend';
    intro = `Over de klank van je ${collection.length === 1 ? 'plaat' : 'platen'} van ${artist.name} is te weinig bekend voor een eerlijk oordeel.`;
  } else if (compare) {
    // Alleen wat duidelijk vaker voorkomt dan op de platen die ontbreken, en op minstens de helft van de eigen platen
    const up = Object.keys(profile).filter((k) => lift(k) >= 0.06 && profile[k] >= 0.12 && profile[k] >= 1.25 * (other[k] || 0) && mine.filter(has(k)).length >= mine.length / 2)
      .sort((a, b) => lift(b) - lift(a));
    const down = Object.keys(other).filter((k) => lift(k) <= -0.06 && other[k] >= 0.12 && other[k] >= 1.25 * (profile[k] || 0) && rest.filter(has(k)).length >= 2)
      .sort((a, b) => lift(a) - lift(b));
    const era = period(studio, owned);
    if (up.length) {
      const k = up[0], sure = mine.length >= 4 && lift(k) >= 0.1;
      const n = mine.filter(has(k)).length, m = rest.filter(has(k)).length, genre = mainGenre(mine, k);
      const times = profile[k] / (other[k] || 0.01);
      head = `${sure ? 'Je valt voor' : 'Je lijkt te vallen voor'} de ${TRAITS[k][2]}`;
      // Klinkt het bijna overal door, dan zit het verschil in hoe zwaar het meetelt en niet in het aantal platen
      intro = n / mine.length - m / rest.length >= 0.25
        ? `${cap(genre)} en verwante genres hoor je duidelijk op ${n === mine.length ? `al je ${n} platen` : `${n} van je ${mine.length} platen`}, tegen ${m} van de ${rest.length} die je niet hebt.`
        : `${cap(genre)} en verwante genres wegen op jouw platen ${times >= 2.7 ? 'veel zwaarder' : times >= 1.8 ? 'zo’n twee keer zo zwaar' : 'duidelijk zwaarder'} ${times >= 1.8 && times < 2.7 ? 'als' : 'dan'} op de platen die je niet hebt.`;
      more.push(`Het sterkst hoor je dat op ${titles(topOf(mine, genre, 2))}.`);
      if (up[1]) { const g = mainGenre(mine, up[1]); more.push(`Ook de ${TRAITS[up[1]][2]} komt bij jou sterker terug, met ${g} op bijvoorbeeld ${titles(topOf(mine, g, 1))}.`); }
    } else {
      head = 'Je kiest in de volle breedte';
      intro = `Je platen klinken ongeveer als het hele werk van ${artist.name}. Eén stijl springt er niet uit.`;
    }
    if (down.length) { const g = mainGenre(rest, down[0]); more.push(`Wat je liet staan leunt meer op ${g}, zoals ${titles(topOf(rest, g, 2))}. Die kant lijkt je minder te trekken.`); }
    if (era) more.push(`${era.n} van je ${era.of} studioalbums ${era.from === era.to ? `komen uit ${era.from}` : `komen uit de jaren ${era.from} tot en met ${era.to}`}. Dat lijkt jouw periode.`);
    bars = [...new Set([...up.slice(0, 2), ...down.slice(0, 1), ...strongest])].slice(0, 3);
  } else {
    const k = strongest[0];
    const what = and([...new Set(strongest.slice(0, 2).map((x) => mainGenre(mine, x)))]);
    if (all) head = 'Alle studioalbums in huis';
    else head = mine.length < 3 ? 'Een eerste indruk' : `Veel van de ${TRAITS[k][2]}`;
    intro = mine.length === 1 ? `${titles(mine)} draait om ${what}.` : `Je platen draaien samen vooral om ${what}.`;
    if (!all && mine.length < 3) more.push(`Met ${mine.length === 1 ? 'één plaat' : 'twee platen'} is het te vroeg om iets over je smaak te zeggen. Vanaf drie platen vergelijkt de app ze met wat je niet hebt.`);
    bars = strongest.slice(0, 3);
  }
  // Eigen sterren, als er één plaat bovenuit steekt
  const stars = collection.filter((a) => a.rating).sort((a, b) => b.rating - a.rating);
  if (stars.length >= 2 && stars[0].rating > stars[1].rating) more.push(`Je hoogste waardering gaat naar ${stars[0].title}. Platen die jij hoger waardeert, tellen hier zwaarder mee.`);

  // Eén zin voor onder de nummers; een kop als 'Een eerste indruk' zegt daar op zichzelf te weinig
  const short = !mine.length ? '' : !all && mine.length < 3 ? intro : `${head}.`;
  return {
    head, intro, short, more, have, all, tip,
    discs: studio.map((g) => ({ title: nameOf(g, owned.get(g)), year: g.year, owned: owned.has(g), tip: g.id === tip?.id })),
    bars: bars.filter((k) => (profile[k] || 0) + (other[k] || 0) > 0.05).map((k) => ({ label: TRAITS[k][1], mine: profile[k] || 0, rest: compare ? other[k] || 0 : null })),
  };
}
