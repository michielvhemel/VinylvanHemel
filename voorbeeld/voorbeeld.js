// Voorbeeldvenster: toont de echte app op het formaat van een telefoon of tablet en volgt wijzigingen vanzelf.
const REPO = 'michielvhemel/VinylvanHemel';
const CONTROLE_MS = 2 * 60 * 1000; // GitHub staat zonder inloggen 60 verzoeken per uur toe
const $ = (id) => document.getElementById(id);
const app = $('app');

let keuze = localStorage.getItem('vvh-voorbeeld') || 'live'; // 'live' of het nummer van een voorstel
let voorstellen = [];
let liveVersie = '';
let getoond = '';      // wat er nu in het venster staat: 'live' of een commit
let melding = '';
let ladingen = 0;

// ---------- Versies ophalen ----------
async function haalVoorstellen() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/pulls?state=open&per_page=30`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  // Alleen voorstellen uit de eigen repo, nooit code van een ander
  return (await res.json())
    .filter((p) => p.head.repo?.full_name === p.base.repo.full_name)
    .map((p) => ({ id: String(p.number), titel: p.title, sha: p.head.sha, url: p.html_url }));
}
async function haalLiveVersie() {
  const res = await fetch('../sw.js', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Live ${res.status}`);
  return /VERSION = 'vvh-([^']+)'/.exec(await res.text())?.[1] || '';
}

let bezig = null;
const controleer = () => (bezig ??= doeControle().finally(() => { bezig = null; }));
async function doeControle() {
  const [v, l] = await Promise.allSettled([haalVoorstellen(), haalLiveVersie()]);
  melding = '';
  if (l.status === 'fulfilled') {
    if (liveVersie && l.value !== liveVersie && getoond === 'live') vernieuwLive();
    liveVersie = l.value;
  }
  if (v.status === 'fulfilled') {
    voorstellen = v.value;
    ruimOp();
    if (keuze !== 'live' && !voorstellen.some((p) => p.id === keuze)) {
      melding = 'Het voorstel dat je bekeek is afgerond. Je ziet nu de live versie.';
      kies('live');
      return;
    }
  } else melding = 'De voorstellen konden niet worden opgehaald. Ik probeer het straks opnieuw.';
  await toon();
}

// Bestanden van afgeronde of vervangen voorstellen weggooien
async function ruimOp() {
  const nodig = new Set(voorstellen.map((p) => `voorbeeld-${p.sha}`));
  for (const k of await caches.keys()) if (/^voorbeeld-[0-9a-f]{40}$/.test(k) && !nodig.has(k)) caches.delete(k);
}

// ---------- App tonen ----------
let werker;
function startWerker() {
  return (werker ??= navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    if (reg.active) return;
    const w = reg.installing || reg.waiting;
    return new Promise((klaar) => {
      const kijk = () => { if (w.state === 'activated') klaar(); };
      w.addEventListener('statechange', kijk);
      kijk();
    });
  }));
}
async function toon() {
  const p = voorstellen.find((x) => x.id === keuze);
  const doel = keuze === 'live' ? 'live' : p?.sha;
  tekenLijst();
  if (!doel) return;
  if (doel === getoond) {
    // De app wist bij een eigen update ook andere caches: geef de versie dan opnieuw vrij
    if (doel !== 'live') await caches.open(`voorbeeld-${doel}`);
    return;
  }
  getoond = doel;
  if (doel === 'live') { app.src = '../'; return; }
  try {
    await startWerker();
    await caches.open(`voorbeeld-${doel}`); // geeft deze versie vrij voor sw.js
    if (getoond === doel) app.src = `v/${doel}/`;
  } catch (e) {
    console.error(e);
    getoond = '';
    melding = 'Dit voorstel kon niet worden geladen. Klik op Laad opnieuw.';
    tekenLijst();
  }
}
async function herlaad() {
  const vorige = getoond;
  await controleer();
  if (vorige && getoond === vorige) app.contentWindow.location.reload();
}
// De app herlaadt zichzelf zodra de nieuwe versie binnen is; gebeurt dat niet, dan doen wij het.
async function vernieuwLive() {
  const vorige = ladingen;
  const reg = await navigator.serviceWorker.getRegistration('../').catch(() => null);
  reg?.update().catch(() => {});
  setTimeout(() => { if (ladingen === vorige && getoond === 'live') app.contentWindow.location.reload(); }, 10000);
}
function kies(id) {
  keuze = id;
  localStorage.setItem('vvh-voorbeeld', id);
  toon();
}

// ---------- Toestel nabootsen in de app ----------
// Maten in punten, staand. balk = hoogte van de statusbalk; onder = [staand, liggend] en zij = vrije randen.
const TOESTELLEN = [
  { id: 'iphone-14', naam: 'iPhone 14', b: 390, h: 844, balk: 47, onder: [34, 21], zij: 47, camera: 'inkeping', hoek: 47 },
  { id: 'iphone-se', naam: 'iPhone SE', b: 375, h: 667, balk: 20, onder: [0, 0], zij: 0, hoek: 6 },
  { id: 'iphone-17-pro-max', naam: 'iPhone 17 Pro Max', b: 440, h: 956, balk: 62, onder: [34, 21], zij: 62, camera: 'eiland', hoek: 55 },
  { id: 'android', naam: 'Android-telefoon', b: 360, h: 800, balk: 32, onder: [24, 24], zij: 0, hoek: 30 },
  { id: 'ipad-mini', naam: 'iPad mini', b: 744, h: 1133, balk: 24, onder: [20, 20], zij: 0, hoek: 20, tablet: true },
  { id: 'ipad-air', naam: 'iPad Air 11 inch', b: 820, h: 1180, balk: 24, onder: [20, 20], zij: 0, hoek: 20, tablet: true },
  { id: 'ipad-pro', naam: 'iPad Pro 13 inch', b: 1032, h: 1376, balk: 24, onder: [20, 20], zij: 0, hoek: 24, tablet: true },
];
let toestel = TOESTELLEN.find((t) => t.id === localStorage.getItem('vvh-voorbeeld-toestel')) || TOESTELLEN[0];
const maten = () => (liggend() ? [toestel.h, toestel.b] : [toestel.b, toestel.h]);
// Een iframe kent geen veilige randen: vul env(safe-area-inset-*) met die van het gekozen toestel.
// Boven is 0, omdat de app onder de statusbalk begint (een liggende telefoon heeft er geen).
const randen = () => (liggend()
  ? { top: 0, right: toestel.zij, bottom: toestel.onder[1], left: toestel.zij }
  : { top: 0, right: 0, bottom: toestel.onder[0], left: 0 });
const liggend = () => document.body.classList.contains('liggend');
function zetRanden() {
  const doc = app.contentDocument;
  if (!doc?.documentElement) return;
  for (const [kant, px] of Object.entries(randen())) {
    doc.documentElement.style.setProperty(`--iphone-${kant}`, `${px}px`);
  }
}
function vervangEnv(regels) {
  for (const r of regels) {
    if (r.style?.cssText.includes('safe-area-inset')) {
      r.style.cssText = r.style.cssText.replace(/env\(\s*safe-area-inset-(top|right|bottom|left)[^)]*\)/g, 'var(--iphone-$1)');
    }
    if (r.cssRules?.length) vervangEnv(r.cssRules);
  }
}
// De app luistert op sommige plekken naar vingers. Slepen met de muis doet hier hetzelfde.
function muisAlsVinger(win) {
  let doel = null, x0 = 0, y0 = 0, versleept = false;
  const stuur = (type, e) => {
    const ev = new win.Event(type, { bubbles: true, cancelable: true });
    const punt = { identifier: 0, target: doel, clientX: e.clientX, clientY: e.clientY };
    ev.touches = type === 'touchend' ? [] : [punt];
    ev.changedTouches = [punt];
    doel.dispatchEvent(ev);
  };
  win.addEventListener('mousedown', (e) => {
    versleept = false;
    if (e.button !== 0 || e.target.closest('input,textarea,select')) return;
    doel = e.target; x0 = e.clientX; y0 = e.clientY;
    stuur('touchstart', e);
  }, true);
  win.addEventListener('mousemove', (e) => {
    if (!doel) return;
    if (Math.hypot(e.clientX - x0, e.clientY - y0) > 6) versleept = true;
    if (versleept) stuur('touchmove', e);
  }, true);
  win.addEventListener('mouseup', (e) => { if (doel) { stuur('touchend', e); doel = null; } }, true);
  win.addEventListener('click', (e) => { if (versleept) { versleept = false; e.preventDefault(); e.stopPropagation(); } }, true);
  win.addEventListener('dragstart', (e) => e.preventDefault());
}
app.addEventListener('load', () => {
  const doc = app.contentDocument;
  if (!doc || doc.URL === 'about:blank') return;
  ladingen++;
  zetRanden();
  for (const blad of doc.styleSheets) vervangEnv(blad.cssRules);
  const stijl = doc.createElement('style');
  stijl.textContent = '*{scrollbar-width:none}*::-webkit-scrollbar{display:none}';
  doc.head.append(stijl);
  muisAlsVinger(app.contentWindow);
  app.contentWindow.dispatchEvent(new Event('resize'));
});

// ---------- Bediening ----------
function tekenLijst() {
  const rijen = [{ id: 'live', titel: 'Live', sub: liveVersie ? `Versie ${liveVersie}, zoals op je iPhone` : 'Zoals op je iPhone' },
    ...voorstellen.map((p) => ({ id: p.id, titel: p.titel, sub: `Voorstel ${p.id}, nog niet live` }))];
  const focus = document.activeElement?.dataset?.id;
  $('versies').replaceChildren(...rijen.map((r) => {
    const b = document.createElement('button');
    const sub = document.createElement('small');
    b.type = 'button'; b.dataset.id = r.id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(r.id === keuze));
    sub.textContent = r.sub;
    b.append(r.titel, sub);
    b.addEventListener('click', () => { melding = ''; kies(r.id); });
    return b;
  }));
  if (focus) $('versies').querySelector(`[data-id="${focus}"]`)?.focus();
  $('status').textContent = melding || (voorstellen.length ? 'Nieuwe wijzigingen verschijnen vanzelf.' : 'Er staan geen voorstellen klaar. Nieuwe verschijnen hier vanzelf.');
  const p = voorstellen.find((x) => x.id === keuze);
  $('github').hidden = !p;
  if (p) $('github').href = p.url;
}
let echt = localStorage.getItem('vvh-voorbeeld-100') === '1';
function pasMaatAan() {
  const [b, h] = maten().map((m) => m + 28);
  const podium = $('podium');
  const schaal = echt ? 1 : Math.min(1, (podium.clientWidth - 36) / b, (podium.clientHeight - 36) / h);
  $('telefoon').style.transform = `scale(${schaal})`;
  $('plek').style.width = `${b * schaal}px`;
  $('plek').style.height = `${h * schaal}px`;
  $('maat').setAttribute('aria-pressed', String(echt));
}
function toonToestel() {
  const [b, h] = maten();
  const stijl = $('telefoon').style;
  stijl.setProperty('--w', `${b}px`);
  stijl.setProperty('--h', `${h}px`);
  stijl.setProperty('--balk', `${liggend() && !toestel.tablet ? 0 : toestel.balk}px`);
  stijl.setProperty('--hoek', `${toestel.hoek}px`);
  $('inkeping').className = toestel.camera || '';
  $('inkeping').hidden = !toestel.camera;
  $('streep').hidden = !toestel.onder[0];
  $('formaat').textContent = `${toestel.naam} · ${b} × ${h}`;
  zetRanden();
  pasMaatAan();
}
$('toestel').append(...TOESTELLEN.map((t) => new Option(t.naam, t.id, false, t === toestel)));
$('toestel').addEventListener('change', (e) => {
  toestel = TOESTELLEN.find((t) => t.id === e.target.value);
  localStorage.setItem('vvh-voorbeeld-toestel', toestel.id);
  toonToestel();
});
$('draai').addEventListener('click', () => { document.body.classList.toggle('liggend'); toonToestel(); });
$('herlaad').addEventListener('click', herlaad);
$('maat').addEventListener('click', () => { echt = !echt; localStorage.setItem('vvh-voorbeeld-100', echt ? '1' : '0'); pasMaatAan(); });
addEventListener('resize', pasMaatAan);

const klok = () => { $('klok').textContent = new Date().toLocaleTimeString('nl-NL', { hour: 'numeric', minute: '2-digit' }); };
klok(); setInterval(klok, 5000);
toonToestel();
toon();
controleer();
setInterval(() => { if (!document.hidden) controleer(); }, CONTROLE_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) controleer(); });
