// Levert de bestanden van een nog niet goedgekeurd voorstel, rechtstreeks uit GitHub.
// Bereik is alleen /voorbeeld/, dus de app op de iPhone heeft hier niets mee te maken.
const BRON = 'https://raw.githubusercontent.com/michielvhemel/VinylvanHemel';
const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png',
  jpg: 'image/jpeg', wasm: 'application/wasm', txt: 'text/plain; charset=utf-8',
};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const basis = new URL('v/', self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== basis.origin || !url.pathname.startsWith(basis.pathname)) return;
  const m = /^([0-9a-f]{40})\/(.*)$/.exec(url.pathname.slice(basis.pathname.length));
  if (m) e.respondWith(lever(m[1], m[2] || 'index.html'));
});

async function lever(sha, pad) {
  // Alleen versies die het voorbeeldvenster zelf heeft klaargezet. Zo kan een link met
  // een willekeurige commit (bijvoorbeeld uit een fork) hier geen code laten draaien.
  const naam = `voorbeeld-${sha}`;
  if (!await caches.has(naam)) return new Response('Onbekende versie', { status: 404 });
  const cache = await caches.open(naam);
  const adres = `${BRON}/${sha}/${pad}`;
  const bewaard = await cache.match(adres);
  if (bewaard) return bewaard;
  let res;
  try { res = await fetch(adres); } catch { return new Response('Geen verbinding met GitHub', { status: 503 }); }
  if (!res.ok) return new Response('Niet gevonden', { status: res.status });
  const type = TYPES[pad.split('.').pop().toLowerCase()] || 'application/octet-stream';
  const antwoord = new Response(await res.blob(), { headers: { 'Content-Type': type } });
  await cache.put(adres, antwoord.clone());
  return antwoord;
}
