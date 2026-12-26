// De artiest op de albumpagina: een korte samenvatting onder de nummers en het tabblad Artiest.
import { h, icon, plural, pickFile, toast } from './util.js';
import { albumById, artistById, albumsOfArtist, wishesOfArtist, latestAlbumOf, saveArtist, putBlob, delBlob } from './store.js';
import { actionSheet } from './sheet.js';
import { thumbEl, imgInto } from './common.js';
import { askDropAlbum, openWish } from './album.js';
import { pressable, holdable } from './press.js';
import { downscale } from './api.js';
import { fetchArtistPhotos } from './artistphoto.js';
import { savedDiscography, analyse } from './taste.js';
import { tasteCard } from './tastecard.js';

const countLine = (albums, wishes) => `${plural(albums.length, 'plaat', 'platen')} in je collectie${wishes.length ? ` · ${wishes.length} op je wishlist` : ''}`;
/** Foto van de artiest, anders de hoes van de laatst toegevoegde plaat, anders een poppetje */
function face(art) {
  const el = h('span', { class: art.photoBlobId || art.photoUrl ? 'face has-photo' : 'face' });
  const l = latestAlbumOf(art.id);
  if (!imgInto(el, art.photoBlobId, art.photoUrl, true) && !(l && imgInto(el, l.coverBlobId, l.coverUrl, true))) el.append(icon('person'));
  return el;
}
/** Alles wat van een artiest in beeld staat; alleen als dit verandert, tekenen we opnieuw */
const shown = (art) => JSON.stringify([art, ...[albumsOfArtist(art.id), wishesOfArtist(art)].map((l) => l.map((x) => [x.id, x.title, x.year, x.coverBlobId, x.coverUrl]))]);

/** Samenvatting onder de nummers; tikken opent het tabblad. Geeft { el, update }. */
export function artistSummary(albumId, open) {
  const el = h('div', { class: 'asumbox' });
  let last;
  const say = h('span', { class: 'say' });
  const talk = (art) => {
    const paint = (disco) => { const t = disco && analyse(art, disco); say.textContent = t?.short || ''; say.hidden = !t?.short; };
    const d = savedDiscography(art);
    if (d instanceof Promise) { paint(null); d.then(paint); } else paint(d);
  };
  const update = () => {
    const art = artistById(albumById(albumId)?.artistId);
    if (!art) { last = null; el.replaceChildren(); return; }
    talk(art); // sterren tellen mee, dus altijd opnieuw
    if (shown(art) === last) return;
    last = shown(art);
    const albums = albumsOfArtist(art.id), others = albums.filter((a) => a.id !== albumId);
    el.replaceChildren(h('button', { class: 'card asum', 'aria-label': `Meer over ${art.name}`, onclick: open },
      h('span', { class: 'top' }, face(art), h('span', { class: 'txt' }, h('b', { class: 'one' }, art.name), h('span', { class: 'one' }, countLine(albums, wishesOfArtist(art)))), h('i', { class: 'chev' })),
      say,
      others.length ? h('span', { class: 'strip' }, ...others.slice(0, 5).map((a) => thumbEl(a))) : null));
  };
  update();
  return { el, update };
}

/** Tabblad Artiest: alle platen, de smaakanalyse met kooptip en de wishlist. Geeft { el, update }. */
export function artistTab(albumId, openAlbum) {
  const el = h('div', { class: 'ablock' });
  let last, taste, tasteId;
  const tile = (x, sub, now) => h('button', { class: now ? 'tile now' : 'tile', 'aria-label': `${x.title}${sub ? `, ${sub}` : ''}`, 'aria-current': now ? 'true' : null },
    thumbEl(x), h('span', { class: 't one' }, x.title), h('span', { class: 'a one' }, sub || ' '));
  const update = () => {
    const art = artistById(albumById(albumId)?.artistId);
    if (!art) { last = null; el.replaceChildren(h('p', { class: 'hint' }, 'Vul via het potlood een artiest in, dan zie je hier je andere platen.')); return; }
    if (tasteId !== art.id) { taste = tasteCard(art.id); tasteId = art.id; last = null; }
    taste.update();
    if (shown(art) === last) return;
    last = shown(art);
    const albums = albumsOfArtist(art.id), wishes = wishesOfArtist(art);
    el.replaceChildren(...[
      h('div', { class: 'ahead' },
        h('button', { class: 'facebtn', 'aria-label': 'Wijzig artiestfoto', onclick: () => changePhoto(art, update) }, face(art), h('span', { class: 'cam-badge' }, icon('camera'))),
        h('div', null, h('h2', null, art.name), h('span', { class: 'muted' }, countLine(albums, wishes)))),
      art.photoBlobId && art.photoCredit ? credit(art.photoCredit) : null,
      h('span', { class: 'seclabel' }, 'In je collectie'),
      h('div', { class: 'grid3' }, ...albums.map((a) => {
        const now = a.id === albumId, t = tile(a, now ? 'Deze plaat' : a.year, now);
        if (!now) pressable(t, () => openAlbum(a.id));
        holdable(t, () => askDropAlbum(a));
        return t;
      })),
      taste.el,
      wishes.length ? h('span', { class: 'seclabel' }, 'Op je wishlist') : null,
      wishes.length ? h('div', { class: 'grid3' }, ...wishes.map((w) => { const t = tile(w, w.year); pressable(t, () => openWish(w.id)); return t; })) : null,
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
  if (!art) return;
  // Nieuwe foto (of geen) vastleggen; de oude verdwijnt samen met zijn bronvermelding
  const set = async (patch) => {
    const now = artistById(id);
    if (!now) return;
    await saveArtist({ ...now, photoBlobId: undefined, photoUrl: undefined, photoCredit: undefined, useCover: false, ...patch });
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
    try { n = await fetchArtistPhotos({ force: true, only: id, replace: true }); } catch { failed = true; }
    if (!n) toast(failed ? 'Geen verbinding. Probeer het zo opnieuw.' : 'Geen vrije foto gevonden');
    redraw();
  } });
  if (art.photoBlobId || art.photoUrl) acts.push({ label: 'Gebruik hoes', danger: true, fn: () => set({ useCover: true }) });
  actionSheet({ title: 'Artiestfoto', actions: acts });
}
