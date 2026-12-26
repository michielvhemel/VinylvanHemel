// Plaat toevoegen: zoeken online, direct naar Collectie of Wishlist
import { h, icon, recHalf, debounce, loader, emptyState, toast, nowISO, uuid, pickFile, searchField, recentList } from './util.js';
import { state, albumById, onChange, newAlbum, addAlbum, addWish, addRecent, inCollection, onWishlist, putBlob } from './store.js';
import { openSheet, actionSheet } from './sheet.js';
import { coverEl } from './common.js';
import { hasToken, resolveResult, downscale } from './api.js';
import { searchOnline, albumsOf } from './find.js';
import { openCamera } from './camera.js';
import { openAlbum, openWish } from './album.js';
import { buy } from './panorama.js';
import { splitEdition } from './names.js';
import { openToken } from './settings.js';
import { onWishlistTab } from './panorama.js';

// Twee keer tikken terwijl de plaat nog wordt opgehaald, geeft toch één plaat
const adding = new Map();
export function addToCollection(r) {
  const k = `${r.artist}|${r.title}`;
  if (!adding.has(k)) adding.set(k, fetchAndAdd(r).finally(() => adding.delete(k)));
  return adding.get(k);
}
async function fetchAndAdd(r) {
  const fields = await resolveResult(r, { full: true });
  const album = await addAlbum(newAlbum(fields));
  try { navigator.storage?.persist?.(); } catch {}
  return album;
}
/** Vraagt of een plaat die er al is er nog een keer bij mag. Geeft true bij ja. */
export async function askDouble(album) {
  const i = await actionSheet({ title: 'Je hebt deze al', message: `${album.title} van ${album.artist} staat in je collectie.`, actions: [
    { label: 'Toch toevoegen' }, { label: 'Bekijk je plaat', bold: true, fn: () => openAlbum(album.id) }] });
  return i === 0;
}
export async function addToWishlist(r) {
  const fields = await resolveResult(r, { full: false });
  return addWish({
    id: uuid(), title: fields.title, artist: fields.artist, year: fields.year, genre: fields.genre,
    coverBlobId: fields.coverBlobId, coverUrl: fields.coverUrl, coverSource: fields.coverSource,
    priority: 'ooit', discogsMasterId: fields.discogsMasterId || r.masterId, appleId: r.appleId, appleUrl: r.appleUrl,
    mbReleaseGroupId: fields.mbReleaseGroupId, edition: fields.pressing?.edition, addedAt: nowISO(),
  });
}

// Zoekresultaten op het scherm lopen mee als er ergens een plaat bij komt of weggaat
const rows = new Set();
onChange((what) => {
  if (!['albums', 'wishlist', 'all'].includes(what)) return;
  for (const ref of rows) { const draw = ref.deref(); if (draw) draw(); else rows.delete(ref); }
});

// Vanaf het tabblad Wishlist stuurt alles naar de wishlist: één gouden knop, met 'Heb ik al' er rustig onder.
// Vanaf de andere tabbladen kies je tussen collectie en wishlist.
export const wishBtn = (text, onclick) => h('button', { class: 'btn gold towish', onclick }, icon('heart'), text);
/** Labeltje dat zegt dat de plaat naar de wishlist gaat. Leeg vanaf de andere tabbladen. */
export const wishTag = () => (onWishlistTab() ? h('span', { class: 'wishtag' }, icon('heart'), 'Voor je wishlist') : null);

/** Resultaatregel met knoppen Collectie / Wishlist. Met `onArtist` opent een tik op de tekst alles van die artiest. */
export function resultRow(r, { onAdded, onArtist, tag } = {}) {
  const acts = h('div', { class: 'acts' });
  const { title, edition } = splitEdition(r.title);
  let busy = false, mine; // mine: de plaat die hier net is toegevoegd
  const done = (txt, onclick) => h('button', { class: 'done', onclick }, txt);
  const draw = () => {
    if (busy) return;
    const c = albumById(mine) || inCollection(r.title, r.artist), w = onWishlist(r.title, r.artist);
    if (c) {
      const other = c.id !== mine && edition && c.pressing?.edition !== edition; // je hebt hem, maar in een andere uitgave
      acts.replaceChildren(done('✓ In collectie', () => openAlbum(c.id)), other && h('button', { class: 'btn soft', onclick: () => run('c') }, 'Toch erbij'));
      return;
    }
    if (w) {
      const got = (cls) => h('button', { class: `btn ${cls}`, onclick: () => buy(w) }, 'Gekocht'), on = done('✓ Op wishlist', () => openWish(w.id));
      acts.replaceChildren(...(onWishlistTab() ? [on, got('soft')] : [got('gold'), on]));
      return;
    }
    acts.replaceChildren(...(onWishlistTab()
      ? [wishBtn('Wishlist', () => run('w')), h('button', { class: 'have', 'aria-label': 'Heb ik al, zet in collectie', onclick: () => run('c') }, 'Heb ik al')]
      : [h('button', { class: 'btn gold', onclick: () => run('c') }, 'Collectie'), h('button', { class: 'btn soft', onclick: () => run('w') }, 'Wishlist')]));
  };
  const run = async (kind) => {
    busy = true;
    acts.replaceChildren(h('div', { class: 'riser', style: 'transform:scale(.7)' }, recHalf(48, 26, '#E9B44C')));
    try {
      if (kind === 'c') { const a = await addToCollection(r); mine = a.id; toast(`${a.title} staat in je collectie`); }
      else { await addToWishlist(r); toast(`${title} staat op je wishlist`); }
      busy = false; draw();
      onAdded && onAdded(kind);
    } catch (e) { busy = false; console.error(e); if (!e.told) toast('Dat lukte niet. Probeer het opnieuw.'); draw(); }
  };
  draw();
  acts.draw = draw; // blijft bestaan zolang de regel bestaat
  rows.add(new WeakRef(draw));
  const sub = [tag, r.artist, r.year, r.format && r.source === 'discogs' && r.releaseId ? r.format : null].filter(Boolean).join(' · ');
  const text = () => [h('b', { class: 'one' }, title), h('span', { class: 'one' }, sub), edition && h('span', { class: 'one' }, edition)];
  return h('div', { class: 'rrow' }, coverEl({ coverUrl: r.thumb || r.cover }),
    onArtist && r.artistKey
      ? h('button', { class: 'txt', 'aria-label': `${title}, ${sub}. Toon alle albums van ${r.artist}`, onclick: () => onArtist(r) }, ...text())
      : h('div', { class: 'txt' }, ...text()), acts);
}

export function openAdd(initial = '') {
  let input;
  openSheet((s) => {
    input = h('input', { type: 'search', placeholder: 'Artiest of album', 'aria-label': 'Zoek een plaat', enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off' });
    const field = searchField(input);
    const out = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
    let seq = 0, asked = '';
    const again = (q) => { input.value = q; input.dispatchEvent(new Event('input')); input.blur(); go(q); addRecent(q); };
    const idle = () => out.replaceChildren(
      ...recentList(state.recent.slice(0, 5), again),
      h('div', { class: 'tiles2' },
        h('button', { class: 'bigtile dark', onclick: () => { s.close(); openCamera('barcode'); } }, icon('barcode'), 'Scan barcode'),
        h('button', { class: 'bigtile', onclick: () => { s.close(); openCamera('hoes'); } }, icon('camera'), 'Foto van hoes')),
      h('p', { class: 'hint', style: 'margin:0' }, onWishlistTab()
        ? 'Zoek of scan een plaat en zet hem op je wishlist. Staat hij al in je kast? Tik dan op ‘Heb ik al’.'
        : 'Typ om te zoeken, of scan de plaat. Daarna kies je: in je collectie of op je wishlist.'),
      !hasToken() ? h('p', { class: 'hint', style: 'margin:0' }, 'Tip: ', h('button', { class: 'link', onclick: () => openToken(idle) }, 'koppel Discogs'), ' voor nummers per kant en persingen.') : null);
    const manual = (q) => { s.close(); openManual({ title: q }); };
    const card = (list, q, open) => h('div', { class: 'card' }, ...list.map((r) => resultRow(r, { onAdded: () => addRecent(q), onArtist: open && ((x) => { addRecent(q); open(x); }) })));
    const label = (t) => h('span', { class: 'seclabel' }, t);
    // Alle albums van één artiest, met een weg terug naar de zoekresultaten
    const showArtist = async ({ artist, artistKey }, q) => {
      const my = ++seq;
      const before = [...out.children], top = s.body.scrollTop;
      const back = h('button', { class: 'link backlink', onclick: () => { seq++; out.replaceChildren(...before); s.body.scrollTop = top; } }, icon('back'), 'Zoekresultaten');
      out.replaceChildren(back, loader(`Albums van ${artist}…`));
      s.body.scrollTop = 0;
      try {
        const list = await albumsOf(artistKey);
        if (my !== seq) return;
        out.replaceChildren(back, label(`Alle albums van ${artist}`), list.length ? card(list, q) : h('p', { class: 'hint', style: 'margin:0' }, 'Geen albums gevonden.'),
          h('p', { class: 'hint', style: 'margin:0' }, 'Resultaten uit Apple Music, oudste eerst'));
      } catch (e) {
        console.error(e);
        if (my === seq) out.replaceChildren(back, failed(() => { out.replaceChildren(...before); showArtist({ artist, artistKey }, q); }, e));
      }
    };
    const go = async (q) => {
      q = asked = q.trim();
      const my = ++seq;
      if (q.length < 2) { idle(); return; }
      out.replaceChildren(loader(`Zoeken${hasToken() ? ' in Discogs' : ''}…`));
      try {
        const { source, results, artist, artistKey, count, sure, more } = await searchOnline(q);
        if (my !== seq) return;
        const open = (r) => showArtist({ artist: r.artist, artistKey: r.artistKey }, q);
        const own = h('button', { class: 'btn soft', onclick: () => manual(q) }, 'Zelf toevoegen');
        if (!results.length) {
          out.replaceChildren(emptyState({ title: 'Niets gevonden', text: 'Probeer een andere spelling, scan de barcode, of voeg de plaat zelf toe.', button: 'Scan barcode', onclick: () => { s.close(); openCamera('barcode'); } }), own);
          return;
        }
        // Wat MusicBrainz verder kent: vanzelf als de plaat er niet duidelijk tussen staat, anders op verzoek
        const extra = h('div', { class: 'extra' });
        const deeper = async () => {
          extra.replaceChildren(h('p', { class: 'hint', role: 'status', style: 'margin:0' }, 'Verder zoeken in MusicBrainz…'));
          try {
            const { results: list, sure: found } = await more();
            if (my !== seq) return;
            if (!sure && !found) below.before(extra); // niets overtuigends: dan niet bovenaan
            extra.replaceChildren(...(list.length ? [label('Gevonden in MusicBrainz'), card(list, q)] : [h('p', { class: 'hint', style: 'margin:0' }, 'Ook in MusicBrainz niets anders gevonden.')]));
          } catch (e) {
            console.warn(e);
            if (my === seq) extra.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, 'MusicBrainz is even druk.'), h('button', { class: 'btn soft', onclick: deeper }, 'Opnieuw proberen'));
          }
        };
        const below = h('span', { class: 'seclabel' }, 'Staat hij er niet bij?');
        if (more && sure) extra.append(h('button', { class: 'btn soft', onclick: deeper }, 'Verder zoeken'));
        const rest = results.slice(count);
        out.replaceChildren(
          !sure && extra, // staat de plaat er niet duidelijk tussen, dan komt wat MusicBrainz vindt bovenaan
          artist && label(`Albums van ${artist}`), artist && card(results.slice(0, count), q),
          artist && artistKey && h('button', { class: 'btn soft', onclick: () => open({ artist, artistKey }) }, `Alle albums van ${artist}`),
          rest.length && label(artist ? 'Ook gevonden' : 'Albums'), rest.length && card(rest, q, open),
          h('p', { class: 'hint', style: 'margin:0' }, `Resultaten uit ${source}${rest.some((r) => r.artistKey) ? '. Tik op een plaat voor alles van die artiest.' : ''}`),
          below, sure && extra, own);
        if (more && !sure) deeper();
      } catch (e) {
        console.error(e);
        if (my === seq) out.replaceChildren(failed(() => go(input.value), e), h('button', { class: 'btn soft', onclick: () => manual(q) }, 'Zelf toevoegen'));
      }
    };
    const deb = debounce(() => { if (input.value.trim() !== asked) go(input.value); }, 450);
    input.addEventListener('input', () => { if (input.value) deb(); else go(''); });
    input.addEventListener('change', () => { if (input.value.trim().length > 1) addRecent(input.value); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); go(input.value); addRecent(input.value); } });
    s.body.append(
      h('div', { class: 'bar' }, h('h2', null, onWishlistTab() ? 'Zet op je wishlist' : 'Plaat toevoegen'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))),
      field, out);
    if (initial) again(initial); else idle();
  }, { cls: 'white' });
  if (!initial) input.focus({ preventScroll: true });
}

/** Zelf een plaat invullen, voor als geen enkele bron hem kent. */
export function openManual({ title = '' } = {}) {
  let photo = null, shown = null, busy = false; // de foto wordt pas bewaard als de plaat wordt toegevoegd
  openSheet((s) => {
    const inp = {};
    const fld = (label, key, val, attrs = {}) => {
      inp[key] = h('input', { value: val, 'aria-label': label, autocomplete: 'off', autocorrect: 'off', ...attrs });
      return h('div', { class: 'fld' }, h('label', null, label), inp[key]);
    };
    const cover = h('div', { class: 'alb-cover', style: 'width:144px;height:144px;flex-basis:144px' }, coverEl());
    const take = async (capture) => {
      const f = await pickFile('image/*', capture);
      if (!f) return;
      try { photo = await downscale(f, 1200); } catch { toast('Die foto kan ik niet openen'); return; }
      if (shown) URL.revokeObjectURL(shown);
      shown = URL.createObjectURL(photo);
      cover.replaceChildren(coverEl({ coverUrl: shown }));
      pick.textContent = 'Andere foto';
    };
    const pick = h('button', { class: 'link', style: 'min-height:44px', onclick: () => actionSheet({ title: 'Foto van de hoes', actions: [
      { label: 'Maak foto', fn: () => take('environment') }, { label: 'Kies foto', fn: () => take() }] }) }, 'Foto van de hoes');
    const add = async (kind) => {
      if (busy) return;
      const t = inp.title.value.trim(), artist = inp.artist.value.trim();
      const have = inCollection(t, artist);
      if (!t || !artist) { toast(t ? 'Vul ook de artiest in' : 'Vul ook de titel in'); (t ? inp.artist : inp.title).focus(); return; }
      if (kind === 'w' && onWishlist(t, artist)) { toast(`${t} staat al op je wishlist`); return; }
      if (have && !await askDouble(have)) return;
      busy = true;
      try {
        const fields = { title: t, artist, year: parseInt(inp.year.value, 10) || undefined };
        if (photo) Object.assign(fields, { coverBlobId: await putBlob(photo), coverSource: 'foto', coverHQ: true });
        if (kind === 'c') {
          const a = await addAlbum(newAlbum(fields));
          try { navigator.storage?.persist?.(); } catch {}
          s.close(); openAlbum(a.id); toast(`${a.title} staat in je collectie`);
        } else {
          await addWish({ id: uuid(), ...fields, priority: 'ooit', addedAt: nowISO() });
          s.close(); toast(`${t} staat op je wishlist`);
        }
      } catch (e) { console.error(e); busy = false; if (!e.told) toast('Dat lukte niet. Probeer het opnieuw.'); }
    };
    s.body.append(
      h('div', { class: 'bar' }, h('h2', null, onWishlistTab() ? 'Zet op je wishlist' : 'Zelf toevoegen'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))),
      h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px' }, cover, pick),
      h('div', { class: 'form' }, fld('Titel', 'title', title), fld('Artiest', 'artist', ''), fld('Jaar', 'year', '', { inputmode: 'numeric', maxlength: '4' })),
      ...(onWishlistTab()
        ? [wishBtn('Zet op wishlist', () => add('w')), h('button', { class: 'have', onclick: () => add('c') }, 'Heb ik al, zet in collectie')]
        : [h('button', { class: 'btn gold', onclick: () => add('c') }, 'Zet in collectie'), h('button', { class: 'btn soft', onclick: () => add('w') }, 'Zet op wishlist')]),
      h('p', { class: 'hint', style: 'margin:0' }, 'Nummers, genre en persing vul je later aan met het potlood bij de plaat.'));
  }, { cls: 'grey', onClose: () => { if (shown) setTimeout(() => URL.revokeObjectURL(shown), 500); } });
}

export function offline(retry) {
  return emptyState({ title: 'Geen verbinding', text: 'Je collectie werkt gewoon. Zoeken en covers ophalen lukt weer zodra je online bent.', button: 'Opnieuw proberen', onclick: retry });
}

export function failed(retry, e) {
  if (!navigator.onLine) return offline(retry);
  const text = e?.message === 'traag' ? 'Je verbinding is erg traag. Je collectie werkt gewoon.' : 'De zoekdiensten geven nu geen antwoord. Je collectie werkt gewoon.';
  return emptyState({ title: 'Zoeken lukte niet', text: `${text} Blijft het misgaan? Kijk bij Instellingen › Test verbinding.`, button: 'Opnieuw proberen', onclick: retry });
}
