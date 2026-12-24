// Artiestpagina
import { h, icon, plural, pickFile, toast } from './util.js';
import { artistById, albumsOfArtist, wishesOfArtist, latestAlbumOf, saveArtist, putBlob, delBlob, onChange } from './store.js';
import { openSheet, actionSheet } from './sheet.js';
import { coverEl, thumbEl, imgInto } from './common.js';
import { openAlbum, askDropAlbum, openWish } from './album.js';
import { holdable } from './press.js';
import { downscale } from './api.js';
import { fetchArtistPhotos } from './artistphoto.js';
import { tint } from './color.js';
import { tasteCard } from './tastecard.js';

export function openArtist(id) {
  const a = artistById(id);
  if (!a) return;
  let off, seen;
  openSheet((s) => {
    s.artistId = id;
    // Alles wat op deze pagina staat; verandert dat terwijl er een album bovenop ligt, dan tekenen we opnieuw
    const shown = () => {
      const art = artistById(id);
      return art && JSON.stringify([[{ id: art.photoBlobId, coverUrl: art.photoUrl }], albumsOfArtist(id), wishesOfArtist(art)].map((l) => l.map((x) => [x.id, x.title, x.year, x.genre, x.coverBlobId, x.coverUrl])));
    };
    const taste = tasteCard(id);
    let last;
    const draw = () => {
      last = shown();
      const top = s.body.scrollTop;
      const art = artistById(id);
      if (!art) { s.close(); return; }
      const albums = albumsOfArtist(id);
      const wishes = wishesOfArtist(art);
      const own = art.photoBlobId || art.photoUrl;
      const photo = h('div', { class: own ? 'art-photo has-photo' : 'art-photo' });
      const img = h('div', { class: 'atile', style: 'position:absolute;inset:0;border-radius:0;background:transparent' });
      if (!imgInto(img, art.photoBlobId, art.photoUrl)) {
        const l = latestAlbumOf(id);
        if (!(l && imgInto(img, l.coverBlobId, l.coverUrl))) img.append(h('span', { style: 'position:absolute;left:50%;top:40px;width:120px;height:120px;margin-left:-60px' }, icon('person')));
      }
      photo.append(img, h('div', { class: 'fade' }),
        h('div', { style: 'position:absolute;top:12px;left:20px;right:20px;display:flex;justify-content:space-between' },
          h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('down')),
          h('button', { class: 'rbtn glass', 'aria-label': 'Wijzig artiestfoto', onclick: () => changePhoto(art, draw) }, icon('camera'))));
      const list = (items, sub, open, hold) => h('div', { class: 'card' }, ...items.map((x) => {
        const row = h('button', { class: 'row', onclick: () => open(x.id) }, thumbEl(x), h('span', { class: 'txt' }, h('b', { class: 'one' }, x.title), h('span', { class: 'one' }, sub(x))));
        if (hold) holdable(row, () => hold(x));
        return row;
      }));
      s.body.replaceChildren(h('div', { class: 'side' }, photo,
        h('div', { style: 'display:flex;flex-direction:column;gap:2px' }, h('h2', { class: 'one', style: 'font-size:32px' }, art.name),
          h('span', { class: 'muted', style: 'font-size:13px' }, `${plural(albums.length, 'plaat', 'platen')} in je collectie · ${wishes.length} op wishlist`),
          art.photoBlobId && art.photoCredit ? credit(art.photoCredit) : null)),
        h('div', { class: 'main' }, albums.length ? h('span', { class: 'seclabel' }, 'In je collectie') : null,
        albums.length ? list(albums, (x) => [x.year, x.genre].filter(Boolean).join(' · ') || ' ', openAlbum, askDropAlbum) : null,
        taste.el,
        wishes.length ? h('span', { class: 'seclabel' }, 'Op je wishlist') : null,
        wishes.length ? list(wishes, (x) => x.year, openWish) : null));
      taste.update();
      s.body.scrollTop = top;
      tint(s.el, { coverBlobId: art.photoBlobId, coverUrl: art.photoUrl }, latestAlbumOf(id));
    };
    draw();
    off = onChange(() => { if (shown() !== last) draw(); });
    // Sterren worden stil bewaard: na het sluiten van een album rekenen we de smaak opnieuw uit
    seen = new MutationObserver((list) => { if (list.some((m) => m.removedNodes.length)) taste.update(); });
    seen.observe(document.getElementById('layers'), { childList: true });
  }, { cls: 'wide', onClose: () => { off?.(); seen?.disconnect(); } });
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
