// Lectura de las exportaciones CSV de llamadas y casos. Script clásico: file:// y require() en Node.
// Las horas son enteros en segundos de una misma zona local (se calculan como UTC; sin cambio de hora).
(function (root) {
  'use strict';
  const MAX_BYTES = 30 * 1024 * 1024;
  const MAX_ROWS = 200000;
  const MAX_COLUMNS = 200;

  class Rejected extends Error {}
  const reject = (message) => { throw new Rejected(message); };
  const clip = (s, max = 60) => (s.length > max ? `${s.slice(0, max)}…` : s);
  const list = (items) => items.slice(0, 10).map((s) => `«${clip(s)}»`).join(', ') + (items.length > 10 ? ` y ${items.length - 10} más` : '');
  const plain = (s) => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

  // AAAA-MM-DD HH:MM:SS (o con T) y DD/MM/AAAA HH:MM:SS; años 2000 a 2099.
  const DATE = /^(?:(\d{4})-(\d\d)-(\d\d)[ T]|(\d\d)\/(\d\d)\/(\d{4}) )(\d\d):(\d\d)(?::(\d\d))?$/;
  // «fuzz»: segundos que pueden faltar a la hora real cuando el fichero solo da minutos.
  function parseDate(text, secondsOptional = false) {
    const m = DATE.exec(text);
    if (!m || (m[9] === undefined && !secondsOptional)) return null;
    const [y, mo, d, h, mi, s] = [m[1] || m[6], m[2] || m[5], m[3] || m[4], m[7], m[8], m[9] || 0].map(Number);
    const ms = Date.UTC(y, mo - 1, d, h, mi, s);
    const date = new Date(ms);
    // Date.UTC desborda 31/02 a marzo: se exige que el día y el mes sobrevivan.
    if (y < 2000 || y > 2099 || h > 23 || mi > 59 || s > 59 || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
    return { t: ms / 1000, fuzz: m[9] === undefined ? 59 : 0 };
  }

  // --- CSV (decodificación y reglas de comillas tomadas de Parcela Clara) ---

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

  // Devuelve [{ line, cells }] sin las líneas vacías. Lanza ante comillas sin cerrar o mal colocadas.
  function parseDelimited(text, delimiter) {
    const stop = new RegExp(`[${delimiter}\r\n]`, 'g');
    const records = [];
    let cells = [];
    let cell = '';
    let line = 1;
    let startLine = 1;
    const endCell = () => {
      cells.push(cell);
      cell = '';
      if (cells.length > MAX_COLUMNS) reject(`La línea ${startLine} supera las ${MAX_COLUMNS} columnas.`);
    };
    const endRecord = () => {
      endCell();
      if (cells.some((c) => c.trim() !== '')) records.push({ line: startLine, cells, multiline: line > startLine });
      if (records.length > MAX_ROWS + 1) reject('El fichero supera las 200 000 filas de datos: divídelo.');
      cells = [];
    };
    let i = 0;
    while (i < text.length) {
      if (text[i] === '"' && cell === '') {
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
    return records;
  }

  // --- Llamadas y casos ---

  const KINDS = {
    calls: {
      name: 'llamadas',
      required: ['id', 'inicio'],
      optional: ['atencion_efectiva', 'solicitud_agente', 'agente_conectado', 'fin', 'cortada_por'],
    },
    cases: { name: 'casos', required: ['clave', 'presentado', 'tipo'], optional: ['respondido', 'resuelto'] },
  };
  const CUT = ['', 'cliente', 'empresa'];
  const TYPES = ['general', 'facturacion', 'continuidad'];

  function detectKind(names) {
    const missing = (kind) => KINDS[kind].required.filter((c) => !names.includes(c));
    const complete = Object.keys(KINDS).filter((kind) => !missing(kind).length);
    if (complete.length === 1) return complete[0];
    if (complete.length) reject('La cabecera tiene las columnas obligatorias de los dos tipos (llamadas y casos): separa los ficheros.');
    return reject(`Faltan columnas obligatorias en la cabecera. Para llamadas falta ${list(missing('calls'))}; para casos falta ${list(missing('cases'))}.`);
  }

  // Cada lector devuelve la fila ya tipada o el motivo del rechazo (un texto).
  function callRow(get, has, seen, line) {
    const id = get('id');
    if (!id) return '«id» vacío.';
    const previous = seen.get(id);
    if (previous) return `«id» repetido (ya aparece en la línea ${previous}).`;
    seen.set(id, line);
    const marks = {};
    for (const name of ['inicio', 'atencion_efectiva', 'solicitud_agente', 'agente_conectado', 'fin']) {
      const raw = get(name);
      if (!raw) { marks[name] = null; continue; }
      const date = parseDate(raw);
      if (!date) return `«${name}»: fecha u hora no válida (con segundos).`;
      marks[name] = date.t;
    }
    const { inicio: start, atencion_efectiva: att, solicitud_agente: req, agente_conectado: con, fin: end } = marks;
    if (start === null) return '«inicio» vacío.';
    for (const name of ['atencion_efectiva', 'fin', 'solicitud_agente', 'agente_conectado']) {
      if (marks[name] !== null && marks[name] < start) return `«${name}» anterior al inicio.`;
    }
    // Sin la columna «solicitud_agente» no se puede exigir: la fila sigue sirviendo para el resto.
    if (con !== null && has('solicitud_agente')) {
      if (req === null) return 'Conexión con agente sin solicitud.';
      if (con < req) return '«agente_conectado» anterior a la solicitud.';
    }
    const cut = plain(get('cortada_por'));
    if (!CUT.includes(cut)) return '«cortada_por» desconocido (admitidos: cliente, empresa o vacío).';
    return { line, id, start, att, req, con, end, cut };
  }

  function caseRow(get, has, seen, line) {
    const marks = {};
    for (const name of ['presentado', 'respondido', 'resuelto']) {
      const raw = get(name);
      marks[name] = raw ? parseDate(raw, true) : null;
      if (raw && !marks[name]) return `«${name}»: fecha u hora no válida.`;
    }
    const { presentado: presented, respondido: responded, resuelto: resolved } = marks;
    if (!presented) return '«presentado» vacío.';
    for (const name of ['respondido', 'resuelto']) {
      if (marks[name] && marks[name].t + marks[name].fuzz < presented.t) return `«${name}» anterior a «presentado».`;
    }
    const type = plain(get('tipo'));
    if (!TYPES.includes(type)) return '«tipo» desconocido (admitidos: general, facturacion, continuidad).';
    return { line, key: get('clave'), type, presented, responded, resolved };
  }

  function readCsv(bytes) {
    if (bytes.length > MAX_BYTES) reject('El fichero supera los 30 MB.');
    const [text, assumed] = decode(bytes);
    if (text.includes('\0')) reject('El fichero es binario (¿un Excel?): guárdalo como CSV.');
    if (assumed && MOJIBAKE.test(text)) reject('El CSV mezcla codificaciones: guárdalo entero en UTF-8.');
    const [header, ...body] = parseDelimited(text, detectDelimiter(text));
    if (!header) reject('El fichero está vacío.');
    const names = header.cells.map(plain);
    const repeated = names.filter((name, i) => name && names.indexOf(name) !== i);
    if (repeated.length) reject(`Cabecera repetida: ${list(repeated)}.`);
    const kind = detectKind(names);
    const known = [...KINDS[kind].required, ...KINDS[kind].optional];
    const columns = new Map(known.filter((c) => names.includes(c)).map((c) => [c, names.indexOf(c)]));
    const notes = [];
    const unknown = header.cells.map((c, i) => (known.includes(names[i]) ? null : c.trim() || `columna ${i + 1} sin nombre`)).filter(Boolean);
    if (unknown.length) notes.push(`Columnas desconocidas, no se usan: ${list(unknown)}.`);
    if (assumed) notes.push('No es UTF-8: se ha leído como Windows-1252. Comprueba acentos y eñes.');
    const spread = [header, ...body].filter((r) => r.multiline); // también la cabecera puede absorber filas
    if (spread.length) notes.push(`Filas que ocupan varias líneas por un campo entre comillas: ${spread.length} (la primera, en la línea ${spread[0].line}). Comprueba que unas comillas mal puestas no hayan absorbido filas.`);

    const valid = [];
    const rejected = [];
    const seen = new Map();
    const toRow = kind === 'calls' ? callRow : caseRow;
    const has = (name) => columns.has(name);
    for (const { line, cells } of body) {
      const row = cells.length !== names.length
        ? `La fila tiene ${cells.length} celdas y la cabecera ${names.length}.`
        : toRow((name) => (has(name) ? cells[columns.get(name)].trim() : ''), has, seen, line);
      if (typeof row === 'string') rejected.push({ line, reason: row });
      else valid.push(row);
    }
    return { kind, label: KINDS[kind].name, rows: body.length, valid, rejected, columns: [...columns.keys()], notes, multiline: spread.length };
  }

  const api = { MAX_BYTES, MAX_ROWS, Rejected, parseDate, readCsv, clip };
  root.Plazo = Object.assign(root.Plazo || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
