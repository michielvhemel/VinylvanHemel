// Vertaalt de collectie naar tabbladen in de Excel-backup en weer terug.
// Elk gegeven staat op één plek: leesbaar in een eigen kolom, of (ids, bronnen) in de kolom App-gegevens.
// Wat Michiel in Excel aanpast, komt dus vanzelf mee terug.
import { uuid, norm, nowISO, collator, fmtDateTime, plural } from './util.js';
import { cleanArtistName } from './store.js';
import { imageInfo } from './xlsx.js';

const VERSION = 2; // 1 = .vvh
const APP = 'Vinyl van Hemel';
const REST = 'App-gegevens';
const MAX = 32000; // Excel staat 32.767 tekens per cel toe

// ---------- Datums ----------
const pad = (n) => String(n).padStart(2, '0');
const localDay = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const toSerial = (day) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(day || ''); return m ? Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5) + 25569 : day || ''; };
const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
function toDay(v, d1904) {
  let y, m, d;
  if (typeof v === 'number') {
    const t = new Date((Math.floor(v) + (d1904 ? 1462 : 0) - 25569) * 864e5);
    return isNaN(t) ? undefined : t.toISOString().slice(0, 10);
  }
  const s = String(v).trim().toLowerCase();
  let x = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (x) [, y, m, d] = x;
  else if ((x = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/.exec(s))) [, d, m, y] = x;
  else if ((x = /^(\d{1,2}) ([a-z]+)\.? (\d{4})$/.exec(s))) { [, d, , y] = x; m = MONTHS.indexOf(x[2] === 'maart' ? 'mrt' : x[2].slice(0, 3)) + 1; }
  const t = new Date(Date.UTC(+y, m - 1, +d));
  return !isNaN(t) && t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : undefined;
}

// ---------- Kolommen ----------
// [kop, veld, soort, breedte, groep]; veld met een punt staat in een deel van de plaat
const ALBUM = [
  ['Artiest', 'artist', 'text', 26], ['Album', 'title', 'text', 34], ['Jaar', 'year', 'int', 8], ['Genre', 'genre', 'text', 18],
  ['Toegevoegd op', 'addedAt', 'stamp', 16], ['Aantal nummers', null, 'int', 17],
  ['Rating', 'rating', 'half', 9, 'eigen'], ['Gekocht op', 'purchaseDate', 'date', 14, 'eigen'], ['Gekocht bij', 'purchasePlace', 'text', 20, 'eigen'],
  ['Prijs (€)', 'price', 'money', 11, 'eigen'], ['Notities', 'notes', 'text', 44, 'eigen'],
  ['Label', 'pressing.label', 'text', 20, 'extra'], ['Catalogusnr.', 'pressing.catno', 'text', 16, 'extra'],
  ['Land', 'pressing.country', 'text', 14, 'extra'], ['Persjaar', 'pressing.year', 'int', 11, 'extra'], ['Apple Music', 'appleUrl', 'text', 24, 'extra'],
];
const WISH = [
  ['Artiest', 'artist', 'text', 26], ['Album', 'title', 'text', 34], ['Jaar', 'year', 'int', 8], ['Genre', 'genre', 'text', 18],
  ['Toegevoegd op', 'addedAt', 'stamp', 16], ['Apple Music', 'appleUrl', 'text', 24, 'extra'],
];
const BOOK = [
  ['Schrijver', 'artist', 'text', 26], ['Boek', 'title', 'text', 34], ['Jaar', 'year', 'int', 8], ['Genre', 'genre', 'text', 18],
  ['Toegevoegd op', 'addedAt', 'stamp', 16],
  ['Rating', 'rating', 'half', 9, 'eigen'], ['Gekocht op', 'purchaseDate', 'date', 14, 'eigen'], ['Gekocht bij', 'purchasePlace', 'text', 20, 'eigen'],
  ['Prijs (€)', 'price', 'money', 11, 'eigen'], ['Notities', 'notes', 'text', 44, 'eigen'],
  ['Uitgeverij', 'publisher', 'text', 20, 'extra'], ['Taal', 'lang', 'text', 14, 'extra'], ['Pagina’s', 'pages', 'int', 10, 'extra'],
  ['ISBN', 'isbn', 'text', 17, 'extra'], ['Link', 'url', 'text', 24, 'extra'],
];
const BOOKWISH = [
  ['Schrijver', 'artist', 'text', 26], ['Boek', 'title', 'text', 34], ['Jaar', 'year', 'int', 8], ['Genre', 'genre', 'text', 18],
  ['Toegevoegd op', 'addedAt', 'stamp', 16], ['ISBN', 'isbn', 'text', 17, 'extra'], ['Link', 'url', 'text', 24, 'extra'],
];
// De app toont geen prioriteit meer. Wat er was, reist mee in de app-gegevens; oudere backups hebben er nog een kolom voor.
const WISH_READ = [...WISH, ['Prioriteit', 'priority', 'text']];
const TRACK = [['Kant', 'side', 'text', 8], ['Positie', 'position', 'text', 10], ['Nummer', 'title', 'text', 44], ['Duur', 'duration', 'dur', 9]];
const STYLE = { text: 'text', dur: 'text', date: 'date', stamp: 'date', money: 'money', int: 'int', half: 'int' };

const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
function put(o, path, v) {
  const [a, b] = path.split('.');
  if (b) (o[a] = o[a] || {})[b] = v; else o[a] = v;
}
/** Alles wat geen eigen kolom heeft */
function rest(item, cols, skip = []) {
  const o = structuredClone(item);
  for (const k of skip) delete o[k];
  for (const [, f, kind] of cols) {
    if (!f || kind === 'stamp') continue; // van tijdstempels blijft de precieze tijd bewaard
    const [a, b] = f.split('.');
    if (b) { if (o[a]) delete o[a][b]; } else delete o[a];
  }
  if (o.pressing && !Object.values(o.pressing).some((v) => v != null)) delete o.pressing;
  return o;
}
const toCell = (v, kind) => (v == null || v === '' ? '' : kind === 'date' ? toSerial(v) : kind === 'stamp' ? toSerial(localDay(v)) : v);
const sheet = (name, cols, rows, more = {}) => ({
  name, rows: [cols.map((c) => c[0]), ...rows], widths: cols.map((c) => c[3]), heads: cols.map((c) => c[4]),
  styles: cols.map((c) => (c[4] === 'app' ? 'code' : STYLE[c[2]])), filter: cols.length, ...more,
});
const APPCOL = [REST, null, 'text', 16, 'app'];
const LINK = ['App-code', null, 'text', 16, 'app'];

// ---------- Backup maken ----------
async function picture(rec) {
  try { return await toPicture(rec); } catch (e) { console.warn('backup-afbeelding', rec.id, e); return null; }
}
async function toPicture(rec) {
  const read = async (b) => new Uint8Array(await b.arrayBuffer());
  let data = await read(rec.blob), info = imageInfo(data);
  if (!info) { // Excel kent alleen JPEG en PNG
    const bmp = await createImageBitmap(rec.blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    data = await read(await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92)));
    info = imageInfo(data);
  }
  return { data, ...info };
}
const byArtist = (a, b) => collator.compare(a.artist, b.artist) || (a.year || 9999) - (b.year || 9999) || collator.compare(a.title, b.title);

export async function toSheets({ albums, artists, wishlist, books = [], bookWishes = [], authors = [], blobs, loose = [], settings, recent, createdAt }) {
  const recs = new Map(blobs.map((b) => [b.id, b]));
  albums = [...albums].sort(byArtist);
  wishlist = [...wishlist].sort(byArtist);
  books = [...books].sort(byArtist);
  bookWishes = [...bookWishes].sort(byArtist);
  artists = [...artists].sort((a, b) => collator.compare(a.name, b.name));

  // Een notitie die niet in één cel past, loopt door in de kolommen ernaast
  const more = Math.max(0, ...albums.map((a) => Math.ceil((a.notes || '').length / MAX) - 1));
  const albumCols = [...ALBUM, ...Array.from({ length: more }, (_, i) => [`Notities vervolg ${i + 1}`, null, 'text', 20, 'eigen']), APPCOL];
  const extra = (list) => Math.max(0, ...list.map((a) => Math.ceil((a.notes || '').length / MAX) - 1));
  const moreB = extra(books);
  const boeken = books.map((b) => [
    ...BOOK.map(([, f, kind]) => (f === 'rating' ? b.rating || '' : f === 'notes' ? (b.notes || '').slice(0, MAX) : toCell(get(b, f), kind))),
    ...Array.from({ length: moreB }, (_, i) => (b.notes || '').slice(MAX * (i + 1), MAX * (i + 2))),
    JSON.stringify(rest(b, BOOK)),
  ]);
  const collectie = albums.map((a) => [
    ...ALBUM.map(([, f, kind]) => (!f ? a.tracks?.length || '' : f === 'rating' ? a.rating || '' : f === 'notes' ? (a.notes || '').slice(0, MAX) : toCell(get(a, f), kind))),
    ...Array.from({ length: more }, (_, i) => (a.notes || '').slice(MAX * (i + 1), MAX * (i + 2))),
    JSON.stringify(rest(a, ALBUM, ['tracks'])),
  ]);
  const songs = (o, code) => (o.tracks || []).map((t) => [o.artist, o.title, ...TRACK.map(([, f, kind]) => toCell(t[f], kind)), code]);
  // Nummers die nog bij een plaat gezocht moeten worden, staan zonder app-code op dezelfde plek terug
  const near = (l) => albums.some((a) => a.id === l.near);
  const nummers = [...albums.flatMap((a) => [...songs(a, a.id), ...loose.filter((l) => l.near === a.id).flatMap((l) => songs(l, ''))]),
    ...loose.filter((l) => !near(l)).flatMap((l) => songs(l, ''))];
  const wish = wishlist.map((w) => [...WISH.map(([, f, kind]) => toCell(get(w, f), kind)), JSON.stringify(rest(w, WISH))]);
  const bookWish = bookWishes.map((w) => [...BOOKWISH.map(([, f, kind]) => toCell(get(w, f), kind)), JSON.stringify(rest(w, BOOKWISH))]);

  const hoezen = [], hoesPics = [], seen = new Set();
  const cover = async (x, where) => {
    const rec = recs.get(x.coverBlobId);
    if (!rec || seen.has(rec.id)) return;
    seen.add(rec.id);
    const pic = await picture(rec);
    if (!pic) return;
    hoezen.push(['', x.artist, x.title, where, rec.id]);
    hoesPics.push({ row: hoezen.length, name: `hoes ${rec.id}`, alt: `${x.artist} – ${x.title}`, ...pic });
  };
  for (const a of albums) await cover(a, 'Collectie');
  for (const w of wishlist) await cover(w, 'Wishlist');
  for (const b of books) await cover(b, 'Boeken');
  for (const w of bookWishes) await cover(w, 'Wishlist boeken');

  const artiesten = [], fotoPics = [];
  for (const a of artists) {
    const c = a.photoCredit, rec = recs.get(a.photoBlobId);
    artiesten.push(['', a.name, albums.filter((x) => x.artistId === a.id).length, c ? [c.by, c.license].filter(Boolean).join(' · ') : '', JSON.stringify(rest(a, [['', 'name']]))]);
    const pic = rec && await picture(rec);
    if (pic) fotoPics.push({ row: artiesten.length, name: `foto ${rec.id}`, alt: a.name, ...pic });
  }

  const schrijvers = [], auteurPics = [];
  for (const a of [...authors].sort((x, y) => collator.compare(x.name, y.name))) {
    const c = a.photoCredit, rec = recs.get(a.photoBlobId);
    schrijvers.push(['', a.name, c ? [c.by, c.license].filter(Boolean).join(' · ') : '', JSON.stringify(rest(a, [['', 'name']]))]);
    const pic = rec && await picture(rec);
    if (pic) auteurPics.push({ row: schrijvers.length, name: `foto ${rec.id}`, alt: a.name, ...pic });
  }

  const counts = { albums: albums.length, books: books.length, wishlist: wishlist.length, bookWishes: bookWishes.length, artists: artists.length, images: hoesPics.length + fotoPics.length + auteurPics.length, tracks: nummers.length };
  // Toegangscodes gaan nooit mee: dit bestand is gewoon leesbaar
  const safe = Object.fromEntries(Object.entries(settings || {}).filter(([k]) => !/token|secret|password|wachtwoord|herstelcode/i.test(k)));
  const manifest = { app: APP, version: VERSION, createdAt, counts };
  const over = [
    ['Gemaakt op', fmtDateTime(createdAt)],
    ['Inhoud', `${plural(counts.albums, 'plaat', 'platen')}, ${plural(counts.books, 'boek', 'boeken')}, ${counts.wishlist + counts.bookWishes} op je wishlist, ${plural(counts.tracks, 'nummer', 'nummers')}, ${plural(counts.images, 'hoes of foto', 'hoezen en foto’s')}`],
    ['Kleuren van de kolommen', 'Crème: de plaat zelf. Goud: wat je zelf hebt ingevuld. Lavendel: aangevuld door de app. Grijs: alleen voor de app.'],
    ['Alles terugzetten', 'Open de app, veeg naar Instellingen en kies “Herstel uit backup”. De app wordt dan precies wat er in dit bestand staat.'],
    ['Zelf iets aanpassen', 'Dat kan op de tabbladen Collectie, Wishlist, Wishlist boeken, Boeken en Nummers, behalve in de grijze kolommen en bij Aantal nummers. Een rating gaat van 0,5 tot en met 5, ook met halve punten. Verwijder je een rij in Collectie, Boeken of een van de wishlists, dan is die plaat of dat boek na het terugzetten ook weg. Zet je er een nieuwe plaat bij, dan zijn artiest en album genoeg: de app helpt je daarna de juiste plaat te kiezen. Voor een nieuw boek zijn schrijver en boek genoeg.'],
    ['Discogs', 'Je Discogs-token staat om veiligheidsredenen niet in dit bestand. Koppel Discogs op een nieuw toestel opnieuw.'],
    [REST, JSON.stringify({ ...manifest, settings: safe, recent })],
  ];
  return {
    manifest,
    sheets: [
      sheet('Collectie', albumCols, collectie),
      sheet('Wishlist', [...WISH, APPCOL], wish),
      sheet('Wishlist boeken', [...BOOKWISH, APPCOL], bookWish),
      sheet('Boeken', [...BOOK, ...Array.from({ length: moreB }, (_, i) => [`Notities vervolg ${i + 1}`, null, 'text', 20, 'eigen']), APPCOL], boeken),
      sheet('Nummers', [['Artiest', 0, 'text', 26], ['Album', 0, 'text', 34], ...TRACK.map((c) => [...c.slice(0, 4), 'extra']), LINK], nummers),
      sheet('Artiesten', [['Foto', 0, '', 13], ['Artiest', 0, 'text', 30], ['Platen', 0, 'int', 10], ['Fotomaker en licentie', 0, 'text', 40, 'extra'], APPCOL], artiesten, { pics: fotoPics, rowHeight: 64, filter: 0 }),
      sheet('Schrijvers', [['Foto', 0, '', 13], ['Schrijver', 0, 'text', 30], ['Fotomaker en licentie', 0, 'text', 40, 'extra'], APPCOL], schrijvers, { pics: auteurPics, rowHeight: 64, filter: 0 }),
      sheet('Hoezen', [['Hoes', 0, '', 13], ['Artiest', 0, 'text', 26], ['Album', 0, 'text', 34], ['Staat in', 0, 'text', 12], LINK], hoezen, { pics: hoesPics, rowHeight: 64, filter: 0 }),
      { name: 'Over dit bestand', rows: [['Onderdeel', 'Uitleg'], ...over], widths: [26, 100], styles: ['text', 'wrap'] },
    ],
  };
}

// ---------- Backup lezen ----------
const key = (v) => norm(String(v ?? ''));
/** Rijen als object op kolomkop. Numbers zet soms een titelregel boven de tabel of plakt iets achter de naam. */
function table(book, name, need) {
  for (const s of book.sheets.filter((x) => key(x.name).startsWith(key(name)))) {
    const at = s.rows.findIndex((r, i) => i < 10 && r && need.every((n) => r.some((v) => key(v) === key(n))));
    if (at < 0) continue;
    const heads = Array.from(s.rows[at], key);
    const list = [];
    s.rows.forEach((r, i) => {
      if (i <= at || !r.some((v) => v != null && String(v).trim() !== '')) return;
      const o = { row: i };
      heads.forEach((h, c) => { if (h && !(h in o)) o[h] = r[c] ?? ''; });
      list.push(o);
    });
    return { list, pics: s.pics };
  }
  return null;
}
const json = (v) => { try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };

function fromRow(row, cols, d1904, bad) {
  const o = json(row[key(REST)]);
  for (const [head, f, kind] of cols) {
    if (!f || !(key(head) in row)) continue;
    const v = row[key(head)];
    if (v === '' || v == null) { if (kind !== 'stamp') put(o, f, undefined); continue; }
    if (kind === 'text') put(o, f, String(v));
    else if (kind === 'dur') put(o, f, typeof v === 'number' ? duration(v) : String(v));
    else if (kind === 'half') {
      const n = halves(v, d1904);
      if (n == null) bad.push(head); else put(o, f, n);
    } else if (kind === 'int' || kind === 'money') {
      const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
      if (isNaN(n)) bad.push(head); else put(o, f, kind === 'int' ? Math.round(n) : n);
    } else {
      const day = toDay(v, d1904);
      if (!day) bad.push(head);
      else if (kind === 'date') put(o, f, day);
      else if (!o[f] || localDay(o[f]) !== day) put(o, f, new Date(`${day}T12:00:00`).toISOString());
    }
  }
  return o;
}
/** Rating van 0 tot en met 5 in halve punten. Een getypte 3.5 wordt in een Nederlandse Excel 3 mei; dat is ook 3,5. */
function halves(v, d1904) {
  let n = typeof v === 'number' ? v : parseFloat(String(v).replace(/\s*½/, '.5').replace(',', '.').replace(/^[^\d.]+/, ''));
  if (n > 366) {
    const [, m, day] = (toDay(n, d1904) || '').split('-').map(Number);
    n = m === 5 && day < 5 ? day + 0.5 : NaN;
  }
  return isNaN(n) ? undefined : Math.min(5, Math.max(0, Math.round(n * 2) / 2));
}
// Excel maakt van een getypte 3:45 een tijdstip van 3 uur en 45 minuten
const duration = (n) => { const m = Math.round(n * 1440); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };

const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && v !== 0)
  .map(([k, v]) => [k, typeof v === 'object' && !Array.isArray(v) ? filled(v) : v]));

/**
 * current: wat er nu in de app staat ({ albums, wishlist, artists, blobs }). Daarmee herkent de app rijen zonder
 * app-gegevens en vult hij hoezen aan die uit het bestand verdwenen zijn. Wat dan nog onduidelijk is, krijgt
 * `check` (platen) of komt in `loose` (nummers zonder plaat); zie review.js.
 */
export function fromSheets(book, current = {}) {
  const d = book.date1904, bad = [], warnings = [];
  const main = table(book, 'Collectie', ['Artiest', 'Album']);
  if (!main) throw new Error('Dit Excel-bestand is geen backup van Vinyl van Hemel.');
  const over = table(book, 'Over dit bestand', ['Onderdeel', 'Uitleg']);
  const info = json(over?.list.find((r) => key(r.onderdeel) === key(REST))?.uitleg);
  if (info.app !== APP && !main.list.some((r) => json(r[key(REST)]).id)) throw new Error('Dit Excel-bestand is geen backup van Vinyl van Hemel.');
  if (info.version > VERSION) throw new Error('Deze backup komt uit een nieuwere versie van de app.');

  // Afbeeldingen: op naam, of anders op de rij waar ze staan
  const images = new Map();
  const collect = (t, idOf) => {
    const loose = [];
    for (const p of t?.pics || []) {
      const id = /^(?:hoes|foto) (\S+)$/.exec(p.name)?.[1];
      if (id && !images.has(id)) images.set(id, p.data); else loose.push(p);
    }
    for (const p of loose) {
      const row = t.list.find((r) => r.row === p.row), id = row && idOf(row);
      if (id && !images.has(id)) images.set(id, p.data);
    }
  };
  collect(table(book, 'Hoezen', ['Artiest', 'Album', 'App-code']), (r) => String(r['app-code'] || ''));
  const people = table(book, 'Artiesten', ['Artiest', REST]);
  collect(people, (r) => json(r[key(REST)]).photoBlobId);
  const writers = table(book, 'Schrijvers', ['Schrijver', REST]);
  collect(writers, (r) => json(r[key(REST)]).photoBlobId);

  const songs = table(book, 'Nummers', ['Artiest', 'Album', 'Nummer']);
  const nameOf = (r) => `${key(r.artiest)}|${key(r.album)}`;
  const codeName = new Map((songs?.list || []).filter((r) => r['app-code']).map((r) => [String(r['app-code']), nameOf(r)]));

  const stored = new Map((current.blobs || []).map((b) => [b.id, b]));
  const used = new Set();
  let missing = 0;
  const picked = (o, field) => {
    if (!o[field]) return;
    if ((images.has(o[field]) || stored.has(o[field])) && !used.has(o[field])) { used.add(o[field]); return true; }
    delete o[field];
    missing++;
    return false;
  };
  const fresh = { albums: 0, wishlist: 0 }; // rijen die de app niet kent
  const items = (t, cols, kind, make) => {
    const rows = (t?.list || []).filter((r) => key(r.album) || key(r.artiest));
    // Van een gekopieerde rij houdt alleen het origineel zijn app-gegevens
    const owner = new Map();
    for (const r of rows) {
      const id = json(r[key(REST)]).id;
      if (id && (!owner.has(id) || (codeName.get(id) === nameOf(r) && codeName.get(id) !== nameOf(owner.get(id))))) owner.set(id, r);
    }
    const known = new Map((current[kind] || []).filter((x) => !owner.has(x.id)).map((x) => [`${key(x.artist)}|${key(x.title)}`, x]));
    return rows.map((r) => {
      let o;
      if (owner.get(json(r[key(REST)]).id) === r) o = make(fromRow(r, cols, d, bad), r);
      else {
        o = make(fromRow({ ...r, [key(REST)]: '' }, cols, d, bad), r);
        const same = known.get(nameOf(r)); // staat al in de app: daar aanvullen wat hier leeg is
        known.delete(nameOf(r));
        if (same) {
          const mine = filled(o);
          const day = localDay(same.addedAt) === localDay(o.addedAt);
          o = { ...structuredClone(same), ...mine, addedAt: day ? same.addedAt : o.addedAt, updatedAt: same.updatedAt, tracks: [], was: same.tracks };
          if (same.pressing || mine.pressing) o.pressing = { ...same.pressing, ...mine.pressing };
        } else {
          o.id = uuid(); o.check = true; fresh[kind]++;
          if (json(r[key(REST)]).id) delete o.appleUrl; // gekopieerde rij: die link hoort bij het origineel
        }
      }
      o.title = (o.title || '').trim() || 'Zonder titel';
      o.artist = cleanArtistName(o.artist) || 'Onbekende artiest';
      o.addedAt = o.addedAt || nowISO();
      if (picked(o, 'coverBlobId') === false) { delete o.coverHQ; delete o.coverSource; }
      return o;
    });
  };
  const albums = items(main, ALBUM, 'albums', (o, r) => {
    o.rating = o.rating || 0;
    o.notes = o.notes || '';
    for (let i = 1; r[key(`Notities vervolg ${i}`)]; i++) o.notes += r[key(`Notities vervolg ${i}`)];
    if (o.pressing && !Object.values(o.pressing).some((v) => v != null)) delete o.pressing;
    o.updatedAt = o.updatedAt || nowISO();
    o.tracks = [];
    return o;
  });
  const wishTable = table(book, 'Wishlist', ['Artiest', 'Album']);
  const wishlist = items(wishTable, WISH_READ, 'wishlist', (o) => { if (o.priority) o.priority = key(o.priority) === 'hoog' ? 'hoog' : 'ooit'; return o; });

  // Boeken en boeken op de wishlist: een ouder bestand heeft die tabbladen niet, en dan blijven ze in de app staan
  const shelf = (name, cols, now = [], finish = (o) => o) => {
    const ids = new Set();
    return table(book, name, ['Schrijver', 'Boek'])?.list.filter((r) => key(r.schrijver) || key(r.boek)).map((r) => {
      let o = fromRow(r, cols, d, bad);
      const same = now.find((b) => (o.id ? b.id === o.id : key(b.title) === key(o.title) && key(b.artist) === key(o.artist)));
      if (!o.id && same) o = { ...structuredClone(same), ...filled(o) };
      if (!o.id || ids.has(o.id)) o.id = uuid();
      ids.add(o.id);
      Object.assign(o, { title: (o.title || '').trim() || 'Zonder titel', artist: (o.artist || '').trim() || 'Onbekende schrijver', addedAt: o.addedAt || nowISO(), updatedAt: o.updatedAt || nowISO() });
      if (picked(o, 'coverBlobId') === false) { delete o.coverSource; delete o.ratio; }
      return finish(o, r);
    });
  };
  const books = shelf('Boeken', BOOK, current.books, (o, r) => {
    o.rating = o.rating || 0;
    o.notes = o.notes || '';
    for (let i = 1; r[key(`Notities vervolg ${i}`)]; i++) o.notes += r[key(`Notities vervolg ${i}`)];
    return o;
  });
  const bookWishes = shelf('Wishlist boeken', BOOKWISH, current.bookWishes);

  const byId = new Map(albums.map((a) => [a.id, a]));
  const byName = new Map(albums.map((a) => [`${key(a.artist)}|${key(a.title)}`, a]));
  let songCount = 0; // ook van platen die iemand zelf uit Collectie heeft gehaald
  const loose = new Map();
  let above;
  for (const r of songs?.list || []) {
    const code = String(r['app-code'] || '');
    const a = byId.get(code) || byName.get(nameOf(r));
    if (a) above = a;
    if (!a && code) { songCount++; continue; } // de plaat is uit Collectie gehaald
    const t = fromRow(r, TRACK, d, bad);
    if (!t.title) continue;
    let to = a;
    if (!to) {
      const blank = nameOf(r) === '|', k = blank ? `|${above?.id}` : nameOf(r);
      if (!loose.has(k)) loose.set(k, { id: uuid(), artist: String(r.artiest).trim(), title: String(r.album).trim(), near: blank ? above?.id : undefined, tracks: [] });
      to = loose.get(k);
    }
    to.tracks.push({ side: t.side || '', position: t.position || '', title: t.title, duration: t.duration || '' });
    songCount++;
  }
  for (const a of albums) { if (a.was?.length && !a.tracks.length) a.tracks = a.was; delete a.was; }
  for (const w of wishlist) { delete w.was; delete w.tracks; }

  // Artiesten: de naam in Collectie telt. Is een artiest daar overal hernoemd, dan houdt hij zijn foto.
  const known = (people?.list || []).filter((r) => key(r.artiest)).map((r) => ({ ...json(r[key(REST)]), name: String(r.artiest).trim() }));
  for (const x of current.artists || []) if (!known.some((k) => k.id === x.id || key(k.name) === key(x.name))) known.push({ ...x });
  const artists = new Map();
  const claim = (a, x) => { artists.set(key(a.artist), x); a.artistId = x.id; a.artist = x.name; };
  const open = albums.filter((a) => {
    const x = artists.get(key(a.artist)) || known.find((k) => k.id && key(k.name) === key(a.artist));
    if (x) claim(a, x);
    return !x;
  });
  const taken = new Set([...artists.values()].map((x) => x.id));
  for (const a of open) {
    let x = artists.get(key(a.artist));
    if (!x) {
      const old = known.find((k) => k.id && k.id === a.artistId && !taken.has(k.id));
      x = old ? { ...old, name: a.artist } : { id: uuid(), name: a.artist };
      taken.add(x.id);
    }
    claim(a, x);
  }
  for (const x of artists.values()) if (picked(x, 'photoBlobId') === false) { delete x.photoCredit; delete x.photoCheckedAt; }

  // Schrijvers: alleen hun foto; een ouder bestand heeft dit tabblad niet, en dan blijven ze in de app staan
  const authors = writers?.list.filter((r) => key(r.schrijver)).map((r) => {
    const x = { ...json(r[key(REST)]), name: String(r.schrijver).trim() };
    if (picked(x, 'photoBlobId') === false) { delete x.photoCredit; delete x.photoCheckedAt; }
    return x;
  });

  // Eerlijk zeggen wat er niet (meer) in het bestand zit
  const was = info.counts || {};
  if (missing) warnings.push(`${plural(missing, 'hoes of foto zit', 'hoezen of foto’s zitten')} niet meer in dit bestand. De app zoekt die online opnieuw. Eigen foto’s komen niet terug.`);
  const own = { albums: albums.length - fresh.albums, wishlist: wishlist.length - fresh.wishlist };
  if (was.albums != null && was.albums !== own.albums) warnings.push(`Bij het maken stonden er ${plural(was.albums, 'plaat', 'platen')} in, nu ${own.albums}.`);
  if (was.wishlist != null && was.wishlist !== own.wishlist) warnings.push(`Je wishlist had ${was.wishlist} platen, nu ${own.wishlist}.`);
  if (books && was.books != null && was.books !== books.length) warnings.push(`Bij het maken stonden er ${plural(was.books, 'boek', 'boeken')} in, nu ${books.length}.`);
  if (bookWishes && was.bookWishes != null && was.bookWishes !== bookWishes.length) warnings.push(`Op je wishlist stonden ${plural(was.bookWishes, 'boek', 'boeken')}, nu ${bookWishes.length}.`);
  if (!bookWishes && current.bookWishes?.length) warnings.push('In deze backup zit geen lijst met boeken voor je wishlist. De boeken op je wishlist blijven staan.');
  if (!books && current.books?.length) warnings.push('Deze backup is van vóór het tabblad Boeken. Je boeken blijven staan.');
  if (was.tracks != null && songCount < was.tracks) warnings.push(`Er ontbreken ${plural(was.tracks - songCount, 'nummer', 'nummers')} van tracklists.`);
  if (bad.length) warnings.push(`${plural(bad.length, 'cel is', 'cellen zijn')} niet te lezen en ${bad.length === 1 ? 'blijft' : 'blijven'} leeg (${[...new Set(bad)].join(', ')}).`);

  const clean = (list) => list.map((o) => JSON.parse(JSON.stringify(o)));
  const blobs = [...used].map((id) => {
    if (!images.has(id)) return stored.get(id);
    const u8 = images.get(id), type = imageInfo(u8)?.ext === 'png' ? 'image/png' : 'image/jpeg';
    return { id, blob: new Blob([u8], { type }), type };
  });
  return {
    manifest: { app: APP, version: info.version || VERSION, createdAt: info.createdAt, counts: { ...was, albums: albums.length, wishlist: wishlist.length, books: books?.length, bookWishes: bookWishes?.length } },
    data: { albums: clean(albums), artists: clean([...artists.values()]), wishlist: clean(wishlist), books: books && clean(books), bookWishes: bookWishes && clean(bookWishes), authors: authors && clean(authors), loose: [...loose.values()], settings: info.settings, recent: info.recent },
    blobs, warnings, unclear: albums.filter((a) => a.check).length + wishlist.filter((w) => w.check).length + loose.size,
  };
}
