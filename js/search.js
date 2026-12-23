// Zoeken: lokaal in albums, artiesten, nummers en wishlist
import { h, norm, emptyState, collator, searchField, recentList } from './util.js';
import { state, artistsWithCounts, sizeFor, addRecent } from './store.js';
import { openFull } from './sheet.js';
import { coverEl, thumbEl, imgInto } from './common.js';
import { openAlbum, openWish } from './album.js';
import { openArtist } from './artist.js';
import { openCamera } from './camera.js';
import { openAdd } from './add.js';

export function openSearch() {
  let input;
  openFull((f) => {
    input = h('input', { type: 'search', placeholder: 'Albums, artiesten, nummers', 'aria-label': 'Zoek in je collectie', enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off' });
    const res = h('div', { class: 'results' });
    f.el.classList.add('search');
    f.el.append(h('div', { class: 'sbar' }, searchField(input),
      h('button', { class: 'cancel', onclick: () => f.close() }, 'Annuleer')), res);
    const fill = (q) => { input.value = q; input.dispatchEvent(new Event('input')); addRecent(q); };
    const go = () => render(res, input.value, f, fill);
    input.addEventListener('input', go);
    input.addEventListener('change', () => { if (input.value.trim().length > 1) addRecent(input.value); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); addRecent(input.value); } });
    go();
  });
  input.focus({ preventScroll: true });
}

function render(res, q, f, fill) {
  const n = norm(q);
  if (!n) {
    res.replaceChildren(...recentList(state.recent.slice(0, 5), fill), h('p', { class: 'hint' }, 'Zoekt tegelijk in albums, artiesten, nummers en wishlist.'));
    return;
  }
  const has = (s) => norm(s).includes(n);
  const albums = state.albums.filter((a) => has(a.title) || has(a.artist) || has(a.genre) || String(a.year || '') === n)
    .sort((a, b) => collator.compare(a.title, b.title)).slice(0, 50);
  const artists = artistsWithCounts().filter((a) => has(a.name));
  const tracks = [];
  for (const a of state.albums) for (const t of a.tracks || []) if (has(t.title)) tracks.push({ t, a });
  const wishes = state.wishlist.filter((w) => has(w.title) || has(w.artist));
  const out = [];
  const close = (fn) => () => { f.close(); fn(); };
  const found = (fn) => close(() => { addRecent(q); fn(); });
  if (albums.length) out.push(h('span', { class: 'seclabel' }, 'Albums'), h('div', { class: 'card' }, ...albums.map((a) =>
    h('button', { class: 'row', onclick: found(() => openAlbum(a.id)) }, thumbEl(a), h('span', { class: 'txt' }, h('b', { class: 'one' }, a.title), h('span', { class: 'one' }, [a.artist, a.year].filter(Boolean).join(' · ')))))));
  if (artists.length) out.push(h('span', { class: 'seclabel' }, 'Artiesten'), h('div', { class: 'hscroll hide-sb' }, ...artists.map((a) => {
    const t = h('button', { class: 'atile', onclick: found(() => openArtist(a.id)) });
    imgInto(t, a.photoBlobId, a.photoUrl, sizeFor(120));
    t.append(h('span', { class: 'lbl glass' }, h('b', { class: 'one' }, a.name), h('span', null, `${a.count} ${a.count === 1 ? 'plaat' : 'platen'}`)));
    return t;
  })));
  if (tracks.length) out.push(h('span', { class: 'seclabel' }, 'Nummers'), h('div', { class: 'card' }, ...tracks.slice(0, 40).map(({ t, a }) =>
    h('button', { class: 'row', style: 'min-height:56px', onclick: found(() => openAlbum(a.id)) }, h('span', { class: 'txt' }, h('b', { class: 'one' }, t.title), h('span', { class: 'one' }, `op ${a.title}${t.side ? ' · Kant ' + t.side : ''}`))))));
  if (wishes.length) out.push(h('span', { class: 'seclabel' }, 'Op je wishlist'), h('div', { class: 'card' }, ...wishes.map((w) =>
    h('button', { class: 'row', onclick: found(() => openWish(w.id)) }, thumbEl(w), h('span', { class: 'txt' }, h('b', { class: 'one' }, w.title), h('span', { class: 'one' }, `${w.artist} · nog niet in je collectie`))))));
  if (!out.length) {
    out.push(emptyState({ title: 'Niets gevonden', text: 'Niet in je collectie. Zoek hem online of scan de plaat.', button: 'Zoek online', onclick: close(() => openAdd(q)) }),
      h('button', { class: 'link', style: 'align-self:center;min-height:44px', onclick: close(() => openCamera('barcode')) }, 'Scan in plaats daarvan'));
  }
  res.replaceChildren(...out);
}
