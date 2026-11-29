// Lectura del CSV de importaciones. Script clásico: file:// y require() en Node.
(function (root) {
  'use strict';
  const MAX_BYTES = 20 * 1024 * 1024;
  const MAX_ROWS = 100000;
  const MAX_COLUMNS = 200;
  // shortcut: con este tope por fila las sumas en gramos son enteros exactos hasta 9·10^9 t; BigInt si no bastara.
  const MAX_ROW_KG = 1e9;
  const REQUIRED = ['importador', 'fecha_despacho', 'codigo_nc', 'pais_origen', 'masa_neta_kg'];
  const COLUMNS = [...REQUIRED, 'referencia'];
  // ISO 3166-1 alfa-2 (249 códigos), los que la especificación nombra aparte (EU, XI, XC, XL, EA)
  // y XS (Serbia) y XK (Kosovo), de la geonomenclatura de la UE.
  const ISO = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ '
    + 'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR '
    + 'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP '
    + 'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ '
    + 'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW '
    + 'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ '
    + 'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ');
  const COUNTRIES = new Set([...ISO, 'EU', 'XI', 'XC', 'XL', 'EA', 'XS', 'XK']);

  class Rejected extends Error {}
  const reject = (message) => { throw new Rejected(message); };
  // Los caracteres de formato (invisibles y controles bidireccionales) ni se muestran ni distinguen códigos.
  const visible = (s) => s.replace(/\p{Cf}/gu, '');
  const clean = (s) => visible(s).normalize('NFC').replace(/\s+/g, ' ').trim();
  const clip = (s, max = 60) => {
    const text = visible(s);
    return text.length > max ? `${text.slice(0, max)}…` : text;
  };
  const list = (items) => items.slice(0, 10).map((s) => `«${clip(s)}»`).join(', ') + (items.length > 10 ? ` y ${items.length - 10} más` : '');
  const plain = (s) => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const localToday = (now = new Date()) => new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  // --- CSV (decodificación y reglas de comillas tomadas de Plazo Claro) ---

  const MOJIBAKE = /[ÂÃ][\u0080-¿€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/;
  // Devuelve [texto, si se ha supuesto Windows-1252].
  function decode(bytes) {
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null;
    try {
      return [new TextDecoder(utf16 || 'utf-8', { fatal: true }).decode(bytes), false];
    } catch {
      if (utf16) return reject('El texto no es UTF-16 válido.');
      return [new TextDecoder('windows-1252').decode(bytes), true]; // Excel en español
    }
  }

  function detectDelimiter(text) {
    const counts = { ';': 0, '\t': 0, ',': 0 };
    let quoted = false;
    for (const ch of text) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && (ch === '\n' || ch === '\r')) break;
      else if (!quoted && ch in counts) counts[ch]++;
    }
    return Object.keys(counts).reduce((a, b) => (counts[b] > counts[a] ? b : a));
  }

  // Devuelve { records: [{ line, cells, quoted, multiline }], blank: líneas con solo separadores }. Lanza ante comillas mal puestas.
  function parseDelimited(text, delimiter) {
    const stop = new RegExp(`[${delimiter}\r\n]`, 'g');
    const records = [];
    const blank = [];
    let cells = [];
    let quoted = []; // qué celdas venían entre comillas
    let cell = '';
    let isQuoted = false;
    let line = 1;
    let startLine = 1;
    const endCell = () => {
      cells.push(cell);
      quoted.push(isQuoted);
      cell = '';
      isQuoted = false;
      if (cells.length > MAX_COLUMNS) reject(`La línea ${startLine} supera las ${MAX_COLUMNS} columnas.`);
    };
    const endRecord = () => {
      endCell();
      if (cells.some((c) => c.trim() !== '')) records.push({ line: startLine, cells, quoted, multiline: line > startLine });
      else if (cells.length > 1) blank.push(startLine);
      if (records.length > MAX_ROWS + 1) reject('El fichero supera las 100 000 filas de datos. Si lo divides, cada importador y año debe quedar entero en un mismo fichero.');
      cells = [];
      quoted = [];
    };
    let i = 0;
    while (i < text.length) {
      if (text[i] === '"' && cell === '') {
        isQuoted = true;
        let from = i + 1;
        for (;;) {
          const quote = text.indexOf('"', from);
          if (quote < 0) reject(`Hay unas comillas sin cerrar a partir de la línea ${startLine}.`);
          const part = text.slice(from, quote);
          cell += part;
          line += part.match(/\r\n?|\n/g)?.length || 0;
          if (text[quote + 1] !== '"') { i = quote + 1; break; }
          cell += '"';
          from = quote + 2;
        }
        // Tras cerrar solo cabe otro campo u otra fila; si no, la comilla se está tragando datos.
        if (![undefined, delimiter, '\n', '\r'].includes(text[i])) reject(`Hay unas comillas mal puestas entre las líneas ${startLine} y ${line}.`);
      } else {
        stop.lastIndex = i;
        const found = stop.exec(text);
        const end = found ? found.index : text.length;
        cell += text.slice(i, end);
        i = end;
      }
      if (i >= text.length) break;
      if (text[i] === delimiter) endCell();
      else {
        if (text[i] === '\r' && text[i + 1] === '\n') i++;
        endRecord();
        line++;
        startLine = line;
      }
      i++;
    }
    endRecord();
    return { records, blank };
  }

  // --- Filas de importación ---

  const DATE = /^(?:(\d{4})-(\d\d)-(\d\d)|(\d\d)\/(\d\d)\/(\d{4}))$/;
  // Devuelve AAAA-MM-DD o null. Antes de 2000 se toma por errata: pasaría sin sumar como «anterior a 2026».
  function parseDate(text) {
    const m = DATE.exec(text);
    if (!m) return null;
    const [y, mo, d] = [m[1] || m[6], m[2] || m[5], m[3] || m[4]];
    // Date.UTC desborda 31/02 a marzo: se exige que el día y el mes sobrevivan.
    const date = new Date(Date.UTC(+y, mo - 1, +d));
    if (+y < 2000 || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== +d) return null;
    return `${y}-${mo}-${d}`;
  }

  const MASS = { ',': /^(\d+)(?:,(\d{1,3}))?$/, '.': /^(\d+)(?:\.(\d{1,3}))?$/ };
  // Gramos enteros, sin pasar por coma flotante; null si no es válida.
  function parseGrams(text, decimal) {
    const m = MASS[decimal].exec(text);
    if (!m || Number(m[1]) >= MAX_ROW_KG) return null;
    return Number(m[1]) * 1000 + Number((m[2] || '').padEnd(3, '0'));
  }

  // 1 a 3 cifras sin cero inicial, el separador y justo 3 cifras: «45,000» puede querer decir cuarenta y cinco mil.
  const AMBIGUOUS = { ',': /^[1-9]\d{0,2},\d{3}$/, '.': /^[1-9]\d{0,2}\.\d{3}$/ };
  const SHORT = /^\d{1,3}$/;
  const CHECKED = ['fecha_despacho', 'codigo_nc', 'pais_origen']; // columnas con formato propio

  // En un fichero separado por comas, «60,000» sin comillas son dos celdas y el recuento puede cuadrar igual.
  // Lo que puede quedar antes de la coma: «60», «50000» o «1.234».
  const HEAD = /^(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)$/;
  // Y después: 3 cifras de millares seguidas de lo que sea («000.00», «000kg»), o cifras solas o con unidad.
  const TAIL = /^(?:\d{3}(?!\d)|\d+(?:\.\d+)*\.?\s*(?:$|\(?(?:kgm?|kgs|kilos?|kilogramos?|grs?|g|tn?|tm|tons?|tonnes?|toneladas?|lbs?)(?![\p{L}\p{N}])))/iu;
  function splitNumber({ cells, quoted }, names, at) {
    if (quoted[at]) return false; // entre comillas la masa está entera
    const bare = (i, pattern) => i >= 0 && i < cells.length && !quoted[i] && pattern.test(visible(cells[i]).trim());
    const free = (i) => !CHECKED.includes(names[i]); // un código NC válido tras la masa no es una cola
    return bare(at - 1, SHORT) || bare(at + 1, SHORT)
      || (bare(at, HEAD) && free(at + 1) && bare(at + 1, TAIL))
      || (bare(at, /^\d+$/) && free(at - 1) && bare(at - 1, HEAD));
  }

  // Devuelve la fila ya tipada o el motivo del rechazo (un texto).
  function toRow(get, { today, decimal }) {
    const importer = clean(get('importador'));
    if (!importer) return '«importador» vacío.';
    const date = parseDate(get('fecha_despacho'));
    if (!date) return '«fecha_despacho» no válida: AAAA-MM-DD o DD/MM/AAAA, fecha real desde el año 2000.';
    if (date > today) return '«fecha_despacho» posterior a hoy.';
    const code = get('codigo_nc').replace(/[\s.]/g, '');
    if (!/^(\d{8}|\d{10})$/.test(code)) return '«codigo_nc» no válido: 8 o 10 cifras.';
    // La expresión va antes de pasar a mayúsculas: «ß» se convertiría en «SS».
    const raw = get('pais_origen');
    const country = raw.toUpperCase();
    if (!/^[a-z]{2}$/i.test(raw) || !COUNTRIES.has(country)) return '«pais_origen» no válido: dos letras ISO 3166-1 (o EU, XI, XC, XL, EA, XS, XK).';
    const mass = get('masa_neta_kg');
    // «000.00» suele ser la cola de «60,000.00»: leído como número sería 0 kg.
    if (/^0\d/.test(mass)) return '«masa_neta_kg» empieza por un cero seguido de otra cifra: ¿un número partido por una coma?';
    const grams = parseGrams(mass, decimal);
    if (grams === null) {
      const other = decimal === ',' ? '.' : ',';
      const name = { ',': 'coma', '.': 'punto' };
      if (mass.includes(other)) return `«masa_neta_kg» lleva ${name[other]} y el separador decimal elegido es ${name[decimal]} (no se admite separador de miles).`;
      return '«masa_neta_kg» no válida: número de 0 a menos de 1 000 000 000, máximo 3 decimales y sin separador de miles.';
    }
    return { importer, date, code, country, grams, ambiguous: AMBIGUOUS[decimal].test(mass), ref: clean(get('referencia')) };
  }

  function readCsv(bytes, { decimal = ',', today = localToday() } = {}) {
    if (bytes.length > MAX_BYTES) reject('El fichero supera los 20 MB.');
    const [text, assumed] = decode(bytes);
    if (text.includes('\0')) reject('El fichero es binario (¿un Excel?): guárdalo como CSV.');
    if (assumed && MOJIBAKE.test(text)) reject('El CSV mezcla codificaciones: guárdalo entero en UTF-8.');
    const delimiter = detectDelimiter(text);
    const { records: [header, ...body], blank } = parseDelimited(text, delimiter);
    if (!header) reject('El fichero está vacío.');
    const names = header.cells.map(plain);
    const repeated = names.filter((name, i) => name && names.indexOf(name) !== i);
    if (repeated.length) reject(`Cabecera repetida: ${list(repeated)}.`);
    const missing = REQUIRED.filter((c) => !names.includes(c));
    if (missing.length) reject(`Faltan columnas obligatorias en la cabecera: ${list(missing)}.`);
    const columns = new Map(COLUMNS.filter((c) => names.includes(c)).map((c) => [c, names.indexOf(c)]));
    const notes = [];
    const unknown = header.cells.map((c, i) => (COLUMNS.includes(names[i]) ? null : c.trim() || `columna ${i + 1} sin nombre`)).filter(Boolean);
    if (unknown.length) notes.push(`Columnas desconocidas, no se usan: ${list(unknown)}.`);
    if (assumed) notes.push('El fichero no es UTF-8: se ha leído como Windows-1252. Comprueba acentos y eñes en los códigos de importador.');
    const spread = [header, ...body].filter((r) => r.multiline); // también la cabecera puede absorber filas
    if (spread.length) notes.push(`Filas que ocupan varias líneas por un campo entre comillas: ${spread.length} (la primera, en la línea ${spread[0].line}). Pueden haber absorbido otras filas: ningún resultado se da como «NO SUPERA».`);
    if (blank.length) notes.push(`Filas sin ningún dato (solo separadores), no cuentan como filas de datos: ${blank.length} (la primera, en la línea ${blank[0]}).`);

    const valid = [];
    const rejected = [];
    for (const record of body) {
      const { line, cells } = record;
      let row;
      if (cells.length !== names.length) row = `La fila tiene ${cells.length} celdas y la cabecera ${names.length}.`;
      else if (delimiter === ',' && splitNumber(record, names, columns.get('masa_neta_kg'))) row = '«masa_neta_kg»: posible número partido por la coma. Escribe la masa completa entre comillas en la celda «masa_neta_kg» (por ejemplo "1250") o separa el fichero con «;».';
      else row = toRow((name) => (columns.has(name) ? cells[columns.get(name)].trim() : ''), { today, decimal });
      if (typeof row === 'string') rejected.push({ line, reason: row });
      else valid.push({ line, ...row });
    }
    return { rows: body.length, valid, rejected, notes, multiline: spread.length, decimal };
  }

  const api = { MAX_BYTES, MAX_ROWS, COLUMNS, ISO, Rejected, clip, localToday, parseDate, parseGrams, readCsv };
  root.Umbral = Object.assign(root.Umbral || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
