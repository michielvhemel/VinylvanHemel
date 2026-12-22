// Kleur van de hoes: de meest opvallende kleur wordt achtergrond, de tekst past zich aan.
import { blobURL } from './store.js';

const NIGHT = [29, 29, 31], WHITE = [255, 255, 255];
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c) => `rgb(${c.map(Math.round).join(' ')})`;

// OKLab: afstanden en verzadiging zoals het oog ze ziet
function lab([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Kleurgroepen in de hoes, de opvallendste eerst: veel aanwezig én verzadigd. */
function groups(px) {
  const bins = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const k = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | px[i + 2] >> 4;
    const b = bins.get(k) || [0, 0, 0, 0];
    b[0] += px[i]; b[1] += px[i + 1]; b[2] += px[i + 2]; b[3]++;
    bins.set(k, b);
  }
  const found = [];
  for (const [r, g, b, n] of [...bins.values()].sort((a, b) => b[3] - a[3])) {
    const rgb = [r / n, g / n, b / n], l = lab(rgb);
    const near = found.find((f) => dist(f.lab, l) < 0.09);
    if (near) { near.rgb = mix(near.rgb, rgb, n / (near.n + n)); near.n += n; } else found.push({ rgb, lab: l, n });
  }
  const total = px.length / 4;
  return found.filter((f) => f.n / total > 0.015).map((f) => {
    const l = lab(f.rgb), chroma = Math.hypot(l[1], l[2]);
    return { rgb: f.rgb, lab: l, chroma, score: Math.sqrt(f.n / total) * (0.04 + chroma) };
  }).sort((a, b) => b.score - a.score);
}

export function palette(px) {
  const list = groups(px);
  if (!list.length) return null;
  let bg = list[0].rgb;
  const dark = contrast(bg, WHITE) >= contrast(bg, NIGHT); // donkere achtergrond, witte tekst
  const fg = dark ? WHITE : NIGHT;
  for (let i = 0; i < 40 && contrast(bg, fg) < 5.5; i++) bg = mix(bg, dark ? [0, 0, 0] : WHITE, 0.04);
  let soft = 0.32;
  while (soft > 0 && contrast(mix(fg, bg, soft), bg) < 4.6) soft -= 0.02;
  const bgLab = lab(bg);
  const accent = list.find((c) => c.chroma > 0.06 && dist(c.lab, bgLab) > 0.2 && contrast(c.rgb, bg) >= 4.5);
  return { dark, bg: css(bg), fg: css(fg), fg2: css(mix(fg, bg, Math.max(0, soft))), accent: css(accent ? accent.rgb : fg) };
}

const cache = new Map();
async function read(item) {
  const src = item.coverBlobId ? await blobURL(item.coverBlobId, true) : item.coverUrl;
  if (!src) return null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, 48, 48);
  return palette(x.getImageData(0, 0, 48, 48).data);
}
/**
 * Kleurt een sheet naar de eerste hoes of foto die uit te lezen is (sommige sites staan dat niet toe).
 * Lukt het bij geen enkele, dan blijft de standaardachtergrond staan.
 */
export async function tint(el, ...items) {
  const run = el._tint = {};
  let p = null;
  for (const item of items) {
    const key = item?.coverBlobId || item?.coverUrl;
    if (!key) continue;
    p = cache.get(key) || await read(item).catch(() => null);
    if (el._tint !== run) return; // intussen een andere hoes gekozen
    if (p) { cache.set(key, p); break; }
  }
  el.classList.toggle('tint', !!p);
  el.classList.toggle('dark', !!p?.dark);
  if (p) for (const k of ['bg', 'fg', 'fg2', 'accent']) el.style.setProperty(`--c-${k}`, p[k]);
}
