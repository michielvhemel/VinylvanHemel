// De boeken en platen in het openingsscherm: bekende klassiekers met een eigen omslag, in de stijl van de app.
// Rechten: alle schrijvers en componisten zijn langer dan 70 jaar dood, dus het werk is rechtenvrij. De omslagen zijn
// zelf ontworpen; gebruik hier nooit het ontwerp van een bestaande uitgave, want dat kan wel beschermd zijn.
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
// Platen: zelfde opzet, maar de tekening is 100 breed en 70 hoog
const RECORDS = [
  [['De vier', 'jaargetijden'], 'Vivaldi', ['#FBEACB', '#1F5C56', '#1F5C56', '#E9B44C'], (g) => { // vier bomen
    ['#F2B8C6', '#1F5C56', '#D9573F', '#7FB6BE'].forEach((c, i) => { const x = 13 + i * 24.7; ink(g, '#5B4A87'); line(g, 3, [x, 70], [x, 34]); ink(g, c); dot(g, x, 28, 11.5); }); }],
  [['Vijfde', 'symfonie'], 'Beethoven', ['#1D1D1F', '#FBEACB', '#D9573F', '#E9B44C'], (g, a, b) => { // kort, kort, kort, lang
    ink(g, a); for (const x of [6, 23, 40]) { g.beginPath(); g.rect(x, 12, 11, 24); g.fill(); }
    ink(g, b); g.fillRect(57, 12, 38, 48); }],
  [['Het', 'zwanenmeer'], 'Tsjaikovski', ['#7FB6BE', '#0E2A42', '#FFFFFF', '#0E2A42'], (g, a, b) => { // zwaan
    ink(g, a); path(g, 'M24 50q2 14 24 14h14q24 0 28-26q-12 8-24 4q-14-4-26 6q-6-8 0-18q6-12-4-19q-10-5-16 5q8-2 10 3q2 5-3 12q-6 9-3 19z');
    ink(g, '#D9573F'); poly(g, [20, 15], [11, 21], [22, 21]);
    ink(g, b); line(g, 2.5, [8, 68], [92, 68]); }],
  [['Carmen'], 'Bizet', ['#D9573F', '#FBEACB', '#1D1D1F', '#E9B44C'], (g, a, b) => { // stier voor de zon
    ink(g, b); dot(g, 50, 36, 34);
    ink(g, a); path(g, 'M34 30q-16 0-20-20q10 10 24 8q12-4 24 0q14 2 24-8q-4 20-20 20q0 12-6 20q-1 14-10 14t-10-14q-6-8-6-20');
    ink(g, b); g.lineWidth = 2.5; ring(g, 50, 60, 5, 2.5); }],
  [['The Planets'], 'Gustav Holst', ['#2D3958', '#FBEACB', '#E9B44C', '#F2B8C6'], (g, a, b) => { // ringplaneet
    ink(g, a); dot(g, 48, 38, 20);
    g.save(); g.translate(48, 38); g.rotate(-.35); g.strokeStyle = b; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 0, 33, 9, 0, -.45, Math.PI + .45); g.stroke(); g.restore();
    ink(g, '#7FB6BE'); dot(g, 88, 14, 7); ink(g, '#D9573F'); dot(g, 10, 60, 6); ink(g, '#FBEACB'); dot(g, 14, 16, 2); dot(g, 88, 62, 2); dot(g, 70, 6, 1.6); }],
  [['Maple Leaf', 'Rag'], 'Scott Joplin', ['#E9B44C', '#1D1D1F', '#D9573F', '#1D1D1F'], (g, a, b) => { // blad op de toetsen
    ink(g, '#FBEACB'); g.fillRect(-45, 42, 175, 28);
    ink(g, b); for (let i = -3; i < 10; i++) { g.fillRect(i * 14, 42, 1.5, 28); if (![0, 3, 7].includes(i)) g.fillRect(i * 14 - 4, 42, 8, 16); }
    ink(g, a); path(g, 'M70 2l5 9 6-3-1 10 9-5 1 6 6 1-8 10 3 4-16 3 1 6-5-1v14h-3v-14l-5 1 1-6-16-3 3-4-8-10 6-1 1-6 9 5-1-10 6 3z'); }],
  [['Gymno-', 'pédies'], 'Erik Satie', ['#B9A7E0', '#1D1D1F', '#1D1D1F', '#D9573F'], (g, a, b) => { // bolhoed
    ink(g, a); path(g, 'M24 46q-2-38 26-38t26 38z'); path(g, 'M8 44q42 14 84 0q-2 14-42 14t-42-14');
    ink(g, b); path(g, 'M24 38h52v8q-26 6-52 0z'); }],
  [['Clair', 'de lune'], 'Debussy', ['#0E2A42', '#FBEACB', '#FBEACB', '#7FB6BE'], (g, a, b) => { // maan boven het water
    ink(g, a); dot(g, 62, 20, 18);
    ink(g, b); for (const [y, x, w] of [[46, 40, 44], [54, 50, 26], [62, 36, 50]]) line(g, 3.5, [x, y], [x + w, y]); }],
  [['Peer Gynt'], 'Edvard Grieg', ['#F7C9A0', '#5B4A87', '#5B4A87', '#D9573F'], (g, a, b) => { // zonsopkomst in de bergen
    ink(g, b); dot(g, 54, 32, 21);
    ink(g, '#B9A7E0'); poly(g, [30, 70], [72, 26], [120, 70]);
    ink(g, a); poly(g, [-20, 70], [28, 22], [76, 70]);
    ink(g, '#FBEACB'); poly(g, [28, 22], [18, 32], [25, 36], [30, 32], [36, 36], [38, 32]); }],
  [['Carnaval', 'der dieren'], 'Saint-Saëns', ['#1F5C56', '#FBEACB', '#B9A7E0', '#F2B8C6'], (g, a, b) => { // olifant
    ink(g, a); dot(g, 24, 28, 20); dot(g, 76, 28, 20); path(g, 'M31 26q0-22 19-22t19 22q0 14-10 20v14q0 9-9 9h-6v-7h4q2 0 2-3v-13q-19-5-19-20');
    ink(g, b); dot(g, 23, 29, 12); dot(g, 77, 29, 12);
    ink(g, '#1D1D1F'); dot(g, 41, 26, 2.5); dot(g, 59, 26, 2.5); }],
  [['Eine kleine', 'Nachtmusik'], 'Mozart', ['#5B4A87', '#F7C9A0', '#E9B44C', '#FBEACB'], (g, a, b) => { // maansikkel
    ink(g, a); path(g, 'M58 4a32 32 0 1 0 22 48a28 28 0 0 1-22-48');
    ink(g, b); star(g, 74, 22, 9); star(g, 14, 14, 6); star(g, 92, 44, 5); star(g, 12, 56, 4); }],
  [['Nocturnes'], 'Chopin', ['#F2B8C6', '#2D3958', '#2D3958', '#FBEACB'], (g, a, b) => { // vleugel
    ink(g, a); path(g, 'M12 40q2-34 30-36q18 0 22 14q4 12 24 14v10z'); g.fillRect(12, 40, 76, 10); g.fillRect(18, 50, 4, 20); g.fillRect(78, 50, 4, 20); g.fillRect(48, 50, 4, 20);
    ink(g, b); g.fillRect(16, 43, 68, 4); }],
  [['De blauwe', 'Donau'], 'Johann Strauss', ['#FBEACB', '#2D3958', '#2D3958', '#7FB6BE'], (g, a, b) => { // golven
    [[14, b], [26, a], [38, b], [50, a], [62, b]].forEach(([y, c]) => { ink(g, c); g.lineWidth = 7; g.stroke(new Path2D(`M-48 ${y}q14 -13 28 0t28 0t28 0t28 0t28 0t28 0t28 0`)); }); }],
  [['Winterreise'], 'Schubert', ['#2D3958', '#FFFFFF', '#FFFFFF', '#7FB6BE'], (g, a, b) => { // dennen in de sneeuw
    ink(g, b); for (const [x, y, k] of [[24, 20, 1], [50, 6, 1.3], [78, 24, .9]]) for (const d of [0, 11, 22]) poly(g, [x, y + d * k], [x - (9 + d * .35) * k, y + (d + 17) * k], [x + (9 + d * .35) * k, y + (d + 17) * k]);
    ink(g, a); path(g, 'M-20 60q40-12 70-4t70-2v16h-140z'); for (const [x, y] of [[8, 10], [36, 12], [68, 8], [92, 14], [6, 38], [94, 40]]) dot(g, x, y, 2); }],
  [['La traviata'], 'Verdi', ['#C8892A', '#2B2118', '#FBEACB', '#2B2118'], (g, a, b) => { // twee glazen
    for (const [x, t] of [[36, -.22], [64, .22]]) { g.save(); g.translate(x, 36); g.rotate(-t); ink(g, a); path(g, 'M-13-32h26q0 32-13 34q-13-2-13-34'); line(g, 3, [0, 0], [0, 30]); line(g, 3, [-9, 31], [9, 31]); ink(g, '#D9573F'); path(g, 'M-12-20h24q-2 18-12 19q-10-1-12-19'); g.restore(); }
    ink(g, b); star(g, 50, 2, 6); }],
  [['Schehera-', 'zade'], 'Rimski-Korsakov', ['#0E2A42', '#E9B44C', '#E9B44C', '#F2B8C6'], (g, a, b) => { // paleis
    ink(g, b); g.fillRect(30, 38, 40, 32); g.fillRect(8, 30, 8, 40); g.fillRect(84, 30, 8, 40);
    ink(g, a); path(g, 'M50 0q2 9 14 16q14 10 5 23h-38q-9-13 5-23q12-7 14-16'); path(g, 'M12 14q1 5 6 8q4 4 1 9h-14q-3-5 1-9q5-3 6-8M88 14q1 5 6 8q4 4 1 9h-14q-3-5 1-9q5-3 6-8');
    ink(g, '#0E2A42'); path(g, 'M42 70v-14q0-6 8-11q8 5 8 11v14z'); }],
  [['De noten-', 'kraker'], 'Tsjaikovski', ['#F2B8C6', '#D9573F', '#D9573F', '#1D1D1F'], (g, a, b) => { // soldaat
    ink(g, a); path(g, 'M22 70q0-14 28-14t28 14z');
    ink(g, '#FBEACB'); g.fillRect(34, 30, 32, 30);
    ink(g, b); path(g, 'M32 30v-20q0-10 18-10t18 10v20z'); dot(g, 43, 39, 2.5); dot(g, 57, 39, 2.5); path(g, 'M36 50q7-8 14-3q7-5 14 3q-8 4-14-1q-6 5-14 1');
    ink(g, '#E9B44C'); g.fillRect(32, 25, 36, 5); star(g, 50, 13, 8); }],
  [['Goldberg-', 'variaties'], 'Bach', ['#1F5C56', '#E9B44C', '#E9B44C', '#FBEACB'], (g, a, b) => { // variaties op een vorm
    for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) { const X = x * 20 + 1, Y = y * 23 + 1, k = (x + y * 2) % 4; ink(g, (x + y) % 2 ? a : b);
      if (k === 0) dot(g, X + 9, Y + 9, 9); else if (k === 1) poly(g, [X, Y + 18], [X + 18, Y + 18], [X, Y]); else if (k === 2) { g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, 18, 0, Math.PI / 2); g.fill(); } else poly(g, [X + 9, Y], [X + 18, Y + 9], [X + 9, Y + 18], [X, Y + 9]); } }],
  [['Vuurwerk-', 'muziek'], 'Händel', ['#1D1D1F', '#F7C9A0', '#D9573F', '#E9B44C'], (g, a, b) => { // vuurpijlen
    for (const [x, y, r, c] of [[34, 34, 28, b], [78, 24, 19, a], [76, 58, 11, '#B9A7E0']]) { ink(g, c); for (let i = 0; i < 12; i++) { const u = Math.cos(i * Math.PI / 6), v = Math.sin(i * Math.PI / 6); line(g, 2.5, [x + u * r * .35, y + v * r * .35], [x + u * r * .75, y + v * r * .75]); dot(g, x + u * r, y + v * r, 2); } } }],
  [['De', 'toverfluit'], 'Mozart', ['#B9A7E0', '#2D3958', '#2D3958', '#E9B44C'], (g, a, b) => { // fluit
    ink(g, a); line(g, 9, [12, 60], [84, 18]);
    ink(g, b); for (let i = 0; i < 5; i++) dot(g, 32 + i * 10, 48.3 - i * 5.83, 2.6);
    star(g, 90, 46, 9); star(g, 22, 20, 11); star(g, 52, 8, 6); star(g, 70, 62, 6); }],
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
