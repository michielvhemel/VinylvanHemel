// Vinyl van Hemel – start
import { load, state } from './store.js';
import { mountPanorama } from './panorama.js';
import { playOpening } from './opening.js';
import { initCoverFlow } from './coverflow.js';
import { toast } from './util.js';
import { fetchArtistPhotos, hasToken } from './api.js';
import { openSettings } from './settings.js';

async function main() {
  playOpening();
  try { await load(); } catch (e) {
    console.error(e);
    document.getElementById('app').textContent = 'De opslag kon niet geopend worden. Sluit de app helemaal af en open hem opnieuw.';
    return;
  }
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

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e));
  }
}
main();
