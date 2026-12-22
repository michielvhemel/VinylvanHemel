// Vinyl van Hemel – start
import { load, state } from './store.js';
import { mountPanorama } from './panorama.js';
import { playOpening } from './opening.js';
import { initCoverFlow } from './coverflow.js';
import { toast } from './util.js';
import { fetchArtistPhotos, hasToken, upgradeCovers } from './api.js';
import { saveAlbum, saveWish, delBlob, refresh } from './store.js';
import { openSettings } from './settings.js';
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

  // Wekelijkse herinnering aan een backup (bij openen van de app)
  const s = state.settings;
  const week = 7 * 24 * 3600 * 1000;
  if (s.weeklyBackupReminder && state.albums.length && (!s.lastBackupAt || Date.now() - new Date(s.lastBackupAt) > week)) {
    setTimeout(() => toast('Tijd voor een backup in iCloud Drive', { label: 'Nu', fn: openSettings }), 5200);
  }
  if (state.albums.length) navigator.storage?.persist?.().catch(() => {});
  if (hasToken()) setTimeout(() => fetchArtistPhotos(), 6000);
  setTimeout(() => hqCovers(), 7000);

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
