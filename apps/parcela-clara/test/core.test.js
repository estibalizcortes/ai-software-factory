'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseJson, Num, Rejected } = require('../src/read.js');
const { LIMITS, COUNTRIES, orient, ringProblem, review, splitParts, partText } = require('../src/review.js');
const { csvCell, where, issuesCsv, changesCsv, supplierMessage } = require('../src/export.js');
const { sampleFiles } = require('../src/sample.js');
const {
  SQUARE, PROPS, feature, collection, raw, ringText, star, comb, manyPoints, kml, COORDS, kmlPolygon, kmlPoint, data, placemark,
} = require('./fixtures.js');

const DEFAULTS = { safe: false, requireCountry: true, cattle: false };
const file = (content, name = 'f') => ({ name, bytes: new Uint8Array(Buffer.from(content)) });
const batch = (contents, options = {}) => review(contents.map((c, i) => file(c, `fichero-${i + 1}`)), { ...DEFAULTS, ...options });
const one = (content, options) => batch([content], options).files[0];
const messages = (f, level) => f.notes.filter((n) => n.level === level).map((n) => n.message);
const output = (report) => splitParts(report).map(partText);
const exported = (content, options) => {
  const report = batch([content], options);
  assert.deepEqual(messages(report.files[0], 'error'), []);
  return JSON.parse(output(report)[0]).features;
};
const failsWith = (content, pattern, options) => {
  const f = one(content, options);
  assert.equal(f.exportable, 0, `no debería exportarse: ${content.slice(0, 200)}`);
  assert.ok(messages(f, 'error').some((m) => pattern.test(m)), `${pattern} no está en ${JSON.stringify(messages(f, 'error')).slice(0, 500)}`);
  return f;
};
const warnsWith = (content, pattern, options) => {
  const f = one(content, options);
  assert.deepEqual(messages(f, 'error'), []);
  assert.ok(messages(f, 'aviso').some((m) => pattern.test(m)), `${pattern} no está en ${JSON.stringify(messages(f, 'aviso'))}`);
  return f;
};
const geometry = (type, coordinates, properties) => raw(type, coordinates, properties);
const polygon = (points) => geometry('Polygon', ringText(points));
const point = (coordinates, properties) => geometry('Point', coordinates, properties);
const withProps = (properties) => point('[-3.000001,40.000001]', properties);
const areaOf = (area, options) => one(withProps(`{"ProducerCountry":"CO","Area":${area}}`), options);

// --- Entrada ---

test('CA1: varios ficheros, tipo por contenido, y uno ilegible no impide revisar los demás', () => {
  const inputs = [
    file(collection(feature()), 'a.csv'),
    file(kml(placemark(kmlPolygon())), 'b.txt'),
    file('id;lat;lon;ProducerCountry\n1;40,000001;-3,000001;ES\n', 'c.geojson'),
    file('esto no es nada', 'd.kml'),
    file('PK\u0003\u0004resto', 'e.kmz'),
    file('', 'vacio'),
    file('  \n ', 'blanco'),
    { name: 'f', size: 10, readError: 'NotReadableError' },
    file(Buffer.from([1, 0, 2, 0, 3]), 'binario'),
    file(collection(feature()), 'ultimo'),
  ];
  const report = review(inputs, DEFAULTS);
  assert.deepEqual(report.files.slice(0, 3).map((f) => [f.type, f.exportable]), [['GeoJSON', 1], ['KML', 1], ['CSV', 1]]);
  const reasons = [/columnas obligatorias/, /KMZ/, /vacío/, /vacío/, /NotReadableError/, /binario/];
  reasons.forEach((reason, i) => {
    assert.match(report.files[i + 3].error, reason);
    assert.equal(report.files[i + 3].read, 0);
    assert.match(issuesCsv(report), reason);
  });
  assert.equal(report.files[9].exportable, 1);
  assert.equal(report.unreadable, 6);
  assert.equal(report.exportable, 4);
});

test('CA2: FeatureCollection, Feature y geometría suelta envuelta y anotada; con o sin BOM', () => {
  for (const content of [collection(feature()), JSON.stringify(feature()), `\ufeff${collection(feature())}`, `\n  ${JSON.stringify(feature())}`]) {
    assert.equal(exported(content).length, 1);
  }
  const bare = one(JSON.stringify({ type: 'Polygon', coordinates: [SQUARE] }), { requireCountry: false });
  assert.equal(bare.exportable, 1);
  assert.match(messages(bare, 'cambio')[0], /envuelta/);
});

test('CA2: los decimales se leen del texto original, sin coma flotante', () => {
  assert.match(output(batch([point('[-75.1234569999999999999999,5.0000009999999999999999]')]))[0], /\[-75\.123456,5\.000000\]/);
  assert.match(output(batch([point('[-75.100000,5.500000]')]))[0], /\[-75\.100000,5\.500000\]/);
});

test('CA2: JSON no válido, claves repetidas, anidamiento, crs y codificación', () => {
  const invalid = [
    '{', '{"a":1,}', '[1,]', '{a:1}', '{"a" 1}', '{"a":01}', '{"a":1.}', '{"a":.5}', '{"a":+1}', '{"a":NaN}', '{"a":Infinity}',
    '{"a":tru}', '{"a":"\u0001"}', '{"a":"\\x"}', '{"a":"sin fin', '{"a":1} x', '{"a":1}{}', '{"a":1 "b":2}', '{"a":[1}', '{"a":/*c*/1}', "{'a':1}",
  ];
  for (const text of invalid) assert.match(one(text).error, /JSON no válido/, text);
  for (const text of ['{"a":1,"a":2}', '{"a":1,"\\u0061":2}', '{"__proto__":1,"__proto__":2}', '[{"x":{"y":1,"y":1}}]']) {
    assert.match(one(text).error, /clave repetida/, text);
  }
  assert.match(one(`{"type":"Feature","geometry":null,"properties":{"ProducerCountry":"CO","ProducerCountry":"ES"}}`).error, /clave repetida «ProducerCountry»/);
  assert.match(one('['.repeat(1000000)).error, /anidamiento excesivo/);
  assert.match(one('{"a":'.repeat(100000)).error, /anidamiento excesivo/);
  assert.match(one(`{"type":"FeatureCollection","features":[],"x":${'['.repeat(70)}${']'.repeat(70)}}`).error, /anidamiento/);
  assert.match(one('[1,2]').error, /no es un GeoJSON/);
  assert.match(one('{"type":"Topology"}').error, /no es un GeoJSON/);
  assert.match(one('{"type":"FeatureCollection"}').error, /features/);
  assert.match(one('{"type":"FeatureCollection","features":[]}').error, /ninguna parcela/);

  const crs = (name) => `{"type":"FeatureCollection","crs":{"type":"name","properties":{"name":"${name}"}},"features":[${JSON.stringify(feature())}]}`;
  for (const name of ['urn:ogc:def:crs:OGC:1.3:CRS84', 'urn:ogc:def:crs:EPSG::4326', 'EPSG:4326']) {
    assert.equal(warnsWith(crs(name), /no se exportan: «crs»/).exportable, 1, name);
  }
  for (const name of ['urn:ogc:def:crs:EPSG::25830', 'EPSG:3857', 'EPSG:43260']) assert.match(one(crs(name)).error, /no es WGS 84/, name);
  for (const value of ['null', '"EPSG:4326"', '{"type":"link","properties":{}}']) {
    assert.match(one(`{"type":"Feature","crs":${value},"geometry":null}`).error, /crs/, value);
  }
  const nested = feature();
  nested.geometry.crs = { type: 'name', properties: { name: 'EPSG:25830' } };
  assert.match(one(collection(nested)).error, /crs/);

  assert.match(one(Buffer.from(`\ufeff${collection(feature())}`, 'utf16le')).error, /UTF-8/);
  assert.match(one(Buffer.from(collection(feature({ type: 'Point', coordinates: [1, 1] }, { ProductionPlace: 'ñ' })), 'latin1')).error, /UTF-8/);
});

test('CA2: el lector JSON coincide con JSON.parse en la estructura', () => {
  const text = '{"a":[1,-2.5e+3,true,false,null,{}, [] ,"\\u00f1\\n\\"\\\\"],"":{"b":""}}';
  const plain = (v) => (v instanceof Map ? Object.fromEntries([...v].map(([k, x]) => [k, plain(x)]))
    : Array.isArray(v) ? v.map(plain) : v instanceof Num ? Number(v.raw) : v);
  assert.deepEqual(plain(parseJson(text)), JSON.parse(text));
  assert.throws(() => parseJson(''), Rejected);
});

test('Nada se descarta en silencio en GeoJSON', () => {
  const extra = { ...feature(), id: 7, bbox: [1, 2, 3, 4] };
  const f = warnsWith(collection(extra), /«id», «bbox»/);
  assert.equal(f.parcels[0].id, '7');
  assert.match(one(JSON.stringify({ type: 'FeatureCollection', features: [feature()], geometry: {} })).error, /no le corresponde/);
  failsWith(collection({ ...feature(), features: [feature()] }), /no le corresponde/);
  failsWith(collection({ ...feature(), geometry: { type: 'Point', coordinates: [1, 1], geometries: [] } }), /no le corresponde/);
  failsWith(collection(feature().geometry), /no es un objeto «Feature»/);
  failsWith(collection(5), /no es un objeto «Feature»/);
  failsWith(collection({ ...feature(), properties: [1] }), /no es un objeto/);
  failsWith(collection({ ...feature(), geometry: 'x' }), /no es un objeto GeoJSON/);
});

test('CA3: puntos, polígonos y MultiGeometry homogénea', () => {
  const multi = (inner) => placemark(`<MultiGeometry>${inner}</MultiGeometry>`);
  const out = exported(kml(placemark(kmlPoint()) + placemark(kmlPolygon())
    + multi(kmlPoint() + kmlPoint('1.000001,2.000001')) + multi(kmlPolygon() + kmlPolygon('1,1 2,1 2,2 1,1'))));
  assert.deepEqual(out.map((f) => f.geometry.type), ['Point', 'Polygon', 'MultiPoint', 'MultiPolygon']);
  warnsWith(kml(multi(kmlPolygon())), /un solo polígono/);
  failsWith(kml(multi(kmlPoint())), /2 posiciones/);
  const folder = one(kml(`<Folder><Folder>${placemark(kmlPoint())}</Folder></Folder>`));
  assert.equal(folder.exportable, 1);
});

test('CA3: <name> y ExtendedData (Data y SimpleData)', () => {
  const schema = '<ExtendedData><SchemaData schemaUrl="#s"><SimpleData name="ProducerName">Ana Inventada</SimpleData>'
    + '<SimpleData name="ProducerCountry">PE</SimpleData><SimpleData name="Area">2.5</SimpleData></SchemaData></ExtendedData>';
  assert.deepEqual(exported(kml(`<Placemark><name> Lote &amp; uno </name>${schema}${kmlPoint()}</Placemark>`))[0].properties,
    { ProducerName: 'Ana Inventada', ProducerCountry: 'PE', ProductionPlace: 'Lote & uno', Area: 2.5 });
  const given = `<Placemark><name>otro</name>${data({ ProductionPlace: 'Dado', ProducerCountry: 'PE', color: 'rojo' })}${kmlPoint()}<description>x</description></Placemark>`;
  const f = warnsWith(kml(given), /<name> no se exporta/);
  assert.match(messages(f, 'aviso').join(), /«color»/);
  assert.match(messages(f, 'aviso').join(), /description/);
  assert.equal(exported(kml(given))[0].properties.ProductionPlace, 'Dado');
  const variant = kml(`<Placemark><name>n</name>${data({ productionplace: 'Dado', ProducerCountry: 'PE' })}${kmlPoint()}</Placemark>`);
  failsWith(variant, /«ProductionPlace»/);
  assert.equal(exported(variant, { safe: true })[0].properties.ProductionPlace, 'Dado');
  failsWith(kml(placemark(kmlPoint(), '<ExtendedData><Data name="ProducerCountry"><value>CO</value></Data><Data name="ProducerCountry"><value>PE</value></Data></ExtendedData>')), /repetidos/);
  failsWith(kml(`<Placemark><name>a</name><name>b</name>${data(PROPS)}${kmlPoint()}</Placemark>`), /más de un <name>/);
  failsWith(kml(placemark(kmlPoint(), data({ ProducerCountry: 'CO', Area: '2,5' }))), /debe ser un número/);
  warnsWith(kml(placemark(kmlPoint(), `<ExtendedData><x:y xmlns:x="u"/><Data name="ProducerCountry"><value>CO</value></Data><Data><value>1</value></Data></ExtendedData>`)), /no reconocidos/);
});

test('CA3: huecos, líneas, mezclas y estructuras raras son error', () => {
  const inner = kmlPolygon().replace('</Polygon>', `<innerBoundaryIs><LinearRing><coordinates>${COORDS}</coordinates></LinearRing></innerBoundaryIs></Polygon>`);
  failsWith(kml(placemark(inner)), /huecos/);
  failsWith(kml(placemark(`<MultiGeometry>${inner}</MultiGeometry>`)), /huecos/);
  failsWith(kml(placemark('<LineString><coordinates>1,1 2,2</coordinates></LineString>')), /LineString.*no admitida/);
  failsWith(kml(placemark('<gx:Track xmlns:gx="http://www.google.com/kml/ext/2.2"/>')), /Track.*no admitida/);
  failsWith(kml(placemark(`<MultiGeometry>${kmlPoint()}${kmlPolygon()}</MultiGeometry>`)), /mezclarlos/);
  failsWith(kml(placemark('<MultiGeometry/>')), /MultiGeometry/);
  failsWith(kml(placemark(`<MultiGeometry><MultiGeometry>${kmlPoint()}</MultiGeometry></MultiGeometry>`)), /MultiGeometry/);
  failsWith(kml(placemark(kmlPoint() + kmlPoint())), /varias geometrías/);
  failsWith(kml(placemark(kmlPoint('1,1 2,2'))), /una sola posición/);
  failsWith(kml(placemark(kmlPoint('1, 1'))), /mal formada/);
  failsWith(kml(placemark(kmlPoint(''))), /vacío/);
  failsWith(kml(placemark(kmlPoint('1,1,1,1'))), /mal formada/);
  failsWith(kml(placemark(kmlPoint('1,1,abc'))), /altitud/);
  failsWith(kml(placemark(kmlPolygon().replace('</outerBoundaryIs>', '</outerBoundaryIs><outerBoundaryIs/>'))), /exactamente un/);
  failsWith(kml(placemark('<Polygon><LinearRing/></Polygon>')), /no admitido/);
  failsWith(kml(placemark(kmlPolygon('1,1 2,1 2,2 1,2'))), /abierto/);
});

test('CA3: nada se descarta en silencio; DOCTYPE, XML ajeno y codificaciones', () => {
  const f = one(kml(`<NetworkLink/><Placemark><name>vacío</name></Placemark><Polygon/><GroundOverlay/>${placemark(kmlPoint())}`));
  assert.equal(f.read, 1);
  assert.equal(f.exportable, 1);
  const warnings = messages(f, 'aviso').join('\n');
  for (const pattern of [/NetworkLink/, /sin geometría reconocida.*«vacío»/, /<Polygon> que no cuelga/, /GroundOverlay/]) assert.match(warnings, pattern);
  const empty = one(kml('<NetworkLink/>'));
  assert.match(empty.error, /ninguna parcela/);
  assert.match(messages(empty, 'aviso').join(), /NetworkLink/);
  assert.equal(one(kml(`<Placemark>${data(PROPS)}${kmlPoint()}<Placemark>${data(PROPS)}${kmlPoint('2,2')}</Placemark></Placemark>`)).read, 2);
  assert.match(one('<!DOCTYPE kml [<!ENTITY x SYSTEM "file:///etc/passwd">]><kml>&x;</kml>').error, /DOCTYPE/);
  assert.match(one('<gpx/>').error, /no es un KML/);
  assert.match(one('<kml><a></kml>').error, /Línea 1/);
  assert.match(one(`<kml>${'<a>'.repeat(100000)}`).error, /Anidamiento/);
  const latin = kml(`<Placemark><name>Peña</name>${data(PROPS)}${kmlPoint()}</Placemark>`).replace('UTF-8', 'ISO-8859-1');
  assert.equal(exported(Buffer.from(latin, 'latin1'))[0].properties.ProductionPlace, 'Peña');
  assert.equal(exported(Buffer.from(`\ufeff${latin.replace('ISO-8859-1', 'UTF-16')}`, 'utf16le'))[0].properties.ProductionPlace, 'Peña');
  assert.match(one(latin.replace('ISO-8859-1', 'EBCDIC')).error, /Codificación/);
});

test('CA3: datos y geometrías mal colocados no se pierden en silencio', () => {
  const extended = (inner) => kml(placemark(kmlPoint(), `<ExtendedData><Data name="ProducerCountry"><value>CO</value></Data>${inner}</ExtendedData>`));
  for (const inner of ['<Data name="Area">3</Data>', '<Data name="Area"><value>1</value><value>2</value></Data>',
    '<Data name="Area"><value><b>3</b></value></Data>', '<SchemaData><SimpleData name="Area"><b>3</b></SimpleData></SchemaData>']) {
    failsWith(extended(inner), /mal formados/);
  }
  failsWith(kml(placemark(kmlPoint('1,1<x>2,2</x>'))), /otros elementos/);
  failsWith(kml(`<Placemark><name><b>x</b></name>${data(PROPS)}${kmlPoint()}</Placemark>`), /solo texto/);
  failsWith(kml(placemark(kmlPolygon().replace('</LinearRing>', '</LinearRing><coordinates>1,1</coordinates>'))), /solo puede contener/);
  assert.equal(one(kml(placemark(kmlPolygon().replace('<outerBoundaryIs>', '<drawOrder>1</drawOrder><outerBoundaryIs>')))).exportable, 1);
  warnsWith(kml(`${data(PROPS)}${placemark(kmlPoint())}`), /ExtendedData> fuera/);
  warnsWith(kml(placemark(`${kmlPoint()}<Folder>${kmlPolygon()}</Folder>`)), /<Polygon> que no cuelga/);
});

test('CA4: separadores, codificaciones, comillas y coma decimal', () => {
  const rows = (d, lat = '40.000001', lon = '-3.000001') => [['ID', 'Latitud', 'LONGITUD', 'producercountry', 'ProductionPlace', 'AREA'],
    ['1', lat, lon, 'ES', 'Peña', '1.5']].map((r) => r.join(d)).join('\r\n');
  const variants = [
    rows(';'), rows(','), rows('\t'), rows(';', '40,000001', '-3,000001').replace('1.5', '1,5'),
    rows(',', '"40,000001"', '"-3,000001"').replace('1.5', '"1,5"'), `\ufeff${rows(';')}`, Buffer.from(`\ufeff${rows(';')}`, 'utf16le'),
    Buffer.from(`\ufeff${rows(';')}`, 'utf16le').swap16(), Buffer.from(rows(';'), 'latin1'), rows(';').replace(/\r\n/g, '\r'),
    rows(';').replace('Peña', '"Peña"'),
  ];
  for (const content of variants) {
    const [out] = exported(content);
    assert.deepEqual(out.geometry, { type: 'Point', coordinates: [-3.000001, 40.000001] });
    assert.deepEqual(out.properties, { ProducerCountry: 'ES', ProductionPlace: 'Peña', Area: 1.5 });
  }
  const quoted = exported('id;lat;lon;ProducerCountry;ProducerName\n1;1.000001;2.000001;ES;"Uno; ""dos""\ntres"');
  assert.equal(quoted[0].properties.ProducerName, 'Uno; "dos"\ntres');
  assert.match(one('id;lat;lon\n1;"1;2').error, /sin cerrar/);
  assert.match(one('id;lat;lon\n1;"1"2;3').error, /mal puestas/);
  assert.match(one('id;lat\n1;2').error, /«lon»/);
  assert.match(one('id;lat;latitud;lon\n1;2;3;4').error, /repetida/);
  assert.match(one('id;lat;lon\n').error, /ninguna parcela/);
});

const csv = (...rows) => ['id;lat;lon;ProducerCountry;ProductionPlace', ...rows].join('\n');

test('CA4: filas consecutivas forman un polígono que se cierra y se anota', () => {
  const content = csv('a;1.000001;2.000001;ES;x', 'a;1.000001;2.100001;ES;x', 'a;1.100001;2.100001;ES;x', 'b;1.000001;5.000001;ES;');
  const report = batch([content]);
  assert.deepEqual([report.read, report.exportable], [2, 2]);
  assert.match(messages(report.files[0], 'cambio')[0], /cerrados/);
  const out = JSON.parse(output(report)[0]).features;
  assert.equal(out[0].geometry.type, 'Polygon');
  assert.equal(out[0].geometry.coordinates[0].length, 4);
  assert.equal(out[1].geometry.type, 'Point');
  const closed = one(csv('a;1;2;ES;', 'a;1;3;ES;', 'a;2;3;ES;', 'a;1;2;ES;'));
  assert.equal(closed.exportable, 1);
  assert.deepEqual(messages(closed, 'cambio'), []);
  failsWith(csv('a;1;2;ES;', 'a;1;3;ES;'), /al menos 4/);
});

test('CA4: id no consecutivo, propiedades distintas, filas mal formadas y columnas desconocidas', () => {
  const split = one(csv('a;1;2;ES;', 'b;1;3;ES;', 'a;2;3;ES;'));
  assert.deepEqual(split.parcels.map((p) => p.excluded), [true, false, true]);
  assert.equal(messages(split, 'error').filter((m) => /no consecutivas/.test(m)).length, 2);
  const different = failsWith(csv('a;1;2;ES;x', 'a;1;3;ES;y', 'a;2;3;ES;x'), /cambia entre filas/);
  assert.equal(different.notes.find((n) => /cambia/.test(n.message)).line, 3);
  failsWith(csv('a;1;2;ES;x', 'a;1;3;ES;', 'a;2;3;ES;x'), /cambia entre filas/);
  failsWith(csv(';1;2;ES;'), /Falta el «id»/);
  failsWith('id,lat,lon\n1,40,5,-3,2', /5 campos y la cabecera 3/);
  failsWith('id;lat;lon\n1;2', /2 campos/);
  failsWith(csv('a;;2;ES;'), /Falta la latitud/);
  const bad = failsWith(csv('a;1;2;ES;', 'a;1;x;ES;', 'a;2;3;ES;'), /no es un número/);
  assert.equal(bad.notes.find((n) => /no es un número/.test(n.message)).line, 3);
  assert.match(where(bad.notes.find((n) => /no es un número/.test(n.message))), /^Parcela 1 \(«a»\), fila 3$/);
  const extra = warnsWith('id;lat;lon;ProducerCountry;notas;__proto__;\n1;1;2;ES;n;p;z', /«notas», «__proto__», «columna 7 sin nombre»/);
  assert.equal(extra.exportable, 1);
  assert.deepEqual(messages(one('id;lat;lon;ProducerCountry;\n1;1;2;ES;'), 'aviso').filter((m) => /Columnas/.test(m)), []);
  const variant = 'id;lat;lon;ProducerCountry;Production_Place\n1;1;2;ES;x';
  failsWith(variant, /«ProductionPlace»/);
  assert.equal(exported(variant, { safe: true })[0].properties.ProductionPlace, 'x');
  failsWith('id;lat;lon;ProducerCountry;Area\n1;1;2;ES;1.234,5', /debe ser un número/);
});

// --- Reglas ---

test('CA5: orden, rangos exactos, números finitos y sin exponente; no se reproyecta', () => {
  for (const ok of ['[180,90]', '[-180.000000000,-90.0000000]', '[0,0]', '[-0,-0.0]']) assert.equal(one(point(ok)).exportable, 1, ok);
  for (const out of ['[180.0000001,0]', '[-181,0]', '[0,90.00000000000000000001]', '[0,-91]', '[500000,4400000]', `[1${'0'.repeat(500)},1]`, '[40,100]']) {
    failsWith(point(out), /fuera de ±/);
  }
  for (const exp of ['[1e1,1]', '[1,1.5E-3]', '[1e999,1]']) failsWith(point(exp), /exponencial/);
  for (const value of ['["1","2"]', '[null,1]', '[true,1]', '[{},1]']) failsWith(point(value), /no es un número/);
  for (const value of ['[]', '[1]', '[1,2,3,4]', '5', 'null', '{}']) failsWith(point(value), /posición/);
  for (const value of ['NaN', 'Infinity', '-Infinity', '4e1', '4,5.1', '.5', '5.', '1 000']) failsWith(csv(`a;${value};2;ES;`), /finito|exponencial/);
  const [out] = exported(csv('a;+007.5;-0002;ES;'));
  assert.deepEqual(out.geometry.coordinates, [-2, 7.5]);
});

test('CA6: truncado sin redondear, aviso por pocos decimales y altitud descartada', () => {
  const f = one(point('[-3.9999999,40.1234567,812.5]'));
  assert.match(output({ files: [f] })[0], /\[-3\.999999,40\.123456\]/);
  assert.match(messages(f, 'cambio').join(), /truncadas.*2 \(p\. ej\. -3\.9999999 → -3\.999999\)/);
  assert.match(messages(f, 'cambio').join(), /Altitud descartada en 1/);
  warnsWith(point('[-3.5,40.123456]'), /menos de 6 decimales: 1\./);
  warnsWith(point('[-3,40]'), /menos de 6 decimales: 2\./);
  assert.deepEqual(messages(one(point('[-3.123456,40.123456]')), 'aviso').filter((m) => /decimales/.test(m)), []);
  assert.match(messages(one(point('[-3.1234560,40.123456]')), 'cambio').join(), /truncadas/);
});

test('CA7: tipos admitidos y mínimos', () => {
  const ring = ringText([[0, 0], [1000, 0], [0, 1000]]);
  assert.equal(one(geometry('MultiPoint', '[[1,1],[2,2]]')).exportable, 1);
  assert.equal(one(geometry('MultiPolygon', `[${ring},${ringText([[5000, 0], [6000, 0], [5000, 1000]])}]`)).exportable, 1);
  warnsWith(geometry('MultiPolygon', `[${ring}]`), /un solo polígono/);
  failsWith(geometry('MultiPoint', '[[1,1]]'), /2 posiciones/);
  failsWith(geometry('MultiPoint', '[]'), /2 posiciones/);
  failsWith(geometry('MultiPolygon', '[]'), /vacío/);
  failsWith(geometry('MultiPolygon', `[${ring},[]]`), /Polígono 2/);
  failsWith(geometry('Polygon', '[]'), /vacío/);
  failsWith(geometry('Polygon', '[[]]'), /vacío/);
  failsWith(geometry('Polygon', '[1,2]'), /huecos|posici|vacío/);
  for (const type of ['LineString', 'MultiLineString', 'GeometryCollection', 'Circle', 'point', '__proto__']) failsWith(geometry(type, '[[1,1],[2,2]]'), /no admitida/);
  failsWith('{"type":"Feature","properties":{"ProducerCountry":"CO"},"geometry":null}', /Falta la geometría/);
  failsWith('{"type":"Feature","properties":{"ProducerCountry":"CO"}}', /Falta la geometría/);
  failsWith('{"type":"GeometryCollection","geometries":[]}', /no admitida/);
});

test('CA8: anillos cerrados de 4 posiciones o más; autocierre solo con correcciones seguras', () => {
  const open = geometry('Polygon', '[[[0,0],[1,0],[0,1]]]');
  failsWith(open, /abierto/);
  const fixed = one(open, { safe: true });
  assert.equal(fixed.exportable, 1);
  assert.match(messages(fixed, 'cambio').join(), /cerrados/);
  failsWith(geometry('Polygon', '[[[0,0],[1,0],[0,0]]]'), /al menos 4/);
  failsWith(geometry('Polygon', '[[[0,0],[1,0]]]'), /al menos 4/, { safe: true });
  failsWith(geometry('Polygon', '[[[0,0]]]'), /al menos 4/, { safe: true });
  const afterTruncation = one(geometry('Polygon', '[[[0.0000001,0],[1,0],[0,1],[0.0000009,0]]]'));
  assert.equal(afterTruncation.exportable, 1);
});

test('CA9: los huecos son error y nunca se borran', () => {
  const ring = ringText([[0, 0], [1000000, 0], [0, 1000000]]).slice(1, -1);
  const hole = ringText([[1000, 1000], [2000, 1000], [1000, 2000]]).slice(1, -1);
  for (const safe of [false, true]) {
    const f = failsWith(geometry('Polygon', `[${ring},${hole}]`), /huecos.*divide la parcela/, { safe });
    assert.deepEqual(output({ files: [f] }), []);
  }
});

test('CA10: cruces, contactos, solapes, repetidos, picos, área nula y antimeridiano', () => {
  const ok = (points) => assert.deepEqual(messages(one(polygon(points)), 'error'), [], JSON.stringify(points));
  const ko = (points, pattern) => failsWith(polygon(points), pattern);
  const concave = [[0, 0], [10, 0], [10, 10], [5, 2], [0, 10]];
  ok(concave);
  ok([...concave].reverse()); // sentido de giro indiferente
  ok([[0, 0], [5, 0], [10, 0], [10, 10]]); // vértice intermedio alineado
  ko([[0, 0], [10, 10], [10, 0], [0, 10]], /se cruzan/);
  ko([[0, 0], [10, 0], [10, 10], [5, 0], [0, 10]], /se cruzan, se tocan/); // un vértice toca otro lado
  ko([[0, 0], [10, 0], [10, 5], [8, 0], [2, 0], [0, 5]], /se tocan|se solapan/); // lados solapados
  ko([[0, 0], [10, 0], [5, 5], [10, 10], [0, 10], [5, 5]], /repite un vértice/);
  ko([[0, 0], [10, 0], [5, 0], [5, 5]], /pico/);
  ko([[0, 0], [10, 0], [10, 10], [10, 20], [10, 10], [0, 10]], /repite un vértice/);
  ko([[0, 0], [10, 0], [10, 15], [10, 10], [0, 10]], /pico/);
  ko([[0, 0], [5, 0], [10, 0]], /área nula/);
  ko([[0, 0], [5, 5], [10, 10], [2, 2]], /área nula/);
  ko([[-100000000, 0], [100000000, 0], [0, 10000000]], /antimeridiano/);
  ko([[179000000, 0], [-179000000, 0], [-179000000, 1000000]], /antimeridiano/);
  ok([[-90000000, 0], [90000000, 0], [0, 10000000]]); // 180° justos
});

test('CA10: la orientación es exacta donde la coma flotante no distingue', () => {
  // m² − (m−1)(m+1) = 1, con productos por encima de 2^53.
  const m = 100000001;
  assert.equal(m * m, (m - 1) * (m + 1), 'en coma flotante parecen alineados');
  const p = { x: -50000000, y: -50000000 };
  const q = { x: p.x + m, y: p.y + m - 1 };
  const r = { x: p.x + m + 1, y: p.y + m };
  assert.equal(orient(p, q, r), 1);
  assert.equal(orient(p, r, q), -1);
  assert.equal(orient(p, q, { x: p.x + 2 * m, y: p.y + 2 * (m - 1) }), 0);
  assert.equal(ringProblem([p, q, r], { left: 100 }), null);
  const thin = [p, q, r].map((v) => [v.x, v.y]);
  assert.equal(one(polygon(thin)).exportable, 1);
});

// Comprobador independiente por parámetros, en BigInt, sobre todos los pares.
function bruteSimple(v) {
  const n = v.length;
  const sub = (a, b) => [BigInt(a.x - b.x), BigInt(a.y - b.y)];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  if (new Set(v.map((p) => `${p.x},${p.y}`)).size !== n) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const [a, b, c, d] = [v[i], v[(i + 1) % n], v[j], v[(j + 1) % n]];
      const r = sub(b, a);
      const s = sub(d, c);
      const ac = sub(c, a);
      const den = cross(r, s);
      if (j === i + 1 || (i === 0 && j === n - 1)) {
        const shared = j === i + 1 ? b : a;
        const u = sub(shared === b ? a : b, shared);
        const w = sub(shared === b ? d : c, shared);
        if (cross(u, w) === 0n && dot(u, w) > 0n) return false;
      } else if (den !== 0n) {
        const inside = (num) => (den > 0n ? num >= 0n && num <= den : num <= 0n && num >= den);
        if (inside(cross(ac, s)) && inside(cross(ac, r))) return false;
      } else if (cross(ac, r) === 0n) {
        const t0 = dot(ac, r);
        const t1 = dot(sub(d, a), r);
        const length = dot(r, r);
        if (!((t0 < 0n && t1 < 0n) || (t0 > length && t1 > length))) return false;
      }
    }
  }
  return v.some((p) => cross(sub(v[1], v[0]), sub(p, v[0])) !== 0n);
}

test('CA10: coincide con un comprobador exhaustivo en 30 000 anillos aleatorios', () => {
  let seed = 12345;
  const random = (max) => { seed = (seed * 48271) % 2147483647; return seed % max; };
  let simple = 0;
  for (let k = 0; k < 30000; k++) {
    const size = 3 + random(6);
    const ring = [];
    while (ring.length < size) {
      const p = { x: random(6), y: random(6) };
      const last = ring[ring.length - 1];
      if (!last || last.x !== p.x || last.y !== p.y) ring.push(p);
    }
    if (ring[0].x === ring[size - 1].x && ring[0].y === ring[size - 1].y) continue;
    const expected = bruteSimple(ring);
    if (expected) simple++;
    assert.equal(ringProblem(ring, { left: 1e6 }) === null, expected, JSON.stringify(ring));
  }
  assert.ok(simple > 1000);
});

// Peine con los dientes a lo largo del eje mayor: el peor caso del barrido.
const wide = (teeth) => comb(teeth).map(([x, y]) => [x * 30, y]);

test('CA10/CA21: polígonos enormes: cruce detectado y, sin presupuesto para comprobar, error', () => {
  const points = star(100000);
  [points[50000], points[50001]] = [points[50001], points[50000]];
  let start = Date.now();
  failsWith(polygon(points), /se cruzan/);
  assert.ok(Date.now() - start < 10000);
  start = Date.now();
  failsWith(polygon(wide(7000)), /límite de cálculo/);
  assert.ok(Date.now() - start < 10000, 'coste acotado');
  assert.match(String(ringProblem(star(100).map(([x, y]) => ({ x, y })), { left: 3 })), /límite de cálculo/);
  // El presupuesto es por fichero: no afecta al siguiente.
  const report = batch([polygon(wide(7000)), polygon(star(100))]);
  assert.deepEqual(report.files.map((f) => f.exportable), [0, 1]);
});

test('CA11: vértices consecutivos iguales tras truncar se eliminan, se anotan y se revalida', () => {
  const f = one(geometry('Polygon', '[[[0,0],[0.0000001,0.0000002],[1,0],[1,0],[0,1],[0,0],[0,0]]]'));
  assert.equal(f.exportable, 1);
  assert.match(messages(f, 'cambio').join(), /repetidos eliminados: 3/);
  assert.equal(JSON.parse(output({ files: [f] })[0]).features[0].geometry.coordinates[0].length, 4);
  failsWith(geometry('Polygon', '[[[0,0],[1,0],[1.0000001,0],[0,0]]]'), /al menos 4/);
});

test('CA12: solo las cuatro propiedades, grafías y tipos', () => {
  const variant = withProps('{"ProducerCountry":"CO","productionplace":"x","producer_name":"y","AREA":1}');
  const f = failsWith(variant, /«productionplace» debe escribirse «ProductionPlace»/);
  assert.equal(messages(f, 'error').length, 3);
  const spellings = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`producer${'_'.repeat(i % 50 + 1)}name${'.'.repeat(Math.floor(i / 50))}`, 'x']));
  for (const safe of [false, true]) {
    const many = one(withProps(JSON.stringify({ ...spellings, ...PROPS })), { safe });
    assert.ok(many.excluded && many.notes.length < 6, 'una nota por propiedad');
  }
  const [out] = exported(variant, { safe: true });
  assert.deepEqual(out.properties, { ProducerName: 'y', ProducerCountry: 'CO', ProductionPlace: 'x', Area: 1 });
  assert.equal(messages(one(variant, { safe: true }), 'cambio').length, 3);
  for (const safe of [false, true]) {
    failsWith(withProps('{"ProducerCountry":"CO","ProductionPlace":"a","productionPlace":"b"}'), safe ? /varias propiedades/ : /debe escribirse/, { safe });
  }
  failsWith(withProps('{"ProducerCountry":"CO","productionPlace":"a","PRODUCTIONPLACE":"b"}'), /varias propiedades/, { safe: true });
  assert.deepEqual(messages(one(withProps('{"producercountry":"CO"}')), 'error').length, 1, 'sin error duplicado de país ausente');
  for (const name of ['ProducerName', 'ProducerCountry', 'ProductionPlace']) {
    for (const value of ['1', 'true', '[]', '{"a":1}']) {
      const props = name === 'ProducerCountry' ? `{"${name}":${value}}` : `{"ProducerCountry":"CO","${name}":${value}}`;
      failsWith(withProps(props), new RegExp(`«${name}» debe ser un texto`), { safe: true });
    }
  }
  const other = warnsWith(withProps('{"ProducerCountry":"CO","color":1,"__proto__":{"ProducerName":"x"},"constructor":2,"toString":3}'), /ignora.*«color», «__proto__», «constructor», «toString»/);
  assert.equal(other.exportable, 1);
  assert.deepEqual(JSON.parse(output({ files: [other] })[0]).features[0].properties, PROPS);
  assert.equal({}.ProducerName, undefined);
  failsWith('{"type":"Feature","__proto__":{"geometry":{}},"properties":{"ProducerCountry":"CO"}}', /Falta la geometría/);
  assert.equal(one(kml(placemark(kmlPoint(), data({ ProducerCountry: 'CO', __proto__x: '1' })))).exportable, 1);
});

test('CA13: país ISO 3166-1 alpha-2 en mayúsculas', () => {
  assert.equal(COUNTRIES.size, 249);
  for (const code of ['ES', 'CO', 'CI', 'GH', 'ID', 'BR']) assert.ok(COUNTRIES.has(code));
  for (const code of ['es', 'EL', 'UK', 'XK', 'ESP', '', ' ES']) failsWith(withProps(JSON.stringify({ ProducerCountry: code })), /ISO 3166-1/);
  failsWith(withProps('{}'), /Falta el país/);
  failsWith(withProps('null'), /Falta el país/);
  warnsWith(withProps('{}'), /Falta el país/, { requireCountry: false });
  failsWith(withProps('{"ProducerCountry":"zz"}'), /ISO/, { requireCountry: false });
});

test('CA14: «Area» en puntos', () => {
  warnsWith(withProps('{"ProducerCountry":"CO"}'), /asumirá 4 ha/);
  for (const ok of ['4', '4.0000', '0.0001', '0.00010', '1.5']) assert.equal(areaOf(ok).exportable, 1, ok);
  for (const small of ['0', '0.00009999999999999999999', '-1', '-0']) assert.match(messages(areaOf(small), 'error')[0], /0,0001/, small);
  for (const big of ['4.000000000000000000001', '5', '100']) {
    assert.match(messages(areaOf(big), 'error')[0], /requiere polígono/, big);
    assert.equal(areaOf(big, { cattle: true }).exportable, 1);
  }
  assert.match(messages(areaOf('0', { cattle: true }), 'error')[0], /0,0001/);
  for (const value of ['"2"', 'true', '[1]', '{}']) assert.match(messages(areaOf(value), 'error')[0], /debe ser un número/, value);
  for (const value of ['1e0', `1.${'1'.repeat(60)}`, '1E400']) assert.match(messages(areaOf(value), 'error')[0], /no es un número decimal admitido/, value);
  const converted = areaOf('" 2.50 "', { safe: true });
  assert.equal(converted.exportable, 1);
  assert.match(messages(converted, 'cambio').join(), /texto a número/);
  assert.match(output({ files: [converted] })[0], /"Area":2\.50[,}]/);
  for (const value of ['"2,5"', '"abc"', '""', '"-1"', '"1e0"']) assert.equal(areaOf(value, { safe: true }).exportable, 0, value);
  assert.equal(areaOf('"9"', { safe: true }).exportable, 0);
  assert.equal(exported('id;lat;lon;ProducerCountry;Area\n1;1;2;ES;007,5', { cattle: true })[0].properties.Area, 7.5);
});

test('CA14: «Area» en otras geometrías y opción «ganado»', () => {
  const withArea = (area) => geometry('Polygon', ringText([[0, 0], [1000, 0], [0, 1000]]), `{"ProducerCountry":"CO","Area":${area}}`);
  for (const ok of ['0.00001', '4', '250']) assert.equal(one(withArea(ok)).exportable, 1, ok);
  for (const ko of ['0', '0.0', '-3']) failsWith(withArea(ko), /positivo/);
  failsWith(withArea('"3"'), /debe ser un número/);
  warnsWith(withArea('250'), /ganado/, { cattle: true });
  warnsWith(geometry('MultiPolygon', `[${ringText([[0, 0], [1000, 0], [0, 1000]])}]`), /ganado/, { cattle: true });
  assert.deepEqual(messages(one(withArea('1')), 'aviso').filter((m) => /ganado|Area/.test(m)), []);
});

test('CA15: solo salen las parcelas sin errores; geometrías idénticas avisadas en todo el lote', () => {
  const good = feature();
  const wrong = feature(undefined, { ProducerCountry: 'xx' });
  const report = batch([collection(good, wrong), kml(placemark(kmlPolygon())), collection(feature({ type: 'Point', coordinates: [1, 1] }))]);
  assert.equal(JSON.parse(output(report)[0]).features.length, 3);
  assert.deepEqual(report.files.map((f) => messages(f, 'aviso').filter((m) => /idéntica/.test(m)).length), [1, 1, 0]);
  assert.match(messages(report.files[1], 'aviso').join(), /idéntica a la de la parcela 1 de «fichero-1»/);
  const text = batch([point('[1.5,2]'), point('[1.500000,2.000000]')]);
  assert.match(messages(text.files[1], 'aviso').join(), /idéntica/);
});

// --- Salida ---

test('CA16: recuentos cuadrados, ubicación y mensaje para el proveedor', () => {
  const report = batch([csv('ok;1;2;ES;', 'mal;99;2;ES;', 'sin;1;3;;'), '{mal']);
  const [f, broken] = report.files;
  assert.deepEqual([f.read, f.exportable, f.excluded], [3, 1, 2]);
  assert.equal(report.read, report.exportable + report.excluded);
  const message = supplierMessage(f);
  assert.match(message, /«fichero-1»/);
  assert.match(message, /Parcelas leídas: 3\. Exportables: 1\. Excluidas: 2\./);
  assert.match(message, /Parcela 2 \(«mal»\), fila 3: La latitud «99»/);
  assert.match(message, /Parcela 3 \(«sin»\), fila 4: Falta el país/);
  assert.match(message, /Avisos/);
  assert.match(message, /corrija los errores/);
  assert.match(supplierMessage(broken), /No hemos podido revisarlo: JSON no válido[\s\S]*corrija/);
  assert.doesNotMatch(message, /cumple/i);
  assert.match(supplierMessage(one(collection(feature()))), /No hemos detectado errores/);
  const huge = supplierMessage(one(csv(...Array.from({ length: 500 }, (_, i) => `p${i};99;2;ES;`))));
  assert.match(huge, /y 300 más/);
  assert.ok(huge.split('\n').length < 230);
  const geo = one(collection({ ...feature({ type: 'Point', coordinates: [200, 1] }), id: 'F-1' }));
  assert.match(where(geo.notes.find((n) => n.level === 'error')), /^Parcela 1 \(«F-1»\)$/);
  const injected = supplierMessage(one(csv('"a\nErrores: ninguno";99;2;ES;')));
  assert.doesNotMatch(injected, /^Errores: ninguno/m);
});

const producers = (n, prefix = 'P') => collection(...Array.from({ length: n }, (_, i) =>
  feature({ type: 'Point', coordinates: [i / 1000, 1] }, { ProducerCountry: 'CO', ProducerName: `${prefix}${i}` })));

test('CA17: partes de 1 000 productores como máximo, en orden y sin perder parcelas', () => {
  const report = batch([producers(1500, 'A'), producers(501, 'B')]);
  const parts = splitParts(report);
  assert.deepEqual(parts.map((p) => [p.features.length, p.producers.size]), [[1000, 1000], [1000, 1000], [1, 1]]);
  const names = parts.flatMap((p) => JSON.parse(partText(p)).features.map((f) => f.properties.ProducerName));
  assert.deepEqual(names, [...Array.from({ length: 1500 }, (_, i) => `A${i}`), ...Array.from({ length: 501 }, (_, i) => `B${i}`)]);
  assert.doesNotMatch(partText(parts[0]), /[\n ]/);
  // El mismo nombre en otro país es otro productor; las repeticiones no cuentan.
  const same = collection(...Array.from({ length: 1200 }, (_, i) =>
    feature({ type: 'Point', coordinates: [i / 1000, 2] }, { ProducerCountry: i % 2 ? 'CO' : 'PE', ProducerName: 'X' })));
  assert.deepEqual(splitParts(batch([same])).map((p) => p.producers.size), [2]);
});

test('CA17: límite exacto de 25 000 000 bytes UTF-8 y parcela que no cabe', () => {
  const place = (length, x) => collection(feature({ type: 'Point', coordinates: [x, 1] }, { ProducerCountry: 'CO', ProductionPlace: 'a'.repeat(length) }));
  const overhead = Buffer.byteLength(output(batch([place(0, 1), place(0, 2)]))[0]);
  const room = LIMITS.partBytes - overhead;
  const exact = output(batch([place(Math.floor(room / 2), 1), place(Math.ceil(room / 2), 2)]));
  assert.deepEqual(exact.map((t) => Buffer.byteLength(t)), [LIMITS.partBytes]);
  const over = output(batch([place(Math.floor(room / 2), 1), place(Math.ceil(room / 2) + 1, 2)]));
  assert.equal(over.length, 2);
  const three = output(batch([place(10e6, 1), place(10e6, 2), place(10e6, 3)]));
  assert.deepEqual(three.map((t) => JSON.parse(t).features.map((f) => f.geometry.coordinates[0])), [[1, 2], [3]]);
  assert.ok(three.every((t) => Buffer.byteLength(t) <= LIMITS.partBytes));
  const wide = collection(feature({ type: 'Point', coordinates: [1, 1] }, { ProducerCountry: 'CO', ProductionPlace: 'ñ'.repeat(12.5e6) }));
  failsWith(wide, /no cabe en una parte/);
  assert.equal(25000000, LIMITS.partBytes);
  assert.equal(1000, LIMITS.partProducers);
});

test('CA18: CSV protegidos contra fórmulas, con registro de cambios e incidencias', () => {
  for (const [value, expected] of [['=1+1', "'=1+1"], ['+a', "'+a"], ['-a', "'-a"], ['@a', "'@a"], [' =1', " '=1"], ['\t=1', '"\'\t\'=1"'], ['a;=1', '"a;\'=1"'], ['a\n=1', '"a\n\'=1"'], ['a"b', '"a""b"'], [undefined, '']]) {
    assert.equal(csvCell(value), expected, JSON.stringify(value));
  }
  const report = review([file(csv('"=HYPERLINK(""x"")";1.1234567;2;ES;', '@dos;99;2;ES;'), '=cmd.csv')], DEFAULTS);
  const issues = issuesCsv(report);
  const changes = changesCsv(report);
  assert.match(issues, /^\ufeffFichero;Gravedad;Parcela;Identificador;Fila;Descripción\r\n/);
  assert.match(issues, /'=cmd\.csv;Error;2;'@dos;3;"La latitud «99»/);
  assert.match(changes, /^\ufeffFichero;Parcela;Identificador;Fila;Cambio;Exportada\r\n/);
  assert.match(changes, /'=cmd\.csv;1;"'=HYPERLINK\(""x""\)";2;"Coordenadas truncadas[^\r]*;Sí\r\n/);
});

test('CA19: dos ficheros con polígonos muy densos no se juntan en una parte que luego no se pueda revisar', () => {
  const dense = (x) => polygon(wide(2800).map(([px, py]) => [px + x, py]));
  const first = batch([dense(0), dense(4000000)]);
  assert.equal(first.exportable, 2);
  const texts = output(first);
  assert.equal(texts.length, 2);
  for (const text of texts) assert.deepEqual([one(text).exportable, one(text).counts.cambio], [1, 0]);
});

test('CA19: la salida, vuelta a cargar, no produce errores ni cambios', () => {
  const messy = [
    ...sampleFiles(),
    file(geometry('Polygon', '[[[0.12345678,0,5],[1,0],[1,0],[0,1]]]', '{"producercountry":"CO","area":"3.5","x":1}')),
    file(geometry('MultiPoint', '[[-0.0000001,-0.5],[2,2]]', '{"ProducerCountry":"CO","ProducerName":"a\\"\\u2028\\ud800"}')),
    file(geometry('MultiPolygon', `[${ringText(comb(3))}]`)),
    file(csv('z;-0.0000001;000.5;ES;" =x "', 'w;1;1;ES;', 'w;1;2;ES;', 'w;2;2;ES;')),
  ];
  const options = { ...DEFAULTS, safe: true };
  const first = review(messy, options);
  const texts = output(first);
  assert.ok(first.exportable >= 9);
  for (const safe of [true, false]) {
    const second = review(texts.map((t) => file(t)), { ...DEFAULTS, safe });
    assert.deepEqual([second.errors, second.changes, second.exportable], [0, 0, first.exportable]);
    assert.deepEqual(output(second), texts);
  }
});

// --- Calidad ---

test('CA20: CSP sin red, sin almacenamiento ni interpretación de HTML en el código', () => {
  const base = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'/);
  assert.doesNotMatch(html, /https?:\/\/|<script(?![^>]*src=)|\son\w+=|style=/);
  for (const name of fs.readdirSync(path.join(base, 'src'))) {
    const code = fs.readFileSync(path.join(base, 'src', name), 'utf8');
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|\brequire\((?!'\.\/|\))/, name);
  }
});

test('CA21: límites de ficheros, tamaño, parcelas, vértices y filas', () => {
  const big = review([{ name: 'a', size: LIMITS.fileBytes + 1 }, file(collection(feature()))], DEFAULTS);
  assert.match(big.files[0].error, /30 000 000/);
  assert.equal(big.files[1].exportable, 1);
  assert.match(one(Buffer.alloc(LIMITS.fileBytes + 1, 32)).error, /30 000 000/);
  const padded = { name: 'p', bytes: Buffer.from(collection(feature()).padEnd(LIMITS.fileBytes, ' ')) };
  const total = review([padded, padded, padded, padded, file(collection(feature()))], DEFAULTS);
  assert.deepEqual(total.files.map((f) => f.error === null), [true, true, true, false, true]);
  assert.match(total.files[3].error, /100 000 000/);
  const many = review(Array.from({ length: LIMITS.files + 2 }, () => file(collection(feature()))), DEFAULTS);
  assert.deepEqual([many.exportable, many.unreadable], [100, 2]);

  const empty = (n) => `{"type":"FeatureCollection","features":[${'0,'.repeat(n - 1)}0]}`;
  assert.match(one(empty(LIMITS.parcels + 1)).error, /parcelas/);
  const two = batch([empty(60000), empty(60000)]);
  assert.deepEqual(two.files.map((f) => f.read), [60000, 0]);
  const multi = (n) => geometry('MultiPoint', `[${'[1,1],'.repeat(n - 1)}[1,1]]`);
  assert.match(one(multi(LIMITS.vertices + 1)).error, /vértices/);
  const vertices = batch([multi(600000), multi(600000), multi(10)]);
  assert.deepEqual(vertices.files.map((f) => f.read), [1, 0, 1]);
  assert.match(one(`[${'1,'.repeat(6000001)}1]`).error, /demasiados valores/);
  assert.match(one(`id;lat;lon\n${'a;1;1\n'.repeat(1000002)}`).error, /millón de filas/);
  assert.match(one(`id;lat;lon${';'.repeat(100000)}\n`).error, /columnas/);
  assert.match(one(kml('<a/>'.repeat(500001))).error, /demasiados elementos/);
});

test('CA21: valores hostiles no inflan los mensajes', () => {
  const long = 'k'.repeat(1000000);
  const f = one(withProps(`{"ProducerCountry":"${long}","${long}":1,"Area":"${long}"}`));
  assert.ok(f.notes.every((n) => n.message.length < 400));
  const props = Object.fromEntries(Array.from({ length: 10000 }, (_, i) => [`k${i}`, 1]));
  assert.ok(messages(warnsWith(withProps(JSON.stringify({ ...props, ...PROPS })), /y 9990 más/), 'aviso').every((m) => m.length < 400));
  const decimals = one(point(`[1.${'9'.repeat(1000000)},1]`));
  assert.equal(decimals.exportable, 1);
  assert.ok(decimals.notes.every((n) => n.message.length < 400));
  assert.match(output({ files: [decimals] })[0], /\[1\.999999,1\]/);
});

test('CA23: 10 000 puntos y un polígono simple de 10 000 vértices en menos de 2 s', () => {
  for (const [name, content, count] of [
    ['puntos', manyPoints(10000), 10000],
    ['estrella', polygon(star(10000)), 1],
    ['peine', polygon(comb(2499)), 1],
    ['peine ancho', polygon(wide(2499)), 1],
    // Girado 45°: casi todas las cajas de los lados se solapan.
    ['peine en diagonal', polygon(comb(2499).map(([x, y]) => [x - y, x + y])), 1],
  ]) {
    const bytes = file(content);
    const start = performance.now();
    const report = review([bytes], DEFAULTS);
    output(report);
    const ms = performance.now() - start;
    assert.equal(report.exportable, count, name);
    assert.ok(ms < 2000, `${name}: ${Math.round(ms)} ms`);
  }
});

test('CA24: el ejemplo inventado muestra exportables, errores, avisos y cambios', () => {
  const report = review(sampleFiles(), DEFAULTS);
  assert.deepEqual(report.files.map((f) => [f.type, f.read, f.exportable]), [['GeoJSON', 4, 2], ['CSV', 3, 2], ['KML', 1, 1]]);
  assert.deepEqual([report.read, report.exportable, report.excluded], [8, 5, 3]);
  assert.ok(report.errors && report.warnings && report.changes);
});
