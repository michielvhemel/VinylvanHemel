// Plaat toevoegen: zoeken online, direct naar Collectie of Wishlist
import { h, icon, recHalf, debounce, loader, emptyState, toast, nowISO, uuid } from './util.js';
import { state, newAlbum, saveAlbum, saveWish, addRecent, inCollection, onWishlist } from './store.js';
import { openSheet } from './sheet.js';
import { coverEl } from './common.js';
import { arrange, discogsSearch, appleSearch, mbSearch, hasToken, resolveResult, storeImage, DiscogsError } from './api.js';
import { openCamera } from './camera.js';
import { openAlbum } from './album.js';
import { openSettings } from './settings.js';

export async function searchOnline(q) {
  if (hasToken()) {
    try { return { source: 'Discogs', ...arrange(q, await discogsSearch(q)) }; } catch (e) {
      if (e instanceof DiscogsError && e.message === 'token-ongeldig') toast('Discogs-token werkt niet. Ik zoek via Apple.');
      else if (!(e instanceof DiscogsError)) throw e;
    }
  }
  try {
    const res = await appleSearch(q);
    if (res.length) return { source: 'Apple Music', ...arrange(q, res) };
  } catch (e) { console.warn('apple', e); }
  return { source: 'MusicBrainz', ...arrange(q, await mbSearch(q)) };
}

export async function addToCollection(r) {
  const fields = await resolveResult(r, { full: true });
  const album = await saveAlbum(newAlbum(fields));
  try { navigator.storage?.persist?.(); } catch {}
  return album;
}
export async function addToWishlist(r) {
  const fields = await resolveResult(r, { full: false });
  return saveWish({
    id: uuid(), title: fields.title, artist: fields.artist, year: fields.year, genre: fields.genre,
    coverBlobId: fields.coverBlobId, coverUrl: fields.coverUrl, coverSource: fields.coverSource,
    priority: 'ooit', discogsMasterId: fields.discogsMasterId || r.masterId, appleId: r.appleId, appleUrl: r.appleUrl, addedAt: nowISO(),
  });
}

/** Resultaatregel met knoppen Collectie / Wishlist. */
export function resultRow(r, { onAdded } = {}) {
  const acts = h('div', { class: 'acts' });
  const status = (txt, albumId) => acts.replaceChildren(h('button', { class: 'done', onclick: () => albumId && openAlbum(albumId) }, txt));
  const draw = () => {
    const c = inCollection(r.title, r.artist), w = onWishlist(r.title, r.artist);
    if (c) return status('✓ In collectie', c.id);
    if (w) return status('✓ Op wishlist');
    acts.replaceChildren(
      h('button', { class: 'btn gold', onclick: () => run('c') }, 'Collectie'),
      h('button', { class: 'btn soft', onclick: () => run('w') }, 'Wishlist'));
  };
  const run = async (kind) => {
    acts.replaceChildren(h('div', { class: 'riser', style: 'transform:scale(.7)' }, recHalf(48, 26, '#E9B44C')));
    try {
      if (kind === 'c') { const a = await addToCollection(r); status('✓ In collectie', a.id); toast(`${a.title} staat in je collectie`); }
      else { await addToWishlist(r); status('✓ Op wishlist'); toast(`${r.title} staat op je wishlist`); }
      onAdded && onAdded(kind);
    } catch (e) { console.error(e); toast('Dat lukte niet. Probeer het opnieuw.'); draw(); }
  };
  draw();
  const sub = [r.artist, r.year, r.format && r.source === 'discogs' && r.releaseId ? r.format : null].filter(Boolean).join(' · ');
  return h('div', { class: 'rrow' }, coverEl({ coverUrl: r.thumb || r.cover }),
    h('div', { class: 'txt' }, h('b', { class: 'one' }, r.title), h('span', { class: 'one' }, sub)), acts);
}

export function openAdd(initial = '') {
  let input;
  openSheet((s) => {
    input = h('input', { type: 'search', placeholder: 'Artiest of album', 'aria-label': 'Zoek een plaat', enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off' });
    const field = h('label', { class: 'searchfield' }, icon('search'), input);
    const out = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
    let seq = 0;
    const idle = () => out.replaceChildren(
      h('div', { class: 'tiles2' },
        h('button', { class: 'bigtile dark', onclick: () => { s.close(); openCamera('barcode'); } }, icon('barcode'), 'Scan barcode'),
        h('button', { class: 'bigtile', onclick: () => { s.close(); openCamera('hoes'); } }, icon('camera'), 'Foto van hoes')),
      h('p', { class: 'hint', style: 'margin:0' }, 'Typ om te zoeken, of scan de plaat. Daarna kies je: in je collectie of op je wishlist.'),
      !hasToken() ? h('p', { class: 'hint', style: 'margin:0' }, 'Tip: koppel Discogs in ', h('button', { class: 'link', onclick: () => { s.close(); openSettings(); } }, 'Instellingen'), ' voor nummers per kant en persingen.') : null);
    const go = async (q) => {
      q = q.trim();
      const my = ++seq;
      if (q.length < 2) { idle(); return; }
      out.replaceChildren(loader(`Zoeken${hasToken() ? ' in Discogs' : ''}…`));
      try {
        const { source, results, artist, count } = await searchOnline(q);
        if (my !== seq) return;
        if (!results.length) {
          out.replaceChildren(emptyState({ title: 'Niets gevonden', text: 'Probeer een andere spelling, of fotografeer de hoes of de barcode.', button: 'Scan in plaats daarvan', onclick: () => { s.close(); openCamera('barcode'); } }));
          return;
        }
        const card = (list) => h('div', { class: 'card' }, ...list.map((r) => resultRow(r, { onAdded: () => addRecent(q) })));
        const rest = results.slice(count);
        out.replaceChildren(
          artist && h('span', { class: 'seclabel' }, `Albums van ${artist}`), artist && card(results.slice(0, count)),
          rest.length && h('span', { class: 'seclabel' }, artist ? 'Ook gevonden' : 'Albums'), rest.length && card(rest),
          h('p', { class: 'hint', style: 'margin:0' }, `Resultaten uit ${source}`));
      } catch (e) {
        console.error(e);
        if (my === seq) out.replaceChildren(failed(() => go(input.value), e));
      }
    };
    const deb = debounce(go, 450);
    input.addEventListener('input', () => deb(input.value));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); go(input.value); addRecent(input.value); } });
    s.body.append(
      h('div', { class: 'bar' }, h('h2', null, 'Plaat toevoegen'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))),
      field, out);
    input.value = initial;
    if (initial) go(initial); else idle();
  }, { cls: 'white' });
  if (!initial) input.focus({ preventScroll: true });
}

export function offline(retry) {
  return emptyState({ title: 'Geen verbinding', text: 'Je collectie werkt gewoon. Zoeken en covers ophalen lukt weer zodra je online bent.', button: 'Opnieuw proberen', onclick: retry });
}

export function failed(retry, e) {
  return emptyState({ title: 'Zoeken lukte niet', text: `Geen antwoord van de zoekdiensten${e && e.message ? ` (${e.message})` : ''}. Kijk onder ••• › Test verbinding wat er misgaat.`, button: 'Opnieuw proberen', onclick: retry });
}
