// Openingsscherm: boeken en platen belanden rommelig in de kast en op tafel, schuiven dan in twee strakke rijen
// naast de naam, en gaan over in het echte albumscherm eronder. De opzet (tekst en canvas) staat in index.html.
// Dit bestand gebruikt niets anders uit de app, zodat het beeld al loopt terwijl de rest nog laadt.
const el = document.querySelector('.opening');

// ---------- Tijdlijn, in seconden ----------
const T = { ask: .1, shelf: 1.25, table: 2.95, legs: 4.2, askOut: 5, tidy: 5.3, tag: 6.3, logo: 7.2, app: 9.7, fade: 11, end: 11.35 };

const clamp = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
const io = (k) => (k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const out = (k) => 1 - (1 - k) ** 3;
const settle = (k) => 1 + 2.15 * (k - 1) ** 3 + 1.15 * (k - 1) ** 2;

let t = 0, running = false, finish;
const prog = (at, dur) => clamp((t - at) / dur);
/** Klaar zodra de opening voorbij is, overgeslagen is of niet getoond wordt. Zwaar werk wacht hierop. */
export const openingDone = new Promise((r) => { finish = r; });
/** Hoe ver de opening is in ms, of null als hij voorbij is. */
export const openingAt = () => (running ? t * 1000 : null);
/** Herlaadt de app voor een nieuwe versie; de opening gaat verder op `at` ms, of blijft weg bij 'skip'. */
export function reloadAt(at) {
  sessionStorage.setItem('vvh-opening', at === 'skip' ? at : String(Math.round(at)));
  location.reload();
}

function stop(fade = 0) {
  if (!running) return;
  running = false;
  el.style.pointerEvents = 'none';
  if (fade) { el.style.transition = `opacity ${fade}ms`; el.style.opacity = 0; }
  setTimeout(() => { el.remove(); cv.width = cv.height = 0; finish(); }, fade);
}

// ---------- Tekeningen ----------
const INK = '#1D1D1F';
const PAL = [['#5B4A87', '#F7C9A0', '#E9B44C'], ['#C8892A', '#2B2118', '#FBEACB'], ['#1F5C56', '#F2B8C6', '#E9B44C'], ['#2D3958', '#E9B44C', '#F7C9A0'],
  ['#0E2A42', '#7FB6BE', '#FBEACB'], ['#F2B8C6', '#5B4A87', '#FBEACB'], ['#E9B44C', '#1F5C56', '#FBEACB'], ['#B9A7E0', '#2D3958', '#F7C9A0']];
const LABELS = ['#C8901A', '#F2B8C6', '#7FB6BE', '#E9B44C', '#B9A7E0'];
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function box(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
const peak = (g, w, h, c, a, b, e, top) => { g.fillStyle = c; g.beginPath(); g.moveTo(w * a, h); g.lineTo(w * b, h * top); g.lineTo(w * e, h); g.fill(); };
const ART = [
  (g, w, h, p) => { peak(g, w, h, p[1], .02, .42, .85, .3); peak(g, w, h, p[2], .4, .73, 1.02, .5); dot(g, w * .78, h * .2, w * .09); },
  (g, w, h, p) => { g.fillStyle = p[1]; dot(g, w * .5, h * .6, w * .3); g.fillStyle = p[2]; g.fillRect(0, h * .67, w, h); },
  (g, w, h, p) => { for (let i = 0; i < 8; i++) { const b = h * (.74 - i * .075); g.fillStyle = p[1 + i % 2]; g.fillRect(w * (.12 + i * .1), h * .52 - b / 2, w * .055, b); } },
  (g, w, h, p) => { const n = Math.round(4 * h / w); for (let y = 0; y < n; y++) for (let x = 0; x < 4; x++) { g.fillStyle = p[1 + (x + y) % 2]; dot(g, w * (.17 + x * .22), h * (y + .5) / n * .9 + h * .05, w * .075); } },
  (g, w, h, p) => { g.lineWidth = w * .12; [.7, .42].forEach((r, i) => { g.strokeStyle = p[1 + i]; g.beginPath(); g.arc(w, h, w * r, 0, 7); g.stroke(); }); g.fillStyle = p[1]; dot(g, w, h, w * .17); },
];
function sprite(w, h, draw) {
  const s = document.createElement('canvas');
  s.width = Math.ceil(w * 3); s.height = Math.ceil(h * 3);
  const g = s.getContext('2d');
  g.scale(3, 3); draw(g);
  return s;
}
const sleeve = (i) => sprite(111, 111, (g) => { const p = PAL[i % 8]; g.fillStyle = p[0]; g.fillRect(0, 0, 111, 111); ART[(i * 3 + (i >> 3) * 3) % 5](g, 111, 111, p); });
const bookPal = (i) => PAL[(i * 3 + 1) % 8];
const bookCover = (i) => sprite(52, 76, (g) => {
  const p = bookPal(i);
  g.fillStyle = p[0]; g.fillRect(0, 0, 52, 76);
  g.save(); g.translate(5, 0); ART[(i * 2 + (i >> 2)) % 5](g, 47, 76, p); g.restore();
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, 5, 76);
});
const bookSpine = (i) => sprite(16, 76, (g) => {
  const p = bookPal(i);
  g.fillStyle = p[0]; g.fillRect(0, 0, 16, 76);
  g.fillStyle = p[2]; g.fillRect(0, 9, 16, 3); g.fillRect(0, 64, 16, 3);
  g.fillStyle = p[1]; box(g, 5.5, 20, 5, 30, 2.5); g.fill();
});
const record = (i) => sprite(72, 72, (g) => {
  g.scale(.36, .36);
  g.fillStyle = INK; dot(g, 100, 100, 99);
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2;
  for (const r of [84, 70, 56]) { g.beginPath(); g.arc(100, 100, r, 0, 7); g.stroke(); }
  g.strokeStyle = '#8E8E93'; g.lineWidth = 4; g.lineCap = 'round';
  g.stroke(new Path2D('M33.3 61.5A77 77 0 0 1 61.5 33.3M148.3 59.5A63 63 0 0 1 162 89.1'));
  g.fillStyle = LABELS[i % 5]; dot(g, 100, 100, 32);
  g.fillStyle = INK; dot(g, 100, 100, 5);
});

// ---------- De rommel ----------
// [soort, x, vloer, hoek] op een scherm van 390 x 844. b = boek van voren, r = rug, s = hoes, p = hoes met de plaat
// er half uit, d = losse plaat. De volgorde is ook de volgorde waarin ze binnenkomen.
const SIZE = { b: [52, 76], r: [16, 76], s: [72, 72], p: [72, 72], d: [66, 66] };
const SHELF = [['r', 44, 186, 0], ['p', 196, 186, -9], ['r', 60, 186, 0], ['s', 68, 304, 7], ['r', 80, 186, 13], ['r', 318, 186, 90], ['b', 122, 304, -13], ['r', 102, 186, 19],
  ['d', 255, 186, 0], ['r', 314, 170, 86], ['r', 160, 304, -8], ['s', 206, 304, 11], ['d', 290, 304, 0], ['r', 332, 304, 0], ['r', 350, 304, 7], ['d', 310, 152, 0]];
const TABLE = [['r', 84, 694, 90], ['s', 172, 694, -14], ['r', 78, 678, 89], ['d', 222, 694, 0], ['r', 87, 662, 90], ['b', 268, 694, 10], ['r', 81, 646, 91], ['r', 326, 694, 90],
  ['r', 52, 630, 0], ['s', 101, 630, -11], ['r', 322, 678, 85]];
const LEGS = [['p', 93, 838, -14], ['b', 309, 838, 10], ['b', 130, 838, -20], ['s', 273, 838, 17], ['r', 164, 838, -25], ['d', 229, 838, 0]];
const isBook = (k) => k === 'b' || k === 'r';
const reach = (w, h, a) => Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)); // hoogte van een gedraaid vlak
const messy = [];
for (const [list, top, at, dur] of [[SHELF, true, (i) => T.shelf + .1 + i * .11, .75], [TABLE, false, (i) => T.table + .1 + i * .11, .8], [LEGS, false, () => T.legs, .6]]) {
  list.forEach(([k, x, floor, deg], i) => messy.push({ k, book: isBook(k), w: SIZE[k][0], h: SIZE[k][1], x, floor, a: deg * Math.PI / 180, top, side: x < 195 ? -1 : 1, at: at(i), dur }));
}
const tall = (o, a) => (o.k === 'd' ? o.h : reach(o.w, o.h, a));

// ---------- Maten en plekken ----------
const SPEED = 22, GAP = 5;
const $ = (c) => el.querySelector(c);
const cv = el && $('canvas'), c = cv?.getContext('2d');
let W, H, S, low, edge, col, topX, topY, botX, tagW, logoW, dprMax = 3, items = [];

function size() {
  W = innerWidth; H = innerHeight;
  const pad = getComputedStyle(el), st = parseFloat(pad.paddingTop), dpr = Math.min(dprMax, devicePixelRatio || 1);
  edge = parseFloat(pad.paddingLeft);
  low = W > H && H <= 600; // gekantelde telefoon: kast en tafel naast elkaar, met de vraag erboven
  S = low ? Math.min(.9, (H - 100) / 300, W / 760) : Math.min(W / 390, H / 844, 1.5);
  topX = low ? W * .27 : W / 2; botX = low ? W * .73 : W / 2;
  topY = low ? 100 : Math.max(66 * S, st + 12);
  const k = Math.max(.92, Math.min(1.4, Math.min(W, H) / 390));
  col = { w: 48 * k, book: 70 * k };
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);

  const ask = $('.ask'), tag = $('.tagline'), logo = $('.logo');
  ask.style.fontSize = `${low ? 28 : 35 * Math.max(.9, Math.min(1.35, S))}px`;
  ask.style.top = low ? '52px' : '50%';
  const room = W - 2 * (edge + col.w) - 20;
  tag.style.fontSize = `${15 * k}px`;
  if (tag.offsetWidth > room) tag.style.fontSize = `${15 * k * room / tag.offsetWidth}px`;
  tagW = tag.offsetWidth; logoW = logo.offsetWidth;
  tag.style.top = `${H / 2 - 46 * k}px`;
  plan();
}
const step = (o) => (o.book ? col.book : col.w) + GAP;
/** Onderkant van een hoes in zijn rij op het moment dat de app in beeld komt. */
const rowEnd = (o) => { const L = o.n * step(o); return (((o.r + 1) * step(o) - SPEED * (T.app - T.tidy)) % L + L) % L; };

// Iedereen een vaste plek in zijn rij: links de boeken, rechts de platen
function plan() {
  items = [...messy];
  for (const book of [true, false]) {
    const own = messy.filter((o) => o.book === book).sort((a, b) => a.floor - tall(a, a.a) / 2 - b.floor + tall(b, b.a) / 2);
    const n = Math.max(Math.ceil(H / step({ book })) + 3, own.length + 3, book ? 17 : 24);
    const free = Array.from({ length: n - 3 }, (_, i) => i + 1);
    const loose = own.filter((o) => o.k === 'd'), rest = own.filter((o) => o.k !== 'd');
    loose.forEach((o, i) => { o.r = 2 + i * 4; free.splice(free.indexOf(o.r), 1); }); // steeds drie hoezen tussen twee losse platen
    rest.forEach((o, i) => { o.r = free[Math.floor(i * free.length / rest.length)]; });
    const taken = new Set(own.map((o) => o.r));
    let id = 0;
    for (const o of own) { o.n = n; o.id = id++; }
    for (let r = 0; r < n; r++) if (!taken.has(r)) items.push({ k: book ? 'b' : 's', book, r, n, id: id++ });
  }
  for (const o of items) o.img = picture(o);
  // Deze hoezen schuiven straks naar het albumrooster; de rest gaat opzij
  items.forEach((o) => { o.g = null; });
  items.filter((o) => !o.book && o.k !== 'd' && rowEnd(o) > 330 && rowEnd(o) < o.n * step(o) - 60)
    .sort((a, b) => rowEnd(a) - rowEnd(b)).slice(0, FLY).forEach((o, i) => { o.g = i; });
  dress();
}
const pictures = new Map();
function picture(o) {
  const key = `${o.book ? 'b' : o.k === 'd' ? 'd' : 's'}${o.k === 'd' ? o.id % 5 : o.id}`;
  if (!pictures.has(key)) pictures.set(key, o.book ? bookCover(o.id) : o.k === 'd' ? record(o.id) : sleeve(o.id));
  if (o.k === 'r') o.spine ??= bookSpine(o.id);
  return pictures.get(key);
}

// ---------- Echte hoezen ----------
export const FLY = 12;
let grid = [], others = [];
/** Hoezen uit de eigen collectie. `first`: de eerste platen van Albums, in volgorde; `rest`: willekeurige andere. Elk een belofte van een adres. */
export function openingCovers(first, rest) {
  if (!running) return;
  const load = (list, into) => list.forEach(async (url, i) => {
    try {
      const img = new Image();
      img.src = await url;
      await img.decode();
      const m = Math.min(img.naturalWidth, img.naturalHeight);
      into[i] = sprite(111, 111, (g) => g.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, 111, 111));
      if (running) dress();
    } catch {} // dan blijft de getekende hoes staan
  });
  load(first, grid); load(rest, others);
}
function dress() {
  let i = 0;
  for (const o of items) {
    if (o.book || o.k === 'd') continue;
    const real = o.g != null ? grid[o.g] : others[i++];
    if (real && o.real !== real) { o.real = real; o.realAt = t; }
  }
}

// ---------- Achtergrond ----------
// Eén doorlopende beweging langs de tabbladkleuren, en aan het eind een lange overvloeiing naar de kleur van Albums.
// Elke pixel wordt licht gespikkeld afgerond, zodat er in deze lichte tinten geen banen te zien zijn.
const TINTS = [[246, 242, 251], [252, 241, 243], [254, 244, 236], [253, 247, 233]];
const STOPS = [[0, 0], [.125, 0], [.375, 1], [.625, 2], [.875, 3], [1, 3]];
function tint(u, k) {
  let i = 0;
  while (i < 4 && u > STOPS[i + 1][0]) i++;
  const [a, x] = STOPS[i], [b, y] = STOPS[i + 1];
  return lerp(TINTS[x][k], TINTS[y][k], clamp((u - a) / (b - a)));
}
const DRIFT = [[0, 0, 0], [3.3, 1, .31], [6.4, 2, .35], [9.05, 3, 0]]; // tijd, tabblad, snelheid
function drift() {
  if (t >= 9.05) return 3;
  let i = 0;
  while (t > DRIFT[i + 1][0]) i++;
  const [a, p, m] = DRIFT[i], [b, q, n] = DRIFT[i + 1], d = b - a, x = (t - a) / d, y = x * x, z = y * x;
  return (2 * z - 3 * y + 1) * p + (z - 2 * y + x) * d * m + (3 * y - 2 * z) * q + (z - y) * d * n;
}
const strip = document.createElement('canvas'), sg = strip.getContext('2d');
let px, noise;
function background() {
  const w = cv.width, h = 64;
  if (strip.width !== w || !px) {
    strip.width = w; strip.height = h;
    px = sg.createImageData(w, h); px.data.fill(255);
    noise = Float32Array.from({ length: w * h }, () => Math.random() - .5);
  }
  const p = drift(), e = prog(8.85, 2.15), f = e * e * e * (e * (e * 6 - 15) + 10), d = px.data;
  for (let x = 0; x < w; x++) {
    const u = x / w, [r, g, b] = [0, 1, 2].map((k) => lerp(tint((u + p) / 4, k), tint(u / 4, k), f));
    for (let i = x; i < w * h; i += w) { const n = noise[i]; d[i * 4] = r + n; d[i * 4 + 1] = g + n; d[i * 4 + 2] = b + n; }
  }
  sg.putImageData(px, 0, 0);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = c.createPattern(strip, 'repeat');
  c.fillRect(0, 0, w, cv.height);
}

// ---------- Tekenen ----------
const shelfX = (x) => topX + (x - 195) * S, shelfY = (y) => topY + (y - 66) * S;
const floorX = (x) => botX + (x - 195) * S, floorY = (y) => H - (844 - y) * S;
function furniture() {
  const a = 1 - io(prog(T.tidy, .6));
  if (!a) return;
  c.globalAlpha = a;
  for (const [x, y, X, Y] of [[20, 66, 141, 186], [147, 66, 370, 186], [20, 192, 249, 304.5], [255, 192, 370, 304.5]]) {
    const g = c.createLinearGradient(0, shelfY(y), 0, shelfY(Y));
    g.addColorStop(0, 'rgba(60,45,80,.085)'); g.addColorStop(.3, 'rgba(60,45,80,.05)'); g.addColorStop(1, 'rgba(60,45,80,.05)');
    c.fillStyle = g; box(c, shelfX(x), shelfY(y), (X - x) * S, (Y - y) * S, 12 * S); c.fill();
  }
  c.lineCap = 'round';
  for (const [x, y, X, Y, w, color] of [[24, 697, 366, 697, 6, '#D6D0DA'], [46, 703, 46, 839, 4, '#E6E1E9'], [344, 703, 344, 839, 4, '#E6E1E9']]) {
    c.strokeStyle = color; c.lineWidth = w * S;
    c.beginPath(); c.moveTo(floorX(x), floorY(y)); c.lineTo(floorX(X), floorY(Y)); c.stroke();
  }
  c.globalAlpha = 1;
}
/** Waar iets nu is: midden, maat, hoek, hoeken, dekking, hoe ver de plaat uit de hoes steekt en hoe ver een boek met zijn voorkant naar je toe staat. */
function pose(o) {
  const L = o.n * step(o), w = col.w, h = o.book ? col.book : col.w, rad = o.book ? 6 : 8;
  const x = o.book ? edge + w / 2 : W - edge - w / 2;
  const y = (((o.r + 1) * step(o) - SPEED * Math.max(0, t - T.tidy)) % L + L) % L - step(o);
  let p;
  if (o.at != null) {
    if (t <= o.at) return null;
    const e = prog(o.at, o.dur);
    let sx, sy, a, alpha = 1, zoom = 1;
    if (o.top) { // invliegen
      const f = settle(e), y0 = shelfY(o.floor - tall(o, o.a) / 2);
      sx = shelfX(o.x) + o.side * 90 * (1 - f); sy = lerp(-130, y0, out(e)); a = o.a - (1 - f) * o.side * .9;
    } else { // neerzetten: recht boven de plek, laten zakken en dan pas laten leunen
      const down = io(clamp(e / .65)), lean = io(clamp((e - .45) / .55));
      a = lerp(Math.abs(o.a) > 1 ? Math.PI / 2 : 0, o.a, lean);
      alpha = clamp(e / .3); zoom = lerp(1.06, 1, down);
      sx = floorX(o.x); sy = floorY(o.floor - tall(o, a) / 2 - (1 - down) * 34);
    }
    const k = io(prog(T.tidy + o.r / o.n * .35, .95));
    p = { x: lerp(sx, x, k), y: lerp(sy, y, k) - Math.sin(k * Math.PI) * 14, w: lerp(o.w * S * zoom, w, k), h: lerp(o.h * S * zoom, h, k),
      a: lerp(a, 0, k), alpha, rad: lerp((o.book ? 3 : 5) * S, rad, k), peek: o.k === 'p' ? 1 - k : 0, open: o.k === 'r' ? k : 1 };
  } else {
    const k = prog(T.tidy + .45 + o.r / o.n * .75, .8);
    if (!k) return null;
    p = { x: lerp(o.book ? -60 : W + 60, x, out(k)), y, w, h, a: 0, alpha: 1, rad, peek: 0, open: 1 };
  }
  if (t > T.app) {
    const to = o.g != null && o.real && target?.covers[o.g];
    if (to) {
      const k = io(prog(T.app + .3 + (2 - o.g % 3) * .05, .9));
      p.x = lerp(p.x, to.x, k); p.y = lerp(p.y, to.y, k); p.w = lerp(p.w, to.w, k); p.h = lerp(p.h, to.w, k);
    } else p.x += (o.book ? -1 : 1) * (edge + w + 30) * io(prog(T.app, .5));
  }
  return p;
}
function drawItems() {
  for (const o of items) {
    const p = pose(o);
    if (!p || p.y < -140 || p.y > H + 140) continue;
    const { w, h } = p, put = (img, alpha) => { if (alpha > 0) { c.globalAlpha = alpha * p.alpha; c.drawImage(img, -w / 2, -h / 2, w, h); } };
    c.save();
    c.translate(p.x, p.y); c.rotate(p.a);
    c.globalAlpha = p.alpha;
    if (p.peek) c.drawImage(picture({ k: 'd', id: o.id }), -w / 2 + w * .36 * p.peek, -h * .47, w * .94, h * .94);
    if (o.k !== 'd') { box(c, -w / 2, -h / 2, w, h, Math.min(p.rad, w / 3)); c.clip(); }
    const front = o.spine ? clamp((p.open - .15) / .4) : 1, real = o.real ? clamp((t - o.realAt) / .35) : 0;
    if (front < 1) put(o.spine, 1);
    if (real < 1) put(o.img, front);
    put(o.real, real);
    c.restore();
  }
}
function drawText() {
  const ask = $('.ask'), tag = $('.tagline'), logo = $('.logo');
  const q = out(prog(T.ask, 1.1)), qo = prog(T.askOut, .6);
  ask.style.opacity = q * (1 - qo);
  ask.style.transform = `translate(-50%,calc(-50% + ${(1 - q) * 12 - qo * 12}px))`;
  const g = out(prog(T.tag, .7)), up = io(prog(T.logo - .4, .65));
  tag.style.opacity = g * (1 - prog(T.app - .3, .35));
  tag.style.transform = `translate(-50%,${(1 - g) * 12 + (1 - up) * 34}px)`;
  // De naam gaat eerst omhoog en groeit dan door tot de kop van de app
  const l = out(prog(T.logo + .15, .8)), z = (tagW + 1) / logoW, to = target?.title;
  const rise = to ? out(prog(T.app + .05, .8)) : 0, grow = to ? io(prog(T.app + .25, .95)) : 0;
  const x = lerp((W - tagW) / 2 - 2, to?.x ?? 0, grow), y = lerp(H / 2 - 22 * z / .37 + (1 - l) * 14, to?.y ?? 0, rise);
  logo.style.opacity = l;
  logo.style.transform = `translate(${x}px,${y}px) scale(${lerp(z, 1, grow)})`;
}

// ---------- Het echte scherm eronder ----------
let target = null;
const shown = (e) => (e?.offsetWidth ? e.getBoundingClientRect() : null);
function measure() {
  const title = shown(document.querySelector('#app .big-title'));
  const covers = [...document.querySelectorAll('#p0 .grid3 .cover')].slice(0, FLY).map((e) => {
    const r = shown(e);
    return r && { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width };
  });
  target = { title, covers: title ? covers : [] }; // liggend is er geen grote naam en staat er Cover Flow: dan alleen overvloeien
}

// ---------- Afspelen ----------
function draw() {
  background();
  const d = cv.width / W;
  c.setTransform(d, 0, 0, d, 0, 0);
  c.imageSmoothingQuality = 'high';
  furniture(); drawItems(); drawText();
  el.style.opacity = 1 - prog(T.fade, T.end - T.fade);
}
let prev = 0, waited = 0, slow = 0;
function tick(now) {
  if (!running) return;
  const real = prev ? now - prev : 16;
  prev = now;
  let next = t + Math.min(50, real) / 1000; // na een hapering gaat het beeld verder waar het was
  // Is de app nog niet klaar, dan wachten de rijen even
  if (next >= T.app && !target) {
    if (document.querySelector('#p0 .panel-inner > *')) measure();
    else if ((waited += real) < 10000) next = Math.min(next, T.app);
    else return stop(200);
  }
  t = next;
  if (t >= T.end) return stop();
  // Redt het toestel het niet op volle scherpte, dan met minder pixels verder
  if (t > T.shelf && dprMax > 2 && (slow = real > 24 ? slow + 1 : Math.max(0, slow - .25)) > 12) { dprMax = 2; size(); }
  try { draw(); } catch (e) { console.error('opening', e); return stop(200); }
  requestAnimationFrame(tick);
}

if (el?.isConnected) {
  running = true;
  t = (parseFloat(el.dataset.from) || 0) / 1000;
  size();
  document.fonts?.load('300 152px Selawik').then(() => running && size()).catch(() => {});
  addEventListener('resize', () => { if (running) { size(); if (target) measure(); } });
  el.addEventListener('click', () => stop(200));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }); // terug in de app? Dan ben je al binnen
  requestAnimationFrame(tick);
} else finish();
