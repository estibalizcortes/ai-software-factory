// Lectura de CSV y validación de la nómina (también la de las filas leídas de un .xlsx). Script clásico: funciona con file:// y con require() en Node.
(function (root) {
  'use strict';

  function decodeBytes(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder('windows-1252').decode(bytes); // Excel en español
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

  // Devuelve [{ line, cells }] sin las líneas vacías. Lanza Error ante comillas sin cerrar o mal colocadas.
  function parseDelimited(text, delimiter) {
    const records = [];
    let cells = [];
    let cell = '';
    let quoted = false;
    let line = 1;
    let startLine = 1;
    const endRecord = () => {
      cells.push(cell);
      if (cells.some((c) => c.trim() !== '')) records.push({ line: startLine, cells });
      cells = [];
      cell = '';
    };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') {
          // Tras cerrar solo cabe otro campo u otra fila; si no, la comilla se está tragando datos.
          if (![undefined, delimiter, '\n', '\r'].includes(text[i + 1])) {
            throw new Error(`Hay unas comillas mal puestas entre las líneas ${startLine} y ${line}.`);
          }
          quoted = false;
        } else { cell += ch; if (ch === '\n') line++; }
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === delimiter) { cells.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        endRecord();
        line++;
        startLine = line;
      } else cell += ch;
    }
    if (quoted) throw new Error(`Hay unas comillas sin cerrar a partir de la línea ${startLine}.`);
    endRecord();
    return records;
  }

  // Formato español: «1.234,56». Un único punto seguido de tres cifras se lee como millar. NaN si no es válido.
  function parseNumber(value) {
    let t = value.replace(/€/g, '').trim();
    if (t === '') return null;
    if (t === '-') return 0; // cero en el formato «Contabilidad» de Excel
    // Los espacios solo valen como separador de millares: «18000 19000» no es un número.
    if (/^-?\d{1,3}([ \u00a0\u202f]\d{3})+([.,]\d+)?$/.test(t)) t = t.replace(/[ \u00a0\u202f]/g, '');
    if (!/^-?\d[\d.,]*$/.test(t)) return NaN;
    if (/^-?[1-9]\d{0,2},\d{3}$/.test(t)) return NaN; // «1,760» puede ser 1,76 o 1760: no se adivina
    const comma = t.lastIndexOf(',');
    const dot = t.lastIndexOf('.');
    if (comma > -1 && dot > -1) {
      const dec = comma > dot ? ',' : '.';
      const th = dec === ',' ? '.' : ',';
      if (!new RegExp(`^-?\\d{1,3}(\\${th}\\d{3})+\\${dec}\\d+$`).test(t)) return NaN;
      return Number(t.split(th).join('').replace(dec, '.'));
    }
    const sep = comma > -1 ? ',' : dot > -1 ? '.' : null;
    if (!sep) return Number(t);
    const grouped = new RegExp(`^-?[1-9]\\d{0,2}(\\${sep}\\d{3})+$`).test(t);
    if (t.split(sep).length > 2) return grouped ? Number(t.split(sep).join('')) : NaN;
    if (sep === '.' && grouped) return Number(t.replace('.', ''));
    return Number(t.replace(sep, '.'));
  }

  const normalize = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

  const HEADER_ALIASES = {
    id: 'id', sexo: 'sexo', grupo: 'grupo', valor: 'valor', grupo_valor: 'valor', horas: 'horas',
    salario_base: 'salario_base', pagas_extra: 'pagas_extra',
  };
  const REQUIRED = ['id', 'sexo', 'grupo', 'horas', 'salario_base'];
  const IDENTIFYING = /^(nombre|apellidos?|nombre_y_apellidos|dni|nif|nie|email|correo|telefono|direccion|iban|nss)$/;

  function readHeader({ line, cells }, errors) {
    const columns = [];
    const seen = new Set();
    cells.forEach((raw, index) => {
      const name = raw.trim();
      const colon = name.indexOf(':');
      const prefix = colon > -1 ? normalize(name.slice(0, colon)) : '';
      let column = null;
      if (prefix === 'complemento' || prefix === 'extrasalarial') {
        const label = name.slice(colon + 1).trim();
        if (label) column = { key: `${prefix}:${normalize(label)}`, type: prefix, label, index };
      } else {
        const norm = normalize(name).replace(/\s+/g, '_');
        const key = Object.hasOwn(HEADER_ALIASES, norm) ? HEADER_ALIASES[norm] : null;
        if (key) column = { key, type: key, label: name, index };
        else if (IDENTIFYING.test(norm)) {
          errors.push({ line, column: name, message: 'Columna con datos identificativos: elimínala. Usa solo un código seudónimo en «id».' });
          return;
        }
      }
      if (!column) {
        errors.push({ line, column: name || `(columna ${index + 1} sin nombre)`, message: 'Columna no reconocida. Renómbrala como «complemento:Nombre» o «extrasalarial:Nombre», o elimínala.' });
      } else if (seen.has(column.key)) {
        errors.push({ line, column: name, message: 'Columna repetida.' });
      } else {
        seen.add(column.key);
        columns.push(column);
      }
    });
    for (const key of REQUIRED) {
      if (!seen.has(key)) errors.push({ line, column: key, message: 'Falta esta columna obligatoria.' });
    }
    return columns;
  }

  // Muy por encima de una empresa real; evita bloquear el navegador con un fichero equivocado.
  const MAX_ROWS = 50000;
  const MAX_GROUPS = 500;
  const MAX_ERRORS = 1000; // al alcanzarlo se deja de revisar

  const SEX_WORDS = new Map([
    ['mujer', 'mujer'], ['femenino', 'mujer'], ['f', 'mujer'],
    ['hombre', 'hombre'], ['masculino', 'hombre'], ['varon', 'hombre'], ['h', 'hombre'], ['v', 'hombre'],
  ]);

  // «M» es Mujer junto a H/V, pero Masculino junto a F: solo se acepta si el fichero lo deja claro.
  function resolveM(values) {
    const hv = values.has('h') || values.has('v');
    const f = values.has('f');
    if (hv && !f) return 'mujer';
    if (f && !hv) return 'hombre';
    return null;
  }

  const failed = (errors) => ({ people: [], concepts: [], errors });

  function parsePayroll(text) {
    const clean = text.replace(/^﻿/, '');
    let records;
    try {
      records = parseDelimited(clean, detectDelimiter(clean));
    } catch (e) {
      return failed([{ line: 0, column: '', message: e.message }]);
    }
    return validatePayroll(records);
  }

  // «records»: [{ line, cells, numbers? }]. «numbers» trae las celdas numéricas de un .xlsx, que no se reinterpretan.
  function validatePayroll(records) {
    const errors = [];
    if (records.length < 2) {
      return failed([{ line: 0, column: '', message: 'El fichero necesita una cabecera y al menos una fila de datos.' }]);
    }
    const [header, ...body] = records;
    if (body.length > MAX_ROWS) return failed([{ line: 0, column: '', message: 'El fichero supera las 50.000 filas.' }]);
    const columns = readHeader(header, errors);
    if (errors.length) return failed(errors);

    const byKey = new Map(columns.map((c) => [c.key, c]));
    const cellOf = (record, key) => (byKey.has(key) ? (record.cells[byKey.get(key).index] || '').trim() : '');
    const numberOf = (record, key) => record.numbers?.[byKey.get(key).index] ?? parseNumber(cellOf(record, key));
    const mMeans = resolveM(new Set(body.map((r) => normalize(cellOf(r, 'sexo')))));
    const money = columns.filter((c) => ['salario_base', 'pagas_extra', 'complemento', 'extrasalarial'].includes(c.type));
    const width = header.cells.length;
    const ids = new Set();
    const people = [];

    for (const record of body) {
      if (errors.length >= MAX_ERRORS) break;
      const before = errors.length;
      const fail = (column, message) => errors.push({ line: record.line, column, message });
      if (record.cells.length < width || record.cells.slice(width).some((c) => c.trim() !== '')) {
        fail('', record.numbers ? 'Hay datos en columnas sin cabecera.' : `La fila tiene ${record.cells.length} campos y la cabecera ${width}.`);
        continue;
      }
      if (record.cells.some((c) => /[\r\n]/.test(c))) {
        fail('', record.numbers ? 'Una celda contiene un salto de línea: quítalo.' : 'Un campo contiene un salto de línea: revisa las comillas.');
        continue;
      }
      const id = cellOf(record, 'id');
      if (!id) fail('id', 'Falta el código.');
      else if (ids.has(id)) fail('id', 'Código repetido: debe haber una fila por persona.');
      ids.add(id);

      const rawSex = normalize(cellOf(record, 'sexo'));
      const sex = rawSex === 'm' ? mMeans : SEX_WORDS.get(rawSex);
      if (!sex) fail('sexo', rawSex === 'm' ? '«M» es ambiguo en este fichero: usa «mujer» u «hombre».' : 'Valor no válido: usa «mujer» u «hombre».');

      const group = cellOf(record, 'grupo');
      if (!group) fail('grupo', 'Falta el grupo, categoría o puesto.');
      const value = cellOf(record, 'valor');
      if (byKey.has('valor') && !value) fail('valor', 'Falta la agrupación de igual valor (o elimina la columna).');

      const hours = numberOf(record, 'horas');
      if (!(hours > 0) || !Number.isFinite(hours)) fail('horas', 'Las horas deben ser un número mayor que 0, sin separadores ambiguos como «1,760».');

      const amounts = {};
      for (const column of money) {
        const raw = cellOf(record, column.key);
        const n = raw === '' && column.key !== 'salario_base' ? 0 : numberOf(record, column.key);
        if (n === null || !Number.isFinite(n)) fail(column.label, 'Importe vacío, mal formado o ambiguo (como «1,760»).');
        else if (n < 0) fail(column.label, 'El importe no puede ser negativo.');
        else amounts[column.key] = n;
      }
      if (errors.length === before) people.push({ id, sex, group, value, hours, amounts });
    }

    if (['group', 'value'].some((field) => new Set(people.map((p) => p[field])).size > MAX_GROUPS)) {
      errors.push({ line: 0, column: '', message: 'Hay más de 500 grupos distintos en «grupo» o «valor»: agrupa los puestos.' });
    }
    const labels = { salario_base: 'Salario base', pagas_extra: 'Pagas extraordinarias' };
    const concepts = money.map(({ key, type, label }) => ({ key, type, label: labels[key] || label }));
    return { people: errors.length ? [] : people, concepts, errors };
  }

  const api = { decodeBytes, detectDelimiter, parseDelimited, parseNumber, parsePayroll, validatePayroll, MAX_ROWS, MAX_ERRORS };
  root.Paridad = Object.assign(root.Paridad || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
