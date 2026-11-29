// Reglas de geometría y propiedades, límites y GeoJSON de salida. Script clásico: file:// y require() en Node.
(function (root) {
  'use strict';
  const { t, translate } = typeof module !== 'undefined' ? require('./i18n.js') : root.Parcela;
  const { MAX_PARCELS, Rejected, Num, readFile, squash, clip, list } = typeof module !== 'undefined' ? require('./read.js') : root.Parcela;
  const { XmlError } = typeof module !== 'undefined' ? require('./xml.js') : root.Parcela;

  const LIMITS = {
    files: 100,
    fileBytes: 30000000,
    totalBytes: 100000000,
    parcels: MAX_PARCELS,
    vertices: 1000000,
    work: 60000000, // pares de lados por fichero: un polígono de 10 000 vértices tiene como mucho 50 millones
    partBytes: 25000000,
    partProducers: 1000,
  };
  const HEAD = '{"type":"FeatureCollection","features":[';
  const TAIL = ']}';

  const COUNTRIES = new Set((
    'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ '
    + 'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR '
    + 'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP '
    + 'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT '
    + 'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW '
    + 'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ '
    + 'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' '));

  const bad = (message, line) => { throw Object.assign(new Rejected(message), { line }); };

  // --- Coordenadas ---

  const DECIMAL = /^([+-]?)(\d+)(?:\.(\d+))?$/;
  const EXPONENT = /^[+-]?[\d.]+[eE][+-]?\d+$/;

  // Devuelve millonésimas de grado (entero exacto) y el texto truncado.
  function coordinate(value, limit, axis, tally) {
    if (!(value instanceof Num)) bad(t`La ${axis} no es un número.`);
    const { raw, line } = value;
    if (raw === '') bad(t`Falta la ${axis}.`, line);
    const match = DECIMAL.exec(raw);
    if (!match) {
      bad(EXPONENT.test(raw) ? t`La ${axis} «${clip(raw)}» usa notación exponencial: escribe todos los decimales.`
        : t`La ${axis} «${clip(raw)}» no es un número finito.`, line);
    }
    const [, sign, integer, fraction = ''] = match;
    const int = integer.replace(/^0+(?=\d)/, '');
    const whole = int.length > 3 ? Infinity : Number(int);
    if (whole > limit || (whole === limit && /[1-9]/.test(fraction))) {
      bad(t`La ${axis} «${clip(raw)}» está fuera de ±${limit}. Orden: longitud, latitud en WGS 84.`, line);
    }
    const kept = fraction.slice(0, 6);
    const text = `${sign === '-' ? '-' : ''}${int}${kept ? `.${kept}` : ''}`;
    if (fraction.length > 6) {
      tally.truncated++;
      tally.example ||= `${clip(raw)} → ${text}`;
    } else if (fraction.length < 6) tally.short++;
    return { micro: (sign === '-' ? -1 : 1) * (whole * 1e6 + Number(kept.padEnd(6, '0'))), text };
  }

  function position(value, tally) {
    if (!Array.isArray(value) || value.length < 2 || value.length > 3) bad(t`Cada posición debe ser [longitud, latitud], con la altitud como mucho.`);
    const x = coordinate(value[0], 180, t`longitud`, tally);
    const y = coordinate(value[1], 90, t`latitud`, tally);
    if (value.length === 3) {
      if (!(value[2] instanceof Num) || !Number.isFinite(Number(value[2].raw))) bad(t`La altitud no es un número.`, value[2]?.line);
      tally.altitude++;
    }
    return { x: x.micro, y: y.micro, json: `[${x.text},${y.text}]` };
  }

  // --- Geometría exacta sobre millonésimas de grado ---

  // Signo del giro p→q→r. El redondeo a double es monótono: si los productos difieren, el signo es correcto;
  // si coinciden y son grandes, se decide con BigInt.
  function orient(p, q, r) {
    const ax = q.x - p.x;
    const ay = q.y - p.y;
    const bx = r.x - p.x;
    const by = r.y - p.y;
    const left = ax * by;
    const right = ay * bx;
    if (left > right) return 1;
    if (left < right) return -1;
    if (Math.abs(left) < Number.MAX_SAFE_INTEGER) return 0;
    const exact = BigInt(ax) * BigInt(by) - BigInt(ay) * BigInt(bx);
    return exact > 0n ? 1 : exact < 0n ? -1 : 0;
  }

  // Supone que las cajas de ambos segmentos ya se solapan.
  function touch(a, b, c, d) {
    const o1 = orient(a, b, c);
    const o2 = orient(a, b, d);
    if (o1 * o2 > 0) return false;
    const o3 = orient(c, d, a);
    const o4 = orient(c, d, b);
    return o3 * o4 <= 0;
  }

  // «v»: vértices del anillo sin repetir el de cierre. Devuelve el primer problema o null.
  function ringProblem(v, budget) {
    const n = v.length;
    const next = (i) => v[(i + 1) % n];
    const number = (i) => v[i].n ?? i + 1; // posición en el fichero, antes de eliminar repetidos
    for (let i = 0; i < n; i++) {
      if (Math.abs(next(i).x - v[i].x) > 180e6) return t`Un lado abarca más de 180° de longitud (antimeridiano): divide la parcela.`;
    }
    if (new Set(v.map((p) => `${p.x} ${p.y}`)).size !== n) return t`El anillo repite un vértice en puntos no consecutivos (se toca a sí mismo).`;
    const other = v.find((p) => p.x !== v[0].x || p.y !== v[0].y);
    if (!other || v.every((p) => orient(v[0], other, p) === 0)) return t`El polígono tiene área nula (todos los vértices están en línea).`;
    for (let i = 0; i < n; i++) {
      const p = v[(i + n - 1) % n];
      const q = v[i];
      const r = next(i);
      if (orient(p, q, r) === 0 && Math.sign(p.x - q.x) === Math.sign(r.x - q.x) && Math.sign(p.y - q.y) === Math.sign(r.y - q.y)) {
        return t`El contorno forma un pico que vuelve sobre sí mismo en el vértice ${number(i)}.`;
      }
    }
    // Barrido por el eje en que el anillo es más largo: solo se comparan lados cuyas cajas se solapan.
    const minX = new Int32Array(n);
    const maxX = new Int32Array(n);
    const minY = new Int32Array(n);
    const maxY = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const a = v[i];
      const b = next(i);
      minX[i] = Math.min(a.x, b.x);
      maxX[i] = Math.max(a.x, b.x);
      minY[i] = Math.min(a.y, b.y);
      maxY[i] = Math.max(a.y, b.y);
    }
    const [low, high] = bounds(v);
    const [lo, hi, from, to] = high.x - low.x >= high.y - low.y ? [minX, maxX, minY, maxY] : [minY, maxY, minX, maxX];
    const order = Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => lo[a] - lo[b]);
    for (let s = 0; s < n; s++) {
      const i = order[s];
      for (let u = s + 1; u < n && lo[order[u]] <= hi[i]; u++) {
        const j = order[u];
        if (--budget.left < 0) {
          return t`No se ha podido comprobar que los lados no se cruzan dentro del límite de cálculo: divide la parcela o el fichero.`;
        }
        if (from[j] > to[i] || to[j] < from[i]) continue;
        const gap = Math.abs(i - j);
        if (gap === 1 || gap === n - 1) continue;
        if (touch(v[i], next(i), v[j], next(j))) {
          const [a, b] = [number(i), number(j)].sort((x, y) => x - y);
          return t`Los lados que empiezan en los vértices ${a} y ${b} se cruzan, se tocan o se solapan.`;
        }
      }
    }
    return null;
  }

  // --- Relación entre los polígonos de un «MultiPolygon» (anillos ya comprobados uno a uno) ---

  const between = (v, a, b) => v >= Math.min(a, b) && v <= Math.max(a, b);
  const within = (a, b, p) => between(p.x, a.x, b.x) && between(p.y, a.y, b.y);
  // Las cajas de los segmentos (o diagonales de caja) a–b y c–d no se tocan.
  const apart = (a, b, c, d) => Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x)
    || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y);
  function bounds(ring) {
    const low = { x: Infinity, y: Infinity };
    const high = { x: -Infinity, y: -Infinity };
    for (const { x, y } of ring) {
      low.x = Math.min(low.x, x);
      low.y = Math.min(low.y, y);
      high.x = Math.max(high.x, x);
      high.y = Math.max(high.y, y);
    }
    return [low, high];
  }

  // Punto frente a anillo: 1 dentro, 0 en el borde, -1 fuera.
  function side(m, ring) {
    let odd = false;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const o = orient(a, b, m);
      if (o === 0 && within(a, b, m)) return 0;
      if ((a.y > m.y) !== (b.y > m.y) && o === (b.y > a.y ? 1 : -1)) odd = !odd;
    }
    return odd ? 1 : -1;
  }

  // «overlap» (interiores comunes), «edge» (comparten un tramo), «touch» (solo puntos), null o «limit».
  function relate(first, second, budget) {
    let touched = false;
    let shared = false;
    for (const [P, Q] of [[first, second], [second, first]]) {
      let outside = false;
      let hits = 0;
      for (let i = 0; i < P.ring.length; i++) {
        if (--budget.left < 0) return 'limit';
        const a = P.ring[i];
        const b = P.ring[(i + 1) % P.ring.length];
        if (apart(a, b, ...Q.box)) continue;
        const cuts = [a, b];
        let hit = false;
        for (let j = 0; j < Q.ring.length; j++) {
          if (--budget.left < 0) return 'limit';
          const c = Q.ring[j];
          const d = Q.ring[(j + 1) % Q.ring.length];
          if (apart(a, b, c, d)) continue;
          const o1 = orient(a, b, c);
          const o2 = orient(a, b, d);
          const o3 = orient(c, d, a);
          const o4 = orient(c, d, b);
          if (o1 * o2 > 0 || o3 * o4 > 0) continue;
          if (o1 * o2 < 0 && o3 * o4 < 0) return 'overlap';
          hit = true;
          if (o1 === 0 && within(a, b, c)) cuts.push(c);
        }
        if (!hit) continue;
        hits++;
        touched = true;
        // Cada tramo entre puntos de contacto está dentro, fuera o sobre el borde: lo dice su punto medio.
        cuts.sort((p, q) => p.x - q.x || p.y - q.y);
        for (let k = 1; k < cuts.length; k++) {
          if (cuts[k].x === cuts[k - 1].x && cuts[k].y === cuts[k - 1].y) continue;
          if ((budget.left -= Q.ring.length) < 0) return 'limit';
          const s = side({ x: (cuts[k].x + cuts[k - 1].x) / 2, y: (cuts[k].y + cuts[k - 1].y) / 2 }, Q.ring);
          if (s === 1) return 'overlap';
          if (s === -1) outside = true;
          if (s === 0) shared = true;
        }
      }
      // Un lado que no toca el otro anillo está entero dentro o fuera; sin contactos basta mirar uno.
      if (hits < P.ring.length) {
        if (!hits) {
          if ((budget.left -= Q.ring.length) < 0) return 'limit';
          const [a, b] = P.ring;
          if (side({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, Q.ring) === 1) return 'overlap';
        }
        outside = true;
      }
      if (!outside) return 'overlap'; // todo el borde de P está sobre Q: misma superficie
    }
    return shared ? 'edge' : touched ? 'touch' : null;
  }

  // Devuelve { kind, pair } ante el primer par inadmisible (o sin comprobar) y, si no, { touching: [pares] }.
  function partsProblem(rings, budget) {
    const parts = rings.map((ring, i) => {
      const twice = ring.map((p) => ({ x: 2 * p.x, y: 2 * p.y })); // así los puntos medios siguen siendo enteros
      return { ring: twice, box: bounds(twice), number: i + 1 };
    });
    // Se barre por el eje que más pares separa: así una columna o una fila de polígonos no cuesta n².
    const separated = (axis) => {
      const [low, high] = [0, 1].map((side) => Float64Array.from(parts, (p) => p.box[side][axis]).sort());
      let ended = 0;
      return low.reduce((total, start) => {
        while (high[ended] < start) ended++;
        return total + ended;
      }, 0);
    };
    const axis = separated('x') >= separated('y') ? 'x' : 'y';
    parts.sort((a, b) => a.box[0][axis] - b.box[0][axis]);
    const touching = [];
    for (let s = 0; s < parts.length; s++) {
      for (let u = s + 1; u < parts.length && parts[u].box[0][axis] <= parts[s].box[1][axis]; u++) {
        if (--budget.left < 0) return { kind: 'limit' };
        if (apart(...parts[s].box, ...parts[u].box)) continue;
        const kind = relate(parts[s], parts[u], budget);
        if (!kind) continue;
        const pair = [parts[s].number, parts[u].number].sort((a, b) => a - b);
        if (kind !== 'touch') return { kind, pair };
        touching.push(pair);
      }
    }
    return { touching };
  }

  function checkRing(raw, close, tally, budget) {
    if (!Array.isArray(raw) || !raw.length) bad(t`Hay un anillo vacío o que no es una lista de posiciones.`);
    const points = [];
    for (const [index, value] of raw.entries()) {
      const p = { ...position(value, tally), n: index + 1 };
      const last = points[points.length - 1];
      if (last && last.x === p.x && last.y === p.y) tally.duplicates++;
      else points.push(p);
    }
    const first = points[0];
    const last = points[points.length - 1];
    if (first.x !== last.x || first.y !== last.y) {
      if (!close) bad(t`El anillo está abierto (la última posición no es igual a la primera). Con «correcciones seguras» se cierra.`);
      points.push(first);
      tally.closed++;
    }
    if (points.length < 4) bad(t`El anillo necesita al menos 4 posiciones (3 vértices distintos y el de cierre).`);
    const problem = ringProblem(points.slice(0, -1), budget);
    if (problem) bad(problem);
    return points;
  }

  // Devuelve { json, key, tally, warnings }; «key» identifica geometrías idénticas.
  function checkGeometry(geometry, safe, budget) {
    const { type, coordinates } = geometry;
    const tally = { truncated: 0, short: 0, altitude: 0, duplicates: 0, closed: 0, example: '' };
    const warnings = [];
    const array = (value) => (Array.isArray(value) ? value : bad(t`Las coordenadas de «${type}» no tienen la estructura esperada.`));
    const join = (items) => ({ json: `[${items.map((i) => i.json).join(',')}]`, key: `[${items.map((i) => i.key).join('')}]` });
    const point = (value) => {
      const p = position(value, tally);
      return { json: p.json, key: `${p.x} ${p.y};` };
    };
    const outlines = []; // anillos sin la posición de cierre, para compararlos entre sí
    const polygon = (rings) => {
      if (array(rings).length > 1) bad(t`El polígono tiene huecos (más de un anillo): divide la parcela en polígonos sin huecos. No se borra ningún hueco.`);
      const points = checkRing(rings[0], safe || geometry.autoClose, tally, budget);
      outlines.push(points.slice(0, -1));
      return join([{ json: `[${points.map((p) => p.json).join(',')}]`, key: points.map((p) => `${p.x} ${p.y};`).join('') }]);
    };
    let shape;
    if (type === 'Point') shape = point(coordinates);
    else if (type === 'MultiPoint') {
      if (array(coordinates).length < 2) bad(t`Un «MultiPoint» necesita 2 posiciones o más.`);
      const points = coordinates.map(point);
      const first = new Map();
      const same = [];
      points.forEach(({ key }, i) => {
        if (first.has(key)) same.push(t`${first.get(key)} y ${i + 1}`);
        else first.set(key, i + 1);
      });
      if (same.length) {
        bad(t`«MultiPoint» con posiciones iguales tras truncar a 6 decimales: ${same.slice(0, 10)}${same.length > 10 ? t` y ${same.length - 10} pares más` : ''}.`);
      }
      shape = join(points);
    } else if (type === 'Polygon') shape = polygon(coordinates);
    else if (type === 'MultiPolygon') {
      if (!array(coordinates).length) bad(t`El «MultiPolygon» está vacío.`);
      if (coordinates.length === 1) warnings.push(t`«MultiPolygon» con un solo polígono: bastaría un «Polygon».`);
      shape = join(coordinates.map((rings, i) => {
        try {
          return polygon(rings);
        } catch (error) {
          if (error instanceof Rejected) error.text = t`Polígono ${i + 1}: ${error.text}`;
          throw error;
        }
      }));
      const { kind, pair, touching } = partsProblem(outlines, budget);
      if (kind === 'limit') bad(t`No se ha podido comprobar dentro del límite de cálculo que los polígonos del «MultiPolygon» no se solapan: divide la parcela o el fichero.`);
      if (kind) {
        bad(t`Los polígonos ${t`${pair[0]} y ${pair[1]}`} del «MultiPolygon» ${kind === 'overlap' ? t`se solapan o uno contiene al otro` : t`comparten un tramo de lado`}: sepáralos o únelos en uno.`);
      }
      if (touching.length) warnings.push(t`Polígonos del «MultiPolygon» que se tocan en algún punto: ${touching.length} pares (el primero, ${t`${touching[0][0]} y ${touching[0][1]}`}).`);
    } else bad(t`Geometría «${clip(String(type))}» no admitida: usa «Point», «MultiPoint», «Polygon» o «MultiPolygon».`);
    return { json: `{"type":"${type}","coordinates":${shape.json}}`, key: `${type}${shape.key}`, tally, warnings };
  }

  // --- Propiedades ---

  const NAMES = ['ProducerName', 'ProducerCountry', 'ProductionPlace', 'Area'];

  function checkProperties(parcel, options, note) {
    const out = new Map();
    const variants = new Map(); // nombre correcto → grafías encontradas
    const repeated = new Set();
    const ignored = [];
    const nulls = [];
    for (const [key, value] of parcel.props) {
      const name = NAMES.find((n) => n.toLowerCase() === squash(key));
      if (!name) {
        ignored.push(key);
        continue;
      }
      if (key !== name) {
        if (!variants.has(name)) variants.set(name, []);
        variants.get(name).push(key);
        if (!options.safe) continue;
      }
      if (value === null) nulls.push(name);
      else if (out.has(name)) repeated.add(name);
      else out.set(name, value);
    }
    if (nulls.length) note('cambio', t`Propiedades con valor null tratadas como ausentes: ${list(nulls)}.`);
    // Una nota por propiedad: miles de grafías no multiplican los mensajes.
    for (const [name, keys] of variants) {
      if (options.safe) note('cambio', t`Propiedad renombrada a «${name}»: antes ${list(keys)}.`);
      else note('error', t`La propiedad ${list(keys)} debe escribirse «${name}». Con «correcciones seguras» se renombra.`);
    }
    for (const name of repeated) note('error', t`Hay varias propiedades que corresponden a «${name}»: deja solo una.`);
    if (ignored.length) note('aviso', t`Propiedades que el sistema ignora y no se exportan: ${list(ignored)}.`);

    const json = [];
    for (const name of NAMES.slice(0, 3)) {
      if (!out.has(name)) continue;
      const value = out.get(name);
      if (typeof value !== 'string') note('error', t`«${name}» debe ser un texto.`);
      else {
        if (name === 'ProducerCountry' && !COUNTRIES.has(value)) {
          note('error', t`«ProducerCountry» «${clip(value)}» no es un código ISO 3166-1 alfa-2 en mayúsculas (por ejemplo, «CO»).`);
        }
        json.push(`"${name}":${JSON.stringify(value)}`);
      }
    }
    // Sin correcciones, una grafía errónea ya es error: no se añade además el de «ausente».
    const misspelt = (name) => !options.safe && variants.has(name);
    if (!out.has('ProducerCountry') && !misspelt('ProducerCountry')) {
      note(options.requireCountry ? 'error' : 'aviso', t`Falta el país del productor («ProducerCountry»).`);
    }

    const type = parcel.geometry?.type;
    if (options.cattle && (type === 'Polygon' || type === 'MultiPolygon')) {
      note('aviso', t`Opción «ganado» activa: comprueba si para ganado corresponde un polígono o puntos.`);
    }
    if (!out.has('Area')) {
      if (type === 'Point' && !misspelt('Area')) note('aviso', t`Punto sin «Area»: el sistema asumirá 4 ha.`);
    } else {
      const area = checkArea(out.get('Area'), type === 'Point', options, note);
      if (area !== null) json.push(`"Area":${area}`);
    }
    return { json: `{${json.join(',')}}`, producer: JSON.stringify([out.get('ProducerName') ?? null, out.get('ProducerCountry') ?? null]) };
  }

  function checkArea(value, isPoint, options, note) {
    let raw = value instanceof Num ? value.raw : null;
    if (typeof value === 'string' && options.safe && /^\s*\d+(\.\d+)?\s*$/.test(value)) {
      raw = value.trim();
      note('cambio', t`«Area» convertida de texto a número.`);
    }
    const error = (message) => {
      note('error', message);
      return null;
    };
    if (raw === null) return error(t`«Area» debe ser un número (hectáreas, con punto decimal), no un texto ni otro valor.`);
    const match = raw.length <= 40 ? DECIMAL.exec(raw) : null;
    if (!match) return error(t`«Area» «${clip(raw)}» no es un número decimal admitido (sin notación exponencial, 40 caracteres como mucho).`);
    const [, sign, integer, fraction = ''] = match;
    const int = integer.replace(/^0+(?=\d)/, '');
    const positive = sign !== '-' && /[1-9]/.test(int + fraction);
    if (isPoint) {
      if (!positive || (int === '0' && fraction.padEnd(4, '0').startsWith('0000'))) return error(t`«Area» de un punto debe ser de al menos 0,0001 ha.`);
      if (!options.cattle && (Number(int) > 4 || (int === '4' && /[1-9]/.test(fraction)))) {
        return error(t`Un punto con «Area» mayor que 4 ha requiere polígono (salvo ganado).`);
      }
    } else if (!positive) return error(t`«Area» debe ser un número positivo.`);
    return `${int}${fraction ? `.${fraction}` : ''}`;
  }

  // --- Revisión de un lote ---

  function countPositions(parcels) {
    let total = 0;
    const stack = parcels.map((p) => p.geometry?.coordinates);
    while (stack.length) {
      const value = stack.pop();
      if (!Array.isArray(value)) continue;
      if (value.some(Array.isArray)) for (const item of value) stack.push(item);
      else total++;
    }
    return total;
  }

  function checkParcel(source, index, options, budget, notes) {
    const parcel = { position: index + 1, id: clip(source.id, 200), line: source.line, excluded: false, feature: null, bytes: 0, producer: '', key: '', points: 0, work: 0 };
    const note = (level, message, line = source.line) => {
      if (level === 'error') parcel.excluded = true;
      notes.push({ level, message, parcel, line });
    };
    for (const n of source.notes) note(n.level, n.message, n.line);
    let geometry = null;
    if (!source.geometry) {
      if (!parcel.excluded) note('error', t`Falta la geometría.`);
    } else {
      const before = budget.left;
      try {
        geometry = checkGeometry(source.geometry, options.safe, budget);
        parcel.work = before - budget.left;
        const { tally } = geometry;
        parcel.key = geometry.key;
        parcel.points = geometry.key.split(';').length - 1;
        if (tally.truncated) note('cambio', t`Coordenadas truncadas a 6 decimales, sin redondear: ${tally.truncated} (p. ej. ${tally.example}).`);
        if (tally.altitude) note('cambio', t`Altitud descartada en ${tally.altitude} posiciones.`);
        if (tally.duplicates) note('cambio', t`Vértices consecutivos repetidos eliminados: ${tally.duplicates}.`);
        if (tally.closed) note('cambio', t`Anillos cerrados repitiendo el primer vértice: ${tally.closed}.`);
        if (tally.short) note('aviso', t`Coordenadas con menos de 6 decimales: ${tally.short}. La definición legal pide al menos 6; el sistema rellena con ceros.`);
        for (const message of geometry.warnings) note('aviso', message);
      } catch (error) {
        if (!(error instanceof Rejected)) throw error;
        note('error', error.text, error.line ?? source.line);
      }
    }
    const properties = checkProperties(source, options, note);
    if (geometry) {
      parcel.producer = properties.producer;
      const feature = `{"type":"Feature","properties":${properties.json},"geometry":${geometry.json}}`;
      parcel.bytes = new TextEncoder().encode(feature).length;
      if (parcel.bytes + HEAD.length + TAIL.length > LIMITS.partBytes) note('error', t`La parcela sola no cabe en una parte de 25 000 000 bytes.`);
      if (!parcel.excluded) parcel.feature = feature;
    }
    return parcel;
  }

  // «inputs»: [{ name, bytes }] o [{ name, size, readError }]. «options»: { safe, requireCountry, cattle }.
  function review(inputs, options) {
    const used = { bytes: 0, parcels: 0, vertices: 0 };
    const seen = new Map();
    const files = inputs.map((input, index) => {
      const file = { name: input.name, type: 'No reconocido', error: null, parcels: [], notes: [] };
      try {
        if (index >= LIMITS.files) bad(t`Solo se revisan ${LIMITS.files} ficheros a la vez.`);
        const size = input.bytes ? input.bytes.length : input.size;
        if (size > LIMITS.fileBytes) bad(t`El fichero supera los 30 000 000 bytes.`);
        if (used.bytes + size > LIMITS.totalBytes) bad(t`Con este fichero el lote supera los 100 000 000 bytes: revísalo en otra tanda.`);
        if (input.readError || !input.bytes) bad(t`No se ha podido leer el fichero${input.readError ? ` (${input.readError})` : ''}.`);
        used.bytes += size;
        const read = readFile(input.bytes);
        file.type = read.type;
        const tooMany = () => bad(t`El lote supera las ${LIMITS.parcels} parcelas o los ${LIMITS.vertices} vértices: revisa este fichero en otra tanda.`);
        const vertices = countPositions(read.parcels);
        if (used.parcels + read.parcels.length > LIMITS.parcels || used.vertices + vertices > LIMITS.vertices) tooMany();
        const budget = { left: LIMITS.work };
        const notes = [...read.notes];
        if (!read.parcels.length) {
          file.errorText = t`El fichero no contiene ninguna parcela.`;
          file.error = String(file.errorText);
          notes.push({ level: 'error', message: file.errorText });
        }
        const parcels = read.parcels.map((p, i) => checkParcel(p, i, options, budget, notes));
        // Los anillos cerrados añaden vértices: la salida tiene que poder volver a cargarse.
        const total = Math.max(vertices, parcels.reduce((sum, p) => sum + p.points, 0));
        if (used.vertices + total > LIMITS.vertices) tooMany();
        used.parcels += parcels.length;
        used.vertices += total;
        for (const parcel of parcels) {
          if (!parcel.key) continue;
          const first = seen.get(parcel.key);
          if (first) {
            notes.push({ level: 'aviso', parcel, line: parcel.line, message: t`Geometría idéntica a la de la parcela ${first.position} de «${clip(first.file, 80)}».` });
          } else seen.set(parcel.key, { position: parcel.position, file: file.name });
          parcel.key = '';
        }
        file.parcels = parcels;
        file.notes = notes;
      } catch (error) {
        const expected = error instanceof Rejected || error instanceof XmlError;
        file.errorText = expected ? error.text : t`Fallo inesperado al revisar el fichero (${error.message}).`;
        file.error = String(file.errorText);
        file.notes = [{ level: 'error', message: file.errorText }];
      }
      file.read = file.parcels.length;
      file.excluded = file.parcels.filter((p) => p.excluded).length;
      file.exportable = file.read - file.excluded;
      file.counts = { error: 0, aviso: 0, cambio: 0 };
      for (const n of file.notes) {
        file.counts[n.level]++;
        // La interfaz y los CSV usan «message» (español); el mensaje al proveedor traduce «text».
        n.text = n.message;
        n.message = translate(n.text);
      }
      return file;
    });
    const sum = (get) => files.reduce((total, f) => total + get(f), 0);
    return {
      files,
      read: sum((f) => f.read),
      exportable: sum((f) => f.exportable),
      excluded: sum((f) => f.excluded),
      unreadable: files.filter((f) => f.error).length,
      errors: sum((f) => f.counts.error),
      warnings: sum((f) => f.counts.aviso),
      changes: sum((f) => f.counts.cambio),
    };
  }

  // Reparte las parcelas exportables, en orden, en partes dentro de ambos límites. Además, ninguna parte
  // acumula más cálculo del que se admite por fichero: así se puede volver a cargar y revisar.
  function splitParts(report) {
    const parts = [];
    let part = null;
    for (const file of report.files) {
      for (const parcel of file.parcels) {
        if (parcel.feature === null) continue;
        const full = part && (part.bytes + 1 + parcel.bytes > LIMITS.partBytes || part.work + parcel.work > LIMITS.work
          || (!part.producers.has(parcel.producer) && part.producers.size >= LIMITS.partProducers));
        if (!part || full) {
          part = { features: [], producers: new Set(), bytes: HEAD.length + TAIL.length - 1, work: 0 };
          parts.push(part);
        }
        part.features.push(parcel.feature);
        part.producers.add(parcel.producer);
        part.work += parcel.work;
        part.bytes += 1 + parcel.bytes; // la coma; la primera parcela no la lleva (de ahí el −1 inicial)
      }
    }
    return parts;
  }

  const partText = (part) => `${HEAD}${part.features.join(',')}${TAIL}`;

  const api = { LIMITS, COUNTRIES, orient, ringProblem, review, splitParts, partText };
  root.Parcela = Object.assign(root.Parcela || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
