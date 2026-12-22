// Vinyl van Hemel – start
import { load, state } from './store.js';
import { mountPanorama } from './panorama.js';
import { playOpening } from './opening.js';
import { initCoverFlow } from './coverflow.js';
import { upgradeCovers } from './api.js';
import { fetchArtistPhotos } from './artistphoto.js';
import { saveAlbum, saveWish, delBlob, refresh, onChange } from './store.js';
import { initColors } from './color.js';

async function main() {
  playOpening();
  try { await load(); } catch (e) {
    console.error(e);
    document.getElementById('app').textContent = 'De opslag kon niet geopend worden. Sluit de app helemaal af en open hem opnieuw.';
    return;
  }
  await initColors();
  mountPanorama(document.getElementById('app'));
  initCoverFlow();

  if (state.albums.length) navigator.storage?.persist?.().catch(() => {});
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

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Updates: nieuwe versie direct oppakken (ook als de app alleen hervat wordt)
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch((e) => console.warn('sw', e));
  }
}
main();

// Bestaande covers eenmalig vervangen door een scherpere versie
export async function hqCovers() {
  const mk = (saveFn) => async (item, blobId) => {
    if (blobId) {
      if (item.coverBlobId && item.coverBlobId !== blobId) await delBlob(item.coverBlobId);
      item.coverBlobId = blobId; delete item.coverUrl;
    }
    item.coverHQ = true;
    await saveFn(item);
  };
  const n1 = await upgradeCovers([...state.albums], mk((a) => saveAlbum(a, { silent: true })));
  const n2 = await upgradeCovers([...state.wishlist], mk(saveWish));
  if (n1 + n2) refresh();
}
