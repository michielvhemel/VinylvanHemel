// Tegelindeling voor Artiesten: vierkanten van 1, 2 of 3 vakken breed die samen precies een rechthoek vullen.
// Het formaat hangt af van het aantal platen, vergeleken met de rest van de collectie. Zo ontstaat ook met een
// paar artiesten met veel platen een mix. Past het niet zonder gat, dan wijken de artiesten af waarvan het
// aantal platen het dichtst bij het benodigde formaat ligt.
const SIZES = [1, 2, 3];

/**
 * Vanaf hoeveel platen een tegel middelgroot (mid) of groot (big) hoort te zijn. Uitgangspunt: 2 en 3 platen.
 * Heeft de middelste artiest er al veel, dan schuiven de grenzen mee.
 */
function limits(counts) {
  const median = [...counts].sort((a, b) => a - b)[counts.length >> 1];
  return { mid: Math.max(2, 0.8 * median), big: Math.max(3, 1.15 * median) };
}
// Hoeveel platen iemand van een formaat af zit; 0 = past precies
function off(count, size, { mid, big }) {
  const min = size === 3 ? big : size === 2 ? mid : 0;
  const max = size === 3 ? Infinity : size === 2 ? big : mid;
  return count < min ? min - count : count >= max ? count - max + 0.5 : 0;
}

/**
 * @param {number[]} counts aantal platen per artiest, in de gewenste volgorde (A-Z)
 * @param {number} cols aantal kolommen van het rooster
 * @returns {{cols:number, tiles:{i:number,size:number,x:number,y:number}[]}} i = plek in counts; tegels in leesvolgorde
 */
export function layoutTiles(counts, cols) {
  if (!counts.length) return { cols, tiles: [] };
  // Met heel weinig artiesten is een breed rooster niet altijd te vullen; drie kolommen lukt altijd
  for (let c = Math.max(3, cols); c >= 3; c--) {
    for (const sizes of options(counts, c)) {
      const tiles = c === 3 ? stack(sizes) : pack(sizes, c);
      if (tiles) return { cols: c, tiles };
    }
  }
  return { cols: 3, tiles: counts.map((_, i) => ({ i, size: 3, x: 0, y: i * 3 })) };
}

// Alle verdelingen waarvan de oppervlakte klopt, met de kleinste afwijking eerst.
// Meer platen geeft nooit een kleinere tegel, dus het aantal grote en middelgrote tegels legt alles vast.
function* options(counts, cols) {
  const n = counts.length;
  const order = counts.map((_, i) => i).sort((a, b) => counts[b] - counts[a] || a - b);
  const lim = limits(counts);
  const sums = {};
  for (const s of SIZES) {
    sums[s] = [[0, 0]];
    order.forEach((i, k) => {
      const d = off(counts[i], s, lim), [cost, moved] = sums[s][k];
      sums[s].push([cost + d, moved + (d ? 1 : 0)]);
    });
  }
  const fits = rowTest(cols);
  // In een breed rooster: liefst alle formaten door elkaar
  const missing = (big, mid, small) => 0.5 * n * ((!big && Math.max(...counts) >= 3) + !mid + !small);
  const list = [];
  for (let big = 0; big <= n; big++) {
    for (let mid = 0; big + mid <= n; mid++) {
      const small = n - big - mid;
      const area = 9 * big + 4 * mid + small;
      if (area % cols || !fits(2 * mid, 3 * big, area / cols)) continue;
      const total = (k) => sums[3][big][k] + sums[2][big + mid][k] - sums[2][big][k] + sums[1][n][k] - sums[1][big + mid][k];
      list.push({ big, mid, cost: total(0) + (cols === 3 ? monotony(big, mid, small) : missing(big, mid, small)), moved: total(1) });
    }
  }
  list.sort((a, b) => a.cost - b.cost || a.moved - b.moved || b.mid - a.mid);
  for (const { big, mid } of list) {
    const sizes = [];
    order.forEach((i, k) => { sizes[i] = k < big ? 3 : k < big + mid ? 2 : 1; });
    yield sizes;
  }
}

// Snelle voortoets: elke rij van het rooster is een optelling van enen, tweeën en drieën tot precies cols.
// Het gemiddelde over alle rijen moet dus binnen de veelhoek van zulke rijen liggen. In drie kolommen
// betekent dat bijvoorbeeld: naast elke 2x2 horen twee kleine tegels.
function rowTest(cols) {
  const pts = [];
  for (let two = 0; 2 * two <= cols; two++) for (let three = 0; 2 * two + 3 * three <= cols; three++) pts.push([two, three]);
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const edges = [];
  for (const a of pts) for (const b of pts) if (a !== b && pts.every((c) => side(a, b, c) >= 0)) edges.push([a, b]);
  return (twos, threes, rows) => edges.every(([a, b]) => side(a, b, [twos / rows, threes / rows]) > -1e-9);
}

// In drie kolommen bestaat elke indeling uit stroken: één grote tegel, een middelgrote met twee kleine ernaast,
// of drie kleine. Hoe meer dezelfde stroken op elkaar moeten volgen, hoe eentoniger.
function monotony(big, mid, small) {
  const row = (small - 2 * mid) / 3;
  return 5 * Math.max(0, big - 1 - mid - row) + Math.max(0, row - 1 - mid - big) + Math.max(0, mid - 2 * (big + row + 1));
}

// Volgorde van de stroken: elke soort gelijkmatig verdeeld, en zo min mogelijk twee dezelfde na elkaar
function mixBands(count) {
  const kinds = ['mid', 'row', 'big'].filter((k) => count[k]);
  const total = kinds.reduce((t, k) => t + count[k], 0);
  const used = { mid: 0, row: 0, big: 0 };
  const left = (k) => count[k] - used[k];
  const due = (k) => ((used[k] + 0.5) * total) / count[k];
  const out = [];
  while (out.length < total) {
    const last = out[out.length - 1];
    const open = kinds.filter((k) => left(k));
    const other = open.filter((k) => k !== last);
    const from = other.length ? other : open;
    const pick = from.find((k) => 2 * left(k) > total - out.length) // anders blijven er te veel van over
      || (last === 'mid' && out[out.length - 2] !== 'mid' ? open : from).reduce((a, b) => (due(b) < due(a) ? b : a));
    used[pick]++;
    out.push(pick);
  }
  return out;
}

// Drie kolommen: stroken stapelen, met de middelgrote tegel om en om links en rechts. Binnen elk formaat A-Z.
function stack(sizes) {
  const queue = { 1: [], 2: [], 3: [] };
  sizes.forEach((s, i) => queue[s].push(i));
  const big = queue[3].length, mid = queue[2].length, row = (queue[1].length - 2 * mid) / 3;
  const tiles = [];
  const put = (size, x, y) => tiles.push({ i: queue[size].shift(), size, x, y });
  let y = 0, right = false;
  for (const kind of mixBands({ big, mid, row })) {
    if (kind === 'big') { put(3, 0, y); y += 3; }
    else if (kind === 'row') { put(1, 0, y); put(1, 1, y); put(1, 2, y); y += 1; }
    else {
      if (right) { put(1, 0, y); put(2, 1, y); put(1, 0, y + 1); }
      else { put(2, 0, y); put(1, 2, y); put(1, 2, y + 1); }
      right = !right;
      y += 2;
    }
  }
  return tiles;
}

// Meer kolommen (liggend): vult steeds het bovenste, meest linkse vrije vak. Neemt zo veel mogelijk de
// eerstvolgende artiest, zet liever geen twee gelijke tegels recht onder elkaar, en stapt terug als er een gat
// zou ontstaan. Geeft null als deze formaten niet passen.
function pack(sizes, cols) {
  const queue = { 1: [], 2: [], 3: [] };
  sizes.forEach((s, i) => queue[s].push(i));
  const used = { 1: 0, 2: 0, 3: 0 };
  const sky = new Array(cols).fill(0);
  const tiles = [];
  const dead = new Set();
  let budget = 4000 + sizes.length * 20;

  const step = () => {
    const y = Math.min(...sky);
    if (tiles.length === sizes.length) return sky.every((v) => v === y);
    if (budget-- < 0) return false;
    const key = `${sky.map((v) => v - y).join()}|${used[1]}|${used[2]}`;
    if (dead.has(key)) return false;
    const x = sky.indexOf(y);
    let room = 0;
    while (room < 3 && sky[x + room] === y) room++;
    const above = tiles.find((t) => t.x === x && t.y + t.size === y)?.size;
    const next = SIZES.filter((s) => s <= room && used[s] < queue[s].length)
      .sort((a, b) => (a === above) - (b === above) || queue[a][used[a]] - queue[b][used[b]]);
    for (const s of next) {
      tiles.push({ i: queue[s][used[s]++], size: s, x, y });
      for (let k = 0; k < s; k++) sky[x + k] += s;
      if (step()) return true;
      for (let k = 0; k < s; k++) sky[x + k] -= s;
      used[s]--;
      tiles.pop();
    }
    dead.add(key);
    return false;
  };
  return step() ? tiles : null;
}
