// De boeken in het openingsscherm: bekende klassiekers met een eigen omslag, getekend in de stijl van de app.
// Rechten: alle schrijvers zijn langer dan 70 jaar dood, dus het werk is rechtenvrij. De omslagen zijn zelf
// ontworpen; gebruik hier nooit het ontwerp van een bestaande uitgave, want dat kan wel beschermd zijn.
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const ring = (g, x, y, r, w) => { g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
const poly = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const line = (g, w, ...p) => { g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const path = (g, d) => g.fill(new Path2D(d));
const ink = (g, c) => { g.fillStyle = g.strokeStyle = c; };
const waves = (g, y, n = 3) => { for (let i = 0; i < n; i++) { g.lineWidth = 2; g.stroke(new Path2D(`M-4 ${y + i * 6}q5 -5 10 0t10 0t10 0t10 0t10 0t10 0`)); } };

// Titel per regel, schrijver, [achtergrond, letters, kleur 1, kleur 2] en de tekening: 47 breed, 46 hoog, onderaan het omslag
const BOOKS = [
  [['Max', 'Havelaar'], 'Multatuli', ['#5B4A87', '#FBEACB', '#F7C9A0', '#E9B44C'], (g, a, b) => { // koffietak
    ink(g, b); line(g, 2, [8, 42], [38, 10]);
    ink(g, a); for (const [x, y] of [[14, 28], [22, 35], [23, 18], [31, 26]]) dot(g, x, y, 4.5);
    ink(g, b); path(g, 'M38 10q-2-9 5-10q3 7-5 10M30 17q-11 0-12-8q9-1 12 8'); }],
  [['Don', 'Quichot'], 'Cervantes', ['#C8892A', '#2B2118', '#FBEACB', '#2B2118'], (g, a, b) => { // molen
    ink(g, a); poly(g, [17, 46], [20, 20], [28, 20], [31, 46]);
    ink(g, b); line(g, 2.5, [11, 7], [37, 33]); line(g, 2.5, [37, 7], [11, 33]); dot(g, 24, 20, 3); }],
  [['Hamlet'], 'Shakespeare', ['#1F5C56', '#FBEACB', '#E9B44C', '#F2B8C6'], (g, a, b) => { // kroon
    ink(g, a); poly(g, [8, 36], [6, 14], [16, 24], [23.5, 8], [31, 24], [41, 14], [39, 36]);
    ink(g, b); for (const [x, y] of [[6, 13], [23.5, 7], [41, 13]]) dot(g, x, y, 3); }],
  [['Trots en', 'vooroor-', 'deel'], 'Jane Austen', ['#F2B8C6', '#5B4A87', '#5B4A87', '#FBEACB'], (g, a, b) => { // twee silhouetten
    ink(g, a); dot(g, 15, 25, 7); path(g, 'M3 46q0-13 12-13t12 13z');
    ink(g, b); dot(g, 32, 25, 7); dot(g, 34, 17, 3.5); path(g, 'M20 46q0-13 12-13t12 13z'); }],
  [['Dracula'], 'Bram Stoker', ['#2D3958', '#FBEACB', '#E9B44C', '#1D1D1F'], (g, a, b) => { // kasteel voor de maan
    ink(g, a); dot(g, 27, 19, 16);
    ink(g, b); path(g, 'M-20 46v-6l24-6v-14l5-9 5 9v9h5v-15l5-10 5 10v15h5v-7l4-7 4 7v12l25 6v6z');
    ink(g, a); g.fillRect(22.5, 18, 3, 5); g.fillRect(7.7, 23, 2.6, 4); }],
  [['Moby', 'Dick'], 'Herman Melville', ['#0E2A42', '#FBEACB', '#FBEACB', '#7FB6BE'], (g, a, b) => { // staart in de golven
    ink(g, a); path(g, 'M20 32q2-10-1-15q-9 1-14-10q12-3 18.500 6q6.500-9 18.500-6q-5 11-14 10q-3 5-1 15z');
    ink(g, b); waves(g, 33); }],
  [['Alice in', 'Wonder-', 'land'], 'Lewis Carroll', ['#7FB6BE', '#0E2A42', '#FBEACB', '#5B4A87'], (g, a, b) => { // zakhorloge
    ink(g, b); ring(g, 23.5, 7, 3.5, 2); dot(g, 23.5, 27, 16);
    ink(g, a); dot(g, 23.5, 27, 12.5);
    ink(g, b); line(g, 2, [23.5, 19], [23.5, 27], [30, 30]); }],
  [['Franken-', 'stein'], 'Mary Shelley', ['#E9B44C', '#1F5C56', '#1F5C56', '#FBEACB'], (g, a, b) => { // bliksem
    ink(g, a); dot(g, 23.5, 23, 19);
    ink(g, b); poly(g, [27, 6], [13, 26], [22, 26], [19, 41], [34, 20], [25, 20]); }],
  [['De gedaante-', 'verwisseling'], 'Franz Kafka', ['#B9A7E0', '#2D3958', '#2D3958', '#F7C9A0'], (g, a, b) => { // kever
    ink(g, a); for (const y of [16, 25, 34]) line(g, 2, [7, y - 4], [14, y], [33, y], [40, y - 4]);
    dot(g, 23.5, 9, 5); g.beginPath(); g.ellipse(23.5, 26, 11, 16, 0, 0, 7); g.fill();
    ink(g, b); line(g, 1.6, [23.5, 13], [23.5, 40]); }],
  [['Misdaad', 'en straf'], 'Dostojevski', ['#1D1D1F', '#FBEACB', '#D9573F', '#FBEACB'], (g, a, b) => { // bijl
    ink(g, b); line(g, 3.5, [15, 42], [29, 6]);
    ink(g, a); path(g, 'M23 11l9-9q10 6 11 18l-15 2z'); }],
  [['Oorlog', 'en vrede'], 'Leo Tolstoj', ['#D9573F', '#FBEACB', '#FBEACB', '#E9B44C'], (g, a, b) => { // koepels
    ink(g, a); g.fillRect(17, 25, 13, 21); g.fillRect(4, 33, 10, 13); g.fillRect(33, 33, 10, 13);
    ink(g, b); path(g, 'M23.500 3q1 6 7 11q5 7-1 11h-12q-6-4-1-11q6-5 7-11M9 18q1 4 5 7q3 5 0 8h-10q-3-3 0-8q4-3 5-7M38 18q1 4 5 7q3 5 0 8h-10q-3-3 0-8q4-3 5-7'); }],
  [['Odyssee'], 'Homerus', ['#FBEACB', '#0E2A42', '#C8892A', '#0E2A42'], (g, a, b) => { // schip
    ink(g, a); path(g, 'M12 8h24q5 9 0 18h-24q5-9 0-18');
    ink(g, b); line(g, 2, [23.5, 3], [23.5, 32]); path(g, 'M4 27q4 4 10 4h22q5-1 7-6q1 14-9 14h-20q-9 0-10-12'); }],
  [['Jane', 'Eyre'], 'Charlotte Brontë', ['#1F5C56', '#F7C9A0', '#F7C9A0', '#E9B44C'], (g, a, b) => { // kaars
    ink(g, b); path(g, 'M23.500 2q8 9 0 15q-8-6 0-15');
    ink(g, a); g.fillRect(19, 19, 9, 19); g.fillRect(10, 38, 27, 4); }],
  [['Woeste', 'hoogten'], 'Emily Brontë', ['#2D3958', '#F7C9A0', '#B9A7E0', '#F7C9A0'], (g, a, b) => { // kale boom op de heuvel
    ink(g, a); path(g, 'M-20 46v-4q42-22 87 0v4z');
    ink(g, b); line(g, 2.5, [18, 33], [21, 20], [33, 9]); line(g, 2, [21, 20], [16, 8]); line(g, 2, [26, 15], [38, 17]); line(g, 1.6, [28, 13], [28, 4]); }],
  [['Schat-', 'eiland'], 'R.L. Stevenson', ['#F7C9A0', '#0E2A42', '#D9573F', '#0E2A42'], (g, a, b) => { // kaart met kruis
    ink(g, b); g.setLineDash([.1, 5]); line(g, 2.5, [6, 40], [12, 26], [22, 32], [28, 20]); g.setLineDash([]);
    ink(g, a); line(g, 4, [29, 6], [41, 18]); line(g, 4, [41, 6], [29, 18]); }],
  [['Oliver', 'Twist'], 'Charles Dickens', ['#0E2A42', '#E9B44C', '#E9B44C', '#FBEACB'], (g, a, b) => { // lege kom
    ink(g, a); path(g, 'M6 22h35q0 18-12 20h-11q-12-2-12-20');
    ink(g, b); line(g, 3, [27, 22], [38, 5]); }],
  [['Robinson', 'Crusoe'], 'Daniel Defoe', ['#E9B44C', '#1F5C56', '#1F5C56', '#FBEACB'], (g, a, b) => { // palmeiland
    ink(g, b); path(g, 'M4 46q19-16 39 0z');
    ink(g, a); line(g, 3, [22, 39], [26, 15]); path(g, 'M26 15q-9-9-18 1q10-3 18-1M26 15q9-10 18 1q-10-3-18-1M26 15q-9 1-11 12q5-8 11-12M26 15q9 1 10 12q-4-8-10-12M26 15q-3-9 4-13q3 7-4 13'); }],
  [['Eline', 'Vere'], 'Louis Couperus', ['#FBEACB', '#5B4A87', '#F2B8C6', '#5B4A87'], (g, a, b) => { // waaier
    for (let i = 0; i < 7; i++) { const p = Math.PI * (1.08 + i * .12), q = p + Math.PI * .12; ink(g, i % 2 ? b : a); g.beginPath(); g.moveTo(23.5, 38); g.arc(23.5, 38, 26, p, q); g.fill(); }
    ink(g, b); dot(g, 23.5, 38, 3); }],
  [['Les Misé-', 'rables'], 'Victor Hugo', ['#D9573F', '#FBEACB', '#FBEACB', '#2D3958'], (g, a, b) => { // vlag op de barricade
    ink(g, a); line(g, 2.5, [17, 36], [17, 4]); path(g, 'M18 4q8-4 13 0t11 0v15q-6 4-11 0t-13 0z');
    ink(g, b); poly(g, [-20, 46], [-20, 40], [4, 36], [13, 39], [18, 31], [27, 37], [36, 32], [67, 42], [67, 46]); }],
  [['Pinokkio'], 'Carlo Collodi', ['#7FB6BE', '#0E2A42', '#F7C9A0', '#D9573F'], (g, a, b) => { // lange neus
    ink(g, a); dot(g, 16, 28, 13); line(g, 4, [26, 28], [43, 25]);
    ink(g, b); poly(g, [3, 20], [28, 18], [14, 1]);
    ink(g, '#0E2A42'); dot(g, 20, 25, 1.8); }],
  [['Madame', 'Bovary'], 'Gustave Flaubert', ['#5B4A87', '#F2B8C6', '#F2B8C6', '#1F5C56'], (g, a, b) => { // roos
    ink(g, b); line(g, 2.5, [23.5, 24], [23.5, 45]); path(g, 'M24 40q2-9 13-9q-2 10-13 9');
    ink(g, a); dot(g, 23.5, 15, 12);
    ink(g, '#5B4A87'); ring(g, 23.5, 15, 7, 1.6); ring(g, 24.5, 15, 3, 1.6); }],
  [['Mrs', 'Dalloway'], 'Virginia Woolf', ['#C8892A', '#FBEACB', '#FBEACB', '#F2B8C6'], (g, a, b) => { // bloemen
    ink(g, a); for (const [x, y] of [[12, 16], [24, 9], [36, 17]]) line(g, 1.8, [x, y], [23.5, 45]);
    for (const [x, y] of [[12, 16], [24, 9], [36, 17]]) { ink(g, b); for (let i = 0; i < 5; i++) dot(g, x + 4.5 * Math.cos(i * 1.257), y + 4.5 * Math.sin(i * 1.257), 3.3); ink(g, '#5B4A87'); dot(g, x, y, 2.4); } }],
  [['Faust'], 'Goethe', ['#1D1D1F', '#E9B44C', '#D9573F', '#E9B44C'], (g, a, b) => { // vlam in een cirkel
    ink(g, b); ring(g, 23.5, 23, 19, 2);
    ink(g, a); path(g, 'M23 6q2 9 8 15q5 8-1 14q-7 5-14 0q-6-7 0-14q1 4 4 4q3-8 3-19'); }],
  [['Anna', 'Karenina'], 'Leo Tolstoj', ['#B9A7E0', '#1D1D1F', '#1D1D1F', '#FBEACB'], (g, a, b) => { // trein
    ink(g, b); dot(g, 13, 7, 4); dot(g, 22, 4, 3);
    ink(g, a); g.fillRect(6, 21, 24, 13); g.fillRect(27, 12, 14, 22); g.fillRect(9, 12, 6, 10); dot(g, 13, 37, 5); dot(g, 25, 37, 5); dot(g, 36, 37, 5);
    ink(g, b); g.fillRect(31, 16, 6, 7); }],
];
const FONT = '-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif';
/** Grootste letter waarbij de tekst in `room` past. */
function fit(g, lines, weight, max, room) {
  g.font = `${weight} ${max}px ${FONT}`;
  const wide = Math.max(...lines.map((l) => g.measureText(l).width)), size = Math.min(max, max * room / wide);
  g.font = `${weight} ${size}px ${FONT}`;
  return size;
}
/** Voorkant, 52 x 76. */
export function drawCover(g, i) {
  const [title, author, [paper, text, a, b], art] = BOOKS[i % BOOKS.length];
  g.fillStyle = paper; g.fillRect(0, 0, 52, 76);
  g.textBaseline = 'alphabetic'; g.fillStyle = text;
  const size = fit(g, title, 700, title.length > 2 ? 8.5 : 10.5, 39);
  let y = 4;
  for (const l of title) { y += size; g.fillText(l, 9, y); }
  const small = fit(g, [author], 500, 4.8, 39);
  g.fillText(author, 9, y += small + 2);
  // De tekening vult de ruimte onder de tekst
  const s = Math.min(1, (76 - y - 5) / 46);
  g.save(); g.beginPath(); g.rect(5, 0, 47, 76); g.clip();
  g.translate(5 + 23.5 * (1 - s), 76 - 46 * s); g.scale(s, s); art(g, a, b); g.restore();
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, 5, 76);
}
/** Rug, 16 x 76, met de titel van boven naar beneden. */
export function drawSpine(g, i) {
  const [title, , [paper, text, a]] = BOOKS[i % BOOKS.length];
  g.fillStyle = paper; g.fillRect(0, 0, 16, 76);
  g.fillStyle = a; g.fillRect(0, 5, 16, 2); g.fillRect(0, 69, 16, 2);
  const name = title.reduce((s, l) => (s.endsWith('-') ? s.slice(0, -1) + l : s ? `${s} ${l}` : l), '');
  g.save(); g.translate(8, 38); g.rotate(Math.PI / 2);
  g.fillStyle = text; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, [name], 700, 9, 56); g.fillText(name, 0, .5); g.restore();
}
