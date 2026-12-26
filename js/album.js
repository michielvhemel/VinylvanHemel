// Albumpagina (sheet), bewerken en wishlist-detail
import { h, icon, ratingEl, fmtDate, fmtPrice, plural, toast, pickFile, clamp, parsePrice, reduceMotion } from './util.js';
import { state, albumById, saveAlbum, removeAlbum, wishById, saveWish, removeWish, putBlob, delBlob, sizeFor, onChange, draftNote, latestAlbumOf, albumsOfArtist } from './store.js';
import { coverEl } from './common.js';
import { openSheet, actionSheet } from './sheet.js';
import { artistSummary, artistTab } from './artist.js';
import { openTrackScan } from './camera.js';
import { downscale, appleCover, storeImage, assignSides, appleLink } from './api.js';
import { buy } from './panorama.js';
import { tint } from './color.js';
import { aboutEl } from './about.js';

const SRC = { discogs: 'via Discogs', apple: 'via Apple Music', musicbrainz: 'via MusicBrainz', scan: 'via scan', handmatig: 'handmatig' };
const ARTIST = 4; // tabblad Artiest
let lastTab = 0;  // het tabblad van de vorige plaat; Artiest onthouden we niet

/** `tab: 'artist'` opent de plaat meteen bij de artiest. */
export function openAlbum(id, { tab } = {}) {
  if (!albumById(id)) return;
  let off;
  const sheet = openSheet((s) => {
    let count;
    s.tab = tab === 'artist' ? ARTIST : lastTab;
    const render = () => {
      const album = albumById(id);
      if (!album) { s.close(); return; }
      count = album.tracks?.length;
      s.body.replaceChildren(...albumView(album, s, render));
      tint(s.el, album);
    };
    s.render = render;
    /** Een andere plaat van dezelfde artiest, in hetzelfde venster */
    s.show = (next) => {
      if (!albumById(next)) return;
      id = next;
      s.tab = lastTab = 0;
      render();
      s.body.scrollTop = 0;
    };
    render();
    // Is de plaat verwijderd, dan sluit de pagina. Komen de nummers binnen terwijl je kijkt, dan verschijnen ze.
    off = onChange(() => {
      const album = albumById(id);
      if (!album) s.close();
      else if (album.tracks?.length !== count && s.tab === 0) render();
      else s.artist?.update();
    });
  }, { cls: 'wide', onClose: () => off?.() });
  if (tab === 'artist') toTabs(sheet);
}
/** Opent de laatst toegevoegde plaat van een artiest, bij het tabblad Artiest. */
export function openArtist(artistId) {
  const a = latestAlbumOf(artistId) || albumsOfArtist(artistId)[0];
  if (a) openAlbum(a.id, { tab: 'artist' });
}
/** Schuift de tabbladen bovenaan in beeld. Van onder de lijst springt hij: de inhoud is dan toch al gewisseld. */
function toTabs(s, smooth) {
  const { body } = s;
  const top = body.scrollTop + body.querySelector('.seg').getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
  body.scrollTo({ top, behavior: smooth && body.scrollTop < top && !reduceMotion() ? 'smooth' : 'instant' });
}

function albumView(a, s, rerender) {
  const bar = h('div', { class: 'bar' },
    h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten (of veeg omlaag)', onclick: () => s.close() }, icon('down')),
    h('span', { style: 'display:flex;gap:8px' },
      h('button', { class: 'rbtn glass', 'aria-label': 'Delen', onclick: () => share(a) }, icon('share')),
      h('button', { class: 'rbtn glass', 'aria-label': 'Alles van deze plaat bewerken', onclick: () => openEdit(a.id, rerender) }, icon('pencil'))));
  const head = h('div', { class: 'alb-head' },
    h('h1', { class: 'one' }, a.title || 'Zonder titel'),
    h('button', { class: 'artist one', 'aria-label': `Meer over ${a.artist}`, onclick: () => toArtist() }, a.artist, h('i', { class: 'chev' })),
    h('span', { class: 'muted', style: 'font-size:13px' }, ...metaLine(a)));
  const rating = ratingEl(a.rating, (v) => { const fresh = albumById(a.id); if (fresh) { fresh.rating = v; saveAlbum(fresh, { silent: true }).catch(console.error); s.artist?.update(); } });
  const names = ['Nummers', 'Info', 'Notities', 'Persing', 'Artiest'];
  const content = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const seg = h('div', { class: 'seg five', role: 'tablist' });
  const pick = (i) => {
    s.tab = i;
    if (i !== ARTIST) lastTab = i;
    [...seg.children].forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    s.artist = i === ARTIST ? artistTab(a.id, s.show) : i === 0 ? artistSummary(a.id, () => toArtist()) : null;
    content.replaceChildren(...(i === ARTIST ? [] : [tracksTab, infoTab, notesTab, pressTab][i](a, rerender)), ...(s.artist ? [s.artist.el] : []));
  };
  const toArtist = () => { pick(ARTIST); toTabs(s, true); };
  names.forEach((n, i) => seg.append(h('button', { role: 'tab', onclick: () => pick(i) }, n)));
  pick(s.tab);
  return [h('div', { class: 'side' }, bar, h('div', { class: 'alb-cover' }, coverEl(a, { alt: `Cover van ${a.title}`, size: sizeFor(144) })), head, rating, aboutEl(a)),
    h('div', { class: 'main' }, seg, content)];
}

// Genre · jaar · link naar Apple Music
function metaLine(a) {
  const text = [a.genre, a.year].filter(Boolean).join(' · ');
  const url = appleLink(a);
  if (!url) return [text || ' '];
  return [text ? text + ' · ' : null, h('a', { class: 'amlink', href: url, target: '_blank', rel: 'noopener', 'aria-label': `${a.title} openen in Apple Music` }, 'Apple Music ↗')];
}

function share(a) {
  const text = `${a.artist} – ${a.title}${a.year ? ` (${a.year})` : ''}`;
  if (navigator.share) navigator.share({ title: a.title, text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast('Gekopieerd'));
}

function tracksTab(a, rerender) {
  const n = a.tracks?.length || 0;
  const top = h('div', { style: 'display:flex;justify-content:space-between;align-items:center;min-height:32px' },
    h('span', { class: 'muted', style: 'font-size:13px' }, n ? `${plural(n, 'nummer', 'nummers')}${a.trackSource ? ' · ' + (SRC[a.trackSource] || '') : ''}` : 'Nog geen nummers'),
    h('button', { class: 'rbtn glass', style: 'width:32px;height:32px;flex-basis:32px', 'aria-label': 'Nummers scannen van de hoes', onclick: () => openTrackScan(a.id, rerender) }, icon('scanText')));
  if (!n) return [top, h('div', { class: 'card', style: 'padding:20px 16px' }, h('p', { class: 'hint', style: 'margin:0' }, 'Scan de achterkant van de hoes, of voeg nummers toe via het potlood.'))];
  const card = h('div', { class: 'card' });
  const sides = [...new Set(a.tracks.map((t) => t.side || ''))];
  for (const side of sides) {
    if (side) card.append(h('div', { class: 'sidehead' }, `KANT ${side}`));
    a.tracks.filter((t) => (t.side || '') === side).forEach((t) =>
      card.append(h('div', { class: 'trk' }, h('span', { class: 'p' }, t.position || ''), h('span', { class: 'tt one' }, t.title), h('span', { class: 'd' }, t.duration || ''))));
  }
  card.querySelector('.trk')?.style.setProperty('border-top', '0');
  return [top, card];
}

function kvCard(rows) {
  return h('div', { class: 'card' }, ...rows.map(([k, v]) => h('div', { class: 'kv' }, h('span', { class: 'k' }, k), h('span', { class: 'v one' }, v || '–'))));
}
function infoTab(a) {
  return [kvCard([
    ['Jaar', a.year], ['Genre', a.genre], ['Aankoopdatum', fmtDate(a.purchaseDate)], ['Aankoopplek', a.purchasePlace],
    ['Prijs', fmtPrice(a.price)], ['Toegevoegd', fmtDate(a.addedAt)],
  ])];
}
function notesTab(a) {
  const ta = h('textarea', { class: 'note', 'aria-label': 'Notities', placeholder: 'Schrijf iets over deze plaat…' });
  ta.value = a.notes || '';
  const hint = h('div', { class: 'hint', role: 'status' }, 'Wordt automatisch bewaard.');
  let timer, dirty = false;
  const save = async () => {
    clearTimeout(timer);
    const f = albumById(a.id);
    if (!dirty || !f) return;
    dirty = false;
    f.notes = ta.value;
    try {
      await saveAlbum(f, { silent: true });
      if (!dirty) draftNote();
      hint.textContent = 'Wordt automatisch bewaard.';
    } catch (e) {
      console.error(e);
      dirty = true;
      hint.textContent = 'Nog niet bewaard. Maak ruimte vrij op je iPhone en typ daarna verder.';
    }
  };
  ta.addEventListener('input', () => { dirty = true; draftNote(a.id, ta.value); clearTimeout(timer); timer = setTimeout(save, 400); });
  ta.addEventListener('blur', save);
  return [ta, hint];
}
function pressTab(a) {
  const p = a.pressing || {};
  return [kvCard([['Uitgave', p.edition], ['Label', p.label], ['Catalogusnr.', p.catno], ['Land', p.country], ['Persjaar', p.year], ['Discogs', p.discogsReleaseId ? `release ${p.discogsReleaseId}` : '']]),
    h('div', { class: 'hint' }, 'Persing is optioneel. Vul in via het potlood, of scan de barcode om de juiste persing te koppelen.')];
}

// ---------- Bewerken ----------
export function openEdit(id, onDone) {
  const orig = albumById(id);
  if (!orig) return;
  // De plaat zoals hij was bij het openen. Bij Gereed bewaren we alleen wat hier is aangepast, zodat een
  // hoes of beschrijving die intussen binnenkwam blijft staan.
  const a = structuredClone(orig);
  a.pressing = a.pressing || {};
  let newCover = null; // {blobId} | {url}
  let kept = false;
  const dropCover = () => { if (newCover?.blobId) delBlob(newCover.blobId).catch(console.warn); };
  let isDirty = () => false, done;
  const sheet = openSheet((s) => {
    const coverBox = h('div', { class: 'alb-cover', style: 'width:112px;height:112px;flex-basis:112px' }, coverEl(a));
    const setCover = (c) => { dropCover(); newCover = c; coverBox.replaceChildren(coverEl({ coverBlobId: c.blobId, coverUrl: c.url })); };
    const changeCover = () => actionSheet({
      title: 'Wijzig cover', actions: [
        { label: 'Maak foto', fn: async () => { const f = await pickFile('image/*', 'environment'); if (f) setCover({ blobId: await putBlob(await downscale(f, 800)), src: 'foto' }); } },
        { label: 'Kies foto', fn: async () => { const f = await pickFile('image/*'); if (f) setCover({ blobId: await putBlob(await downscale(f, 800)), src: 'foto' }); } },
        { label: 'Zoek opnieuw online', fn: async () => {
          toast('Cover zoeken…');
          const u = await appleCover(inp.artist.value, inp.title.value);
          if (!u) { toast('Geen cover gevonden'); return; }
          const st = await storeImage(u);
          setCover({ ...st, src: 'apple' });
        } },
      ] });
    const inp = {};
    const fld = (label, key, val, attrs = {}) => {
      inp[key] = h('input', { value: val ?? '', 'aria-label': label, ...attrs });
      return h('div', { class: 'fld' }, h('label', null, label), inp[key]);
    };
    const tracksBox = h('div', { class: 'card' });
    let tracks = (a.tracks || []).map((t) => ({ ...t }));
    const drawTracks = () => {
      tracksBox.replaceChildren(...tracks.map((t, i) => trackRow(t, i)));
      if (!tracks.length) tracksBox.append(h('div', { class: 'etrk muted', style: 'padding:0 16px;font-size:14px' }, 'Nog geen nummers'));
    };
    const trackRow = (t, i) => {
      const pos = h('input', { class: 'ep', value: t.position || '', 'aria-label': 'Positie', autocapitalize: 'characters' });
      const tt = h('input', { class: 'et', value: t.title || '', 'aria-label': 'Titel', placeholder: 'Titel' });
      const du = h('input', { class: 'ed', value: t.duration || '', 'aria-label': 'Lengte', placeholder: '0:00', inputmode: 'numeric' });
      pos.oninput = () => { t.position = pos.value.trim(); const m = /^([A-Za-z])/.exec(t.position); if (m) t.side = m[1].toUpperCase(); };
      tt.oninput = () => { t.title = tt.value; };
      du.oninput = () => { t.duration = du.value.replace('.', ':'); };
      const row = h('div', { class: 'etrk' },
        h('button', { class: 'rm', 'aria-label': `Verwijder ${t.title || 'nummer'}`, onclick: () => { tracks.splice(i, 1); drawTracks(); } }, icon('minus')),
        pos, tt, du, h('span', { class: 'hd', 'aria-label': 'Sleep om te ordenen', role: 'img' }, icon('handle')));
      dragSort(row, i);
      return row;
    };
    const dragSort = (row, i) => {
      const hd = row.querySelector('.hd');
      let y0, idx = i, rows, hgt;
      hd.addEventListener('pointerdown', (e) => {
        e.preventDefault(); hd.setPointerCapture(e.pointerId);
        y0 = e.clientY; rows = [...tracksBox.children]; hgt = row.offsetHeight; row.classList.add('dragging');
      });
      hd.addEventListener('pointermove', (e) => {
        if (y0 == null) return;
        const dy = e.clientY - y0;
        row.style.transform = `translateY(${dy}px)`;
        idx = clamp(i + Math.round(dy / hgt), 0, rows.length - 1);
        rows.forEach((r, k) => { if (r === row) return; let sh = 0; if (k > i && k <= idx) sh = -hgt; if (k < i && k >= idx) sh = hgt; r.style.transform = sh ? `translateY(${sh}px)` : ''; r.style.transition = 'transform .15s'; });
      });
      const up = () => {
        if (y0 == null) return; y0 = null;
        rows.forEach((r) => { r.style.transform = ''; r.style.transition = ''; });
        row.classList.remove('dragging');
        if (idx !== i) { const [t] = tracks.splice(i, 1); tracks.splice(idx, 0, t); }
        drawTracks();
      };
      hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
    };
    drawTracks();

    const text = (key) => inp[key].value.trim() || undefined;
    const number = (key) => parseInt(inp[key].value, 10) || undefined;
    const form = () => ({
      title: text('title') || 'Zonder titel', artist: text('artist') || 'Onbekende artiest', year: number('year'), genre: text('genre'),
      purchaseDate: text('purchaseDate'), purchasePlace: text('purchasePlace'), price: parsePrice(inp.price.value),
      edition: text('edition'), label: text('label'), catno: text('catno'), country: text('country'), pyear: number('pyear'),
      tracks: tracks.filter((t) => (t.title || '').trim()).map((t) => ({ ...t })),
    });
    let before;
    /** Alleen de velden die zijn aangepast */
    const changes = () => {
      const now = form();
      return Object.fromEntries(Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k])));
    };
    isDirty = () => !!newCover || Object.keys(changes()).length > 0;

    let busy = false;
    done = async () => {
      const cur = albumById(id);
      if (busy || !cur) return;
      busy = true;
      const { edition, label, catno, country, pyear, tracks: list, ...fields } = changes();
      const next = { ...fields };
      const press = Object.entries({ edition, label, catno, country, year: pyear }).filter(([k]) => (k === 'year' ? 'pyear' : k) in changes());
      if (press.length) next.pressing = { ...cur.pressing, ...Object.fromEntries(press) };
      if (list) {
        next.trackSource = list.length ? (cur.trackSource && cur.tracks?.length ? cur.trackSource : 'handmatig') : undefined;
        next.tracks = assignSides(list);
      }
      const old = cur.coverBlobId;
      if (newCover) Object.assign(next, { coverBlobId: newCover.blobId, coverUrl: newCover.blobId ? undefined : newCover.url, coverSource: newCover.src });
      const undo = Object.fromEntries(Object.keys(next).map((k) => [k, cur[k]]));
      try { await saveAlbum(Object.assign(cur, next)); } catch (e) { // het venster blijft open, zodat er niets verloren gaat
        console.error(e);
        Object.assign(cur, undo);
        busy = false;
        return;
      }
      kept = true;
      if (newCover && old && old !== newCover.blobId) await delBlob(old);
      s.close();
      onDone && onDone();
    };
    const body = s.body;
    s.el.classList.add('grey');
    body.append(
      h('div', { class: 'navbar', style: 'padding:0;margin-top:-8px' },
        h('button', { onclick: () => s.dismiss() }, 'Annuleer'), h('span', { class: 'ttl' }, 'Bewerken'), h('button', { class: 'done', onclick: done }, 'Gereed')),
      h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px' }, coverBox, h('button', { class: 'link', style: 'min-height:44px', onclick: changeCover }, 'Wijzig cover')),
      h('div', { class: 'form' }, fld('Titel', 'title', a.title), fld('Artiest', 'artist', a.artist)),
      h('div', { class: 'form' }, fld('Jaar', 'year', a.year, { inputmode: 'numeric' }), fld('Genre', 'genre', a.genre),
        fld('Gekocht', 'purchaseDate', a.purchaseDate, { type: 'date' }), fld('Bij', 'purchasePlace', a.purchasePlace), fld('Prijs (€)', 'price', a.price != null ? String(a.price).replace('.', ',') : '', { inputmode: 'decimal' })),
      h('div', { class: 'seclabel', style: 'display:flex;justify-content:space-between;align-items:center' }, 'Nummers · sleep om te ordenen',
        h('button', { class: 'rbtn glass', style: 'width:32px;height:32px;flex-basis:32px', 'aria-label': 'Nummers scannen van de hoes', onclick: () => openTrackScan(null, null, (list, mode) => { tracks = mode === 'add' ? tracks.concat(list) : list; drawTracks(); }, tracks.length) }, icon('scanText'))),
      tracksBox,
      h('button', { class: 'link', style: 'min-height:44px;text-align:left;padding-left:4px', onclick: () => {
        const last = tracks[tracks.length - 1];
        const side = last?.side || 'A';
        const n = tracks.filter((t) => t.side === side).length + 1;
        tracks.push({ side, position: side + n, title: '', duration: '' }); drawTracks();
        tracksBox.lastChild.querySelector('.et').focus();
      } }, '+ Nummer toevoegen'),
      h('div', { class: 'seclabel' }, 'Persing (optioneel)'),
      h('div', { class: 'form' }, fld('Uitgave', 'edition', a.pressing.edition), fld('Label', 'label', a.pressing.label), fld('Catalogusnr.', 'catno', a.pressing.catno), fld('Land', 'country', a.pressing.country), fld('Persjaar', 'pyear', a.pressing.year, { inputmode: 'numeric' })),
      h('button', { class: 'btn red', style: 'margin-top:12px', onclick: async () => {
        const i = await actionSheet({ message: 'Deze plaat met nummers, notities en cover wordt verwijderd.', actions: [{ label: 'Verwijder plaat', danger: true }] });
        if (i === 0) { s.close(); await dropAlbum(a); }
      } }, 'Verwijder plaat uit collectie'));
    before = form();
  }, {
    cls: 'grey',
    onClose: () => { if (!kept) dropCover(); },
    beforeClose: () => {
      if (!isDirty()) return true;
      actionSheet({ title: 'Wijzigingen bewaren?', message: 'Je hebt iets aan deze plaat aangepast.', cancel: 'Verder bewerken', actions: [
        { label: 'Bewaar', bold: true, fn: () => done() },
        { label: 'Niet bewaren', danger: true, fn: () => sheet.close() },
      ] });
      return false;
    },
  });
}

// ---------- Verwijderen ----------
/** Haalt een plaat uit de collectie; in de melding maak je dat ongedaan. */
async function dropAlbum({ id }) {
  const title = albumById(id)?.title;
  const undo = await removeAlbum(id);
  if (undo) toast(`${title} is uit je collectie verwijderd`, { label: 'Ongedaan maken', fn: () => undo().catch(console.error) });
}
/** Vraagt of de plaat weg mag; komt op bij ingedrukt houden. */
export function askDropAlbum(a) {
  actionSheet({ title: a.title, message: a.artist, actions: [{ label: 'Verwijder uit collectie', danger: true, fn: () => dropAlbum(a).catch(console.error) }] });
}

// ---------- Wishlist-item ----------
/** Haalt een plaat van de wishlist; in de melding maak je dat ongedaan. */
export async function dropWish(w) {
  const undo = await removeWish(w.id);
  if (undo) toast(`${w.title} is van je wishlist gehaald`, { label: 'Ongedaan maken', fn: () => undo().catch(console.error) });
}
export function openWish(id) {
  const w = wishById(id);
  if (!w) return;
  openSheet((s) => {
    s.body.append(
      h('div', { class: 'side' }, h('div', { class: 'bar' }, h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('down')), h('span', { class: 'chip', style: 'background:#FCF1F3;color:#1d1d1f' }, 'Op je wishlist')),
      h('div', { class: 'alb-cover' }, coverEl(w, { size: sizeFor(144) })),
      h('div', { class: 'alb-head' }, h('h1', { class: 'one' }, w.title), h('span', { class: 'artist one' }, w.artist), h('span', { class: 'muted', style: 'font-size:13px' }, ...metaLine(w)))),
      h('div', { class: 'main' },
      h('button', { class: 'btn gold', style: 'margin-top:12px', onclick: () => { s.close(); buy(w); } }, 'Gekocht: zet in collectie'),
      h('button', { class: 'btn red', onclick: () => { s.close(); dropWish(w); } }, 'Verwijder van wishlist')));
  }, { cls: 'white wide' });
}
