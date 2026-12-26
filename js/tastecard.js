// Het vak 'Jouw smaak' op het tabblad Artiest: analyse, alle studioalbums in één oogopslag en een kooptip.
import { h, svg, toast } from './util.js';
import { artistById, onWishlist } from './store.js';
import { coverEl, thumbEl } from './common.js';
import { discography, knownDiscography, analyse } from './taste.js';
import { addToWishlist } from './add.js';
import { openWish } from './album.js';
import { skip } from './artistphoto.js';

const disc = ({ owned, tip }) => svg(owned
  ? '<svg viewBox="0 0 20 20" aria-hidden="true"><circle class="v" cx="10" cy="10" r="9"/><circle class="g" cx="10" cy="10" r="6"/><circle class="l" cx="10" cy="10" r="3"/></svg>'
  : `<svg viewBox="0 0 20 20" class="${tip ? 'tip' : 'no'}" aria-hidden="true"><circle class="o" cx="10" cy="10" r="8.2"/><circle class="${tip ? 'l' : 'o'}" cx="10" cy="10" r="${tip ? 3 : 1.6}"/></svg>`);

function shelf(t) {
  const n = t.discs.length;
  const idle = () => [h('span', null, t.discs[0].year), h('span', null, `${t.have} van ${n} studioalbums`), h('span', null, t.discs[n - 1].year)];
  const cap = h('div', { class: 'cap', 'aria-live': 'polite' }, ...idle());
  const row = h('div', { class: 'discs' }, ...t.discs.map((d) => {
    const label = `${d.title} (${d.year})`, note = d.owned ? 'in je collectie' : d.tip ? 'kooptip' : 'heb je niet';
    const b = h('button', { 'aria-label': `${label}, ${note}`, 'aria-pressed': 'false', onclick: () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      for (const x of row.children) x.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-pressed', String(on));
      cap.replaceChildren(...(on ? [h('span', { class: 'one' }, h('b', null, label)), h('span', { class: 'nb' }, note)] : idle()));
    } }, disc(d));
    return b;
  }));
  return h('div', { class: 'shelf' }, row, cap);
}

function bars(t) {
  const max = Math.max(0.5, ...t.bars.flatMap((b) => [b.mine, b.rest || 0]));
  const pct = (v) => `${Math.round((v / max) * 100)}%`;
  const both = t.bars.some((b) => b.rest != null);
  return h('div', { class: 'tbars' },
    ...t.bars.map((b) => h('div', { class: 'tbar' }, h('span', null, b.label),
      h('span', { class: 'track', role: 'img', 'aria-label': `jouw platen ${Math.round(b.mine * 100)} procent${b.rest != null ? `, wat je niet hebt ${Math.round(b.rest * 100)} procent` : ''}` },
        h('i', { style: { width: pct(b.mine) } }), b.rest != null ? h('u', { style: { left: pct(b.rest) } }) : null))),
    both ? h('div', { class: 'key', 'aria-hidden': 'true' }, h('i'), 'jouw platen', h('u'), 'wat je niet hebt') : null);
}

function tipCard(tip, artist) {
  const wish = onWishlist(tip.title, artist.name);
  const thumb = `https://coverartarchive.org/release-group/${tip.id}/front-250`;
  const btn = h('button', { class: 'btn sm' }, wish ? '✓ Op je wishlist' : 'Zet op wishlist');
  btn.onclick = async () => {
    if (wish) { openWish(wish.id); return; }
    btn.disabled = true; btn.textContent = 'Toevoegen…';
    try {
      await addToWishlist({ source: 'mb', rgId: tip.id, title: tip.title, artist: artist.name, year: tip.year, genre: tip.genre, cover: thumb.replace('250', '1200') });
      toast(`${tip.title} staat op je wishlist`);
    } catch (e) { console.error(e); btn.disabled = false; btn.textContent = 'Zet op wishlist'; if (!e.told) toast('Dat lukte niet. Probeer het opnieuw.'); }
  };
  return h('div', { class: 'card tip' }, wish ? thumbEl(wish) : coverEl({ coverUrl: thumb }),
    h('div', { class: 'txt' }, h('span', { class: 'kick' }, 'Kooptip'), h('b', null, tip.title, h('span', { class: 'yr' }, ` ${tip.year}`)), h('p', null, tip.why), btn));
}

/** Geeft { el, update }. `update()` rekent opnieuw met de collectie van dat moment. */
export function tasteCard(artistId) {
  const el = h('div', { class: 'taste' });
  let open = false, last = '', state = 'busy', asked = '';
  const label = () => h('span', { class: 'seclabel' }, 'Jouw smaak');
  const source = () => {
    const a = (t, href) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
    return h('p', { class: 'credit' }, 'Berekend uit genres en beoordelingen van ', a('MusicBrainz', 'https://musicbrainz.org'), ' · ', a('CC BY-NC-SA 3.0', 'https://creativecommons.org/licenses/by-nc-sa/3.0/'));
  };
  const paint = (key, ...kids) => { if (key !== last) { last = key; el.replaceChildren(...kids); } };
  const update = () => {
    const artist = artistById(artistId);
    if (!artist || skip(artist.name)) { paint('leeg'); return; }
    if (asked !== artist.name) { ask(artist); return; }
    const t = analyse(artist, knownDiscography(artist));
    if (!t) {
      if (state === 'busy') paint('busy', label(), h('div', { class: 'card tcard wait', role: 'status' }, h('i'), h('i'), h('i'), h('span', { class: 'muted' }, `Alle albums van ${artist.name} erbij zoeken…`)));
      else if (state === 'failed') paint('failed', label(), h('div', { class: 'card tcard' }, h('p', null, 'MusicBrainz geeft nu geen antwoord. Probeer het zo nog eens.'), h('button', { class: 'btn sm', onclick: () => ask(artist) }, 'Opnieuw proberen')));
      else paint('none', label(), h('div', { class: 'card tcard' }, h('p', null, `Over ${artist.name} is te weinig bekend voor een eerlijke analyse.`)));
      return;
    }
    const wish = t.tip && onWishlist(t.tip.title, artist.name);
    const more = h('div', { class: 'tfull', hidden: !open }, ...t.more.map((x) => h('p', null, x)));
    const btn = h('button', { class: 'tmore', 'aria-expanded': String(open), onclick: () => {
      open = !open; more.hidden = !open; btn.setAttribute('aria-expanded', String(open)); btn.textContent = open ? 'Lees minder' : 'Lees meer';
    } }, open ? 'Lees minder' : 'Lees meer');
    paint(JSON.stringify([t, artist.name, wish && [wish.id, wish.coverBlobId]]), label(),
      h('div', { class: 'card tcard' }, h('h3', null, t.head), h('p', null, t.intro), t.discs.length ? shelf(t) : null, t.bars.length ? bars(t) : null, t.more.length ? [more, btn] : null),
      t.tip ? tipCard(t.tip, artist) : null, source());
  };
  function ask(artist) {
    asked = artist.name; state = 'busy';
    update();
    discography(artist).then(() => { state = 'done'; }, (e) => { console.warn('smaak', e); state = 'failed'; }).then(update);
  }
  return { el, update };
}
