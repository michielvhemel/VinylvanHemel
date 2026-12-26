// De maker op de pagina van een plaat of boek: een korte samenvatting en een eigen tabblad.
// `kind` zegt om wie het gaat: ARTIST hieronder, of AUTHOR in js/author.js.
import { h, icon, plural, pickFile, toast } from './util.js';
import { albumById, artistById, albumsOfArtist, wishesOfArtist, latestAlbumOf, saveArtist, putBlob, delBlob } from './store.js';
import { actionSheet } from './sheet.js';
import { thumbEl, imgInto } from './common.js';
import { askDropAlbum, openWish } from './album.js';
import { pressable, holdable } from './press.js';
import { downscale } from './api.js';
import { fetchArtistPhotos } from './artistphoto.js';
import { savedDiscography, analyse } from './taste.js';
import { tasteCard, RECORDS } from './tastecard.js';

const ARTIST = {
  of: (albumId) => artistById(albumById(albumId)?.artistId), id: (art) => art.id, get taste() { return RECORDS; },
  mine: (art) => albumsOfArtist(art.id), wishes: wishesOfArtist, latest: (art) => latestAlbumOf(art.id),
  saved: savedDiscography, analyse, cover: (a) => thumbEl(a), drop: (a) => askDropAlbum(a), openWish: (id) => openWish(id), changePhoto,
  words: ['plaat', 'platen'], now: 'Deze plaat', photo: 'Wijzig artiestfoto', empty: 'Vul via het potlood een artiest in, dan zie je hier je andere platen.',
};
const countLine = (kind, list, wishes) => `${plural(list.length, ...kind.words)} in je collectie${wishes.length ? ` · ${wishes.length} op je wishlist` : ''}`;
/** Foto van de maker, anders de hoes van de laatste aanwinst, anders een poppetje */
function face(kind, art) {
  const el = h('span', { class: art.photoBlobId || art.photoUrl ? 'face has-photo' : 'face' });
  const l = kind.latest(art);
  if (!imgInto(el, art.photoBlobId, art.photoUrl, true) && !(l && imgInto(el, l.coverBlobId, l.coverUrl, true))) el.append(icon('person'));
  return el;
}
/** Alles wat van een maker in beeld staat; alleen als dit verandert, tekenen we opnieuw */
const shown = (kind, art) => JSON.stringify([art, ...[kind.mine(art), kind.wishes(art)].map((l) => l.map((x) => [x.id, x.title, x.year, x.coverBlobId, x.coverUrl]))]);

/** De samenvatting; tikken opent het tabblad. Geeft { el, update }. */
export function artistSummary(id, open, kind = ARTIST) {
  const el = h('div', { class: 'asumbox' });
  let last;
  const say = h('span', { class: 'say' });
  const talk = (art) => {
    const paint = (disco) => { const t = disco && kind.analyse(art, disco); say.textContent = t?.short || ''; say.hidden = !t?.short; };
    const d = kind.saved(art);
    if (d instanceof Promise) { paint(null); d.then(paint); } else paint(d);
  };
  const update = () => {
    const art = kind.of(id);
    if (!art) { last = null; el.replaceChildren(); return; }
    talk(art); // sterren tellen mee, dus altijd opnieuw
    if (shown(kind, art) === last) return;
    last = shown(kind, art);
    const list = kind.mine(art), others = list.filter((a) => a.id !== id);
    el.replaceChildren(h('button', { class: 'card asum', 'aria-label': `Meer over ${art.name}`, onclick: open },
      h('span', { class: 'top' }, face(kind, art), h('span', { class: 'txt' }, h('b', { class: 'one' }, art.name), h('span', { class: 'one' }, countLine(kind, list, kind.wishes(art)))), h('i', { class: 'chev' })),
      say,
      others.length ? h('span', { class: 'strip' }, ...others.slice(0, 5).map((a) => kind.cover(a))) : null));
  };
  update();
  return { el, update };
}

/** Het tabblad: alles van deze maker, de smaakanalyse met kooptip en de wishlist. Geeft { el, update }. */
export function artistTab(id, openOther, kind = ARTIST) {
  const el = h('div', { class: 'ablock' });
  let last, taste, tasteId;
  const tile = (x, sub, now) => h('button', { class: now ? 'tile now' : 'tile', 'aria-label': `${x.title}${sub ? `, ${sub}` : ''}`, 'aria-current': now ? 'true' : null },
    kind.cover(x), h('span', { class: 't one' }, x.title), h('span', { class: 'a one' }, sub || ' '));
  const update = () => {
    const art = kind.of(id);
    if (!art) { last = null; el.replaceChildren(h('p', { class: 'hint' }, kind.empty)); return; }
    if (tasteId !== kind.id(art)) { tasteId = kind.id(art); taste = tasteCard(tasteId, kind.taste); last = null; }
    taste.update();
    if (shown(kind, art) === last) return;
    last = shown(kind, art);
    const list = kind.mine(art), wishes = kind.wishes(art);
    el.replaceChildren(...[
      h('div', { class: 'ahead' },
        h('button', { class: 'facebtn', 'aria-label': kind.photo, onclick: () => kind.changePhoto(art, update) }, face(kind, art), h('span', { class: 'cam-badge' }, icon('camera'))),
        h('div', null, h('h2', null, art.name), h('span', { class: 'muted' }, countLine(kind, list, wishes)))),
      art.photoBlobId && art.photoCredit ? credit(art.photoCredit) : null,
      h('span', { class: 'seclabel' }, 'In je collectie'),
      h('div', { class: 'grid3' }, ...list.map((a) => {
        const now = a.id === id, t = tile(a, now ? kind.now : a.year, now);
        if (!now) pressable(t, () => openOther(a.id));
        holdable(t, () => kind.drop(a));
        return t;
      })),
      taste.el,
      wishes.length ? h('span', { class: 'seclabel' }, 'Op je wishlist') : null,
      wishes.length ? h('div', { class: 'grid3' }, ...wishes.map((w) => { const t = tile(w, w.year); pressable(t, () => kind.openWish(w.id)); return t; })) : null,
    ].filter(Boolean));
  };
  update();
  return { el, update };
}

// Bronvermelding die bij de licentie van de foto hoort
function credit(c) {
  const link = (label, href) => (href ? h('a', { href, target: '_blank', rel: 'noopener' }, label) : label);
  return h('p', { class: 'credit' }, 'Foto: ', link(c.by, c.page), ' · ', link(c.license, c.licenseUrl), ' · Wikimedia Commons · bijgesneden');
}

async function changePhoto({ id }, redraw) {
  const art = artistById(id);
  if (art) photoMenu({ title: 'Artiestfoto', art, get: () => artistById(id), save: saveArtist, find: () => fetchArtistPhotos({ force: true, only: id, replace: true }), redraw });
}
/** Menu voor de foto van een maker. `find` zoekt een vrije foto en geeft het aantal gevonden foto's. */
export function photoMenu({ title, art, get, save, find, redraw, cover = 'Gebruik hoes' }) {
  // Nieuwe foto (of geen) vastleggen; de oude verdwijnt samen met zijn bronvermelding
  const set = async (patch) => {
    const now = get();
    if (!now) return;
    await save({ ...now, photoBlobId: undefined, photoUrl: undefined, photoCredit: undefined, useCover: false, ...patch });
    if (now.photoBlobId) await delBlob(now.photoBlobId);
    redraw();
  };
  const acts = [
    { label: 'Kies foto', fn: async () => {
      const f = await pickFile('image/*');
      if (f) await set({ photoBlobId: await putBlob(await downscale(f, 900)) });
    } },
  ];
  if (!art.photoCredit) acts.push({ label: 'Zoek een foto', fn: async () => {
    toast('Foto zoeken…');
    let n = 0, failed = false;
    try { n = await find(); } catch { failed = true; }
    if (!n) toast(failed ? 'Geen verbinding. Probeer het zo opnieuw.' : 'Geen vrije foto gevonden');
    redraw();
  } });
  if (art.photoBlobId || art.photoUrl) acts.push({ label: cover, danger: true, fn: () => set({ useCover: true }) });
  actionSheet({ title, actions: acts });
}
