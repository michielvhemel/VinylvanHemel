// Tegelindeling voor Artiesten: vierkanten van 1, 2 of 3 vakken breed die samen precies een rechthoek vullen.
// Het aantal platen bepaalt het formaat. Past dat niet zonder gat, dan wijken de artiesten af
// waarvan het aantal platen het dichtst bij het benodigde formaat ligt.

// Aantal platen dat bij elk formaat hoort
const RANGE = { 1: [1, 2], 2: [3, 5], 3: [6, Infinity] };
const SIZES = [1, 2, 3];
const off = (count, size) => Math.max(RANGE[size][0] - count, count - RANGE[size][1], 0);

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
      const tiles = pack(sizes, c);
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
  const sums = {};
  for (const s of SIZES) {
    sums[s] = [[0, 0]];
    order.forEach((i, k) => {
      const d = off(counts[i], s), [cost, moved] = sums[s][k];
      sums[s].push([cost + d, moved + (d ? 1 : 0)]);
    });
  }
  const fits = rowTest(cols);
  const list = [];
  for (let big = 0; big <= n; big++) {
    for (let mid = 0; big + mid <= n; mid++) {
      const small = n - big - mid;
      const area = 9 * big + 4 * mid + small;
      if (area % cols || !fits(2 * mid, 3 * big, area / cols)) continue;
      const total = (k) => sums[3][big][k] + sums[2][big + mid][k] - sums[2][big][k] + sums[1][n][k] - sums[1][big + mid][k];
      list.push({ big, mid, cost: total(0), moved: total(1) });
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

// Vult steeds het bovenste, meest linkse vrije vak. Neemt zo veel mogelijk de eerstvolgende artiest en
// stapt terug als er een gat zou ontstaan. Geeft null als deze formaten niet passen.
function pack(sizes, cols) {
  const queue = { 1: [], 2: [], 3: [] };
  sizes.forEach((s, i) => queue[s].push(i));
  const used = { 1: 0, 2: 0, 3: 0 };
  const sky = new Array(cols).fill(0);
  const tiles = [];
  const dead = new Set();
  let budget = 4000 + sizes.length * 20;

  const step = (lastMid) => {
    const y = Math.min(...sky);
    if (tiles.length === sizes.length) return sky.every((v) => v === y);
    if (budget-- < 0) return false;
    const key = `${sky.map((v) => v - y).join()}|${used[1]}|${used[2]}`;
    if (dead.has(key)) return false;
    const x = sky.indexOf(y);
    let room = 0;
    while (room < 3 && sky[x + room] === y) room++;
    const next = SIZES.filter((s) => s <= room && used[s] < queue[s].length)
      .sort((a, b) => queue[a][used[a]] - queue[b][used[b]]);
    // Wissel middelgrote tegels links en rechts af, dat oogt speelser
    if (next[0] === 2 && x === lastMid && room === 3 && next.includes(1)) next.unshift(...next.splice(next.indexOf(1), 1));
    for (const s of next) {
      tiles.push({ i: queue[s][used[s]++], size: s, x, y });
      for (let k = 0; k < s; k++) sky[x + k] += s;
      if (step(s === 2 ? x : lastMid)) return true;
      for (let k = 0; k < s; k++) sky[x + k] -= s;
      used[s]--;
      tiles.pop();
    }
    dead.add(key);
    return false;
  };
  return step(-1) ? tiles : null;
}
