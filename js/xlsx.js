// Kleine .xlsx-schrijver en -lezer (Office Open XML) met fflate, inclusief afbeeldingen.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const col = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

// Excel leest _x000D_ als stuurteken; staat dat letterlijk in een tekst, dan hoort er een extra laag omheen
const text = (s) => esc(String(s).replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_'));
const untext = (s) => s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, x) => String.fromCharCode(parseInt(x, 16)));

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DRAW = 'http://schemas.openxmlformats.org/drawingml/2006';
const EMU = 9525; // per pixel

// Celopmaak: volgnummer = plek in cellXfs hieronder
const STYLES = { head: 1, eigen: 2, extra: 3, app: 4, text: 5, date: 6, money: 7, code: 8, wrap: 9, int: 10 };
const stylesXml = () => {
  const fills = ['FFFDF7E9', 'FFF7DFA8', 'FFE6DFF5', 'FFEDEDF0'].map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('');
  const font = (extra, color = '') => `<font>${extra}<sz val="11"/>${color}<name val="Calibri"/></font>`;
  const xf = (num, f, fill, align = '') => `<xf numFmtId="${num}" fontId="${f}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"${align ? ' applyAlignment="1"' : ''}><alignment vertical="center"${align}/></xf>`;
  return `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/></numFmts>`
    + `<fonts count="3">${font('')}${font('<b/>')}${font('', '<color rgb="FF8E8E93"/>')}</fonts>`
    + `<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills}</fills>`
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="11">${xf(0, 0, 0)}${xf(0, 1, 2)}${xf(0, 1, 3)}${xf(0, 1, 4)}${xf(0, 2, 5)}${xf(49, 0, 0)}${xf(164, 0, 0, ' horizontal="left"')}${xf(4, 0, 0, ' horizontal="left"')}${xf(49, 2, 0, ' horizontal="fill"')}${xf(0, 0, 0, ' wrapText="1"')}${xf(0, 0, 0, ' horizontal="left"')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
};

function sheetXml({ rows, widths, heads = [], styles = [], rowHeight, filter }, hasPics) {
  const cols = `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}"${STYLES[styles[i]] ? ` style="${STYLES[styles[i]]}"` : ''} customWidth="1"/>`).join('')}</cols>`;
  const body = rows.map((r, ri) => `<row r="${ri + 1}"${rowHeight && ri ? ` ht="${rowHeight}" customHeight="1"` : ''}>${r.map((v, ci) => {
    const ref = col(ci) + (ri + 1);
    const n = ri === 0 ? STYLES[heads[ci]] || STYLES.head : STYLES[styles[ci]];
    const st = n ? ` s="${n}"` : '';
    if (v == null || v === '') return `<c r="${ref}"${st}/>`;
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${text(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${body}</sheetData>${
    filter && rows.length > 1 ? `<autoFilter ref="A1:${col(filter - 1)}${rows.length}"/>` : ''}<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>${hasPics ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
}

/** Breedte, hoogte en soort van een JPEG of PNG; null bij iets anders. */
export function imageInfo(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length > 24 && v.getUint32(0) === 0x89504e47) return { ext: 'png', w: v.getUint32(16), h: v.getUint32(20) };
  if (u8.length < 4 || v.getUint16(0) !== 0xffd8) return null;
  for (let i = 2; i + 9 < u8.length;) {
    if (u8[i] !== 0xff) return null;
    const m = u8[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { ext: 'jpeg', w: v.getUint16(i + 7), h: v.getUint16(i + 5) };
    i += 2 + v.getUint16(i + 2);
  }
  return null;
}

const PIC = 76; // hoogte in beeld; het plaatje zelf houdt zijn volle scherpte
function drawingXml(pics) {
  return `${HEAD}<xdr:wsDr xmlns:xdr="${DRAW}/spreadsheetDrawing" xmlns:a="${DRAW}/main" xmlns:r="${REL}">${pics.map((p, i) => {
    const k = Math.min(PIC / p.w, PIC / p.h);
    const cx = Math.round(p.w * k * EMU), cy = Math.round(p.h * k * EMU);
    return `<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>${4 * EMU}</xdr:colOff><xdr:row>${p.row}</xdr:row><xdr:rowOff>${4 * EMU}</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 2}" name="${esc(p.name)}" descr="${esc(p.alt)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
  }).join('')}</xdr:wsDr>`;
}

const relsXml = (list) => `${HEAD}<Relationships xmlns="${PKG}">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

/**
 * sheets: [{ name, rows: [[...kop], [...]], widths, heads?, styles?, rowHeight?, filter?, pics? }] -> Uint8Array
 * pics: [{ row, name, alt, data, ext, w, h }], row telt vanaf 0 en het plaatje staat in de eerste kolom.
 */
export function buildXlsx(sheets) {
  const { zipSync, strToU8 } = window.fflate;
  const files = { '[Content_Types].xml': null }, types = []; // hoort vooraan in het bestand
  const part = (path, xml, type) => { files[path] = strToU8(xml); if (type) types.push(`<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`); };
  part('xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`, 'spreadsheetml.sheet.main');
  part('xl/_rels/workbook.xml.rels', relsXml([...sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']]));
  part('xl/styles.xml', stylesXml(), 'spreadsheetml.styles');
  part('_rels/.rels', relsXml([['officeDocument', 'xl/workbook.xml']]));
  let media = 0;
  sheets.forEach((s, i) => {
    const n = i + 1, pics = s.pics || [];
    part(`xl/worksheets/sheet${n}.xml`, sheetXml(s, pics.length), 'spreadsheetml.worksheet');
    if (!pics.length) return;
    part(`xl/worksheets/_rels/sheet${n}.xml.rels`, relsXml([['drawing', `../drawings/drawing${n}.xml`]]));
    part(`xl/drawings/drawing${n}.xml`, drawingXml(pics), 'drawing');
    part(`xl/drawings/_rels/drawing${n}.xml.rels`, relsXml(pics.map((p) => {
      const name = `image${++media}.${p.ext}`;
      files[`xl/media/${name}`] = [p.data, { level: 0 }];
      return ['image', `../media/${name}`];
    })));
  });
  files['[Content_Types].xml'] = strToU8(`${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>${types.join('')}</Types>`);
  return zipSync(files, { level: 6 });
}

// ---------- Lezen ----------
const tags = (el, name) => [...el.getElementsByTagNameNS('*', name)];
const attr = (el, name) => el.getAttribute(name) ?? [...el.attributes].find((a) => a.localName === name)?.value;
const colIndex = (ref) => [...ref.replace(/[^A-Z]/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
// Tekst van een cel, zonder uitspraakhulp (rPh) die Excel er soms bij zet
const richText = (el) => untext(tags(el, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join(''));

/**
 * files: uitgepakte zip. Geeft { date1904, sheets: [{ name, rows, pics }] }; rows zijn arrays op kolomplek,
 * pics: [{ name, row, data }]. Werkt ook op bestanden die Excel, Numbers of LibreOffice opnieuw bewaard heeft.
 */
export function readXlsx(files) {
  const { strFromU8 } = window.fflate;
  const xml = (path) => (files[path] ? new DOMParser().parseFromString(strFromU8(files[path]), 'application/xml') : null);
  const rels = (path) => {
    const cut = path.lastIndexOf('/') + 1, dir = path.slice(0, cut);
    const doc = xml(`${dir}_rels/${path.slice(cut)}.rels`);
    return new Map((doc ? tags(doc, 'Relationship') : []).filter((r) => r.getAttribute('TargetMode') !== 'External').map((r) => {
      const t = r.getAttribute('Target');
      return [r.getAttribute('Id'), { type: r.getAttribute('Type').split('/').pop(), path: decodeURIComponent(new URL(t, `http://x/${dir}`).pathname.slice(1)) }];
    }));
  };
  const main = [...rels('').values()].find((r) => r.type === 'officeDocument')?.path || 'xl/workbook.xml';
  const wb = xml(main);
  if (!wb) throw new Error('geen werkmap');
  const wbRels = rels(main);
  const strings = [...wbRels.values()].find((r) => r.type === 'sharedStrings');
  const shared = strings ? tags(xml(strings.path), 'si').map(richText) : [];

  const cell = (c) => {
    const t = c.getAttribute('t');
    if (t === 'inlineStr') return richText(c);
    const v = tags(c, 'v')[0]?.textContent;
    if (v == null || v === '' || t === 'e') return '';
    if (t === 's') return shared[+v] ?? '';
    if (t === 'str') return untext(v);
    if (t === 'b') return v === '1';
    if (t === 'd') return v;
    return Number(v);
  };
  const sheets = tags(wb, 'sheet').map((s) => {
    const path = wbRels.get([...s.attributes].find((a) => a.localName === 'id')?.value)?.path;
    const doc = path && xml(path);
    if (!doc) return null;
    const rows = [];
    let next = 0;
    for (const r of tags(doc, 'row')) {
      const at = r.hasAttribute('r') ? +r.getAttribute('r') - 1 : next;
      next = at + 1;
      const out = [];
      let ci = 0;
      for (const c of tags(r, 'c')) {
        if (c.hasAttribute('r')) ci = colIndex(c.getAttribute('r'));
        out[ci++] = cell(c);
      }
      rows[at] = out;
    }
    const pics = [];
    for (const d of [...rels(path).values()].filter((r) => r.type === 'drawing')) {
      const media = rels(d.path), dx = xml(d.path);
      for (const p of dx ? tags(dx, 'pic') : []) {
        const blip = tags(p, 'blip')[0];
        const data = blip && files[media.get(attr(blip, 'embed'))?.path];
        const from = p.parentNode.localName.endsWith('Anchor') ? tags(p.parentNode, 'from')[0] : null;
        if (data) pics.push({ name: tags(p, 'cNvPr')[0]?.getAttribute('name') || '', row: from ? +tags(from, 'row')[0].textContent : -1, data });
      }
    }
    return { name: s.getAttribute('name') || '', rows, pics };
  }).filter(Boolean);
  const pr = tags(wb, 'workbookPr')[0]?.getAttribute('date1904');
  return { date1904: pr === '1' || pr === 'true', sheets };
}
