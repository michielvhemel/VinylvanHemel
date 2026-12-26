// Instellingen: backup, herstel, Excel, schakelaars, bronnen
import { h, icon, mark, toast, fmtDateTime, pickFile, plural, loader } from './util.js';
import { state, setSettings } from './store.js';
import { openSheet } from './sheet.js';
import { makeBackup, saveFile, viaShare, markBackedUp, readBackup, restore, preRestoreInfo } from './backup.js';
import { testToken, diagnose } from './api.js';
import { reviewCount, openReview } from './review.js';
import { APP_VERSION, CHANGELOG } from './changelog.js';
import { startup } from './startup.js';

const IPHONE = /iPhone/.test(navigator.userAgent);
const wished = (c) => (c.wishlist || 0) + (c.bookWishes || 0);
const withBooks = (c, sep = ' · ') => (c.books ? sep + plural(c.books, 'boek', 'boeken') : '');
const DIT = IPHONE ? 'deze iPhone' : 'dit toestel';

/** Vult het paneel Instellingen: bovenaan zoeken en scannen, daaronder alle instellingen. Geeft een functie terug die alles bijwerkt. */
export function mountSettings(box, top) {
  // De backupknop en de keuze blijven staan bij het bijwerken: er kan net een backup lopen
  const last = h('span');
  const bbtn = h('button', { class: 'btn gold' }, 'Maak backup nu');
  bbtn.onclick = () => doSave(bbtn, makeBackup, 'Backup maken…', async () => { await markBackedUp(); toast(viaShare() ? 'Backup bewaard' : 'Backup gedownload'); });
  const backup = h('div', { class: 'bcard' },
    h('div', { class: 'hd' }, mark(40, 25), h('span', { style: 'display:flex;flex-direction:column' }, h('b', null, 'Volledige backup'), last)),
    bbtn,
    h('p', { class: 'hint', style: 'margin:0' }, `Eén Excel-bestand met je hele collectie, ook handig zonder de app. Hiermee zet je alles in één keer terug. ${viaShare() ? 'Kies “Bewaar in Bestanden” en je map in iCloud Drive.' : 'Het bestand komt in je map Downloads.'}`));
  const view = viewChoice();
  let seq = 0;
  return async function draw() {
    const my = ++seq;
    const pre = await preRestoreInfo();
    const persisted = await navigator.storage?.persisted?.().catch(() => false);
    if (my !== seq) return;
    const st = state.settings, todo = reviewCount();
    last.textContent = st.lastBackupAt ? `Laatste: ${fmtDateTime(st.lastBackupAt)}` : 'Nog geen backup gemaakt';
    view.draw();
    box.replaceChildren(...top,
      h('span', { class: 'seclabel' }, 'Backup'), backup,
      todo ? h('div', { class: 'card' }, h('button', { class: 'srow', onclick: () => openReview() }, 'Nog te controleren', h('span', { class: 'val' }, h('span', { style: 'color:var(--gold-dark);font-weight:600' }, String(todo)), icon('chev')))) : null,
      h('div', { class: 'card' },
        h('button', { class: 'srow', onclick: () => startRestore() }, 'Herstel uit backup', h('span', { class: 'val' }, icon('chev'))),
        pre ? h('button', { class: 'srow', onclick: () => undoRestore(pre) }, h('span', { style: 'display:flex;flex-direction:column' }, 'Stand van vóór herstel', h('span', { class: 'muted', style: 'font-size:12px' }, `${fmtDateTime(pre.at)} · ${plural(pre.counts.albums, 'plaat', 'platen')}${withBooks(pre.counts)}`)), h('span', { class: 'val' }, icon('chev'))) : null),
      h('span', { class: 'seclabel' }, 'Weergave'),
      h('div', { class: 'card' }, h('div', { class: 'srow' }, 'Albums en Boeken liggend', view)),
      h('span', { class: 'seclabel' }, 'Bronnen'),
      h('div', { class: 'card' },
        h('button', { class: 'srow', onclick: () => openToken() }, 'Discogs', h('span', { class: 'val' }, st.discogsToken ? h('span', { class: 'ok' }, 'Verbonden') : 'Koppelen', icon('chev'))),
        h('div', { class: 'srow' }, 'Covers', h('span', { class: 'val' }, 'Apple, Discogs, MusicBrainz')),
        h('div', { class: 'srow' }, 'Boeken', h('span', { class: 'val' }, 'Apple Books, Open Library')),
        h('div', { class: 'srow' }, 'Artiestfoto’s', h('span', { class: 'val' }, 'Wikimedia Commons')),
        h('div', { class: 'srow' }, 'Smaakanalyse', h('span', { class: 'val' }, 'MusicBrainz')),
        h('div', { class: 'srow' }, 'Beschrijvingen', h('span', { class: 'val' }, 'CritiqueBrainz, Wikipedia')),
        h('button', { class: 'srow', onclick: () => openDiag() }, 'Test verbinding', h('span', { class: 'val' }, icon('chev')))),
      h('span', { class: 'seclabel' }, 'Opslag'),
      h('div', { class: 'card' },
        h('div', { class: 'srow' }, `Op ${DIT}`, h('span', { class: 'val' }, `${plural(state.albums.length, 'plaat', 'platen')} · ${plural(state.books.length, 'boek', 'boeken')} · ${state.wishlist.length + state.bookWishes.length} wishlist`)),
        h('div', { class: 'srow' }, 'Blijvende opslag', h('span', { class: 'val' }, persisted ? h('span', { class: 'ok' }, 'Aan') : 'Door iOS beheerd'))),
      h('span', { class: 'seclabel' }, 'Over'),
      h('div', { class: 'card' },
        h('button', { class: 'srow', onclick: () => openDevInfo() }, 'Ontwikkelaarsinfo', h('span', { class: 'val' }, `Versie ${APP_VERSION}`, icon('chev')))),
      h('p', { class: 'hint', style: 'text-align:center;margin:0' }, `Alles staat alleen op ${IPHONE ? 'je iPhone' : DIT}`));
  };
}

// Liggend: Cover Flow of het raster
function viewChoice() {
  const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Albums en Boeken in liggende stand', style: 'width:176px' });
  const draw = () => [...seg.children].forEach((b, i) => {
    const on = (i === 0) === !!state.settings.coverFlow;
    b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-selected', String(on));
  });
  [['Cover Flow', true], ['Raster', false]].forEach(([label, v]) => seg.append(
    h('button', { role: 'radio', onclick: async () => { await setSettings({ coverFlow: v }); draw(); } }, label)));
  seg.draw = draw;
  return seg;
}

async function doSave(btn, make, busyText, onDone) {
  if (btn.dataset.ready) return;
  const label = btn.innerHTML;
  btn.disabled = true;
  if (busyText) btn.textContent = busyText;
  try {
    const file = await make();
    const f = file.file || file;
    btn.disabled = false;
    try {
      if (await saveFile(f)) await onDone();
      btn.innerHTML = label;
    } catch (e) {
      if (e.code !== 'needs-tap') throw e;
      // iOS wil een nieuwe tik voor het deelmenu
      btn.dataset.ready = '1';
      btn.textContent = 'Bewaar in Bestanden';
      btn.onclick = null;
      btn.addEventListener('click', async function once() {
        btn.removeEventListener('click', once);
        delete btn.dataset.ready;
        try { if (await saveFile(f)) await onDone(); } catch (err) { toast('Bewaren lukte niet'); }
        btn.innerHTML = label;
        btn.onclick = () => doSave(btn, make, busyText, onDone);
      });
    }
  } catch (e) {
    console.error(e);
    btn.disabled = false; btn.innerHTML = label;
    toast('Dat lukte niet: ' + (e.message || 'onbekende fout'));
  }
}

async function startRestore() {
  const file = await pickFile('');
  if (!file) return;
  let parsed;
  try { parsed = await readBackup(file); } catch (e) { toast(e.message); return; }
  const { manifest, warnings, unclear } = parsed;
  openSheet((s) => {
    s.el.style.top = '30%';
    const go = h('button', { class: 'btn dark' }, 'Vervang alles');
    go.onclick = async () => {
      go.disabled = true;
      s.body.replaceChildren(loader('Herstellen…'));
      try {
        await restore(parsed);
        s.close();
        toast(`Hersteld: ${plural(manifest.counts.albums, 'plaat', 'platen')}${withBooks(manifest.counts, ', ')}, ${wished(manifest.counts)} op wishlist`);
        if (reviewCount()) setTimeout(openReview, 500);
      } catch (e) { console.error(e); s.close(); toast('Herstellen lukte niet'); }
    };
    s.body.append(
      h('h2', { style: 'text-align:center;margin-top:8px' }, 'Alles vervangen?'),
      h('div', { class: 'bcard' }, h('div', { class: 'hd' }, mark(40, 25), h('span', { style: 'display:flex;flex-direction:column;min-width:0' },
        h('b', { class: 'one' }, file.name.replace(/\.(vvh|xlsx)$/i, '')),
        h('span', null, `${plural(manifest.counts.albums, 'plaat', 'platen')}${withBooks(manifest.counts)} · ${wished(manifest.counts)} op wishlist${manifest.createdAt ? ` · ${fmtDateTime(manifest.createdAt)}` : ''}`)))),
      unclear ? h('div', { class: 'bcard', style: 'background:var(--tint-gold);gap:4px' }, h('b', null, unclear === 1 ? 'Eén ding is nog onduidelijk' : `${unclear} dingen zijn nog onduidelijk`),
        h('p', { class: 'hint', style: 'margin:0;color:#3a3a3c' }, 'In dit bestand staan platen of nummers die de app nog niet kent. Na het terugzetten loop je ze samen langs, met een aanbevolen keuze.')) : null,
      ...warnings.map((w) => h('p', { class: 'hint', style: 'margin:0;color:#8A6210' }, w)),
      h('p', { class: 'hint', style: 'margin:0' }, 'De app wordt precies de stand van deze backup. Wat je daarna hebt toegevoegd of gewijzigd, verdwijnt.'),
      h('p', { class: 'hint', style: 'margin:0' }, 'Vóór het herstellen bewaart de app automatisch een backup van de huidige stand. Die vind je terug in Instellingen.'),
      go, h('button', { class: 'btn soft', onclick: () => s.close() }, 'Annuleer'));
  }, { cls: 'white' });
}

async function undoRestore(pre) {
  const file = new File([pre.file], pre.name || 'voor-herstel.vvh', { type: pre.file.type });
  openSheet((s) => {
    s.el.style.top = '40%';
    s.body.append(h('h2', null, 'Stand van vóór herstel'),
      h('p', { class: 'hint', style: 'margin:0' }, `Bewaard op ${fmtDateTime(pre.at)}. Je kunt hem als bestand bewaren, of meteen terugzetten.`),
      h('button', { class: 'btn soft', onclick: () => saveFile(file).catch(() => toast('Bewaren lukte niet')) }, 'Bewaar als bestand'),
      h('button', { class: 'btn dark', onclick: async () => {
        const parsed = await readBackup(file);
        await restore(parsed);
        s.close();
        toast('Vorige stand teruggezet');
      } }, 'Zet terug'));
  }, { cls: 'white' });
}

/** Discogs koppelen; `done` volgt als er iets gewijzigd is. */
export function openToken(done = () => {}) {
  openSheet((s) => {
    const input = h('input', { value: state.settings.discogsToken || '', placeholder: 'Plak hier je token', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Discogs-token' });
    const status = h('p', { class: 'hint', style: 'margin:0' });
    const save = h('button', { class: 'btn gold' }, 'Bewaar');
    save.onclick = async () => {
      const t = input.value.trim();
      if (!t) { await setSettings({ discogsToken: '' }); status.textContent = 'Discogs ontkoppeld.'; done(); return; }
      save.disabled = true; status.textContent = 'Controleren…';
      let user = null;
      try { user = await testToken(t); } catch { status.textContent = 'Geen verbinding. Probeer het zo opnieuw.'; save.disabled = false; return; }
      save.disabled = false;
      if (!user) { status.textContent = 'Dit token werkt niet. Kopieer het nog eens helemaal.'; return; }
      await setSettings({ discogsToken: t });
      status.replaceChildren(h('span', { class: 'ok' }, `Verbonden${user !== 'ok' ? ' als ' + user : ''}.`));
      done();
    };
    s.body.append(h('div', { class: 'bar' }, h('h2', null, 'Discogs koppelen'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))),
      h('p', { class: 'hint', style: 'margin:0;font-size:15px;color:#3a3a3c' }, 'Met een gratis Discogs-token zoekt de app in de grootste vinyldatabase: nummers per kant, persingen en barcodes. Zonder token zoekt de app via Apple Music en MusicBrainz.'),
      h('ol', { class: 'hint', style: 'margin:0;padding-left:20px;font-size:15px;color:#3a3a3c;line-height:1.6' },
        h('li', null, 'Log in op discogs.com (of maak gratis een account).'),
        h('li', null, 'Open ', h('a', { class: 'link', href: 'https://www.discogs.com/settings/developers', target: '_blank', rel: 'noopener' }, 'Instellingen › Developers'), '.'),
        h('li', null, 'Tik op “Generate new token” en kopieer de code.'),
        h('li', null, 'Plak hem hieronder en tik op Bewaar.')),
      h('div', { class: 'card' }, h('div', { class: 'srow' }, input)), save, status,
      h('p', { class: 'hint', style: 'margin:0' }, `Het token blijft alleen op ${DIT} en gaat niet mee in je backup.`));
  }, { cls: 'grey' });
}

function openDiag() {
  openSheet((s) => {
    const list = h('div', { class: 'card' });
    s.body.append(h('div', { class: 'bar' }, h('h2', null, 'Test verbinding'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))),
      h('p', { class: 'hint', style: 'margin:0' }, `Versie ${APP_VERSION} · online volgens iOS: ${navigator.onLine ? 'ja' : 'nee'} · ${navigator.serviceWorker?.controller ? 'offline-modus actief' : 'zonder offline-modus'}`),
      list, h('p', { class: 'hint', style: 'margin:0' }, 'Maak een screenshot van dit scherm als iets rood is.'));
    diagnose((name, ok, detail) => list.append(h('div', { class: 'srow' }, name, h('span', { class: 'val', style: `color:${ok ? '#248A3D' : '#D70015'};font-size:13px;text-align:right` }, detail))));
  }, { cls: 'grey' });
}

const secs = (ms) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
function openDevInfo() {
  openSheet((s) => {
    s.body.append(h('div', { class: 'bar' }, h('h2', null, 'Ontwikkelaarsinfo'), h('button', { class: 'rbtn glass', 'aria-label': 'Sluiten', onclick: () => s.close() }, icon('close'))),
      h('div', { class: 'bcard' }, h('div', { class: 'hd' }, mark(40, 25), h('span', { style: 'display:flex;flex-direction:column' }, h('b', null, 'Vinyl van Hemel'), h('span', null, `Versie ${APP_VERSION}`))),
        h('p', { class: 'hint', style: 'margin:0' }, `Laatste start: platen klaar na ${secs(startup.ready)}, langste hapering ${secs(startup.hitch)}`)),
      h('span', { class: 'seclabel' }, 'Versiegeschiedenis'),
      ...CHANGELOG.map((v) => h('article', { class: 'bcard vers' },
        h('div', { class: 'top' }, h('span', null, `Versie ${v.version}`), h('span', null, v.date)),
        h('h3', null, v.title), h('p', null, v.intro),
        h('ul', null, ...v.items.map((t) => h('li', null, t))))));
  }, { cls: 'grey' });
}
