// Namen vergelijken: van artiesten, albums en zoekwoorden.
import { norm } from './util.js';

/** Alleen letters en cijfers, met één spatie tussen de woorden: "Guns N’ Roses" wordt "guns n roses" */
export const flat = (s) => norm(s).replace(/&/g, ' and ').replace(/['’‘`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Vergelijkbare naam: zonder accenten, leestekens, haakjes en 'The' */
export const nameKey = (s) => flat(norm(s).replace(/\(.*?\)|\[.*?\]/g, ' ')).replace(/^the /, '');
export const words = (s) => s.split(' ').filter(Boolean);

// ---------- Uitgaven ----------
const EDITION = /\b(re-?master\w*|deluxe|edition|expanded|anniversary|bonus|mono|stereo|re-?issue\w*|explicit|(album|original|extended|special) version)\b|^\d{4} mix$/i;
/** "Some Girls (Deluxe Edition) [2011 Remaster]" wordt { title: 'Some Girls', edition: 'Deluxe Edition, 2011 Remaster' } */
export function splitEdition(text) {
  let title = (text || '').trim();
  const extra = [];
  for (;;) {
    const m = /^(.+?)\s*(?:\(([^()]*)\)|\[([^[\]]*)\])$/.exec(title) || /^(.+?)(?:\s+[-–—]|:)\s+([^-–—:]+)$/.exec(title) || /^(.+?)\s+((?:super )?deluxe(?: edition)?)$/i.exec(title);
    const part = m && (m[2] || m[3]);
    if (!part || !EDITION.test(part)) break;
    title = m[1].trim();
    extra.unshift(part.trim());
  }
  return { title, edition: extra.join(', ') || undefined };
}

const keys = new Map();
/** Gelijk voor elke uitgave van dezelfde plaat, maar niet voor bijvoorbeeld een live-album */
export function albumKey(title, artist) {
  const id = `${title}\n${artist}`;
  let k = keys.get(id);
  if (!k) {
    if (keys.size > 8000) keys.clear();
    const part = (s) => flat(s).replace(/^the /, '') || norm(s);
    k = `${part(artist)}|${part(splitEdition(title).title)}`;
    keys.set(id, k);
  }
  return k;
}

// ---------- Spelfouten ----------
function distance(a, b) {
  const m = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    let prev = m[0]; m[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return m[b.length];
}
/** Hetzelfde woord, of met een tikfout */
export const like = (a, b) => {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  return short >= 4 && Math.abs(a.length - b.length) <= 2 && distance(a, b) <= (short >= 7 ? 2 : 1);
};
