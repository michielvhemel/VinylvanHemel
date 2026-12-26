// Service worker: app werkt offline. Zware onderdelen (tekstherkenning, barcode) worden bij eerste gebruik bewaard.
const VERSION = 'vvh-1.0.73';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/util.js', 'js/db.js', 'js/store.js', 'js/api.js', 'js/sheet.js', 'js/common.js', 'js/color.js',
  'js/panorama.js', 'js/fab.js', 'js/bookfab.js', 'js/books.js', 'js/bookadd.js', 'js/bookfind.js', 'js/bookauthors.js', 'js/guide.js', 'js/press.js', 'js/album.js', 'js/bought.js', 'js/about.js', 'data/beschrijvingen.json', 'js/add.js', 'js/find.js', 'js/names.js', 'js/camera.js', 'js/ocr.js', 'js/search.js', 'js/searchonline.js', 'js/artist.js', 'js/artistphoto.js', 'js/taste.js', 'js/tastecard.js', 'js/oeuvre.js', 'js/author.js', 'js/bookabout.js',
  'js/settings.js', 'js/changelog.js', 'js/backup.js', 'js/backupsheets.js', 'js/review.js', 'js/xlsx.js', 'js/coverflow.js', 'js/opening.js', 'js/openingart.js', 'js/startup.js',
  'vendor/fflate.js', 'vendor/selawik/selawik-light.woff2', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg',
];
const FILES = new Set(SHELL.map((f) => new URL(f, self.registration.scope).href));
// Elke versie wordt in één keer en vers opgehaald. Met het versienummer in het adres kan er geen oud
// bestand van een tussenstation tussen zitten. Mislukt er één, dan blijft de vorige versie gewoon werken.
async function store() {
  const cache = await caches.open(VERSION);
  await Promise.all([...FILES].map(async (url) => {
    const res = await fetch(`${url}?v=${VERSION}`, { cache: 'reload' });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    await cache.put(url, res);
  }));
}
self.addEventListener('install', (e) => {
  e.waitUntil(store().then(() => self.skipWaiting()));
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
  // App-bestanden: meteen van de iPhone zelf, dus zonder op internet te wachten. Een nieuwe versie komt
  // binnen via een nieuwe service worker (zie js/app.js). Al het andere, zoals voorbeeld/, gaat gewoon via het netwerk.
  const file = url.origin + url.pathname;
  if (FILES.has(file)) e.respondWith(caches.open(VERSION).then((c) => c.match(file)).then((hit) => hit || fetch(e.request)));
});
