// Lectura de GeoJSON, KML y CSV a una forma común: { type, parcels, notes }.
// Cada número conserva su texto original: no pasa por coma flotante. Script clásico: file:// y require() en Node.
(function (root) {
  'use strict';
  const { t } = typeof module !== 'undefined' ? require('./i18n.js') : root.Parcela;
  const { parseXml } = typeof module !== 'undefined' ? require('./xml.js') : root.Parcela;

  const MAX_PARCELS = 100000;
  const MAX_JSON_DEPTH = 64;
  const MAX_JSON_VALUES = 6000000;
  const MAX_CSV_ROWS = 1000001; // cabecera y un millón de vértices
  const MAX_CSV_COLUMNS = 200;

  // «text» es el motivo traducible; «message», su versión en español.
  class Rejected extends Error {
    constructor(text) {
      super(String(text));
      this.text = text;
    }
  }
  class Num {
    constructor(raw, line) {
      this.raw = raw;
      if (line) this.line = line;
    }
  }

  const reject = (message) => { throw new Rejected(message); };
  const clip = (s, max = 40) => (s.length > max ? `${s.slice(0, max)}…` : s);
  // Hasta 10 elementos entre comillas; los que ya son textos (t``) se traducen y los demás son valores del fichero.
  const list = (items) => {
    const quoted = items.slice(0, 10).map((s) => t`«${typeof s === 'string' ? clip(s) : s}»`);
    return items.length > 10 ? t`${quoted} y ${items.length - 10} más` : quoted;
  };

  // --- JSON estricto, sin recursión, con claves repetidas rechazadas y objetos como Map ---

  const SPACE = /[ \t\n\r]*/y;
  const SCALAR = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;
  const STRING_STOP = /["\\\u0000-\u001f]/g;

  function parseJson(text) {
    let pos = 0;
    let values = 0;
    const stack = [];
    const fail = (message) => reject(t`JSON no válido (línea ${text.slice(0, pos).split('\n').length}): ${message}.`);
    const space = () => {
      SPACE.lastIndex = pos;
      SPACE.exec(text);
      pos = SPACE.lastIndex;
    };
    const string = () => {
      STRING_STOP.lastIndex = pos + 1;
      for (;;) {
        const stop = STRING_STOP.exec(text);
        if (!stop) fail(t`cadena sin cerrar`);
        if (stop[0] === '"') break;
        if (stop[0] !== '\\') fail(t`carácter de control dentro de una cadena`);
        STRING_STOP.lastIndex = stop.index + 2;
      }
      const raw = text.slice(pos, STRING_STOP.lastIndex);
      pos = STRING_STOP.lastIndex;
      try {
        return JSON.parse(raw);
      } catch {
        return fail(t`secuencia de escape no válida`);
      }
    };
    const key = (map) => {
      space();
      if (text[pos] !== '"') fail(t`se esperaba el nombre de un miembro entre comillas`);
      const name = string();
      if (map.has(name)) fail(t`clave repetida «${clip(name)}»`);
      space();
      if (text[pos++] !== ':') fail(t`falta «:»`);
      return name;
    };

    for (;;) {
      space();
      const ch = text[pos];
      let value;
      if (++values > MAX_JSON_VALUES) fail(t`el fichero tiene demasiados valores`);
      if (ch === '{' || ch === '[') {
        pos++;
        if (stack.length >= MAX_JSON_DEPTH) fail(t`anidamiento excesivo (más de ${MAX_JSON_DEPTH} niveles)`);
        value = ch === '{' ? new Map() : [];
        space();
        if (text[pos] !== (ch === '{' ? '}' : ']')) {
          stack.push({ node: value, key: ch === '{' ? key(value) : null });
          continue;
        }
        pos++;
      } else if (ch === '"') value = string();
      else {
        SCALAR.lastIndex = pos;
        const match = SCALAR.exec(text);
        if (!match) fail(pos >= text.length ? t`el fichero está incompleto` : t`valor no reconocido`);
        pos = SCALAR.lastIndex;
        const word = match[0];
        value = word === 'true' ? true : word === 'false' ? false : word === 'null' ? null : new Num(word);
      }
      for (;;) {
        const top = stack[stack.length - 1];
        space();
        if (!top) {
          if (pos < text.length) fail(t`hay contenido después del final`);
          return value;
        }
        if (top.key === null) top.node.push(value);
        else top.node.set(top.key, value);
        const next = text[pos++];
        if (next === ',') {
          if (top.key !== null) top.key = key(top.node);
          break;
        }
        if (next !== (top.key === null ? ']' : '}')) fail(t`falta «,» o el cierre`);
        value = stack.pop().node;
      }
    }
  }

  // --- GeoJSON ---

  const GEOMETRIES = ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'GeometryCollection'];
  const WGS84 = /^(urn:ogc:def:crs:(OGC:(1\.3)?:CRS84|EPSG:[\d.]*:4326)|(OGC:)?CRS84|EPSG:4326|https?:\/\/www\.opengis\.net\/def\/crs\/(OGC\/1\.3\/CRS84|EPSG\/0\/4326))$/i;

  function checkCrs(object) {
    if (!object.has('crs')) return;
    const crs = object.get('crs');
    const name = crs instanceof Map && crs.get('type') === 'name' && crs.get('properties') instanceof Map
      ? crs.get('properties').get('name') : null;
    if (typeof name !== 'string' || !WGS84.test(name)) reject(t`El miembro «crs» no es WGS 84. No se reproyecta: exporta las coordenadas en WGS 84 (longitud, latitud).`);
  }

  // Miembros que no pasan a la salida. Si uno puede contener parcelas, devuelve además su nombre.
  function foreign(object, known) {
    const extra = [...object.keys()].filter((k) => !known.includes(k));
    return { extra, misplaced: extra.find((k) => ['features', 'geometry', 'geometries', 'coordinates'].includes(k)) };
  }
  const ignored = (extra) => ({ level: 'aviso', message: t`Miembros del GeoJSON que no se exportan: ${list(extra)}.` });

  function geoGeometry(value, parcel) {
    if (value === null || value === undefined) return;
    if (!(value instanceof Map) || typeof value.get('type') !== 'string') {
      parcel.notes.push({ level: 'error', message: t`La geometría no es un objeto GeoJSON con «type».` });
      return;
    }
    checkCrs(value);
    const type = value.get('type');
    const { extra, misplaced } = foreign(value, type === 'GeometryCollection' ? ['type', 'geometries'] : ['type', 'coordinates']);
    if (misplaced) parcel.notes.push({ level: 'error', message: t`La geometría tiene un miembro «${misplaced}» que no le corresponde.` });
    else if (extra.length) parcel.notes.push(ignored(extra));
    parcel.geometry = { type, coordinates: value.get('coordinates') };
  }

  function geoFeature(feature) {
    const parcel = { id: '', geometry: null, props: [], notes: [] };
    if (!(feature instanceof Map) || feature.get('type') !== 'Feature') {
      parcel.notes.push({ level: 'error', message: t`El elemento no es un objeto «Feature».` });
      return parcel;
    }
    checkCrs(feature);
    const { extra, misplaced } = foreign(feature, ['type', 'geometry', 'properties']);
    if (misplaced) parcel.notes.push({ level: 'error', message: t`El «Feature» tiene un miembro «${misplaced}» que no le corresponde.` });
    else if (extra.length) parcel.notes.push(ignored(extra));
    const props = feature.get('properties');
    if (props instanceof Map) parcel.props = [...props];
    else if (props !== null && props !== undefined) parcel.notes.push({ level: 'error', message: t`«properties» no es un objeto.` });
    const id = feature.get('id') ?? (props instanceof Map ? props.get('ProductionPlace') : null);
    parcel.id = typeof id === 'string' ? id : id instanceof Num ? id.raw : '';
    geoGeometry(feature.get('geometry'), parcel);
    return parcel;
  }

  function readGeoJson(text) {
    const data = parseJson(text);
    const type = data instanceof Map ? data.get('type') : null;
    if (type === 'Feature') return { parcels: [geoFeature(data)], notes: [] };
    if (type === 'FeatureCollection') {
      checkCrs(data);
      const features = data.get('features');
      if (!Array.isArray(features)) reject(t`La «FeatureCollection» no tiene una lista «features».`);
      const { extra, misplaced } = foreign(data, ['type', 'features']);
      if (misplaced) reject(t`La «FeatureCollection» tiene un miembro «${misplaced}» que no le corresponde.`);
      return { parcels: features.map(geoFeature), notes: extra.length ? [ignored(extra)] : [] };
    }
    if (!GEOMETRIES.includes(type)) reject(t`El JSON no es un GeoJSON: se esperaba «FeatureCollection», «Feature» o una geometría.`);
    const parcel = { id: '', geometry: null, props: [], notes: [{ level: 'cambio', message: t`Geometría suelta envuelta en un «Feature».` }] };
    geoGeometry(data, parcel);
    return { parcels: [parcel], notes: [] };
  }

  // --- KML ---

  const KML_GEOMETRY = ['Point', 'LineString', 'LinearRing', 'Polygon', 'MultiGeometry', 'Model', 'Track', 'MultiTrack'];
  const named = (node, name) => node.children.filter((c) => c.name === name);
  function only(node, name) {
    const found = named(node, name);
    if (found.length !== 1) reject(t`<${node.name}> debe tener exactamente un <${name}>.`);
    return found[0];
  }

  function kmlPositions(node) {
    const element = only(node, 'coordinates');
    if (element.children.length) reject(t`<coordinates> contiene otros elementos.`);
    const text = element.text.trim();
    if (!text) reject(t`Hay un elemento <coordinates> vacío.`);
    return text.split(/\s+/).map((tuple) => {
      const parts = tuple.split(',');
      if (parts.length < 2 || parts.length > 3 || parts.includes('')) reject(t`Coordenada mal formada «${clip(tuple)}»: se espera «longitud,latitud» sin espacios.`);
      return parts.map((p) => new Num(p));
    });
  }

  function kmlGeometry(node) {
    if (node.name === 'Point') {
      const positions = kmlPositions(node);
      if (positions.length !== 1) reject(t`Un <Point> debe tener una sola posición.`);
      return { type: 'Point', coordinates: positions[0] };
    }
    if (node.name === 'Polygon') {
      if (named(node, 'innerBoundaryIs').length) reject(t`El polígono tiene huecos (<innerBoundaryIs>): divide la parcela en polígonos sin huecos.`);
      const other = node.children.find((c) => !['outerBoundaryIs', 'extrude', 'tessellate', 'altitudeMode', 'drawOrder'].includes(c.name));
      if (other) reject(t`Elemento <${clip(other.name)}> no admitido dentro de <Polygon>.`);
      const outer = only(node, 'outerBoundaryIs');
      const ring = only(outer, 'LinearRing');
      if (outer.children.length !== 1) reject(t`<outerBoundaryIs> solo puede contener un <LinearRing>.`);
      return { type: 'Polygon', coordinates: [kmlPositions(ring)] };
    }
    if (node.name === 'MultiGeometry') {
      const kinds = new Set(node.children.map((c) => c.name));
      const [kind] = kinds;
      if (kinds.size !== 1 || !['Point', 'Polygon'].includes(kind)) {
        reject(t`<MultiGeometry> solo admite varios puntos o varios polígonos, sin mezclarlos ni incluir otros elementos.`);
      }
      return { type: `Multi${kind}`, coordinates: node.children.map((c) => kmlGeometry(c).coordinates) };
    }
    return reject(t`Geometría <${clip(node.name)}> no admitida: usa puntos o polígonos.`);
  }

  function kmlData(placemark, notes) {
    const entries = [];
    const unknown = [];
    // El valor va como texto en <Data><value> o en <SimpleData>; cualquier otra forma se perdería.
    let odd = false;
    const add = (node, holders) => {
      if (!Object.hasOwn(node.attrs, 'name')) {
        unknown.push(node.name);
        return;
      }
      if (holders.length > 1 || holders.some((h) => h.children.length) || (!holders.includes(node) && node.text.trim())) odd = true;
      entries.push([node.attrs.name, holders.map((h) => h.text).join('').trim()]);
    };
    for (const data of named(placemark, 'ExtendedData')) {
      for (const child of data.children) {
        if (child.name === 'Data') add(child, named(child, 'value'));
        else if (child.name === 'SimpleData') add(child, [child]);
        else if (child.name === 'SchemaData') {
          for (const item of child.children) {
            if (item.name === 'SimpleData') add(item, [item]);
            else unknown.push(item.name);
          }
        } else unknown.push(child.name);
      }
    }
    if (odd) notes.push({ level: 'error', message: t`Hay datos de <ExtendedData> mal formados: cada valor debe ser un único texto en <value> o <SimpleData>.` });
    if (unknown.length) notes.push({ level: 'aviso', message: t`Datos de <ExtendedData> no reconocidos, no se exportan: ${list(unknown)}.` });
    const seen = new Set();
    const repeated = new Set();
    for (const [name] of entries) (seen.has(name) ? repeated : seen).add(name);
    if (repeated.size) notes.push({ level: 'error', message: t`Datos repetidos en <ExtendedData>: ${list([...repeated])}.` });
    return entries.filter(([, value]) => value !== '');
  }

  // Sin tildes, mayúsculas ni separadores: «Área» o «producer_name» son otra grafía de la misma propiedad.
  const squash = (key) => key.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
  // En CSV y KML todo es texto: «Area» pasa a número solo si lo es sin ambigüedad.
  const typed = (entries, pattern) => entries.map(([key, value]) => [key,
    squash(key) === 'area' && pattern.test(value) ? new Num(value.replace(',', '.')) : value]);

  function kmlPlacemark(node, geometries) {
    const notes = [];
    const names = node.children.filter((c) => c.name === 'name' && c.uri === node.uri);
    const name = names.length ? names[0].text.trim() : '';
    const props = kmlData(node, notes);
    if (names.length > 1 || names[0]?.children.length) {
      notes.push({ level: 'error', message: t`El <Placemark> tiene más de un <name> o un <name> que no es solo texto.` });
    }
    const given = props.find(([key]) => squash(key) === 'productionplace');
    if (name && !given) props.push(['ProductionPlace', name]);
    else if (name && given[1] !== name) notes.push({ level: 'aviso', message: t`El <name> no se exporta: «ProductionPlace» ya viene en <ExtendedData>.` });
    if (named(node, 'description').some((d) => d.text.trim() || d.children.length)) {
      notes.push({ level: 'aviso', message: t`La <description> no se exporta.` });
    }
    const parcel = { id: name || node.attrs.id || '', geometry: null, props: typed(props, /^-?\d+(\.\d+)?$/), notes };
    try {
      if (geometries.length > 1) reject(t`El <Placemark> tiene varias geometrías.`);
      parcel.geometry = kmlGeometry(geometries[0]);
    } catch (error) {
      if (!(error instanceof Rejected)) throw error;
      notes.push({ level: 'error', message: error.text });
    }
    return parcel;
  }

  function readKml(text) {
    const tree = parseXml(text);
    if (tree.name !== 'kml') reject(t`El fichero XML no es un KML (falta el elemento raíz <kml>).`);
    const parcels = [];
    const notes = [];
    const found = new Map(); // aviso → veces: cientos de miles de elementos iguales no multiplican las notas
    const warn = (message) => {
      const key = String(message);
      const seen = found.get(key);
      if (seen) seen.times++;
      else found.set(key, { message, times: 1 });
    };
    const empty = [];
    const stack = [{ node: tree, parent: '' }];
    while (stack.length) {
      const { node, parent } = stack.pop();
      if (node.name === 'Placemark') {
        const geometries = node.children.filter((c) => KML_GEOMETRY.includes(c.name));
        if (geometries.length) parcels.push(kmlPlacemark(node, geometries));
        else empty.push(named(node, 'name')[0]?.text.trim() || node.attrs.id || t`sin nombre`);
      } else if (node.name.toLowerCase() === 'placemark') {
        warn(t`El elemento <${node.name}> no se reconoce (debe escribirse <Placemark>): no se exporta.`);
      } else if (node.name === 'NetworkLink') {
        warn(t`Hay un <NetworkLink>: su contenido externo no se carga ni se revisa. Pide ese fichero aparte.`);
      } else if (['GroundOverlay', 'ScreenOverlay', 'PhotoOverlay'].includes(node.name)) {
        warn(t`El elemento <${node.name}> no se exporta.`);
      } else if (node.name === 'ExtendedData' && parent !== 'Placemark') {
        warn(t`Hay un <ExtendedData> fuera de un <Placemark>: sus datos no se aplican a ninguna parcela.`);
      } else if (KML_GEOMETRY.includes(node.name) && !['Placemark', 'MultiGeometry', 'outerBoundaryIs', 'innerBoundaryIs'].includes(parent)) {
        warn(t`Hay un <${node.name}> que no cuelga directamente de un <Placemark>: no se exporta.`);
      }
      for (let i = node.children.length - 1; i >= 0; i--) stack.push({ node: node.children[i], parent: node.name });
    }
    // «unchecked»: queda contenido sin revisar; otros avisos de fichero no lo implican.
    for (const { message, times } of found.values()) notes.push({ level: 'aviso', unchecked: true, message: times > 1 ? t`${message} (${times} veces)` : message });
    if (empty.length) {
      notes.push({ level: 'aviso', unchecked: true, message: t`${empty.length} <Placemark> sin geometría reconocida (no son parcelas y no se exportan): ${list(empty)}.` });
    }
    return { parcels, notes };
  }

  function decodeXml(bytes) {
    if (isUtf16(bytes)) return decode(bytes, bytes[0] === 0xff ? 'utf-16le' : 'utf-16be');
    const head = String.fromCharCode(...bytes.subarray(0, 200));
    const declared = /<\?xml[^>]*?encoding\s*=\s*["']([^"']*)["']/.exec(head)?.[1].toLowerCase() || 'utf-8';
    if (['iso-8859-1', 'windows-1252'].includes(declared)) return decode(bytes, 'windows-1252');
    if (!['utf-8', 'us-ascii'].includes(declared)) reject(t`Codificación «${clip(declared)}» no admitida: guarda el KML en UTF-8.`);
    return decode(bytes, 'utf-8');
  }

  // --- CSV (lector tomado de Paridad Local) ---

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
    const records = [];
    let cells = [];
    let cell = '';
    let quoted = false;
    let line = 1;
    let startLine = 1;
    const endRecord = () => {
      cells.push(cell);
      if (cells.some((c) => c.trim() !== '')) records.push({ line: startLine, cells });
      if (records.length > MAX_CSV_ROWS) reject(t`El CSV supera el millón de filas.`);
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
            reject(t`Hay unas comillas mal puestas entre las líneas ${startLine} y ${line}.`);
          }
          quoted = false;
        } else { cell += ch; if (ch === '\n' || (ch === '\r' && text[i + 1] !== '\n')) line++; }
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === delimiter) {
        cells.push(cell);
        cell = '';
        if (cells.length >= MAX_CSV_COLUMNS) reject(t`La línea ${startLine} del CSV supera las ${MAX_CSV_COLUMNS} columnas.`);
      }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        endRecord();
        line++;
        startLine = line;
      } else cell += ch;
    }
    if (quoted) reject(t`Hay unas comillas sin cerrar a partir de la línea ${startLine}.`);
    endRecord();
    return records;
  }

  const CSV_COLUMNS = new Map([
    ['id', 'id'], ['lat', 'lat'], ['latitud', 'lat'], ['lon', 'lon'], ['longitud', 'lon'],
    ['producername', 'ProducerName'], ['producercountry', 'ProducerCountry'], ['productionplace', 'ProductionPlace'], ['area', 'Area'],
  ]);

  function readCsv(text) {
    const delimiter = detectDelimiter(text);
    const records = parseDelimited(text, delimiter);
    if (!records.length) reject(t`El fichero está vacío.`);
    const [header, ...body] = records;
    const columns = new Map(); // nombre canónico → índice
    const properties = []; // [nombre en la salida o grafía original, índice]
    const unknown = [];
    header.cells.forEach((raw, index) => {
      const name = raw.trim();
      const known = CSV_COLUMNS.get(name.toLowerCase());
      if (known) {
        if (columns.has(known)) reject(t`La columna «${known}» está repetida en la cabecera.`);
        columns.set(known, index);
        if (known !== 'id' && known !== 'lat' && known !== 'lon') properties.push([known, index]);
      } else if (['producername', 'producercountry', 'productionplace', 'area'].includes(squash(name))) {
        properties.push([name, index]); // otra grafía: la juzga la misma regla que en GeoJSON
      } else if (name || body.some((r) => r.cells[index]?.trim())) unknown.push(name || t`columna ${index + 1} sin nombre`);
    });
    const missing = ['id', 'lat', 'lon'].filter((c) => !columns.has(c));
    if (missing.length) reject(t`No se reconoce el fichero: no es GeoJSON ni KML, y como CSV le faltan las columnas obligatorias ${list(missing)} (la primera fila debe ser la cabecera).`);

    const width = header.cells.length;
    const cell = (record, index) => (record.cells[index] || '').trim();
    const groups = [];
    for (const record of body) {
      const id = cell(record, columns.get('id'));
      const last = groups[groups.length - 1];
      if (id && last && last.id === id) last.rows.push(record);
      else if (groups.push({ id, rows: [record] }) > MAX_PARCELS) reject(t`El CSV supera las ${MAX_PARCELS} parcelas: divídelo en varios ficheros.`);
    }
    const times = new Map();
    for (const { id } of groups) times.set(id, (times.get(id) || 0) + 1);

    const parcels = groups.map(({ id, rows }) => {
      const notes = [];
      const error = (message, line) => notes.push({ level: 'error', message, line });
      if (!id) error(t`Falta el «id».`, rows[0].line);
      else if (times.get(id) > 1) error(t`El mismo «id» aparece en filas no consecutivas: agrupa sus vértices o usa un «id» distinto.`, rows[0].line);
      // Con «,», una celda de más delata decimales con coma sin comillas, aunque las sobrantes estén vacías.
      const extra = (r) => (delimiter === ',' ? r.cells.length > width : r.cells.slice(width).some((c) => c.trim() !== ''));
      const bad = rows.find((r) => r.cells.length < width || extra(r));
      if (bad) error(t`La fila tiene ${bad.cells.length} campos y la cabecera ${width} (¿comas decimales sin comillas?).`, bad.line);
      const changed = properties.filter(([, index]) => rows.some((r) => cell(r, index) !== cell(rows[0], index)));
      if (changed.length) {
        const row = rows.find((r) => changed.some(([, index]) => cell(r, index) !== cell(rows[0], index)));
        error(t`${list(changed.map(([name]) => name))} cambia entre filas con el mismo «id».`, row.line);
      }
      const props = properties.map(([name, index]) => [name, cell(rows[0], index)]).filter(([, value]) => value !== '');
      // Dos enteros en «lat» y «lon» con separador «,»: «6,000125» puede haber pasado a ser dos celdas.
      const whole = delimiter === ',' ? rows.filter((r) => ['lat', 'lon'].every((axis) => /^[+-]?\d+$/.test(cell(r, columns.get(axis))))) : [];
      if (whole.length) {
        const message = t`Filas con «lat» y «lon» sin parte decimal: ${whole.length}. En un CSV separado por «,», puede ser una coma decimal sin comillas que ha desplazado columnas.`;
        notes.push({ level: 'aviso', message, line: whole[0].line });
      }
      let geometry = null;
      if (!bad) {
        const positions = rows.map((r) => ['lon', 'lat'].map((axis) => {
          const raw = cell(r, columns.get(axis));
          return new Num(raw.includes('.') ? raw : raw.replace(',', '.'), r.line);
        }));
        geometry = positions.length === 1
          ? { type: 'Point', coordinates: positions[0] }
          : { type: 'Polygon', coordinates: [positions], autoClose: true };
      }
      return { id, line: rows[0].line, geometry, props: typed(props, /^-?\d+([.,]\d+)?$/), notes };
    });
    const notes = unknown.length ? [{ level: 'aviso', message: t`Columnas no reconocidas, no se exportan: ${list(unknown)}.` }] : [];
    return { parcels, notes };
  }

  // --- Detección por contenido ---

  const isUtf16 = (b) => (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff);
  function decode(bytes, encoding) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      return reject(t`El texto no es ${encoding.toUpperCase()} válido.`);
    }
  }
  // UTF-8 leído como Windows-1252: «Ã±», «Ã‘», «Â°»… (los bytes 80–9F salen como controles o como signos).
  const MOJIBAKE = /[ÂÃ][\u0080-¿€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/;
  // Devuelve [texto, si se ha supuesto Windows-1252].
  function decodeCsv(bytes) {
    if (isUtf16(bytes)) return [decode(bytes, bytes[0] === 0xff ? 'utf-16le' : 'utf-16be'), false];
    try {
      return [new TextDecoder('utf-8', { fatal: true }).decode(bytes), false];
    } catch {
      return [new TextDecoder('windows-1252').decode(bytes), true]; // Excel en español
    }
  }

  function readFile(bytes) {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5)) {
      reject(t`Es un KMZ u otro fichero comprimido (ZIP), que no se admite: descomprímelo y carga el .kml que contiene.`);
    }
    let first;
    if (isUtf16(bytes)) first = decodeCsv(bytes)[0].trimStart()[0];
    else {
      let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
      while ([9, 10, 13, 32].includes(bytes[i])) i++;
      first = i < bytes.length ? String.fromCharCode(bytes[i]) : undefined;
    }
    if (first === undefined) reject(t`El fichero está vacío.`);
    if (first === '{' || first === '[') {
      if (isUtf16(bytes)) reject(t`El GeoJSON debe estar en UTF-8.`);
      return { type: 'GeoJSON', ...readGeoJson(decode(bytes, 'utf-8')) };
    }
    if (first === '<') return { type: 'KML', ...readKml(decodeXml(bytes)) };
    const [text, assumed] = decodeCsv(bytes);
    if (text.includes('\0')) reject(t`El fichero es binario: solo se admiten GeoJSON, KML y CSV.`);
    if (assumed && MOJIBAKE.test(text)) reject(t`El CSV mezcla codificaciones (parte en UTF-8 y parte no): guárdalo entero en UTF-8.`);
    const read = readCsv(text);
    if (assumed) read.notes.push({ level: 'aviso', message: t`El CSV no es UTF-8: se ha leído como Windows-1252. Comprueba acentos y eñes.` });
    return { type: 'CSV', ...read };
  }

  const api = { MAX_PARCELS, Rejected, Num, readFile, parseJson, parseDelimited, detectDelimiter, squash, clip, list };
  root.Parcela = Object.assign(root.Parcela || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
