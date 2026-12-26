// Camera: barcode, hoesfoto en nummers scannen
import { h, icon, loader, toast, pickFile, plural } from './util.js';
import { albumById, saveAlbum } from './store.js';
import { openFull, openSheet, actionSheet } from './sheet.js';
import { assignSides } from './api.js';
import { searchOnline, searchBarcode } from './find.js';
import { resultRow, offline, openAdd, openManual, wishTag } from './add.js';
import { bookRow, openBookAdd, openBookManual } from './bookadd.js';
import { searchBooks, isISBN } from './bookfind.js';
import { openSearch } from './search.js';
import { searchBoth, askKind } from './searchonline.js';
import { recognize, warmUp, parseTracklist, prepare, goodLines, matchScore } from './ocr.js';

// ---------- Barcode-detector (native of ZXing-WASM, lokaal) ----------
let detectorP = null;
function getDetector() {
  if (!detectorP) {
    detectorP = (async () => {
      const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
      if ('BarcodeDetector' in window) {
        try {
          const sup = await window.BarcodeDetector.getSupportedFormats();
          if (formats.some((f) => sup.includes(f))) return new window.BarcodeDetector({ formats });
        } catch {}
      }
      await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/zxing/barcode-detector.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
      const api = window.BarcodeDetectionAPI;
      const wasm = new URL('vendor/zxing/zxing_reader.wasm', location.href).href;
      api.prepareZXingModule({ overrides: { locateFile: (p, prefix) => (p.endsWith('.wasm') ? wasm : prefix + p) } });
      return new api.BarcodeDetector({ formats });
    })().catch((e) => { detectorP = null; throw e; });
  }
  return detectorP;
}

// Rustig na het openen alvast ophalen (1 MB), zodat de eerste scan meteen begint. sw.js bewaart de bestanden.
export async function preloadScanner() {
  if ('BarcodeDetector' in window || !navigator.serviceWorker?.controller || navigator.connection?.saveData) return;
  for (const f of ['vendor/zxing/barcode-detector.js', 'vendor/zxing/zxing_reader.wasm']) {
    try { if (!await caches.match(f)) await (await fetch(f)).arrayBuffer(); } catch { return; } // geen verbinding: dan pas bij gebruik
  }
}

async function startStream(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
  });
  video.srcObject = stream;
  await video.play().catch(() => {});
  return stream;
}
function grab(video) {
  const c = document.createElement('canvas');
  c.width = video.videoWidth; c.height = video.videoHeight;
  c.getContext('2d').drawImage(video, 0, 0);
  return c;
}
async function fileToCanvas(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
const ocrProgress = (label) => (m) => {
  if (m.status === 'recognizing text') label.textContent = `Tekst lezen… ${Math.round(m.progress * 100)}%`;
  else if (/load|initializ/i.test(m.status)) label.textContent = 'Tekstherkenning klaarzetten…';
};

// Wat de camera zoekt: een plaat, een boek, of allebei tegelijk (vanaf Instellingen). `search` en `code` geven resultaten voor `row`.
const KINDS = {
  plaat: {
    add: openAdd, manual: openManual, row: resultRow, tag: () => wishTag(), search: searchOnline, code: searchBarcode, cover: 'Hoes', name: 'hoes',
    noText: 'Op deze hoes staat geen tekst die ik kan lezen. Een hoes zonder tekst herkennen lukt niet: daar bestaat geen gratis dienst voor. De barcode op de achterkant werkt bijna altijd.',
    noMatch: 'Geen plaat gevonden die echt bij deze tekst past. Pas de tekst aan, of scan de barcode op de achterkant.',
    noCode: (c) => `Barcode ${c} staat nergens geregistreerd. Oudere persingen ontbreken vaker; zoek hem dan op naam.`,
  },
  boek: {
    add: openBookAdd, manual: openBookManual, row: bookRow, tag: () => wishTag(), search: searchBooks, code: async (c) => (isISBN(c) ? (await searchBooks(c)).results : []), cover: 'Omslag', name: 'omslag',
    noText: 'Op deze omslag kan ik geen tekst lezen. Probeer het met meer licht, of scan de barcode achterop.',
    noMatch: 'Geen boek gevonden dat echt bij deze tekst past. Pas de tekst aan, of scan de barcode achterop.',
    noCode: (c) => (isISBN(c) ? `Het boek met ISBN ${c} is niet bekend. Zoek het dan op titel.` : `${c} is geen boekcode. Zoek achterop de barcode die met 978 of 979 begint.`),
  },
};

const bookCode = (c) => /^97[89]\d{10}$/.test(c); // de barcode zegt zelf of het een boek is
KINDS.alles = {
  add: (q = '') => openSearch({ online: true, q }), manual: (o) => (o?.isbn ? openBookManual(o) : askKind(o?.title)),
  row: (r) => (r.isBook ? bookRow(r, { tag: 'Boek' }) : resultRow(r, { tag: 'Plaat' })), tag: () => null, search: searchBoth, deep: 24,
  code: async (c, onWait) => (bookCode(c) ? (await KINDS.boek.code(c)).map((r) => ({ ...r, isBook: true })) : searchBarcode(c, onWait)),
  cover: 'Voorkant', name: 'plaat of het boek', aim: 'Zet de voorkant in het kader',
  noText: 'Op deze voorkant kan ik geen tekst lezen. Probeer het met meer licht, of scan de barcode achterop.',
  noMatch: 'Geen boek of plaat gevonden die echt bij deze tekst past. Pas de tekst aan, of scan de barcode achterop.',
  noCode: (c) => (bookCode(c) ? KINDS.boek : KINDS.plaat).noCode(c),
};

/** Camera met modus 'hoes' | 'barcode', voor een 'plaat', een 'boek' of 'alles' */
export function openCamera(mode = 'barcode', kind = 'plaat') {
  const K = KINDS[kind];
  let stream = null, timer = null, busy = false, cam;
  const stop = () => { clearTimeout(timer); timer = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  openFull((f) => {
    cam = h('div', { class: `cam ${kind}` });
    const video = h('video', { playsinline: true, muted: true, autoplay: true });
    video.muted = true;
    const still = h('canvas', { class: 'still', style: 'display:none' });
    const frame = h('div', { class: 'frame' });
    const hint = h('div', { class: 'hint' });
    const shutter = h('button', { class: 'shutter', 'aria-label': `Maak foto van de ${K.name}` }, h('span'));
    const alt = h('button', { class: 'alt', onclick: () => { f.close(); K.add(); } }, 'Zoek handmatig');
    const modes = h('div', { class: 'modes glass', role: 'group', 'aria-label': 'Modus' });
    const setMode = (m) => {
      mode = m;
      [...modes.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
      frame.className = 'frame' + (m === 'barcode' ? ' bar' : '');
      shutter.style.display = m === 'hoes' ? '' : 'none';
      hint.textContent = m === 'barcode' ? 'Richt op de barcode op de achterkant' : K.aim || `Zet de voorkant van de ${K.name} in het kader`;
      clearTimeout(timer);
      if (m === 'hoes') warmUp(); // tekstherkenning ophalen terwijl je richt
      if (m === 'barcode' && stream) scanLoop();
    };
    [['hoes', K.cover], ['barcode', 'Barcode']].forEach(([m, l]) => modes.append(h('button', { 'data-m': m, onclick: () => setMode(m) }, l)));
    const close = h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => f.close() }, icon('close'));
    cam.append(video, still, frame, h('div', { class: 'top' }, close, modes, h('span', { style: 'width:40px' })), K.tag() || '', hint, shutter, alt);
    f.el.append(cam);

    const resume = () => { busy = false; still.style.display = 'none'; video.style.display = ''; if (mode === 'barcode') scanLoop(); };

    const scanLoop = async () => {
      clearTimeout(timer);
      let det;
      try { det = await getDetector(); } catch (e) { hint.textContent = 'Barcodescanner kon niet laden.'; return; }
      const tick = async () => {
        if (!stream || mode !== 'barcode' || busy) return;
        try {
          if (video.readyState >= 2) {
            const codes = await det.detect(video);
            const code = codes.find((c) => /^\d{8,14}$/.test(c.rawValue));
            if (code) { busy = true; navigator.vibrate?.(30); return barcodeFound(code.rawValue); }
          }
        } catch (e) { console.warn(e); }
        timer = setTimeout(tick, 220);
      };
      tick();
    };

    const barcodeFound = async (code) => {
      hint.textContent = `Barcode ${code} gevonden`;
      const sheet = suggestions({ K, title: 'Barcode ' + code, onClose: resume, onManual: () => { f.close(); K.add(); }, onOwn: () => { f.close(); K.manual(isISBN(code) ? { isbn: code } : {}); } });
      const look = async () => {
        const wait = sheet.busy('Zoeken…');
        try { sheet.show((await K.code(code, () => { wait.textContent = 'Het is druk, ik probeer het nog een keer…'; })).slice(0, 3), code); }
        catch (e) { console.warn(e); sheet.crowded(look); }
      };
      look();
    };

    shutter.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      let canvas;
      let crop;
      if (stream && video.videoWidth) { canvas = grab(video); crop = cropToFrame(canvas, video, frame); }
      else { const file = await pickFile('image/*', 'environment'); if (!file) { busy = false; return; } canvas = await fileToCanvas(file); crop = canvas; }
      showStill(still, video, canvas);
      coverFound(crop);
    });

    const coverFound = async (canvas) => {
      const label = h('span', null, `${K.cover} lezen…`);
      const sheet = suggestions({
        K, title: 'Bedoel je een van deze?', onClose: resume, label,
        onManual: (q) => { f.close(); K.add(q); },
        onOwn: () => { f.close(); K.manual(); },
        onBarcode: () => setMode('barcode'),
      });
      try {
        // 1) gewone tekst, 2) lichte tekst op donkere hoes
        let lines = goodLines((await recognize(prepare(canvas), ocrProgress(label))).lines);
        if (lines.length < 1 || lines[0].t.length < 4) {
          label.textContent = 'Nog een keer lezen…';
          const inv = goodLines((await recognize(prepare(canvas, { invert: true }), ocrProgress(label))).lines);
          if (inv.length > lines.length) lines = inv;
        }
        if (!lines.length) { sheet.noText(); return; }
        const read = lines.slice(0, 4).map((l) => l.t).join(' ');
        // Probeer een paar zoektermen en houd alleen resultaten die echt bij de gelezen woorden passen
        const queries = [...new Set([lines.slice(0, 2).map((l) => l.t).join(' '), lines[0].t, lines[1]?.t].filter(Boolean))]
          .map((q) => q.split(' ').slice(0, 7).join(' '));
        const seen = new Map();
        const keep = (list) => {
          for (const r of list.slice(0, K.deep || 12)) {
            const sc = matchScore(read, r);
            if (sc >= 0.5 && (!seen.has(r.key) || seen.get(r.key).sc < sc)) seen.set(r.key, { r, sc });
          }
        };
        let more = null, failed = 0;
        for (const q of queries) {
          label.textContent = `Zoeken naar “${q}”…`;
          try { const res = await K.search(q); keep(res.results); more ||= res.more; if (res.failed) failed++; } catch (e) { console.warn(e); failed++; }
          if ([...seen.values()].some((x) => x.sc >= 0.99)) break;
        }
        if (more && !seen.size) { label.textContent = 'Verder zoeken…'; try { keep((await more()).results); } catch (e) { console.warn(e); failed++; } }
        const best = [...seen.values()].sort((a, b) => b.sc - a.sc).map((x) => x.r);
        if (failed && !best.length) sheet.unanswered(read); // niet gevonden is iets anders dan niet kunnen zoeken
        else sheet.show(best.slice(0, 3), read);
      } catch (e) { console.error(e); sheet.error(); }
    };

    setMode(mode);
    (async () => {
      try {
        stream = await startStream(video);
        if (mode === 'barcode') scanLoop();
      } catch (e) {
        console.warn(e);
        hint.textContent = 'Geen toegang tot de camera. Tik op de knop om een foto te maken.';
        if (mode === 'barcode') hint.textContent = 'Geen toegang tot de camera. Sta camera toe in Instellingen › Safari, of kies “' + K.cover + '”.';
      }
    })();
  }, { mode: 'fade', onClose: stop });
}

function showStill(still, video, canvas) {
  still.width = canvas.width; still.height = canvas.height;
  still.getContext('2d').drawImage(canvas, 0, 0);
  still.style.display = ''; video.style.display = 'none';
}

/** Sheet "Bedoel je een van deze?" met max 3 suggesties */
function suggestions({ K, title, onClose, onManual, onOwn, onBarcode, label }) {
  let query = '';
  let switching = false;
  const box = h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, loader());
  if (label) box.firstChild.replaceChildren(box.firstChild.firstChild, label);
  const s = openSheet((sh) => {
    sh.body.append(h('div', { class: 'bar' }, h('h2', { class: 'one' }, title), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => sh.close() }, icon('close'))), K.tag() || '', box);
  }, { cls: 'white', onClose: () => { if (!switching) onClose(); } });
  s.el.style.top = '40%';
  const manual = () => h('button', { class: 'link', style: 'min-height:44px', onclick: () => { s.close(); onManual(query); } }, 'Niet gevonden? Zoek handmatig');
  const ownBtn = () => h('button', { class: 'btn soft', onclick: () => { s.close(); onOwn(); } }, 'Zelf toevoegen');
  const barcodeBtn = () => (onBarcode ? h('button', { class: 'btn dark', onclick: () => { switching = true; s.close(); onBarcode(); } }, icon('barcode'), 'Scan de barcode') : null);
  const readField = (q) => {
    const inp = h('input', { value: q, 'aria-label': 'Gelezen tekst, pas aan en zoek opnieuw', autocomplete: 'off', autocorrect: 'off' });
    const go = async () => {
      const v = inp.value.trim(); if (!v) return;
      box.replaceChildren(loader(`Zoeken naar “${v}”…`));
      try {
        const { results, sure, more } = await K.search(v);
        const extra = more && !sure ? (await more().catch(() => ({ results: [] }))).results : [];
        render([...extra.slice(0, 2), ...results].slice(0, 5), v, true);
      } catch (e) { console.warn(e); api.unanswered(v); }
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { inp.blur(); go(); } });
    return h('div', { style: 'display:flex;flex-direction:column;gap:6px' },
      h('span', { class: 'muted', style: 'font-size:13px' }, `Gelezen op de ${K.name} (tik om aan te passen)`),
      h('div', { style: 'display:flex;gap:8px' }, h('label', { class: 'searchfield', style: 'flex:1' }, inp), h('button', { class: 'btn soft sm', style: 'height:44px', onclick: go }, 'Zoek')));
  };
  const render = (results, q, edited) => {
    query = q || '';
    if (!results.length) {
      box.replaceChildren(readField(query),
        h('p', { class: 'hint', style: 'margin:0' }, edited ? 'Niets gevonden. Pas de tekst aan, of scan de barcode.' : K.noMatch),
        barcodeBtn(), ownBtn(), manual());
      return;
    }
    box.replaceChildren(readField(query),
      h('div', { class: 'card', style: 'background:#F7F7F9' }, ...results.map((r) => K.row(r))), manual());
  };
  const api = {
    busy(text) { const t = h('span', null, text); const l = loader(); l.append(t); box.replaceChildren(l); return t; },
    crowded(retry) {
      box.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, 'De zoekdiensten zijn even druk of onbereikbaar. Je barcode is wel goed gelezen.'),
        h('button', { class: 'btn dark', onclick: retry }, 'Opnieuw proberen'), ownBtn(), manual());
    },
    unanswered(q) {
      query = q;
      box.replaceChildren(readField(q), h('p', { class: 'hint', style: 'margin:0' }, 'De tekst is gelezen, maar de zoekdiensten geven nu geen antwoord. Tik op Zoek om het opnieuw te proberen.'), barcodeBtn(), ownBtn(), manual());
    },
    show: (results, q) => (onBarcode ? render(results, q, false) : renderPlain(results, q)),
    noText() {
      box.replaceChildren(
        h('p', { class: 'hint', style: 'margin:0;font-size:15px;color:#3a3a3c' }, K.noText),
        barcodeBtn(), manual());
    },
    offline() { box.replaceChildren(offline(() => { s.close(); })); },
    error() { box.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, 'Dat lukte niet. Probeer het opnieuw, of kijk bij Instellingen › Test verbinding.'), barcodeBtn(), manual()); },
  };
  // Barcode-resultaten: zonder tekstveld
  const renderPlain = (results, q) => {
    query = '';
    if (!results.length) { box.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, K.noCode(q || '')), h('button', { class: 'btn dark', onclick: () => { s.close(); onManual(''); } }, icon('search'), 'Zoek op naam'), ownBtn()); return; }
    box.replaceChildren(h('div', { class: 'card', style: 'background:#F7F7F9' }, ...results.map((r) => K.row(r))), manual());
  };
  return api;
}

/** Alleen het stuk binnen het kader (iets ruimer), in videopixels. */
function cropToFrame(canvas, video, frame) {
  const vr = video.getBoundingClientRect(), fr = frame.getBoundingClientRect();
  const s = Math.max(vr.width / canvas.width, vr.height / canvas.height);
  const ox = (vr.width - canvas.width * s) / 2, oy = (vr.height - canvas.height * s) / 2;
  const m = 0.08 * fr.width;
  let x = (fr.left - vr.left - m - ox) / s, y = (fr.top - vr.top - m - oy) / s;
  let w = (fr.width + 2 * m) / s, hh = (fr.height + 2 * m) / s;
  x = Math.max(0, x); y = Math.max(0, y); w = Math.min(canvas.width - x, w); hh = Math.min(canvas.height - y, hh);
  if (w < 50 || hh < 50) return canvas;
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(hh);
  c.getContext('2d').drawImage(canvas, x, y, w, hh, 0, 0, c.width, c.height);
  return c;
}

// ---------- Nummers scannen ----------
/**
 * openTrackScan(albumId, onSaved)            -> slaat direct op in de plaat
 * openTrackScan(null, null, onTracks, n)     -> geeft nummers terug aan Bewerken
 */
export function openTrackScan(albumId, onSaved, onTracks, existing = 0) {
  let stream = null, redraw = null;
  const onTurn = () => requestAnimationFrame(() => redraw?.()); // kaders opnieuw plaatsen na kantelen
  addEventListener('resize', onTurn);
  const stop = () => { removeEventListener('resize', onTurn); stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  openFull((f) => {
    const cam = h('div', { class: 'cam' });
    const video = h('video', { playsinline: true, muted: true, autoplay: true });
    video.muted = true;
    const stage = h('div', { style: 'position:absolute;inset:0' });
    const still = h('canvas', { class: 'still', style: 'display:none' });
    const boxes = h('div', { style: 'position:absolute;inset:0;pointer-events:none' });
    stage.append(video, still, boxes);
    const hint = h('div', { class: 'hint' }, 'Achterkant van de hoes: zet de nummers in beeld');
    const shutter = h('button', { class: 'shutter', 'aria-label': 'Maak foto van de achterkant' }, h('span'));
    const pick = h('button', { class: 'alt', onclick: async () => { const file = await pickFile('image/*'); if (file) run(await fileToCanvas(file)); } }, 'Kies foto');
    cam.append(stage, h('div', { class: 'top' }, h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => f.close() }, icon('close')),
      h('span', { class: 'modes glass', style: 'padding:8px 14px;font-size:14px;font-weight:600' }, 'Nummers scannen'), h('span', { style: 'width:40px' })), hint, shutter, pick);
    f.el.append(cam);

    const reset = () => { redraw = null; still.style.display = 'none'; video.style.display = ''; boxes.replaceChildren(); hint.textContent = 'Achterkant van de hoes: zet de nummers in beeld'; };
    const run = async (canvas) => {
      redraw = null;
      showStill(still, video, canvas);
      hint.textContent = 'Tekst lezen…';
      try {
        const { lines } = await recognize(canvas, (m) => { if (m.status === 'recognizing text') hint.textContent = `Tekst lezen… ${Math.round(m.progress * 100)}%`; else if (/load|initializ/i.test(m.status)) hint.textContent = 'Tekstherkenning klaarzetten…'; });
        redraw = () => drawBoxes(boxes, still, canvas, lines);
        redraw();
        const tracks = parseTracklist(lines.map((l) => l.text));
        hint.textContent = 'Herkende regels krijgen een kader';
        resultSheet(tracks);
      } catch (e) { console.error(e); hint.textContent = 'Lezen lukte niet. Probeer opnieuw.'; }
    };
    shutter.addEventListener('click', async () => {
      if (stream && video.videoWidth) run(grab(video));
      else { const file = await pickFile('image/*', 'environment'); if (file) run(await fileToCanvas(file)); }
    });

    const resultSheet = (tracks) => {
      let list = tracks.map((t) => ({ ...t }));
      openSheet((s) => {
        s.el.style.top = '38%';
        const rows = h('div', { class: 'card' });
        const draw = () => rows.replaceChildren(...(list.length ? list.map((t, i) => {
          const pos = h('input', { class: 'ep', value: t.position, 'aria-label': 'Positie' });
          const tt = h('input', { class: 'et', value: t.title, 'aria-label': 'Titel' });
          const du = h('input', { class: 'ed', value: t.duration || '', 'aria-label': 'Lengte', placeholder: '0:00' });
          pos.oninput = () => { t.position = pos.value.toUpperCase(); const m = /^([A-H])/i.exec(t.position); if (m) t.side = m[1].toUpperCase(); };
          tt.oninput = () => { t.title = tt.value; };
          du.oninput = () => { t.duration = du.value; };
          return h('div', { class: 'etrk' }, h('button', { class: 'rm', 'aria-label': 'Regel weghalen', onclick: () => { list.splice(i, 1); draw(); } }, icon('minus')), pos, tt, du);
        }) : [h('div', { class: 'etrk muted', style: 'padding:0 16px;font-size:14px' }, 'Geen nummers herkend')]));
        draw();
        const apply = async () => {
          const clean = assignSides(list.filter((t) => t.title.trim()));
          if (!clean.length) { s.close(); return; }
          const count = onTracks ? existing : (albumById(albumId)?.tracks?.length || 0);
          let mode = 'replace';
          if (count) {
            const i = await actionSheet({ title: 'Er staan al nummers', message: 'Wil je de lijst vervangen of aanvullen?', actions: [{ label: 'Vervang lijst', bold: true }, { label: 'Vul aan' }] });
            if (i < 0) return;
            mode = i === 0 ? 'replace' : 'add';
          }
          if (onTracks) onTracks(clean, mode);
          else {
            const a = albumById(albumId);
            a.tracks = mode === 'add' ? a.tracks.concat(clean) : clean;
            a.trackSource = 'scan';
            await saveAlbum(a);
            onSaved && onSaved();
          }
          toast(`${plural(clean.length, 'nummer', 'nummers')} toegevoegd`);
          s.close(); f.close();
        };
        s.body.append(
          h('div', { class: 'bar' }, h('span', { style: 'display:flex;flex-direction:column' }, h('b', { style: 'font-size:17px' }, `${plural(list.length, 'nummer', 'nummers')} gevonden`), h('span', { class: 'muted', style: 'font-size:13px' }, 'Tik om te corrigeren'))),
          rows,
          h('button', { class: 'link', style: 'min-height:44px;text-align:left', onclick: () => { list.push({ side: '', position: '', title: '', duration: '' }); draw(); } }, '+ Regel toevoegen'),
          h('div', { style: 'display:flex;gap:8px' },
            h('button', { class: 'btn soft', onclick: () => { s.close(); reset(); } }, 'Opnieuw'),
            h('button', { class: 'btn gold', onclick: apply }, 'Voeg toe')));
      }, { cls: 'white' });
    };

    (async () => {
      try { stream = await startStream(video); } catch (e) { hint.textContent = 'Geen camera-toegang. Tik op de knop om een foto te maken of kies er een.'; }
    })();
  }, { mode: 'fade', onClose: stop });
}

function drawBoxes(layer, still, canvas, lines) {
  layer.replaceChildren();
  const r = still.getBoundingClientRect();
  const s = Math.max(r.width / canvas.width, r.height / canvas.height); // object-fit: cover
  const ox = (r.width - canvas.width * s) / 2, oy = (r.height - canvas.height * s) / 2;
  for (const l of lines) {
    if (l.conf < 40 || !/\p{L}{2,}/u.test(l.text)) continue;
    const b = l.bbox;
    layer.append(h('div', { class: 'ocrbox', style: `left:${ox + b.x0 * s - 3}px;top:${oy + b.y0 * s - 2}px;width:${(b.x1 - b.x0) * s + 6}px;height:${(b.y1 - b.y0) * s + 4}px` }));
  }
}
