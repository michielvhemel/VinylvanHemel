// Artiestpagina
import { h, icon, plural, pickFile, toast } from './util.js';
import { artistById, albumsOfArtist, wishesOfArtist, latestAlbumOf, saveArtist, putBlob, delBlob, onChange } from './store.js';
import { openSheet, actionSheet } from './sheet.js';
import { coverEl, thumbEl, imgInto } from './common.js';
import { openAlbum, openWish } from './album.js';
import { downscale, fetchArtistPhotos, hasToken } from './api.js';
import { tint } from './color.js';

export function openArtist(id) {
  const a = artistById(id);
  if (!a) return;
  let off;
  openSheet((s) => {
    s.artistId = id;
    // Alles wat op deze pagina staat; verandert dat terwijl er een album bovenop ligt, dan tekenen we opnieuw
    const shown = () => {
      const art = artistById(id);
      return art && JSON.stringify([albumsOfArtist(id), wishesOfArtist(art)].map((l) => l.map((x) => [x.id, x.title, x.year, x.genre, x.priority, x.coverBlobId, x.coverUrl])));
    };
    let last;
    const draw = () => {
      last = shown();
      const top = s.body.scrollTop;
      const art = artistById(id);
      if (!art) { s.close(); return; }
      const albums = albumsOfArtist(id);
      const wishes = wishesOfArtist(art);
      const photo = h('div', { class: 'art-photo' });
      const img = h('div', { class: 'atile', style: 'position:absolute;inset:0;border-radius:0;background:transparent' });
      if (!imgInto(img, art.photoBlobId, art.photoUrl)) {
        const l = latestAlbumOf(id);
        if (!(l && imgInto(img, l.coverBlobId, l.coverUrl))) img.append(h('span', { style: 'position:absolute;left:50%;top:40px;width:120px;height:120px;margin-left:-60px' }, icon('person')));
      }
      photo.append(img, h('div', { class: 'fade' }),
        h('div', { style: 'position:absolute;top:12px;left:20px;right:20px;display:flex;justify-content:space-between' },
          h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('down')),
          h('button', { class: 'rbtn glass', 'aria-label': 'Wijzig artiestfoto', onclick: () => changePhoto(art, draw) }, icon('camera'))));
      const list = (items, sub, open) => h('div', { class: 'card' }, ...items.map((x) =>
        h('button', { class: 'row', onclick: () => open(x.id) }, thumbEl(x), h('span', { class: 'txt' }, h('b', { class: 'one' }, x.title), h('span', { class: 'one' }, sub(x))))));
      s.body.replaceChildren(h('div', { class: 'side' }, photo,
        h('div', { style: 'display:flex;flex-direction:column;gap:2px' }, h('h2', { class: 'one', style: 'font-size:32px' }, art.name),
          h('span', { class: 'muted', style: 'font-size:13px' }, `${plural(albums.length, 'plaat', 'platen')} in je collectie · ${wishes.length} op wishlist`))),
        h('div', { class: 'main' }, albums.length ? h('span', { class: 'seclabel' }, 'In je collectie') : null,
        albums.length ? list(albums, (x) => [x.year, x.genre].filter(Boolean).join(' · ') || ' ', openAlbum) : null,
        wishes.length ? h('span', { class: 'seclabel' }, 'Op je wishlist') : null,
        wishes.length ? list(wishes, (x) => [x.year, x.priority].filter(Boolean).join(' · '), openWish) : null));
      s.body.scrollTop = top;
      tint(s.el, { coverBlobId: art.photoBlobId, coverUrl: art.photoUrl }, latestAlbumOf(id));
    };
    draw();
    off = onChange(() => { if (shown() !== last) draw(); });
  }, { cls: 'wide', onClose: () => off?.() });
}

async function changePhoto(art, redraw) {
  const acts = [
    { label: 'Kies foto', fn: async () => {
      const f = await pickFile('image/*');
      if (!f) return;
      const id = await putBlob(await downscale(f, 900));
      if (art.photoBlobId) await delBlob(art.photoBlobId);
      await saveArtist({ ...art, photoBlobId: id, photoUrl: undefined, noPhoto: false });
      redraw();
    } },
  ];
  if (hasToken()) acts.push({ label: 'Haal opnieuw op bij Discogs', fn: async () => {
    if (art.photoBlobId) await delBlob(art.photoBlobId);
    await saveArtist({ ...art, photoBlobId: undefined, photoUrl: undefined, noPhoto: false });
    toast('Foto ophalen…');
    await fetchArtistPhotos();
    redraw();
  } });
  if (art.photoBlobId || art.photoUrl) acts.push({ label: 'Gebruik cover', danger: true, fn: async () => {
    if (art.photoBlobId) await delBlob(art.photoBlobId);
    await saveArtist({ ...art, photoBlobId: undefined, photoUrl: undefined, noPhoto: true });
    redraw();
  } });
  actionSheet({ title: 'Artiestfoto', actions: acts });
}
