// Una prueba por hallazgo de la revisión independiente.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { review, splitParts, partText } = require('../src/review.js');
const { csvCell, issuesCsv, supplierMessage } = require('../src/export.js');
const { collection, feature, raw, ringText, kml, kmlPoint, kmlPolygon, data, placemark } = require('./fixtures.js');

const DEFAULTS = { safe: false, requireCountry: true, cattle: false };
const file = (content, name = 'f') => ({ name, bytes: new Uint8Array(Buffer.from(content)) });
const one = (content, options) => review([file(content)], { ...DEFAULTS, ...options }).files[0];
const messages = (f, level) => f.notes.filter((n) => n.level === level).map((n) => n.message);
const errors = (f) => messages(f, 'error').join('\n');
const warnings = (f) => messages(f, 'aviso').join('\n');

// --- A1 ---

const closed = (ring) => [...ring, ring[0]];
const multi = (...rings) => raw('MultiPolygon', JSON.stringify(rings.map((r) => [closed(r)])));
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test('A1: polígonos solapados, anidados, idénticos o con un tramo común son error', () => {
  const base = box(0, 0, 4, 4);
  const cases = {
    'idénticos': box(0, 0, 4, 4),
    'idénticos girados y al revés': [[4, 4], [4, 0], [0, 0], [0, 4]],
    'anidado': box(1, 1, 2, 2),
    'envolvente': box(-1, -1, 5, 5),
    'anidado tocando el borde en un punto': [[0, 2], [2, 1], [2, 3]],
    'inscrito con todos los vértices en el borde': [[2, 0], [4, 2], [2, 4], [0, 2]],
    'solape parcial': box(2, 2, 6, 6),
    'cruz sin vértices interiores': box(1, -1, 2, 5),
    'lado entero común': box(4, 0, 8, 4),
    'parte de un lado común': box(4, 1, 6, 3),
  };
  for (const [name, other] of Object.entries(cases)) {
    for (const rings of [[base, other], [other, base]]) {
      const f = one(multi(...rings));
      assert.equal(f.exportable, 0, name);
      assert.match(errors(f), /polígonos 1 y 2.*(solapan|comparten)/, name);
    }
  }
  assert.match(errors(one(multi(box(10, 10, 11, 11), base, box(20, 0, 21, 1), box(3, 3, 5, 5)))), /polígonos 2 y 4/);
  const inKml = kml(placemark(`<MultiGeometry>${kmlPolygon('0,0 4,0 4,4 0,0')}${kmlPolygon('0,0 4,0 4,4 0,0')}</MultiGeometry>`));
  assert.match(errors(one(inKml)), /solapan/);
});

test('A1: si solo se tocan en puntos, aviso; si no se tocan, nada', () => {
  const base = box(0, 0, 4, 4);
  for (const other of [box(4, 4, 6, 6), [[4, 2], [6, 1], [6, 3]], [[2, 4], [3, 6], [1, 6]]]) {
    const f = one(multi(base, other));
    assert.equal(f.exportable, 1);
    assert.match(warnings(f), /se tocan en algún punto.*1 y 2/);
  }
  const many = one(multi(box(0, 0, 1, 1), box(1, 1, 2, 2), box(2, 2, 3, 3)));
  assert.equal(messages(many, 'aviso').filter((m) => /se tocan/.test(m)).length, 1, 'un solo aviso por parcela');
  for (const other of [box(5, 0, 6, 1), [[5, 5], [7, 5], [7, 3]]]) assert.doesNotMatch(warnings(one(multi(base, other))), /tocan/);
  const notch = [[0, 0], [10, 0], [10, 2], [2, 2], [2, 8], [10, 8], [10, 10], [0, 10]];
  const inside = one(multi(notch, box(4, 4, 12, 6)));
  assert.equal(inside.exportable, 1);
  assert.doesNotMatch(warnings(inside), /tocan/);
});

test('A1: rectángulos aleatorios, contrastados con aritmética de intervalos', () => {
  let seed = 7;
  const random = (max) => { seed = (seed * 48271) % 2147483647; return seed % max; };
  const rectangle = () => {
    const [x, y] = [random(5), random(5)];
    const b = [x, y, x + 1 + random(4), y + 1 + random(4)];
    const ring = box(...b);
    if (b[2] - b[0] > 1) ring.splice(1, 0, [b[0] + 1, b[1]]); // vértice intermedio en un lado
    const turn = random(ring.length);
    const turned = [...ring.slice(turn), ...ring.slice(0, turn)];
    return { b, ring: random(2) ? turned.reverse() : turned };
  };
  const seen = new Set();
  for (let k = 0; k < 4000; k++) {
    const p = rectangle();
    const q = rectangle();
    const dx = Math.min(p.b[2], q.b[2]) - Math.max(p.b[0], q.b[0]);
    const dy = Math.min(p.b[3], q.b[3]) - Math.max(p.b[1], q.b[1]);
    const expected = dx < 0 || dy < 0 ? 'nada' : dx > 0 && dy > 0 ? 'solape' : dx > 0 || dy > 0 ? 'lado' : 'punto';
    const f = one(multi(p.ring, q.ring));
    const got = /solapan/.test(errors(f)) ? 'solape' : /comparten/.test(errors(f)) ? 'lado' : /se tocan/.test(warnings(f)) ? 'punto' : 'nada';
    assert.equal(got, expected, JSON.stringify([p.ring, q.ring]));
    seen.add(got);
  }
  assert.equal(seen.size, 4);
});

test('A1: sin cálculo suficiente para comparar los polígonos, error', () => {
  // Dos peines encajados, sin contacto.
  const fingers = (teeth) => [[0, 0], ...Array.from({ length: teeth }, (_, k) => [
    [100000, 400 * k], [100000, 400 * k + 100], [1000, 400 * k + 100], [1000, 400 * k + 400]]).flat(), [0, 400 * teeth]];
  const pair = (teeth) => raw('MultiPolygon', `[${ringText(fingers(teeth))},${ringText(fingers(teeth).map(([x, y]) => [102000 - x, y + 200]))}]`);
  assert.equal(one(pair(20)).exportable, 1);
  const start = Date.now();
  assert.match(errors(one(pair(3000))), /No se ha podido comprobar.*polígonos/);
  assert.ok(Date.now() - start < 5000);
  // Triángulos inclinados paralelos: sus cajas se solapan en los dos ejes y el barrido no las separa.
  const slanted = raw('MultiPolygon', `[${Array.from({ length: 12000 }, (_, i) => ringText([[0, 3 * i], [1000000, 1000000 + 3 * i], [0, 3 * i + 1]])).join(',')}]`);
  assert.match(errors(one(slanted)), /No se ha podido comprobar.*polígonos/);
});

// --- M ---

test('M1: MultiPoint con posiciones iguales tras truncar es error e indica cuáles', () => {
  const f = one(raw('MultiPoint', '[[1.0000001,2],[3,3],[1.0000002,2],[3,3.0000009]]'));
  assert.equal(f.exportable, 0);
  assert.match(errors(f), /1 y 3.*2 y 4/);
  assert.match(errors(one(kml(placemark(`<MultiGeometry>${kmlPoint('1,1')}${kmlPoint('1,1')}</MultiGeometry>`)))), /1 y 2/);
});

const head = 'id;lat;lon;ProducerCountry;ProducerName\n';
const bytes = (...chunks) => Buffer.concat(chunks.map((c) => (typeof c === 'string' ? Buffer.from(c) : Buffer.from(c))));

test('M2: Windows-1252 siempre se avisa y la mezcla con UTF-8 se rechaza', () => {
  const latin = one(Buffer.from(`${head}1;1;2;ES;José Muñoz «Ñandú» SÃO\n`, 'latin1'));
  assert.equal(latin.exportable, 1);
  assert.match(warnings(latin), /Windows-1252/);
  for (const name of ['José', 'PEÑA', 'Álvaro', 'Núñez 25 °C']) {
    const mixed = one(bytes(`${head}1;1;2;ES;${name}\n2;1;3;ES;Mu`, [0xf1], 'oz\n'));
    assert.match(mixed.error ?? '', /mezcla/, name);
    assert.equal(mixed.exportable, 0);
  }
  for (const content of [`${head}1;1;2;ES;José\n`, Buffer.from(`\ufeff${head}1;1;2;ES;José\n`, 'utf16le')]) {
    assert.doesNotMatch(warnings(one(content)), /Windows-1252/);
  }
});

test('M3: con separador coma, una fila con más celdas que la cabecera es error aunque sobren vacías', () => {
  for (const content of ['id,lat,lon,ProductionPlace,Area\nP1,6,000125,-1,600001,,\n', 'id,lat,lon,notas,obs\nP1,6,12,-1,6,,\n', 'id,lat,lon\n1,1,2,\n']) {
    const f = one(content, { requireCountry: false });
    assert.equal(f.exportable, 0, content);
    assert.match(errors(f), /campos y la cabecera/);
  }
  assert.equal(one('id;lat;lon;ProducerCountry\n1;1;2;ES;;\n').exportable, 1);
});

test('M4: csvCell no desborda la pila y equivale a la anterior; el id mostrado se recorta', () => {
  const previous = /(^|[,;\t\r\n])((?:(?![\t\r\n])[\s"])*)(?=[=+\-@])/g;
  for (let code = 0; code <= 0xffff; code++) {
    const text = `a,${String.fromCharCode(code)}=1`;
    const expected = text.replace(previous, "$1$2'");
    const cell = csvCell(text);
    assert.equal(cell.startsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell, expected, `U+${code.toString(16)}`);
  }
  const spaces = ' '.repeat(29e6);
  for (const value of [`,${spaces}x`, `,${spaces}=x`, `;${'"'.repeat(1e7)}=x`]) assert.ok(csvCell(value).length > value.length - 1);
  const f = one(`{"type":"Feature","id":",${' '.repeat(1e7)}x","properties":{},"geometry":null}`);
  assert.ok(f.parcels[0].id.length <= 201);
  assert.ok(issuesCsv({ files: [f] }).length < 2000);
});

test('M4: los avisos de fichero repetidos se agregan con su recuento', () => {
  const f = one(kml(`${'<Placemark/>'.repeat(499000)}`));
  assert.equal(f.notes.length, 2);
  assert.match(warnings(f), /499000 <Placemark> sin geometría/);
  const mixed = one(kml(`${'<NetworkLink/>'.repeat(3)}<Polygon/><Polygon/><Placemark><name>B</name><polygon/></Placemark>${placemark(kmlPoint())}`));
  assert.equal(messages(mixed, 'aviso').filter((m) => !/decimales|Area/.test(m)).length, 3);
  assert.match(warnings(mixed), /NetworkLink>.*\(3 veces\)/);
  assert.match(warnings(mixed), /Polygon>.*\(2 veces\)/);
  assert.match(warnings(mixed), /1 <Placemark> sin geometría.*«B»/);
});

// --- B ---

test('B1: los límites se describen por declaración y por mercancía', () => {
  for (const name of ['index.html', 'README.md']) {
    const text = fs.readFileSync(path.join(__dirname, '..', name), 'utf8').replace(/\s+/g, ' ');
    assert.match(text, /25 000 000 bytes sumando todos sus ficheros/, name);
    assert.match(text, /1 000 productores por mercancía/, name);
    assert.match(text, /no caben (juntas )?en una misma declaración/, name);
  }
});

test('B2: una grafía con diacríticos no se ignora', () => {
  const cases = [
    'id;lat;lon;ProducerCountry;Área\n1;1,000001;2,000001;CO;25\n',
    raw('Point', '[1,2]', '{"ProducerCountry":"CO","Área":25}'),
    kml(placemark(kmlPoint(), data({ ProducerCountry: 'CO', 'Área': '25' }))),
  ];
  for (const content of cases) {
    assert.match(errors(one(content)), /«Área» debe escribirse «Area»/);
    assert.match(errors(one(content, { safe: true })), /mayor que 4/);
    assert.equal(one(content, { safe: true, cattle: true }).exportable, 1);
  }
  assert.match(errors(one(raw('Point', '[1,2]', '{"ProducerCountry":"CO","Próducer_Náme":"x"}'))), /debe escribirse «ProducerName»/);
});

test('B3: el mensaje al proveedor no calla el contenido sin revisar', () => {
  const f = one(kml(`<NetworkLink/>${placemark(kmlPoint())}`));
  assert.match(supplierMessage(f), /contenido sin revisar/);
  assert.doesNotMatch(supplierMessage(one(collection(feature()))), /sin revisar/);
  assert.match(warnings(one(kml(`<placemark/>${placemark(kmlPoint())}`))), /<placemark>.*no se reconoce/);
});

test('B4: null en las cuatro propiedades equivale a ausente y queda registrado', () => {
  const f = one(raw('Point', '[1.000001,2.000001]', '{"ProducerCountry":"CO","ProducerName":null,"ProductionPlace":null,"Area":null}'));
  assert.equal(f.exportable, 1);
  assert.match(messages(f, 'cambio').join(), /null.*«ProducerName», «ProductionPlace», «Area»/);
  assert.match(warnings(f), /asumirá 4 ha/);
  assert.match(partText(splitParts({ files: [f] })[0]), /"properties":\{"ProducerCountry":"CO"\}/);
  assert.match(errors(one(raw('Point', '[1,2]', '{"ProducerCountry":null}'))), /Falta el país/);
  assert.equal(one(raw('Point', '[1,2]', '{"ProducerCountry":null}'), { requireCountry: false }).exportable, 1);
  assert.match(errors(one(raw('Point', '[1,2]', '{"ProducerCountry":"CO","area":null}'))), /debe escribirse/);
  // Renombrada y nula: sigue faltando el país.
  assert.match(errors(one(raw('Point', '[1,2]', '{"producercountry":null}'), { safe: true })), /Falta el país/);
});

test('B5: los vértices se numeran como en el fichero, aunque se eliminen duplicados', () => {
  assert.match(errors(one(raw('Polygon', '[[[0,0],[0,0],[0,0],[2,2],[2,0],[0,2],[0,0]]]'))), /vértices 1 y 5/);
  assert.match(errors(one(raw('Polygon', '[[[0,0],[0,0],[10,0],[5,0],[5,5],[0,0]]]'))), /vértice 3/);
});

test('B6: un anillo alargado no agota el cálculo, en cualquiera de los dos ejes', () => {
  const strip = [];
  for (let i = 0; i < 8000; i++) strip.push([i % 2 * 20, i * 10]);
  for (let i = 7999; i >= 0; i--) strip.push([1000 + (i % 2) * 20, i * 10]);
  for (const points of [strip, strip.map(([x, y]) => [y, x])]) {
    const f = one(collection(...[points, [[9000000, 0], [9000001, 0], [9000000, 1]]].map((p) => JSON.parse(raw('Polygon', ringText(p))))));
    assert.deepEqual([f.exportable, errors(f)], [2, '']);
    assert.ok(f.parcels[0].work < 100000, String(f.parcels[0].work));
  }
});

test('B7: un CSV con demasiadas parcelas se rechaza antes de construirlas', () => {
  const rows = (n) => `id;lat;lon\n${Array.from({ length: n }, (_, i) => `${i};x;y`).join('\n')}`;
  assert.match(one(rows(100001)).error, /El CSV supera las 100000 parcelas/);
  assert.equal(one(rows(1000)).read, 1000);
});

test('N1: un aviso de fichero sin contenido omitido no alarma al proveedor', () => {
  const f = one(String(collection(feature())).replace(/^\{/, '{"name":"capa",'));
  assert.match(warnings(f), /no se exportan: .*name/);
  assert.doesNotMatch(supplierMessage(f), /sin revisar/);
  assert.ok(!f.notes.some((n) => n.unchecked));
});
