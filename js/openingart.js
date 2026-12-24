// De boeken en platen in het openingsscherm, met eigen omslagen in de stijl van de app.
// Boeken: bekende klassiekers van schrijvers die langer dan 70 jaar dood zijn, dus rechtenvrij.
// Platen: verzonnen artiesten, als knipoog naar echte. Alles is zelf ontworpen: gebruik hier nooit het ontwerp van een
// bestaande uitgave, en ook geen logo, portret of herkenbaar beeld van een echte artiest.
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

const star = (g, x, y, r) => path(g, `M${x} ${y - r}q${r * .15} ${r * .85} ${r} ${r}q${-r * .85} ${r * .15} ${-r} ${r}q${-r * .15} ${-r * .85} ${-r} ${-r}q${r * .85} ${-r * .15} ${r} ${-r}`);
// Artiest per regel, album, kleuren zoals bij de boeken, en de tekening: 100 breed en 70 hoog
const RECORDS = [
  [['Billie', 'Eyelash'], 'Bad Eye', ['#7FB6BE', '#1D1D1F', '#FFFFFF', '#1D1D1F'], (g, a, b) => { // oog met wimpers
    ink(g, b); for (const [x, y, X, Y] of [[20, 32, 9, 20], [32, 23, 25, 8], [50, 19, 50, 2], [68, 23, 75, 8], [80, 32, 91, 20]]) line(g, 4, [x, y], [X, Y]);
    ink(g, a); path(g, 'M10 42q40-46 80 0q-40 40-80 0'); ink(g, '#1F5C56'); dot(g, 50, 41, 15); ink(g, b); dot(g, 50, 41, 7); ink(g, a); dot(g, 55, 36, 3); }],
  [['Funs ’n', 'Roses'], 'Welcome to the Jumble', ['#1D1D1F', '#FBEACB', '#D9573F', '#1F5C56'], (g, a, b) => { // roos met feesthoed
    ink(g, b); line(g, 4, [50, 44], [50, 70]); path(g, 'M51 64q4-15 22-14q-3 15-22 14M49 60q-4-13-20-12q3 13 20 12');
    ink(g, a); dot(g, 50, 32, 17); ink(g, '#1D1D1F'); ring(g, 50, 33, 10, 2); ring(g, 51, 33, 4.5, 2);
    ink(g, '#E9B44C'); poly(g, [38, 19], [62, 19], [50, 1]); ink(g, '#F2B8C6'); dot(g, 50, 2, 3); }],
  [['Tailor', 'Swift'], 'Knip It Off', ['#B9A7E0', '#2D3958', '#2D3958', '#D9573F'], (g, a, b) => { // schaar
    ink(g, a); line(g, 6, [30, 52], [74, 10]); line(g, 6, [30, 18], [74, 60]);
    ink(g, b); ring(g, 23, 58, 9, 5); ring(g, 23, 12, 9, 5); ink(g, '#FBEACB'); dot(g, 48, 35, 2.5);
    g.setLineDash([5, 5]); line(g, 2, [62, 35], [100, 35]); g.setLineDash([]); }],
  [['Coldplate'], 'Viva la Pizza', ['#0E2A42', '#FBEACB', '#E9B44C', '#D9573F'], (g, a, b) => { // punt pizza
    ink(g, a); poly(g, [18, 14], [82, 14], [50, 70]); ink(g, '#C8892A'); line(g, 10, [18, 12], [82, 12]);
    ink(g, b); for (const [x, y] of [[36, 26], [58, 27], [48, 44]]) dot(g, x, y, 6); ink(g, '#1F5C56'); for (const [x, y] of [[47, 24], [57, 39], [47, 56]]) dot(g, x, y, 2.2); }],
  [['Fred', 'Sheeran'], 'Shape of Stew', ['#E9B44C', '#1F5C56', '#1F5C56', '#FBEACB'], (g, a, b) => { // stoofpan
    ink(g, b); for (const x of [36, 50, 64]) { g.lineWidth = 3; g.lineCap = 'round'; g.stroke(new Path2D(`M${x} 18q-5-5 0-9t0-9`)); }
    ink(g, a); g.fillRect(20, 32, 60, 5); dot(g, 50, 28, 4); path(g, 'M23 40h54v18q0 12-12 12h-30q-12 0-12-12z'); g.fillRect(12, 44, 76, 6); }],
  [['Bruno Maïs'], 'Popcorn Funk', ['#5B4A87', '#FBEACB', '#E9B44C', '#1F5C56'], (g, a, b) => { // maiskolf met zonnebril
    ink(g, a); path(g, 'M32 70v-44q0-26 18-26t18 26v44z'); ink(g, '#C8892A'); for (let y = 0; y < 6; y++) for (let x = 0; x < 3; x++) dot(g, 41 + x * 9, 9 + y * 10, 2.2);
    ink(g, b); path(g, 'M50 70q-4-30-32-34q0 30 14 34zM50 70q4-30 32-34q0 30-14 34z');
    ink(g, '#1D1D1F'); g.fillRect(31, 20, 38, 3); path(g, 'M32 20h16v5q0 8-8 8t-8-8zM52 20h16v5q0 8-8 8t-8-8z'); }],
  [['Lady', 'Gouda'], 'Cheese Face', ['#D9573F', '#FBEACB', '#E9B44C', '#C8892A'], (g, a, b) => { // stuk kaas
    ink(g, a); poly(g, [8, 34], [70, 6], [92, 34]); ink(g, '#F3CB74'); g.fillRect(8, 34, 84, 34);
    ink(g, b); dot(g, 28, 48, 6); dot(g, 74, 56, 7); dot(g, 52, 44, 4); dot(g, 48, 61, 4); dot(g, 62, 23, 4); }],
  [['Daft', 'Plank'], 'One More Shelf', ['#FBEACB', '#2D3958', '#C8892A', '#2D3958'], (g, a, b) => { // boekenplank
    ink(g, a); g.fillRect(6, 52, 88, 7); ink(g, b); poly(g, [18, 59], [26, 59], [18, 69]); poly(g, [82, 59], [74, 59], [82, 69]);
    [['#5B4A87', 14, 36], ['#D9573F', 25, 42], ['#1F5C56', 36, 32]].forEach(([c, x, h]) => { ink(g, c); g.fillRect(x, 52 - h, 9, h); });
    g.save(); g.translate(49, 52); g.rotate(-.24); ink(g, '#E9B44C'); g.fillRect(0, -38, 9, 38); g.restore(); ink(g, '#1D1D1F'); dot(g, 78, 38, 14); ink(g, '#F2B8C6'); dot(g, 78, 38, 5); }],
  [['Harry', 'Tiles'], 'Watermelon Shower', ['#F2B8C6', '#1F5C56', '#1F5C56', '#FBEACB'], (g, a, b) => { // tegels en een douche
    for (let y = 0; y < 5; y++) for (let x = -2; x < 9; x++) { g.fillStyle = (x + y) & 1 ? '#F7C9D3' : '#FBEACB'; g.fillRect(x * 16 - 6, y * 16 - 6, 14.5, 14.5); }
    ink(g, a); g.lineWidth = 4; g.stroke(new Path2D('M78 70v-54q0-12-14-12t-14 12')); path(g, 'M36 26q0-12 14-12t14 12z');
    ink(g, '#D9573F'); for (const [x, y] of [[40, 34], [50, 34], [60, 34], [36, 46], [50, 46], [64, 46], [33, 58], [50, 58], [67, 58]]) line(g, 3, [x, y], [x + (x - 50) * .1, y + 4]); }],
  [['Dua Lepel'], 'Don’t Stir Now', ['#2D3958', '#F7C9A0', '#F7C9A0', '#D9573F'], (g, a, b) => { // twee lepels
    for (const [x, t] of [[36, -.35], [64, .35]]) { g.save(); g.translate(x, 36); g.rotate(t); ink(g, a); g.beginPath(); g.ellipse(0, -18, 11, 15, 0, 0, 7); g.fill(); line(g, 5, [0, -4], [0, 32]); ink(g, '#E3A97A'); g.beginPath(); g.ellipse(0, -18, 7, 11, 0, 0, 7); g.fill(); g.restore(); } }],
  [['The', 'Weekday'], 'Blinding Mondays', ['#E9B44C', '#1D1D1F', '#D9573F', '#1D1D1F'], (g, a, b) => { // wekker
    ink(g, b); line(g, 5, [34, 58], [28, 68]); line(g, 5, [66, 58], [72, 68]); ink(g, a); dot(g, 30, 14, 10); dot(g, 70, 14, 10); dot(g, 50, 38, 28);
    ink(g, '#FBEACB'); dot(g, 50, 38, 21); ink(g, b); line(g, 3.5, [50, 24], [50, 38], [60, 44]); }],
  [['Fleetwood', 'Mok'], 'Go Your Own Tea', ['#1F5C56', '#FBEACB', '#FBEACB', '#D9573F'], (g, a, b) => { // mok met theezakje
    ink(g, a); ring(g, 74, 40, 12, 6); path(g, 'M26 18h46v38q0 14-14 14h-18q-14 0-14-14z'); ink(g, '#C8892A'); g.fillRect(30, 18, 38, 5);
    ink(g, b); line(g, 2, [42, 18], [42, 38]); g.fillRect(35, 38, 14, 15); }],
  [['AC/WC'], 'Thunderflush', ['#B9A7E0', '#1D1D1F', '#FFFFFF', '#5B4A87'], (g, a, b) => { // wc-rol
    ink(g, '#E9E3F2'); g.fillRect(62, 22, 26, 48); ink(g, a); g.fillRect(26, 4, 46, 44); g.beginPath(); g.ellipse(72, 26, 16, 22, 0, 0, 7); g.fill(); ink(g, '#E9E3F2'); g.beginPath(); g.ellipse(26, 26, 10, 22, 0, 0, 7); g.fill();
    ink(g, b); g.beginPath(); g.ellipse(72, 26, 6, 9, 0, 0, 7); g.fill(); g.setLineDash([4, 4]); line(g, 1.6, [64, 58], [86, 58]); g.setLineDash([]); }],
  [['Metalpaca'], 'Nothing Else Fluffs', ['#1D1D1F', '#FBEACB', '#FBEACB', '#C8892A'], (g, a, b) => { // alpaca
    ink(g, a); path(g, 'M36 14l-3-15 10 10zM64 14l3-15-10 10z'); for (const [x, y, q] of [[40, 14, 10], [50, 9, 11], [60, 14, 10], [36, 28, 10], [64, 28, 10], [36, 46, 13], [64, 46, 13], [32, 64, 14], [68, 64, 14], [50, 60, 20]]) dot(g, x, y, q);
    ink(g, '#F7C9A0'); g.beginPath(); g.ellipse(50, 31, 13, 15, 0, 0, 7); g.fill(); ink(g, '#1D1D1F'); dot(g, 44, 26, 2.4); dot(g, 56, 26, 2.4); path(g, 'M46 35h8l-4 4z'); line(g, 1.6, [46, 42], [54, 42]); }],
  [['Red Hot', 'Silly Peppers'], 'Under the Fridge', ['#F7C9A0', '#D9573F', '#D9573F', '#1F5C56'], (g, a, b) => { // peper met tong
    ink(g, a); path(g, 'M22 10q26-10 34 12q8 26 36 34q-34 20-58-6q-16-18-12-40'); ink(g, b); path(g, 'M18 14q8-14 28-4q-6 10-28 4'); g.lineWidth = 5; g.stroke(new Path2D('M30 8q-2-8-10-10'));
    ink(g, '#FFFFFF'); dot(g, 34, 26, 6); dot(g, 48, 24, 6); ink(g, '#1D1D1F'); dot(g, 36, 27, 2.6); dot(g, 46, 25, 2.6); path(g, 'M36 38q8 6 17-3q3 13-6 14q-8 0-11-11'); ink(g, '#F2B8C6'); path(g, 'M43 43q5 1 8-3q5 14-2 15q-6 0-6-12'); }],
  [['Snoep', 'Dogg'], 'Drop It Like It’s Drop', ['#5B4A87', '#F2B8C6', '#F2B8C6', '#1D1D1F'], (g, a, b) => { // snoepje en drop
    ink(g, a); dot(g, 38, 30, 17); poly(g, [24, 30], [4, 16], [4, 44]); poly(g, [52, 30], [72, 16], [72, 44]); ink(g, '#D9573F'); g.lineWidth = 4; g.stroke(new Path2D('M30 16q12 14 0 28M42 14q12 16 0 32'));
    ink(g, b); poly(g, [80, 40], [94, 54], [80, 68], [66, 54]); ink(g, '#8E8E93'); line(g, 1.6, [80, 46], [88, 54]); }],
  [['Eminemmer'], 'Lose Your Mop', ['#7FB6BE', '#0E2A42', '#D9573F', '#0E2A42'], (g, a, b) => { // emmer met sop
    ink(g, b); line(g, 4, [66, 20], [79, 1]); ink(g, '#FFFFFF'); for (const [x, y, q] of [[34, 20, 9], [48, 15, 11], [62, 20, 9], [24, 6, 3.5]]) dot(g, x, y, q);
    ink(g, a); poly(g, [22, 24], [78, 24], [70, 70], [30, 70]); ink(g, '#B8432E'); g.fillRect(20, 22, 60, 7); g.strokeStyle = b; g.lineWidth = 2.5; g.stroke(new Path2D('M24 28q26 34 52 0')); }],
  [['Beyon-', 'cake'], 'Single Layers', ['#F2B8C6', '#5B4A87', '#5B4A87', '#FBEACB'], (g, a, b) => { // taart
    ink(g, '#D9573F'); dot(g, 50, 4, 5); ink(g, b); g.fillRect(34, 10, 32, 18); g.fillRect(24, 28, 52, 20); g.fillRect(14, 48, 72, 22);
    ink(g, a); for (const [x, y, w] of [[34, 10, 4], [24, 28, 6.5], [14, 48, 9]]) for (let i = 0; i < 8; i++) { g.fillRect(x + i * w, y, w + .3, 5); if (i % 2) dot(g, x + (i + .5) * w, y + 5, w / 2); } }],
  [['Baabaa'], 'Dancing Sheep', ['#1F5C56', '#FBEACB', '#FFFFFF', '#1D1D1F'], (g, a, b) => { // dansend schaap
    ink(g, b); line(g, 5, [42, 50], [34, 68]); line(g, 5, [62, 50], [76, 62]); ink(g, a); for (const [x, y, q] of [[38, 40, 13], [50, 32, 14], [64, 34, 13], [70, 44, 10], [54, 46, 14]]) dot(g, x, y, q);
    ink(g, b); g.beginPath(); g.ellipse(28, 28, 9, 12, .4, 0, 7); g.fill(); line(g, 5, [36, 20], [43, 17]); ink(g, a); dot(g, 27, 18, 6); dot(g, 25, 27, 2); ink(g, '#E9B44C'); star(g, 84, 14, 9); star(g, 12, 54, 6); star(g, 60, 6, 5); }],
  [['David', 'Bowtie'], 'Space Knottity', ['#C8892A', '#FBEACB', '#D9573F', '#1D1D1F'], (g, a, b) => { // strikje in de ruimte
    ink(g, a); path(g, 'M50 34l-34-20q-7 20 0 40zM50 34l34-20q7 20 0 40z'); ink(g, '#B8432E'); path(g, 'M43 24h14q3 10 0 20h-14q-3-10 0-20'); ink(g, '#FBEACB'); for (const [x, y] of [[24, 28], [34, 36], [23, 42], [76, 28], [66, 36], [77, 42]]) dot(g, x, y, 2.6); star(g, 50, 6, 6); star(g, 94, 62, 5); star(g, 8, 64, 5); }],
];
const FONT = '-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif';
/** Grootste letter waarbij de tekst in `room` past. */
function fit(g, lines, weight, max, room) {
  g.font = `${weight} ${max}px ${FONT}`;
  const wide = Math.max(...lines.map((l) => g.measureText(l).width)), size = Math.min(max, max * room / wide);
  g.font = `${weight} ${size}px ${FONT}`;
  return size;
}
/** Voorkant van een boek, 52 x 76. */
export function drawBook(g, i) {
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
/** Rug van een boek, 16 x 76, met de titel van boven naar beneden. */
export function drawSpine(g, i) {
  const [title, , [paper, text, a]] = BOOKS[i % BOOKS.length];
  g.fillStyle = paper; g.fillRect(0, 0, 16, 76);
  g.fillStyle = a; g.fillRect(0, 5, 16, 2); g.fillRect(0, 69, 16, 2);
  const name = title.reduce((s, l) => (s.endsWith('-') ? s.slice(0, -1) + l : s ? `${s} ${l}` : l), '');
  g.save(); g.translate(8, 38); g.rotate(Math.PI / 2);
  g.fillStyle = text; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, [name], 700, 9, 56); g.fillText(name, 0, .5); g.restore();
}
/** Platenhoes, 111 x 111. */
export function drawSleeve(g, i) {
  const [title, artist, [paper, text, a, b], art] = RECORDS[i % RECORDS.length];
  g.fillStyle = paper; g.fillRect(0, 0, 111, 111);
  g.textBaseline = 'alphabetic'; g.fillStyle = text;
  const size = fit(g, title, 700, 18, 93);
  let y = 7;
  for (const l of title) { y += size; g.fillText(l, 9, y); }
  const small = fit(g, [artist], 500, 9.5, 93);
  g.fillText(artist, 9, y += small + 3);
  const s = Math.min(1, (111 - y - 8) / 70);
  g.translate(55.5 - 50 * s, 111 - 70 * s); g.scale(s, s); art(g, a, b);
}
