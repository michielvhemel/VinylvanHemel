// Nakijken wat na een Excel-herstel onduidelijk is: platen die iemand zelf heeft ingetypt en nummers zonder plaat.
import { h, icon, norm, toast, loader, plural, debounce } from './util.js';
import { state, albumById, wishById, newAlbum, addAlbum, saveAlbum, saveWish, deleteAlbum, deleteWish, delBlob, setLoose } from './store.js';
import { openSheet } from './sheet.js';
import { coverEl } from './common.js';
import { resolveResult, mbSearch, mbAlike } from './api.js';
import { searchOnline } from './find.js';
import { failed } from './add.js';

const UNKNOWN = ['Zonder titel', 'Onbekende artiest'];
const typed = (s) => (UNKNOWN.includes(s) ? '' : s || '');

// ---------- Vergelijken ----------
const plain = (s) => norm(s).replace(/\s*[([].*?[)\]]/g, '').replace(/&/g, ' and ').replace(/\b(the|de|het)\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || norm(s);
/** Hoe sterk twee namen op elkaar lijken, van 0 tot 1. Tikfouten tellen licht. */
export function alike(a, b) {
  a = plain(a); b = plain(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const pairs = (s) => { const m = new Map(); s = ` ${s} `; for (let i = 0; i < s.length - 1; i++) { const p = s.slice(i, i + 2); m.set(p, (m.get(p) || 0) + 1); } return m; };
  const x = pairs(a), y = pairs(b);
  let same = 0;
  for (const [p, n] of x) same += Math.min(n, y.get(p) || 0);
  return (2 * same) / (a.length + b.length + 2);
}
/** Score en uitleg voor een voorstel bij wat er getypt is. */
export function compare(item, r) {
  const artist = typed(item.artist), title = typed(item.title);
  const score = (a, t) => (a && t ? 0.45 * alike(a, r.artist) + 0.55 * alike(t, r.title) : 0.8 * (a ? alike(a, r.artist) : alike(t, r.title)));
  const straight = score(artist, title), swapped = artist && title ? score(title, artist) : 0;
  const turned = swapped > straight + 0.2;
  let s = turned ? swapped - 0.03 : straight;
  const year = item.year && r.year ? (item.year === r.year ? 1 : -1) : 0;
  s += year * 0.04;
  let tip;
  if (turned) tip = 'Artiest en album lijken omgewisseld';
  else if (artist && title && straight > 0.97) tip = year > 0 ? 'Artiest, album en jaar kloppen' : year < 0 ? `Artiest en album kloppen, het jaar niet (jij: ${item.year})` : 'Artiest en album kloppen';
  else if (!artist) tip = 'Je vulde geen artiest in';
  else if (!title) tip = 'Je vulde geen album in';
  else if (straight > 0.7) tip = 'Lijkt er sterk op, andere schrijfwijze';
  else tip = alike(artist, r.artist) > 0.8 ? 'Wel dezelfde artiest' : 'Lijkt er een beetje op';
  return { score: s, tip };
}
const SURE = 0.75;

/**
 * Zoekt voorstellen, het beste eerst. Eerst op alles wat er getypt is; levert dat niets overtuigends op
 * (een tikfout is genoeg), dan ook in MusicBrainz, dat tikfouten vergeeft, en op alleen het album.
 */
async function suggest(item, text) {
  const online = async (q) => (await searchOnline(q)).results;
  const artist = typed(item.artist), title = typed(item.title);
  const tries = [[online, text], text === `${artist} ${title}` ? [() => mbAlike(artist, title), text] : [mbSearch, text],
    ...(title && norm(title) !== norm(text) ? [[online, title]] : [])];
  const found = new Map();
  let error = null, best = [];
  for (const [fn, q] of tries) {
    try {
      for (const r of await fn(q)) {
        const k = `${plain(r.artist)}|${norm(r.title)}`;
        if (!found.has(k)) found.set(k, { r, ...compare(item, r) });
      }
    } catch (e) { error = e; }
    best = [...found.values()].sort((x, y) => y.score - x.score || x.r.title.length - y.r.title.length).slice(0, 5);
    if (best[0]?.score >= SURE) break;
  }
  if (!best.length && error) throw error;
  return best;
}

// ---------- Wat er nog open staat ----------
const queue = () => [
  ...state.albums.filter((a) => a.check).map((a) => ({ kind: 'album', id: a.id })),
  ...state.wishlist.filter((w) => w.check).map((w) => ({ kind: 'wish', id: w.id })),
  ...state.loose.map((l) => ({ kind: 'loose', id: l.id })),
];
export const reviewCount = () => queue().length;
const itemOf = ({ kind, id }) => (kind === 'album' ? albumById(id) : kind === 'wish' ? wishById(id) : state.loose.find((l) => l.id === id));
const save = (kind, item) => (kind === 'album' ? saveAlbum(item) : saveWish(item));
const twinOf = (kind, item) => {
  const same = (x) => x.id !== item.id && alike(x.title, item.title) > 0.92 && alike(x.artist, item.artist) > 0.92;
  if (!typed(item.title) || !typed(item.artist)) return null;
  const album = state.albums.find(same);
  return kind === 'album' ? album && { x: album, where: 'collectie' } : (state.wishlist.find(same) && { x: state.wishlist.find(same), where: 'wishlist' }) || (album && { x: album, where: 'collectie' });
};

// ---------- Verwerken ----------
const has = (v) => v != null && v !== '';
const known = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => has(v)));
/** Koppelt een zoekresultaat. Wat zelf is ingevuld (jaar, genre, persing, nummers, hoes) blijft staan. */
async function link(kind, id, r) {
  const f = await resolveResult(r, { full: kind === 'album' });
  const a = itemOf({ kind, id });
  if (!a) return null;
  const own = known({ year: a.year, genre: a.genre });
  if (a.coverBlobId) {
    if (f.coverBlobId) await delBlob(f.coverBlobId);
    for (const k of ['coverBlobId', 'coverUrl', 'coverSource', 'coverHQ']) delete f[k];
  }
  if (kind === 'album') {
    // Eigen nummers blijven staan, tenzij de gevonden lijst ze allemaal al heeft
    if ((a.tracks || []).some((t) => !(f.tracks || []).some((x) => alike(x.title, t.title) > 0.9))) { delete f.tracks; delete f.trackSource; }
    else if (!f.tracks?.length) delete f.tracks;
    if (f.pressing || a.pressing) f.pressing = { ...f.pressing, ...known(a.pressing) };
  } else {
    delete f.tracks; delete f.trackSource; delete f.pressing; delete f._discogsArtistId;
    Object.assign(f, known({ discogsMasterId: f.discogsMasterId || r.masterId, appleId: r.appleId, appleUrl: r.appleUrl }));
  }
  Object.assign(a, known(f), own);
  if (!twinOf(kind, a)) delete a.check; // anders volgt nog de vraag of ze samen mogen
  await save(kind, a);
  return a;
}
async function keep(kind, item) { delete item.check; await save(kind, item); }
/** Voegt de ingetypte plaat bij de bestaande; wat daar al staat, blijft staan. */
async function merge(kind, item, { x, where }) {
  if (kind === 'album') {
    for (const k of ['year', 'genre', 'purchaseDate', 'purchasePlace', 'price']) if (!has(x[k]) && has(item[k])) x[k] = item[k];
    if (!x.rating) x.rating = item.rating;
    if (item.notes && !(x.notes || '').includes(item.notes)) x.notes = [x.notes, item.notes].filter(Boolean).join('\n');
    if (item.pressing) x.pressing = { ...known(item.pressing), ...known(x.pressing) };
    addTracks(x, item.tracks || []);
    if (!x.coverBlobId && item.coverBlobId) { x.coverBlobId = item.coverBlobId; x.coverSource = item.coverSource; delete item.coverBlobId; }
    await saveAlbum(x);
    await deleteAlbum(item.id);
  } else await deleteWish(item.id);
  toast(where === 'wishlist' ? 'Dubbele plaat van je wishlist gehaald' : kind === 'wish' ? 'Van je wishlist gehaald' : `Samengevoegd met ${x.title}`);
}
function addTracks(album, list) {
  const there = new Set((album.tracks || []).map((t) => norm(t.title)));
  const fresh = list.filter((t) => !there.has(norm(t.title)));
  if (fresh.length && !album.tracks?.length) album.trackSource = 'handmatig';
  album.tracks = [...(album.tracks || []), ...fresh];
  return fresh.length;
}
const dropLoose = (id) => setLoose(state.loose.filter((l) => l.id !== id));

// ---------- Scherm ----------
function choice(item, { tip, best, label, onclick }) {
  return h('button', { class: 'rrow pick', onclick }, coverEl(item),
    h('span', { class: 'txt' }, best ? h('span', { class: 'chip' }, 'Aanbevolen') : null, h('b', { class: 'one' }, item.title),
      h('span', { class: 'one' }, [item.artist, item.year].filter(Boolean).join(' · ')), h('span', { class: 'tip' }, tip)),
    h('span', { class: 'done' }, label));
}
const card = (...kids) => h('div', { class: 'card' }, ...kids);
const field = (label, value, oninput) => {
  const i = h('input', { type: 'search', value, placeholder: 'Artiest of album', 'aria-label': label, enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off' });
  const deb = debounce(() => oninput(i.value), 450);
  i.addEventListener('input', deb);
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); });
  return h('label', { class: 'searchfield' }, icon('search'), i);
};

export function openReview() {
  const later = new Set();
  let done = 0, busy = false;
  if (!reviewCount()) return;
  openSheet((s) => {
    const todo = () => queue().filter((q) => !later.has(q.id));
    const next = () => {
      const list = todo();
      if (!list.length) {
        s.close();
        const left = reviewCount();
        toast(left ? `Nog ${left} te controleren, bij Instellingen` : 'Alles staat goed in je collectie');
        return;
      }
      s.body.scrollTop = 0;
      const q = list[0];
      (q.kind === 'loose' ? drawLoose : drawAlbum)(q, itemOf(q), `${done + 1} van ${done + list.length}`);
    };
    // Eén keuze tegelijk; gaat er iets mis, dan blijft de plaat gewoon in de lijst staan
    const act = (fn, text = 'Verwerken…') => async () => {
      if (busy) return;
      busy = true;
      const before = todo().length;
      s.body.replaceChildren(loader(text));
      try { await fn(); } catch (e) { console.error(e); toast('Dat lukte niet. Probeer het opnieuw.'); }
      busy = false;
      done += Math.max(0, before - todo().length);
      next();
    };
    const skip = (id) => h('button', { class: 'btn soft', onclick: () => { later.add(id); done++; next(); } }, 'Later');
    const head = (title, step) => h('div', { class: 'bar' },
      h('span', { style: 'display:flex;flex-direction:column;gap:2px;min-width:0' }, h('span', { class: 'muted', style: 'font-size:13px' }, step), h('h2', null, title)),
      h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close')));
    const wrote = (label, main, sub) => h('div', { class: 'bcard', style: 'gap:2px;background:var(--tint-gold)' },
      h('span', { style: 'font-size:13px;color:var(--gold-dark)' }, label), h('b', null, main), sub ? h('span', { style: 'font-size:14px' }, sub) : null);

    function drawAlbum({ kind, id }, a, step) {
      const place = kind === 'album' ? 'collectie' : 'wishlist';
      const mine = [typed(a.artist) || 'geen artiest', a.year, a.tracks?.length ? plural(a.tracks.length, 'nummer', 'nummers') : null].filter(Boolean).join(' · ');
      const out = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
      const twin = twinOf(kind, a);
      const stay = h('button', { class: 'btn soft', onclick: act(() => keep(kind, a)) }, twin ? 'Nee, dit is een andere plaat' : 'Laat staan zoals ik het typte');
      s.body.replaceChildren(head(twin ? 'Deze staat er al' : 'Welke plaat is dit?', step),
        wrote(`Jij zette ${kind === 'album' ? 'in' : 'op'} je ${place}`, typed(a.title) || 'Geen album ingevuld', mine), out, stay, skip(id));
      if (twin) {
        out.append(h('span', { class: 'seclabel' }, `Al in je ${twin.where}`),
          card(choice(twin.x, { best: true, label: kind === 'album' ? 'Voeg samen' : 'Haal weg', tip: kind === 'album' ? 'Wat jij invulde, komt bij deze plaat' : `Je rij verdwijnt van je wishlist`, onclick: act(() => merge(kind, a, twin)) })));
        return;
      }
      const results = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
      let seq = 0;
      const search = async (text) => {
        const my = ++seq;
        if (text.trim().length < 2) { results.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, 'Typ een artiest of album om te zoeken.')); return; }
        results.replaceChildren(loader('Zoeken…'));
        try {
          const found = await suggest(a, text);
          if (my !== seq) return;
          if (!found.length) { results.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, 'Niets gevonden. Probeer alleen de artiest of alleen het album, of een andere spelling.')); return; }
          results.replaceChildren(card(...found.map(({ r, score, tip }, i) => choice({ title: r.title, artist: r.artist, year: r.year, coverUrl: r.thumb || r.cover },
            { tip, best: i === 0 && score >= SURE, label: 'Koppel', onclick: act(async () => { const x = await link(kind, id, r); if (x && !x.check) toast(`${x.title} staat goed ${kind === 'album' ? 'in' : 'op'} je ${place}`); }, 'Hoes en nummers ophalen…') }))),
          found[0].score < SURE ? h('p', { class: 'hint', style: 'margin:0' }, 'Tip: geen van deze platen lijkt er sterk op. Pas je zoekwoorden aan, of laat de plaat zo staan.') : null);
        } catch (e) { console.error(e); if (my === seq) results.replaceChildren(failed(() => search(text), e)); }
      };
      const start = [typed(a.artist), typed(a.title)].filter(Boolean).join(' ');
      out.append(field('Zoek de juiste plaat', start, search), results);
      search(start);
    }

    function drawLoose({ id }, l, step) {
      const results = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
      const names = l.tracks.slice(0, 3).map((t) => t.title).join(', ') + (l.tracks.length > 3 ? ` en ${l.tracks.length - 3} meer` : '');
      const named = l.title || l.artist;
      const show = (text) => {
        const q = norm(text);
        const list = (q ? state.albums.filter((a) => norm(`${a.artist} ${a.title}`).includes(q)).map((a) => ({ a, ...compare(l, a) }))
          : state.albums.map((a) => (a.id === l.near ? { a, score: 1, tip: 'In je bestand staan ze direct onder deze plaat' } : { a, ...(named ? compare(l, a) : { score: 0 }) })).filter((x) => x.score > 0.4))
          .sort((x, y) => y.score - x.score).slice(0, 5);
        results.replaceChildren(list.length ? card(...list.map(({ a, score, tip }, i) => choice(a, { tip: tip || 'Uit je collectie', best: i === 0 && score >= SURE, label: 'Kies', onclick: act(async () => {
          const n = addTracks(a, l.tracks);
          await saveAlbum(a);
          await dropLoose(id);
          toast(n ? `${plural(n, 'nummer', 'nummers')} toegevoegd aan ${a.title}` : `Die nummers stonden al bij ${a.title}`);
        }) }))) : h('p', { class: 'hint', style: 'margin:0' }, q ? 'Geen plaat met deze naam in je collectie.' : 'Geen plaat in je collectie lijkt hierop. Zoek er zelf een, of maak een nieuwe plaat.'));
      };
      s.body.replaceChildren(head('Bij welke plaat horen deze?', step),
        wrote(`${plural(l.tracks.length, 'nummer', 'nummers')} zonder plaat`, names, named ? `Jij schreef: ${[l.artist, l.title].filter(Boolean).join(' – ')}` : null),
        field('Zoek in je collectie', '', show), results,
        named ? h('button', { class: 'btn soft', onclick: act(async () => {
          await addAlbum({ ...newAlbum({ title: l.title || UNKNOWN[0], artist: l.artist, tracks: l.tracks, trackSource: 'handmatig' }), check: true });
          await dropLoose(id);
        }) }, 'Maak er een nieuwe plaat van') : null,
        skip(id),
        h('button', { class: 'btn red', onclick: act(() => dropLoose(id)) }, l.tracks.length === 1 ? 'Verwijder dit nummer' : 'Verwijder deze nummers'));
      show('');
    }
    next();
  }, { cls: 'grey' });
}
