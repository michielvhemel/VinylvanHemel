// Vinyl van Hemel – start
import { load, state, booksSorted, thumbURL } from './store.js';
import { mountPanorama } from './panorama.js';
import { openingAt, openingDone, openingCovers, FLY, reloadAt } from './opening.js';
import { watchHitches, markReady } from './startup.js';
import { topLayer } from './sheet.js';
import { preloadScanner } from './camera.js';
import { initCoverFlow } from './coverflow.js';
import { upgradeCovers } from './api.js';
import { fetchArtistPhotos } from './artistphoto.js';
import { albumById, wishById, saveAlbum, saveWish, delBlob, refresh, onChange, prepareCovers, cleanupAuthors } from './store.js';
import { prepareTaste } from './taste.js';
import { initColors } from './color.js';
import { fetchAbouts } from './about.js';
import { prepareOeuvres } from './oeuvre.js';
import { fetchAuthorPhotos } from './author.js';
import { fetchBookAbouts } from './bookabout.js';

async function main() {
  watchHitches();
  followUpdates();
  try { await load(); } catch (e) {
    console.error(e);
    document.getElementById('app').textContent = 'De opslag kon niet geopend worden. Sluit de app helemaal af en open hem opnieuw.';
    return;
  }
  await initColors();
  mountPanorama(document.getElementById('app'));
  initCoverFlow();
  markReady();
  openingCovers(booksSorted().slice(0, FLY).map((b) => (b.coverBlobId ? thumbURL(b.coverBlobId) : b.coverUrl)));

  // Al het andere wacht tot de opening voorbij is, zodat die soepel blijft
  await openingDone;
  if (state.albums.length || state.books.length) navigator.storage?.persist?.().catch(() => {});
  // Artiestfoto's: kort na het openen, en opnieuw als er platen bij komen
  let photoTimer;
  const photosSoon = () => { clearTimeout(photoTimer); photoTimer = setTimeout(() => fetchArtistPhotos(), 3000); };
  onChange((what) => { if (what === 'albums' || what === 'all') photosSoon(); });
  photosSoon();
  // Ontbrekende of onscherpe covers: ook na een herstel
  let coverTimer;
  const coversSoon = () => { clearTimeout(coverTimer); coverTimer = setTimeout(() => hqCovers(), 7000); };
  onChange((what) => { if (what === 'all') coversSoon(); });
  coversSoon();
  // Albumlijsten voor de smaakanalyse, als laatste
  let tasteTimer;
  const tasteSoon = () => { clearTimeout(tasteTimer); tasteTimer = setTimeout(prepareTaste, 15000); };
  onChange((what) => { if (what === 'albums' || what === 'all') tasteSoon(); });
  tasteSoon();
  // Beschrijvingen: als laatste, want die haasten niet
  let aboutTimer;
  const aboutsSoon = () => { clearTimeout(aboutTimer); aboutTimer = setTimeout(() => fetchAbouts(), 30000); };
  onChange((what) => { if (what === 'albums' || what === 'all') aboutsSoon(); });
  aboutsSoon();
  // Hetzelfde voor boeken, na elkaar: de lijst per schrijver, zijn foto en de beschrijvingen
  let bookTimer;
  const authorsSoon = () => { clearTimeout(bookTimer); bookTimer = setTimeout(async () => { await prepareOeuvres(); await fetchAuthorPhotos(); await fetchBookAbouts(); }, 10000); };
  onChange((what) => { if (what === 'books' || what === 'all') authorsSoon(); });
  cleanupAuthors().catch(console.warn);
  authorsSoon();
  // Klaarzetten voor straks: de scanner, en hoezen in de maat van de albumpagina en Cover Flow
  setTimeout(() => { preloadScanner(); prepareCovers().catch(() => {}); }, 4000);
  onChange((what) => { if (what === 'albums' || what === 'books' || what === 'all') prepareCovers().catch(() => {}); });
}

// Nieuwe versie: tijdens de opening wisselen we meteen, zonder dat de opening opnieuw begint. Daarna wachten
// we tot de app op de achtergrond staat en er geen venster open is. Anders komt hij bij de volgende start.
const SWAP_UNTIL = 3000; // ms; daarna staan de platen al in de kast en zou je het herladen zien
function followUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw || location.protocol === 'file:') return;
  const hadController = !!sw.controller;
  let fresh = false, swapping = false;
  // Het herladen zelf meldt ook 'verborgen'; dat mag de plek in de opening niet overschrijven
  const swap = (at) => { if (!swapping) { swapping = true; reloadAt(at); } };
  sw.addEventListener('controllerchange', async () => {
    if (!hadController || fresh) return;
    fresh = true;
    // Pas herladen als de nieuwe versie helemaal klaarstaat, anders bevriest het beeld even
    const next = sw.controller;
    while (next.state === 'activating') await new Promise((r) => next.addEventListener('statechange', r, { once: true }));
    const at = openingAt();
    if (at != null && at < SWAP_UNTIL) swap(at);
    else if (document.hidden && !topLayer()) swap('skip');
  });
  sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {});
      else if (fresh && !topLayer()) swap('skip');
    });
  }).catch((e) => console.warn('sw', e));
}
main();

// Bestaande covers eenmalig vervangen door een scherpere versie
export async function hqCovers() {
  // `was` is de plaat van vóór het ophalen. Is hij intussen verwijderd, of kreeg hij een andere naam of hoes, dan
  // hoort de nieuwe hoes er niet meer bij.
  const mk = (find, saveFn) => async (was, blobId, source) => {
    const item = find(was.id);
    if (!item || ['title', 'artist', 'coverBlobId', 'coverUrl'].some((k) => item[k] !== was[k])) {
      if (blobId) await delBlob(blobId);
      return false;
    }
    if (blobId) {
      item.coverBlobId = blobId; delete item.coverUrl;
      if (source) item.coverSource = source;
    }
    item.coverHQ = true;
    await saveFn(item, { silent: true, quiet: true });
    if (blobId && was.coverBlobId) await delBlob(was.coverBlobId);
    return true;
  };
  const n1 = await upgradeCovers([...state.albums], mk(albumById, saveAlbum));
  const n2 = await upgradeCovers([...state.wishlist], mk(wishById, saveWish));
  if (n1 + n2) refresh();
}
