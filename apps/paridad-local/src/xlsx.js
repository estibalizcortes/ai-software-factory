// Lectura de libros .xlsx (ZIP + OOXML) sin dependencias. Script clásico: file:// y require() en Node.
// El fichero es entrada no fiable: todo tamaño se limita y, ante la duda, no se lee nada.
(function (root) {
  'use strict';
  if (typeof require === 'function') {
    require('./csv.js');
    require('./xml.js');
  }
  const P = root.Paridad;

  const MAX_UNZIPPED = 100 * 1024 * 1024; // suma de las partes que se descomprimen
  const MAX_ENTRIES = 2000;
  const MAX_COLUMNS = 200;
  const MAX_STRINGS = 500000;
  const MAX_TEXT = 1000; // caracteres por celda leída
  const EXCEL_ROWS = 1048576;
  const EXCEL_COLUMNS = 16384;

  class XlsxError extends Error {
    constructor(message) {
      super(message);
      this.name = 'XlsxError';
    }
  }
  const fail = (message) => { throw new XlsxError(message); };
  const corrupt = () => fail('El fichero .xlsx está dañado o incompleto: ábrelo en tu hoja de cálculo y guárdalo de nuevo.');
  const notWorkbook = () => fail('El archivo comprimido no es un libro .xlsx (¿.ods, .xlsb, .docx…?): guárdalo como «Libro de Excel (.xlsx)» o CSV.');
  const tooBig = () => fail('El libro supera los 100 MB al descomprimirse.');

  // ---------- ZIP ----------

  const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // El límite se mide sobre lo que sale, sin creer los tamaños de la cabecera. Se alimenta en trozos
  // pequeños: 16 KB no pueden crecer más de unos 17 MB antes de volver a comprobarlo.
  async function inflate(data, limit) {
    let decompressor;
    try {
      decompressor = new DecompressionStream('deflate-raw');
    } catch {
      fail('Este navegador no puede abrir ficheros .xlsx: actualízalo o guarda la hoja como CSV.');
    }
    let at = 0;
    const source = new ReadableStream({
      pull(controller) {
        if (at < data.length) controller.enqueue(data.slice(at, (at += 16384)));
        else controller.close();
      },
    });
    const chunks = [];
    let size = 0;
    try {
      const reader = source.pipeThrough(decompressor).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) {
          reader.cancel().catch(() => {});
          tooBig();
        }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof XlsxError) throw error;
      corrupt();
    }
    const out = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  // Devuelve { has(nombre), read(nombre) }. Los nombres de parte no distinguen mayúsculas.
  function openZip(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = (o) => view.getUint16(o, true);
    const u32 = (o) => view.getUint32(o, true);
    const zip64 = () => fail('El fichero usa el formato ZIP64, que no se admite: guárdalo de nuevo desde tu hoja de cálculo o como CSV.');

    let end = bytes.length - 22;
    const lowest = Math.max(0, end - 0xffff);
    while (end >= lowest && !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length)) end--;
    if (end < lowest) corrupt();
    const count = u16(end + 10);
    const size = u32(end + 12);
    const start = u32(end + 16);
    if ((end >= 20 && u32(end - 20) === 0x07064b50) || count === 0xffff || size === 0xffffffff || start === 0xffffffff) zip64();
    if (u16(end + 4) || u16(end + 6) || u16(end + 8) !== count || start + size > end) corrupt();
    if (count > MAX_ENTRIES) fail(`El libro contiene más de ${MAX_ENTRIES} archivos internos.`);

    const entries = new Map();
    for (let n = 0, at = start; n < count; n++) {
      if (at + 46 > end || u32(at) !== 0x02014b50) corrupt();
      const entry = {
        flags: u16(at + 8), method: u16(at + 10), crc: u32(at + 16),
        packed: u32(at + 20), unpacked: u32(at + 24), local: u32(at + 42),
      };
      if (entry.packed === 0xffffffff || entry.unpacked === 0xffffffff || entry.local === 0xffffffff) zip64();
      const next = at + 46 + u16(at + 28) + u16(at + 30) + u16(at + 32);
      if (next > end) corrupt();
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + u16(at + 28))).toLowerCase();
      if (entries.has(name)) corrupt();
      entries.set(name, entry);
      at = next;
    }

    let budget = MAX_UNZIPPED;
    async function read(name) {
      const entry = entries.get(name.toLowerCase());
      if (!entry) corrupt();
      if (entry.flags & 1) fail('El fichero está cifrado: quita la contraseña y guárdalo de nuevo.');
      const o = entry.local;
      if (o + 30 > bytes.length || u32(o) !== 0x04034b50) corrupt();
      const from = o + 30 + u16(o + 26) + u16(o + 28);
      if (from + entry.packed > bytes.length) corrupt();
      const data = bytes.subarray(from, from + entry.packed);
      let out = data;
      if (entry.method === 8) out = await inflate(data, budget);
      else if (entry.method !== 0) fail('El fichero usa un método de compresión no admitido.');
      if (out.length > budget) tooBig();
      budget -= out.length;
      if (out.length !== entry.unpacked || crc32(out) !== entry.crc) corrupt();
      return out;
    }
    return { has: (name) => entries.has(name.toLowerCase()), read };
  }

  // ---------- OOXML ----------

  const MAIN = ['http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'http://purl.oclc.org/ooxml/spreadsheetml/main'];
  const kids = (node, name) => (node ? node.children.filter((c) => c.name === name && c.uri === node.uri) : []);
  const kid = (node, name) => kids(node, name)[0];
  const isTrue = (value) => value === '1' || value === 'true';
  // Un elemento que no se espera puede esconder datos: mejor no leer.
  const only = (node, ...names) => {
    if (node.children.some((c) => c.uri !== node.uri || !names.includes(c.name))) corrupt();
  };
  // «Oculto» también es medir cero.
  const isHidden = (attrs, size) => isTrue(attrs.hidden) || (attrs[size] !== undefined && Number(attrs[size]) === 0);
  // Excel codifica caracteres especiales como _xHHHH_.
  const unescapeText = (s) => s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  // Texto de <si> o <is>: <t> directo o por tramos <r><t>. Las guías fonéticas (<rPh>) quedan fuera.
  function richText(node) {
    only(node, 't', 'r', 'rPh', 'phoneticPr', 'extLst');
    return node.children.flatMap((c) => {
      if (c.name === 't') return [c];
      if (c.name !== 'r') return [];
      only(c, 'rPr', 't');
      return kids(c, 't');
    }).map((t) => unescapeText(t.text)).join('');
  }

  function resolvePath(base, target) {
    const path = [];
    for (const piece of (target.startsWith('/') ? target : base + target).split('/')) {
      if (piece === '..') path.pop();
      else if (piece && piece !== '.') path.push(piece);
    }
    return path.join('/');
  }

  async function readPart(zip, name, consume) {
    const bytes = await zip.read(name);
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    let text;
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      corrupt();
    }
    try {
      return P.parseXml(text, consume);
    } catch (error) {
      if (error.name !== 'XmlError') throw error;
      return fail(`El libro contiene XML no válido en «${name}». ${error.message}`);
    }
  }

  // Relaciones de una parte («» para las del paquete).
  async function relations(zip, part) {
    const slash = part.lastIndexOf('/') + 1;
    const base = part.slice(0, slash);
    const name = `${base}_rels/${part.slice(slash)}.rels`;
    if (!zip.has(name)) notWorkbook();
    return kids(await readPart(zip, name), 'Relationship').map(({ attrs }) => ({
      id: attrs.Id, type: attrs.Type || '', target: resolvePath(base, attrs.Target || ''),
    }));
  }

  // Formatos de fecha u hora incorporados; el resto se deduce del código del formato.
  const isDateId = (id) => (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58);
  // Se ignoran literales, rellenos y corchetes (colores, moneda), salvo las horas transcurridas [h], [mm], [s].
  const isDateCode = (code) => /[dmyhsqw]/i.test(code.slice(0, 255).replace(/"[^"]*"|\\.|_.|\*.|\[(?![hms]+\])[^\]]*\]/gi, ''));

  async function readStyles(zip, part) {
    const doc = await readPart(zip, part);
    const codes = new Map(kids(kid(doc, 'numFmts'), 'numFmt').map(({ attrs }) => [attrs.numFmtId, attrs.formatCode || '']));
    return kids(kid(doc, 'cellXfs'), 'xf').map(({ attrs }) => {
      const code = codes.get(attrs.numFmtId);
      return {
        unknown: code === undefined && Number(attrs.numFmtId) >= 164, // formato propio sin definir
        date: code === undefined ? isDateId(Number(attrs.numFmtId)) : isDateCode(code),
        zeros: /^0{2,15}$/.test(code) ? code.length : 0, // «00000»: códigos con ceros a la izquierda
      };
    });
  }

  async function readSharedStrings(zip, part) {
    const strings = [];
    const doc = await readPart(zip, part, (node, parent, depth) => {
      if (depth !== 1 || node.name !== 'si' || node.uri !== parent.uri) return false;
      if (strings.push(richText(node)) > MAX_STRINGS) fail('El libro contiene demasiadas cadenas de texto distintas.');
      return true;
    });
    // Un envoltorio desconocido desplazaría los índices: mejor no leer.
    if (doc.children.some((c) => c.name !== 'extLst')) corrupt();
    return strings;
  }

  // ---------- Hoja ----------

  function columnName(n) {
    let name = '';
    for (; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    return name;
  }

  function cellRef(ref) {
    const match = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(ref);
    if (!match) corrupt();
    const column = [...match[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const row = Number(match[2]);
    if (column > EXCEL_COLUMNS || row > EXCEL_ROWS) corrupt();
    return { column, row };
  }

  const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
  const DATE = 'Es una fecha u hora: pon un número (o texto, si es un código) y cambia el formato de la celda.';

  // Devuelve { text, number } o { problem }. «number» solo existe en celdas numéricas.
  function readCell(cell, { strings, styles, staleFormulas }) {
    only(cell, 'v', 'f', 'is', 'extLst');
    if (cell.text.trim() !== '') corrupt();
    const [values, formulas, inline] = ['v', 'f', 'is'].map((name) => kids(cell, name));
    const type = cell.attrs.t || 'n';
    if (values.length > 1 || formulas.length > 1 || inline.length > 1 || (type === 'inlineStr' ? values : inline).length) corrupt();
    const raw = values.length ? values[0].text : undefined;
    if (formulas.length) {
      if (raw === undefined || (raw === '' && type !== 'str')) {
        return { problem: 'La fórmula no tiene un valor calculado guardado: recalcula y guarda el libro, o pega solo los valores.' };
      }
      if (staleFormulas) {
        return { problem: 'El libro pide recalcular las fórmulas al abrirse, así que su valor guardado no es fiable: ábrelo en tu hoja de cálculo y guárdalo, o pega solo los valores.' };
      }
    }
    if (type === 'inlineStr') return { text: inline.length ? richText(inline[0]) : '' };
    if (type === 'e') return { problem: `La celda contiene el error «${(raw || '').slice(0, 20)}».` };
    if (raw === undefined || raw === '') return { text: '' };
    if (type === 's') {
      const text = /^\d+$/.test(raw.trim()) ? strings[Number(raw)] : undefined;
      if (text === undefined) corrupt();
      return { text };
    }
    if (type === 'str') return { text: unescapeText(raw) };
    if (type === 'b') return { problem: 'Es un valor lógico (VERDADERO/FALSO): escribe un número o un texto.' };
    if (type === 'd') return { problem: DATE };
    if (type !== 'n') return { problem: 'Tipo de celda no admitido.' };
    const value = raw.trim();
    if (value === '') return { text: '' };
    const number = Number(value);
    if (!NUMBER.test(value) || !Number.isFinite(number)) return { problem: 'Valor numérico no válido.' };
    const style = Number(cell.attrs.s || 0);
    // Sin estilo (0) la celda es un número corriente; cualquier otro tiene que estar definido.
    const format = styles[style] || { unknown: style !== 0, date: false, zeros: 0 };
    if (format.unknown) return { problem: 'La celda usa un formato que el libro no define y podría ser una fecha: ponle formato «Número» y guarda.' };
    if (format.date) return { problem: DATE };
    // Para «id» y «grupo»: los enteros se conservan cifra a cifra, aunque superen la precisión de un número.
    const text = /^\d+$/.test(value) ? value.padStart(format.zeros, '0') : String(number);
    return { text, number };
  }

  async function readSheet(zip, part, context) {
    const records = [];
    const errors = [];
    const hiddenRows = [];
    let lastRow = 0;
    const report = (line, column, message) => { if (errors.length < P.MAX_ERRORS) errors.push({ line, column, message }); };

    function readRow(row) {
      const cells = row.children;
      let number = row.attrs.r;
      if (number === undefined) number = cells[0] && cells[0].attrs.r ? cellRef(cells[0].attrs.r).row : lastRow + 1;
      else if (!/^[1-9]\d{0,6}$/.test(number)) corrupt();
      number = Number(number);
      if (number <= lastRow || number > EXCEL_ROWS) corrupt(); // filas desordenadas o repetidas
      lastRow = number;
      const record = { line: number, cells: [], numbers: [] };
      let column = 0;
      for (const cell of cells) {
        if (cell.name === 'extLst') continue;
        if (cell.name !== 'c' || cell.uri !== row.uri) corrupt();
        const ref = cell.attrs.r === undefined ? { column: column + 1, row: number } : cellRef(cell.attrs.r);
        if (ref.row !== number || ref.column <= column || ref.column > EXCEL_COLUMNS) corrupt();
        column = ref.column;
        const read = readCell(cell, context);
        if (!read.problem && read.text.trim() === '') continue; // celda vacía o solo con formato
        // Nunca se reserva memoria según la referencia: XFD1048576 solo produce un error.
        if (column > MAX_COLUMNS) {
          report(number, column, `Hay contenido más allá de la columna ${columnName(MAX_COLUMNS)} (máximo ${MAX_COLUMNS} columnas).`);
          continue;
        }
        if (!read.problem && read.text.length > MAX_TEXT) read.problem = `El texto supera los ${MAX_TEXT} caracteres.`;
        if (read.problem) report(number, column, read.problem);
        record.cells[column - 1] = read.problem ? '' : read.text;
        record.numbers[column - 1] = read.number;
      }
      if (!record.cells.length) return;
      if (records.push(record) > P.MAX_ROWS + 1) fail('El fichero supera las 50.000 filas.');
      if (isHidden(row.attrs, 'ht')) hiddenRows.push(number);
    }

    const sheet = await readPart(zip, part, (node, parent, depth) => {
      if (depth !== 2 || parent.name !== 'sheetData' || node.name !== 'row' || node.uri !== parent.uri) return false;
      readRow(node);
      return true;
    });
    const data = kids(sheet, 'sheetData');
    // Todo lo que quede dentro de sheetData es algo que no se ha leído.
    if (sheet.name !== 'worksheet' || !MAIN.includes(sheet.uri) || data.length !== 1 || data[0].children.length
      || sheet.children.filter((c) => c.name === 'sheetData').length !== 1) corrupt();

    const width = records.length ? records[0].cells.length : 0;
    const header = (column) => {
      const name = ((records[0] && records[0].cells[column - 1]) || '').trim();
      return name ? `${columnName(column)} («${name.slice(0, 40)}»)` : columnName(column);
    };
    if (records.length) {
      const first = records[0].line;
      const last = records[records.length - 1].line;
      for (const merge of kids(kid(sheet, 'mergeCells'), 'mergeCell')) {
        const refs = String(merge.attrs.ref).split(':', 3);
        if (refs.length !== 2) corrupt();
        const [from, to] = refs.map(cellRef);
        if (from.row <= last && to.row >= first && from.column <= width) {
          report(Math.max(from.row, first), from.column, `Celdas combinadas (${merge.attrs.ref}): sepáralas y rellena cada celda.`);
        }
      }
    }
    const hiddenColumns = new Set();
    for (const { attrs } of kids(kid(sheet, 'cols'), 'col')) {
      if (!isHidden(attrs, 'width')) continue;
      for (let c = Math.max(1, Number(attrs.min) || 1); c <= Math.min(width, Number(attrs.max) || 0); c++) hiddenColumns.add(c);
    }

    for (const record of records) {
      const length = Math.max(width, record.cells.length);
      record.cells = Array.from({ length }, (_, i) => record.cells[i] ?? '');
    }
    return {
      records,
      hiddenRows,
      hiddenColumns: [...hiddenColumns].sort((a, b) => a - b).map(header),
      errors: errors.map((e) => ({ line: e.line, column: `columna ${header(e.column)}`, message: e.message })),
    };
  }

  const list = (items) => (items.length > 20 ? `${items.slice(0, 20).join(', ')} y ${items.length - 20} más` : items.join(', '));

  // Lee la primera hoja de cálculo visible: { sheet, warnings, records, errors }.
  async function readXlsx(bytes) {
    const zip = openZip(bytes);
    const main = (await relations(zip, '')).find((r) => r.type.endsWith('/officeDocument'));
    if (!main || !main.target.toLowerCase().endsWith('.xml')) notWorkbook();
    const workbook = await readPart(zip, main.target);
    if (workbook.name !== 'workbook' || !MAIN.includes(workbook.uri)) notWorkbook();
    const links = await relations(zip, main.target);

    const byId = new Map(links.map((r) => [r.id, r]));
    if (byId.size !== links.length) corrupt();
    const sheets = kids(kid(workbook, 'sheets'), 'sheet').map(({ attrs }) => {
      const id = attrs[Object.keys(attrs).find((k) => k.endsWith(':id'))];
      return {
        name: attrs.name || '(sin nombre)',
        hidden: Boolean(attrs.state) && attrs.state !== 'visible',
        link: byId.get(id),
      };
    });
    const chosen = sheets.find((s) => !s.hidden && s.link && s.link.type.endsWith('/worksheet'));
    if (!chosen) fail('El libro no tiene ninguna hoja de cálculo visible.');

    const part = (kind) => links.find((r) => r.type.endsWith(`/${kind}`));
    const calc = kid(workbook, 'calcPr');
    const context = {
      styles: part('styles') ? await readStyles(zip, part('styles').target) : [],
      strings: part('sharedStrings') ? await readSharedStrings(zip, part('sharedStrings').target) : [],
      staleFormulas: Boolean(calc) && isTrue(calc.attrs.fullCalcOnLoad),
    };
    const { records, errors, hiddenRows, hiddenColumns } = await readSheet(zip, chosen.link.target, context);

    const warnings = [];
    const others = sheets.filter((s) => s !== chosen).map((s) => `«${s.name}»${s.hidden ? ' (oculta)' : ''}`);
    if (others.length) warnings.push(`No se han leído estas hojas: ${list(others)}.`);
    if (hiddenRows.length) warnings.push(`Hay filas ocultas o filtradas y se han incluido: ${list(hiddenRows)}.`);
    if (hiddenColumns.length) warnings.push(`Hay columnas ocultas y se han incluido: ${list(hiddenColumns)}.`);
    return { sheet: chosen.name, warnings, records, errors };
  }

  // Punto de entrada: decide por el contenido, no por el nombre del fichero.
  async function parseFile(bytes) {
    const starts = (...magic) => magic.every((b, i) => bytes[i] === b);
    const failed = (message) => ({ people: [], concepts: [], errors: [{ line: 0, column: '', message }] });
    if (starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) {
      // Contenedor OLE2: .xls antiguo o .xlsx con contraseña.
      return failed(new TextDecoder('utf-16le').decode(bytes).includes('EncryptedPackage')
        ? 'El libro está protegido con contraseña (cifrado): quítala y guárdalo de nuevo.'
        : 'Es un fichero de Excel antiguo (.xls) u otro formato de Office no admitido: guárdalo como .xlsx o CSV.');
    }
    if (!starts(0x50, 0x4b, 3, 4) && !starts(0x50, 0x4b, 5, 6)) return P.parsePayroll(P.decodeBytes(bytes));
    try {
      const { sheet, warnings, records, errors } = await readXlsx(bytes);
      const parsed = errors.length ? { people: [], concepts: [], errors } : P.validatePayroll(records);
      return { ...parsed, sheet, warnings };
    } catch (error) {
      if (!(error instanceof XlsxError)) throw error;
      return failed(error.message);
    }
  }

  const api = { parseFile };
  root.Paridad = Object.assign(root.Paridad || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
