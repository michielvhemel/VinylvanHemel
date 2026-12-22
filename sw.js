// Service worker: app werkt offline. Zware onderdelen (tekstherkenning, barcode) worden bij eerste gebruik bewaard.
const VERSION = 'vvh-1.0.32';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/util.js', 'js/db.js', 'js/store.js', 'js/api.js', 'js/sheet.js', 'js/common.js', 'js/color.js',
  'js/panorama.js', 'js/press.js', 'js/tiles.js', 'js/album.js', 'js/add.js', 'js/camera.js', 'js/ocr.js', 'js/search.js', 'js/artist.js', 'js/artistphoto.js',
  'js/settings.js', 'js/changelog.js', 'js/backup.js', 'js/backupsheets.js', 'js/review.js', 'js/xlsx.js', 'js/coverflow.js', 'js/opening.js',
  'vendor/fflate.js', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'vvh-vendor').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/vendor/tesseract/') || url.pathname.includes('/vendor/zxing/')) {
    e.respondWith(caches.open('vvh-vendor').then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  // App-bestanden: eerst netwerk (dan heb je altijd de nieuwste versie), anders cache
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
