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

/** Geeft { text, lines:[{text, conf, bbox}] } */
export async function recognize(image, onProgress) {
  progressFn = onProgress;
  const w = await getWorker();
  const { data } = await w.recognize(image, {}, { text: true, blocks: true });
  progressFn = null;
  const lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    lines.push({ text: l.text.trim(), conf: l.confidence, bbox: l.bbox });
  }
  return { text: data.text || '', lines: lines.filter((l) => l.text) };
}

// ---------- Hoes -> zoekterm ----------
export function coverQuery(lines) {
  const clean = (t) => t.replace(/[^\p{L}\p{N}&' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const cand = lines.map((l) => ({ t: clean(l.text), score: (l.bbox.y1 - l.bbox.y0) * Math.max(l.conf, 1), conf: l.conf }))
    .filter((l) => l.t.length >= 3 && /\p{L}{2,}/u.test(l.t) && l.conf > 45);
  cand.sort((a, b) => b.score - a.score);
  const words = cand.slice(0, 3).map((c) => c.t).join(' ').split(' ');
  return words.filter((w) => w.length > 1 || /\d/.test(w)).slice(0, 7).join(' ');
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
