// Construye .xlsx mínimos (y ZIP hostiles) para las pruebas. Datos inventados.
'use strict';
const zlib = require('node:zlib');

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';

// parts: { nombre: contenido | { data, method, flags, unpacked, crc } }
function zip(parts) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, value] of Object.entries(parts)) {
    const options = typeof value === 'string' || Buffer.isBuffer(value) ? { data: value } : value;
    const data = Buffer.from(options.data);
    const method = options.method ?? 8;
    const packed = method === 8 ? zlib.deflateRawSync(data) : data;
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0);
    fields.writeUInt16LE(options.flags ?? 0, 2);
    fields.writeUInt16LE(method, 4);
    fields.writeUInt32LE(options.crc ?? zlib.crc32(data), 10);
    fields.writeUInt32LE(packed.length, 14);
    fields.writeUInt32LE(options.unpacked ?? data.length, 18);
    fields.writeUInt16LE(Buffer.byteLength(name), 22);
    const head = Buffer.alloc(4);
    head.writeUInt32LE(0x04034b50);
    local.push(head, fields, Buffer.from(name), packed);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20, 4);
    fields.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, Buffer.from(name));
    offset += 30 + Buffer.byteLength(name) + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Filas de valores JS: los números son celdas numéricas y los textos, cadenas en línea.
const sheetData = (rows) => rows.map((row) => `<row>${row.map((v) => (v === null ? '<c/>'
  : typeof v === 'number' ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t>${escape(v)}</t></is></c>`)).join('')}</row>`).join('');

const worksheet = (data, { before = '', after = '' } = {}) =>
  `<worksheet xmlns="${MAIN}">${before}<sheetData>${data}</sheetData>${after}</worksheet>`;

const relationships = (list) => `<Relationships xmlns="${PKG}">${list.map(([id, type, target]) =>
  `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

// Libro con una hoja. «rows» (valores) o «data» (XML de las filas) o «sheet» (XML de la hoja entera).
function workbook({ rows, data, sheet, before, after, strings, styles, calc = '', parts = {} }) {
  const links = [['rId1', 'worksheet', 'worksheets/sheet1.xml']];
  const files = {};
  if (strings !== undefined) {
    links.push(['rId2', 'sharedStrings', 'sharedStrings.xml']);
    files['xl/sharedStrings.xml'] = `<sst xmlns="${MAIN}">${strings}</sst>`;
  }
  if (styles !== undefined) {
    links.push(['rId3', 'styles', '/xl/styles.xml']);
    files['xl/styles.xml'] = `<styleSheet xmlns="${MAIN}">${styles}</styleSheet>`;
  }
  return zip({
    '_rels/.rels': relationships([['rId1', 'officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="Hoja1" sheetId="1" r:id="rId1"/></sheets>${calc}</workbook>`,
    'xl/_rels/workbook.xml.rels': relationships(links),
    'xl/worksheets/sheet1.xml': sheet ?? worksheet(data ?? sheetData(rows), { before, after }),
    ...files,
    ...parts,
  });
}

module.exports = { zip, workbook, worksheet, sheetData, relationships, MAIN, REL };
