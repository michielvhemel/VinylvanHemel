// Tekstherkenning op het toestel (Tesseract.js, lokaal meegeleverd) en het lezen van tracklists.
let workerP = null;
let progressFn = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    if ([...document.scripts].some((s) => s.src.endsWith(src))) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('laden mislukt: ' + src));
    document.head.append(s);
  });
}

async function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      await loadScript('vendor/tesseract/tesseract.min.js');
      const base = new URL('vendor/tesseract/', location.href).href;
      return window.Tesseract.createWorker(['eng', 'nld'], 1, {
        workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang',
        workerBlobURL: false, logger: (m) => progressFn && progressFn(m),
      });
    })().catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

export const warmUp = () => { getWorker().catch(() => {}); };

/** Geeft { text, lines:[{text, conf, bbox}] } */
export async function recognize(image, onProgress) {
  progressFn = onProgress;
  const w = await getWorker();
  const { data } = await w.recognize(image, {}, { text: true, blocks: true });
  progressFn = null;
  const lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    lines.push({ text: l.text.trim(), conf: l.confidence, bbox: l.bbox, words: (l.words || []).map((w) => ({ text: w.text, conf: w.confidence })) });
  }
  return { text: data.text || '', lines: lines.filter((l) => l.text) };
}

// ---------- Hoes -> zoekterm ----------
/** Maak een kopie die beter leesbaar is: grijs, contrast opgerekt, eventueel negatief. */
export function prepare(canvas, { invert = false } = {}) {
  const min = Math.min(canvas.width, canvas.height);
  const s = min < 1200 ? 1200 / min : Math.min(1, 2200 / Math.max(canvas.width, canvas.height));
  const c = document.createElement('canvas');
  c.width = Math.round(canvas.width * s); c.height = Math.round(canvas.height * s);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(canvas, 0, 0, c.width, c.height);
  const img = x.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let k = 0; k < d.length; k += 4) { const g = (d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114) | 0; d[k] = g; hist[g]++; }
  const total = d.length / 4; let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  for (let k = 0; k < d.length; k += 4) {
    let g = ((d[k] - lo) * 255) / span; g = g < 0 ? 0 : g > 255 ? 255 : g;
    if (invert) g = 255 - g;
    d[k] = d[k + 1] = d[k + 2] = g;
  }
  x.putImageData(img, 0, 0);
  return c;
}

const clean = (t) => t.replace(/[^\p{L}\p{N}&' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const realWord = (w) => w.length >= 2 && /^[\p{L}\p{N}&']+$/u.test(w) && (/\p{L}/u.test(w) || w.length >= 2) && !/(.)\1\1/.test(w)
  && (w.length < 4 || /[aeiouyAEIOUY0-9]/.test(w));

/** Betrouwbare regels (alleen woorden met hoge zekerheid), grootste tekst eerst. */
export function goodLines(lines) {
  const out = [];
  for (const l of lines) {
    const words = (l.words?.length ? l.words : [{ text: l.text, conf: l.conf }])
      .filter((w) => w.conf >= 72).map((w) => clean(w.text)).filter(realWord);
    if (!words.length) continue;
    const txt = words.join(' ');
    if (txt.replace(/[^\p{L}]/gu, '').length < 3) continue;
    out.push({ t: txt, size: l.bbox.y1 - l.bbox.y0, conf: l.conf });
  }
  return out.sort((a, b) => b.size * b.conf - a.size * a.conf);
}
export function coverQuery(lines) {
  return goodLines(lines).slice(0, 2).map((l) => l.t).join(' ').split(' ').slice(0, 7).join(' ');
}

// Hoe goed past een zoekresultaat bij de gelezen woorden? (0 = niet)
const lev = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return 9;
  const m = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    let prev = m[0]; m[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return m[b.length];
};
const toks = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !['the', 'de', 'het', 'een', 'and', 'en', 'of', 'van', 'a'].includes(w));
export function matchScore(readText, result) {
  const read = toks(readText);
  // Toevoegingen als "(Remastered 2011)" staan niet op de hoes
  const target = toks(`${result.artist} ${(result.title || '').replace(/\s*[([].*?[)\]]/g, '') || result.title}`);
  if (!read.length || !target.length) return 0;
  let hit = 0;
  for (const t of target) if (read.some((r) => r === t || (t.length >= 4 && lev(r, t) <= 1))) hit++;
  return hit / target.length;
}

// ---------- Tracklist ----------
const DUR = /(\d{1,2})[:.](\d{2})\s*$/;
const SIDE = /^(?:side|kant|seite|face|lado)\s*([A-H1-8])\b/i;
const POS = /^(?:([A-H])\s?(\d{1,2})|(\d{1,2}))(?:[.):\-\s]+)(.+)$/i;

export function parseTracklist(lines) {
  const tracks = [];
  let side = '';
  for (const raw of lines) {
    let t = raw.replace(/[|_~•·]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const sm = SIDE.exec(t);
    if (sm) {
      side = /\d/.test(sm[1]) ? String.fromCharCode(64 + +sm[1]) : sm[1].toUpperCase();
      t = t.slice(sm[0].length).replace(/^[\s:.\-]+/, '');
      if (!t) continue;
    }
    let duration = '';
    const dm = DUR.exec(t);
    if (dm) { duration = `${+dm[1]}:${dm[2]}`; t = t.slice(0, dm.index).trim(); }
    const pm = POS.exec(t);
    let position = '', s = side, title = t;
    if (pm) {
      if (pm[1]) { s = pm[1].toUpperCase(); position = s + pm[2]; side = s; }
      else position = pm[3];
      title = pm[4];
    } else if (!duration) continue; // geen positie en geen lengte: waarschijnlijk geen nummer
    title = title.replace(/^[\s.\-–:]+|[\s.\-–:]+$/g, '').replace(/\s+\d{1,2}$/, '');
    if (!/\p{L}{2,}/u.test(title)) continue;
    tracks.push({ side: s, position, title, duration });
  }
  // posities aanvullen
  const counts = {};
  const withSides = tracks.map((t) => {
    if (!t.side) return t;
    counts[t.side] = (counts[t.side] || 0) + 1;
    return { ...t, position: /^[A-H]\d/i.test(t.position) ? t.position.toUpperCase() : t.side + counts[t.side] };
  });
  if (withSides.some((t) => !t.side)) {
    const half = Math.ceil(withSides.length / 2);
    return withSides.map((t, i) => {
      const sd = i < half ? 'A' : 'B';
      return { ...t, side: sd, position: sd + (i < half ? i + 1 : i - half + 1) };
    });
  }
  return withSides;
}
