// Camera: barcode, hoesfoto en nummers scannen
import { h, icon, loader, toast, pickFile, plural } from './util.js';
import { albumById, saveAlbum } from './store.js';
import { openFull, openSheet, actionSheet } from './sheet.js';
import { discogsBarcode, appleUPC, mbBarcode, hasToken, assignSides } from './api.js';
import { searchOnline, resultRow, offline } from './add.js';
import { openAdd } from './add.js';
import { recognize, coverQuery, parseTracklist } from './ocr.js';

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

/** Camera met modus 'hoes' | 'barcode' */
export function openCamera(mode = 'barcode') {
  let stream = null, timer = null, busy = false, cam;
  const stop = () => { clearTimeout(timer); timer = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  openFull((f) => {
    cam = h('div', { class: 'cam' });
    const video = h('video', { playsinline: true, muted: true, autoplay: true });
    video.muted = true;
    const still = h('canvas', { class: 'still', style: 'display:none' });
    const frame = h('div', { class: 'frame' });
    const hint = h('div', { class: 'hint' });
    const shutter = h('button', { class: 'shutter', 'aria-label': 'Maak foto van de hoes' }, h('span'));
    const alt = h('button', { class: 'alt', onclick: () => { f.close(); openAdd(); } }, 'Zoek handmatig');
    const modes = h('div', { class: 'modes glass', role: 'group', 'aria-label': 'Modus' });
    const setMode = (m) => {
      mode = m;
      [...modes.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
      frame.className = 'frame' + (m === 'barcode' ? ' bar' : '');
      shutter.style.display = m === 'hoes' ? '' : 'none';
      hint.textContent = m === 'barcode' ? 'Richt op de barcode op de achterkant' : 'Zet de voorkant van de hoes in het kader';
      clearTimeout(timer);
      if (m === 'barcode' && stream) scanLoop();
    };
    [['hoes', 'Hoes'], ['barcode', 'Barcode']].forEach(([m, l]) => modes.append(h('button', { 'data-m': m, onclick: () => setMode(m) }, l)));
    const close = h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => f.close() }, icon('close'));
    cam.append(video, still, frame, h('div', { class: 'top' }, close, modes, h('span', { style: 'width:40px' })), hint, shutter, alt);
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
      const sheet = suggestions({ title: 'Barcode ' + code, onClose: resume, onManual: () => { f.close(); openAdd(); } });
      try {
        let res = [];
        if (hasToken()) { try { res = await discogsBarcode(code); } catch (e) { console.warn(e); } }
        if (!res.length) res = await appleUPC(code).catch(() => []);
        if (!res.length) res = await mbBarcode(code).catch(() => []);
        sheet.show(res.slice(0, 3), code);
      } catch (e) { console.error(e); sheet.error(e); }
    };

    shutter.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      let canvas;
      if (stream && video.videoWidth) canvas = grab(video);
      else { const file = await pickFile('image/*', 'environment'); if (!file) { busy = false; return; } canvas = await fileToCanvas(file); }
      showStill(still, video, canvas);
      coverFound(canvas);
    });

    const coverFound = async (canvas) => {
      const label = h('span', null, 'Hoes lezen…');
      const sheet = suggestions({ title: 'Bedoel je een van deze?', onClose: resume, onManual: (q) => { f.close(); openAdd(q); }, label });
      try {
        const { lines } = await recognize(canvas, ocrProgress(label));
        const q = coverQuery(lines);
        if (!q) { sheet.show([], ''); return; }
        label.textContent = `Zoeken naar “${q}”…`;
        const { results } = await searchOnline(q);
        sheet.show(results.slice(0, 3), q);
      } catch (e) { console.error(e); sheet.error(e); }
    };

    setMode(mode);
    (async () => {
      try {
        stream = await startStream(video);
        if (mode === 'barcode') scanLoop();
      } catch (e) {
        console.warn(e);
        hint.textContent = 'Geen toegang tot de camera. Tik op de knop om een foto te maken.';
        if (mode === 'barcode') hint.textContent = 'Geen toegang tot de camera. Sta camera toe in Instellingen › Safari, of kies “Hoes”.';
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
function suggestions({ title, onClose, onManual, label }) {
  let query = '';
  let added = false;
  const box = h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, loader());
  if (label) box.firstChild.replaceChildren(box.firstChild.firstChild, label);
  const s = openSheet((sh) => {
    sh.body.append(h('div', { class: 'bar' }, h('h2', { class: 'one' }, title), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => sh.close() }, icon('close'))), box);
  }, { cls: 'white', onClose: () => { if (!added) onClose(); else onClose(); } });
  s.el.style.top = '45%';
  const manual = () => h('button', { class: 'link', style: 'min-height:44px', onclick: () => { s.close(); onManual(query); } }, 'Niet gevonden? Zoek handmatig');
  return {
    show(results, q) {
      query = q || '';
      if (!results.length) {
        box.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, q ? `Niets gevonden voor “${q}”.` : 'Ik kon geen tekst lezen. Probeer het met meer licht, of scan de barcode.'), manual());
        return;
      }
      box.replaceChildren(h('span', { class: 'muted', style: 'font-size:13px' }, plural(results.length, 'suggestie', 'suggesties')),
        h('div', { class: 'card', style: 'background:#F7F7F9' }, ...results.map((r) => resultRow(r, { onAdded: () => { added = true; } }))), manual());
    },
    offline() { box.replaceChildren(offline(() => { s.close(); })); },
    error(e) { box.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, `Dat lukte niet${e && e.message ? ` (${e.message})` : ''}. Probeer het opnieuw, of kijk onder ••• › Test verbinding.`), manual()); },
  };
}

// ---------- Nummers scannen ----------
/**
 * openTrackScan(albumId, onSaved)            -> slaat direct op in de plaat
 * openTrackScan(null, null, onTracks, n)     -> geeft nummers terug aan Bewerken
 */
export function openTrackScan(albumId, onSaved, onTracks, existing = 0) {
  let stream = null;
  const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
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

    const reset = () => { still.style.display = 'none'; video.style.display = ''; boxes.replaceChildren(); hint.textContent = 'Achterkant van de hoes: zet de nummers in beeld'; };
    const run = async (canvas) => {
      showStill(still, video, canvas);
      hint.textContent = 'Tekst lezen…';
      try {
        const { lines } = await recognize(canvas, (m) => { if (m.status === 'recognizing text') hint.textContent = `Tekst lezen… ${Math.round(m.progress * 100)}%`; else if (/load|initializ/i.test(m.status)) hint.textContent = 'Tekstherkenning klaarzetten…'; });
        drawBoxes(boxes, still, canvas, lines);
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
