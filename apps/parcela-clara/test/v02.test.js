// Criterios de la v0.2 (CA30-CA32).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { t, translate, CATALOG, LANGS } = require('../src/i18n.js');
const { review } = require('../src/review.js');
const { supplierMessage, issuesCsv } = require('../src/export.js');
const { sampleFiles } = require('../src/sample.js');
const { feature, collection, raw, ringText, comb, kml, kmlPoint, kmlPolygon, data, placemark } = require('./fixtures.js');

const DEFAULTS = { safe: false, requireCountry: true, cattle: false };
const file = (content, name = 'f') => ({ name, bytes: new Uint8Array(Buffer.from(content)) });
const one = (content, options) => review([file(content)], { ...DEFAULTS, ...options }).files[0];
const messages = (f, level) => f.notes.filter((n) => n.level === level).map((n) => n.message);

// --- CA30: comprobación estática de los textos ---

// Literales de un fichero fuente: [{ tagged, text }], con cada interpolación como «{n}».
function literals(code) {
  const out = [];
  let i = 0;
  const scan = (nested) => {
    let depth = 0;
    let before = ''; // código significativo anterior, para distinguir una expresión regular de una división
    while (i < code.length) {
      const rest = code.slice(i, i + 2);
      const ch = code[i];
      if (rest === '//') i = (code.indexOf('\n', i) + 1) || code.length;
      else if (rest === '/*') i = code.indexOf('*/', i) + 2;
      else if (ch === '/' && /(^|[(,=:[!&|?{};+*%<>~^-]|\breturn )$/.test(before)) {
        const match = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;
        match.lastIndex = i;
        assert.ok(match.exec(code), `expresión regular no reconocida: ${code.slice(i, i + 40)}`);
        i = match.lastIndex;
        before = 'x';
      } else if (ch === "'" || ch === '"') {
        let end = i + 1;
        while (end < code.length && code[end] !== ch) end += code[end] === '\\' ? 2 : 1;
        assert.ok(end < code.length, `cadena sin cerrar: ${code.slice(i, i + 40)}`);
        out.push({ tagged: false, text: code.slice(i + 1, end) });
        i = end + 1;
        before = 'x';
      } else if (ch === '`') {
        const tagged = /(^|[^\w$.])t$/.test(code.slice(Math.max(0, i - 2), i));
        let text = '';
        let n = 0;
        for (i++; i < code.length && code[i] !== '`';) {
          if (code[i] === '\\') {
            text += code.slice(i, i + 2);
            i += 2;
          } else if (code.startsWith('${', i)) {
            i += 2;
            scan(true);
            text += `{${n++}}`;
          } else text += code[i++];
        }
        i++;
        out.push({ tagged, text });
        before = 'x';
      } else {
        if (ch === '{') depth++;
        if (ch === '}' && depth-- === 0 && nested) {
          i++;
          return;
        }
        if (!/\s/.test(ch)) before = (before + ch).slice(-8);
        else if (/\w$/.test(before)) before += ' ';
        before = before.trimStart();
        i++;
      }
    }
  };
  scan(false);
  return out;
}

// Todo «src» salvo la interfaz, el ejemplo y el propio catálogo: un fichero nuevo queda incluido.
const SOURCES = fs.readdirSync(path.join(__dirname, '..', 'src')).filter((name) => !['app.js', 'i18n.js', 'sample.js'].includes(name));
const source = (name) => literals(fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8'));
const holes = (text) => (text.match(/\{\d+\}/g) || []).sort().join();

test('CA30: el analizador de literales distingue plantillas anidadas, comentarios y expresiones regulares', () => {
  assert.deepEqual(literals("// 'no'\nconst a = t`x ${b ? t`y z` : 'w v'} {`; const r = /'[`]/g; /* ` */ c = d / 2;"), [
    { tagged: true, text: 'y z' }, { tagged: false, text: 'w v' }, { tagged: true, text: 'x {0} {' },
  ]);
});

test('CA30: cada texto marcado tiene inglés y francés con los mismos huecos, y no sobra ninguno', () => {
  const used = new Set(SOURCES.flatMap(source).filter((l) => l.tagged).map((l) => l.text));
  assert.ok(used.size > 80, String(used.size));
  for (const key of used) {
    assert.ok(CATALOG.has(key), `sin traducción: ${key}`);
    const pair = CATALOG.get(key);
    assert.equal(pair.length, 2, key);
    for (const text of pair) {
      assert.ok(text.trim(), key);
      assert.equal(holes(text), holes(key), `${key} → ${text}`);
    }
  }
  assert.deepEqual([...CATALOG.keys()].filter((key) => !used.has(key)), []);
});

// Un punto de emisión nuevo sin t`` hace fallar esta prueba. Aquí solo caben textos que no van al mensaje.
test('CA30: ningún literal con aspecto de frase queda sin marcar', () => {
  const allowed = new Set([
    'use strict', '{0}…', '{0} → {1}', // recorte y ejemplo de truncado: solo valores del fichero
    'Descripción', 'Sí', // cabeceras y valores de los CSV, que siguen en español
    'No reconocido', // tipo de fichero: solo se ve en la interfaz
  ]);
  // Dos palabras seguidas, una «y»/«o» suelta entre huecos, o cualquier carácter no ASCII.
  const prose = (text) => /\p{L}{2,}[,.:;)»]* +[(«]*\p{L}|[^\x00-\x7f]/u.test(text) || / [yo] /.test(text.replace(/\{\d+\}/g, ''));
  const countries = /^([A-Z]{2} ?)+$/;
  for (const name of SOURCES) {
    const loose = source(name).filter((l) => !l.tagged && prose(l.text) && !allowed.has(l.text) && !countries.test(l.text));
    assert.deepEqual(loose.map((l) => l.text), [], name);
  }
});

test('CA30: un texto sin marcar o sin traducción nunca sale en español en otro idioma', () => {
  const note = (text) => ({ name: 'f', error: null, read: 0, exportable: 0, excluded: 0, counts: { error: 1 }, notes: [{ level: 'error', message: 'x', text }] });
  for (const lang of ['en', 'fr']) {
    assert.throws(() => supplierMessage(note('Texto suelto'), lang), /sin marcar/);
    assert.throws(() => supplierMessage(note(t`Texto inventado sin catálogo`), lang), /Sin traducción/);
    for (const key of ['__proto__', 'toString', 'constructor']) assert.throws(() => translate(t([key]), lang), /Sin traducción/);
  }
  for (const lang of ['de', '__proto__', 'toString', '']) assert.throws(() => supplierMessage(one(collection(feature())), lang), /Idioma/);
  assert.deepEqual(LANGS, ['es', 'en', 'fr']);
});

// --- CA30: mensajes completos ---

const closed = (ring) => [...ring, ring[0]];
const multi = (...rings) => raw('MultiPolygon', JSON.stringify(rings.map((r) => [closed(r)])));
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const polygon = (points) => raw('Polygon', JSON.stringify([points]));

// Triángulos inclinados paralelos: sus cajas se solapan en los dos ejes.
const slanted = () => raw('MultiPolygon', `[${Array.from({ length: 12000 }, (_, i) => ringText([[0, 3 * i], [1000000, 1000000 + 3 * i], [0, 3 * i + 1]])).join(',')}]`);

function corpus() {
  const head = 'id;lat;lon;ProducerCountry;Area;ProductionPlace;zzz\n';
  const wrong = [
    raw('Point', '[1e2,1]'), raw('Point', '[1,99]'), raw('Point', '["a",1]'), raw('Point', '[1]'), raw('Point', '[1,2,"h"]'),
    raw('MultiPoint', '[[1,1]]'), raw('MultiPoint', `[${'[1,1],'.repeat(12)}[1,1]]`), raw('LineString', '[]'), raw('Polygon', '5'),
    polygon([[0, 0], [1, 0], [1, 1]]), polygon([[0, 0], [1, 0], [0, 0]]), raw('Polygon', '[[]]'), raw('Polygon', '[[[0,0]],[[1,1]]]'),
    polygon(closed([[0, 0], [2, 2], [2, 0], [0, 2]])), polygon(closed([[0, 0], [1, 1], [2, 2]])), polygon(closed([[-100, 0], [100, 0], [0, 1]])),
    polygon(closed([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 1]])), polygon(closed([[0, 0], [10, 0], [5, 0], [5, 5]])),
    raw('MultiPolygon', '[]'), multi(box(0, 0, 4, 4)), multi(box(0, 0, 4, 4), box(1, 1, 2, 2)), multi(box(0, 0, 1, 1), box(1, 0, 2, 1)),
    multi(box(0, 0, 1, 1), box(1, 1, 2, 2)),
    raw('Point', '[1,2]', '{"ProducerCountry":"xx","ProducerName":5,"area":"2","Q":1,"ProductionPlace":null}'),
    raw('Point', '[1,2]', '{"ProducerCountry":"CO","Area":0}'), raw('Point', '[1,2]', '{"ProducerCountry":"CO","Area":5}'),
    raw('Point', '[1,2]', '{"ProducerCountry":"CO","Area":1e3}'), raw('Point', '[1,2]', '{"Area":true}'),
    raw('Polygon', ringText(comb(2)), '{"ProducerCountry":"CO","Area":-1,"Area ":1}'),
    '{"type":"Feature","geometry":null,"properties":5,"id":"Q7"}', '{"type":"Feature","features":[],"geometry":5}',
    '{"type":"Feature","extra":1,"geometry":{"type":"Point","coordinates":[1,2],"features":1}}',
    '{"type":"FeatureCollection","features":[1],"extra":1}', '{"type":"Point","coordinates":[1.1234567,2,3]}',
    kml(`<NetworkLink/><NetworkLink/><GroundOverlay/><placemark/><Placemark/><ExtendedData/><Polygon/>${placemark(kmlPoint('1,2 3,4'))}`),
    kml(placemark(`<Polygon><outerBoundaryIs/><innerBoundaryIs/></Polygon>`)), kml(placemark('<Polygon><zzz/></Polygon>')),
    kml(placemark('<Polygon/>')), kml(placemark('<MultiGeometry/>')), kml(placemark('<LineString/>')), kml(placemark(kmlPoint('1'))),
    kml(placemark('<Point><coordinates/></Point>')), kml(placemark('<Point><coordinates><a/></coordinates></Point>')),
    kml(placemark(kmlPoint() + kmlPoint())), kml(placemark('<Polygon><outerBoundaryIs><LinearRing/><a/></outerBoundaryIs></Polygon>')),
    kml(`<Placemark><name>A</name><name>B</name><description>d</description><ExtendedData><Data name="ProductionPlace"><value>C</value></Data><Data name="Q"/><Data name="Q"><value>1</value><value>2</value></Data><Zz/><SchemaData><Zz/></SchemaData></ExtendedData>${kmlPoint()}</Placemark>`),
    `${head}a;1;2;CO;;X;1\nb;1;2;CO;;X;\na;1;2;CO;;X;\n;1;2;CO;;X;\nc;1;2;CO;;X;;9\nd;1;2;CO;;X;\nd;1;3;CO;;Y;\ne;;2;CO;;X;\n`,
    'id,lat,lon,ProducerCountry,\nQ1,6,12,CO,1\n', Buffer.from('id;lat;lon;ProducerCountry\n1;1,000001;2,000001;\xd1\n', 'latin1'),
    collection(feature(), feature()),
    kml(placemark(kmlPoint('a,1'))),
    // Agota el cálculo: ni los polígonos entre sí ni el anillo siguiente se pueden comprobar.
    `{"type":"FeatureCollection","features":[${slanted()},${raw('Polygon', ringText(comb(3)))}]}`,
    raw('MultiPolygon', '[[[[0,0],[1,0],[0,0]]]]'), raw('Point', '[1,2]', '{"ProducerCountry":"CO","producerName":"a","ProducerName":"b"}'),
    '{"type":"Feature","geometry":null,"properties":{}}', '{"type":"Feature","properties":{}}',
    raw('Point', '[1,2]', `{"ProducerCountry":"CO","ProductionPlace":"${'a'.repeat(25000000)}"}`),
    `id;lat;lon\n${Array.from({ length: 12 }, (_, i) => `x;1;1;${i}`).join('\n')}`, `id;lat;lon;${'q,'.repeat(0)}${Array.from({ length: 12 }, (_, i) => `c${i}`).join(';')}\n`,
  ];
  const unreadable = [
    '{', '{"a":1,"a":2}', '['.repeat(70), '{"a":"\u0001"}', '{"a":"\\x"}', '{"a":"', '{a:1}', '{"a" 1}', '{"a":tru}', '{} x', '[1 2]', '[',
    '[1,2]', '{"type":"FeatureCollection"}', '{"type":"FeatureCollection","features":[],"geometry":1}', '{"type":"FeatureCollection","features":[]}',
    '{"type":"Feature","crs":null}', Buffer.from('{"\xf1":1}', 'latin1'), Buffer.from('{}', 'utf16le').fill(0xff, 0, 0),
    '\ufeff', 'PK\u0003\u0004', '<gpx/>', '<?xml version="1.0" encoding="EBCDIC"?><kml/>', '<!DOCTYPE kml><kml/>', '<kml><a></kml>',
    '<kml>', '<kml a="&z;"/>', '<kml a="&"/>', '<kml a=1/>', '<kml a/>', '<kml a="1" a="2"/>', '<kml a="<"/>', '<kml a="1"b="2"/>',
    '<kml a="1', '<kml', '<1/>', '<kml/><kml/>', '<kml/>x', '<kml>]]></kml>', '<kml><!--', '<kml><!-- -- --></kml>', '<![CDATA[]]><kml/>',
    '<kml><![CDATA[', '<kml><?xml ?></kml>', '<kml><?a&?></kml>', '<kml><?a ', '<kml></kml x>', '</kml>', '<?xml ?><kml/>', '<?a?>',
    '<kml><q:a/></kml>', '<kml q:a="1"/>', '<kml xmlns:a="u" xmlns:b="u" a:x="1" b:x="2"/>', '<kml>\u0001</kml>', `<kml>${'<a>'.repeat(70)}`,
    'id;lat\n1;2', 'id;lat;latitud;lon\n', 'id;lat;lon\n1;"1;2', 'id;lat;lon\n1;"1"2;3', `id${';'.repeat(300)}`, 'a\u0000b', '\n \n',
    Buffer.from('id;lat;lon\n\xc3\xb1;\xf1;2\n', 'latin1'),
    `<kml ${Array.from({ length: 101 }, (_, i) => `a${i}="1"`).join(' ')}/>`, `<kml>${'<a/>'.repeat(500001)}</kml>`,
    `[${'1,'.repeat(6000001)}1]`, `id;lat;lon\n${'a;1;1\n'.repeat(1000002)}`, `id;lat;lon\n${Array.from({ length: 100001 }, (_, i) => `${i};1;1`).join('\n')}`,
    Buffer.from(' {}', 'utf16le').fill(Buffer.from([0xff, 0xfe, 0x7b, 0])), Buffer.from('id;lat;lon\n\u0001\u0000\n'),
    `{"type":"FeatureCollection","features":[${'0,'.repeat(100000)}0]}`, ' '.repeat(30000001),
  ];
  const inputs = [...[...wrong, ...unreadable].map((c, i) => file(c, `F${i}.dat`)),
    { name: 'R.dat', size: 5, readError: 'NotReadableError' }, { name: 'G.dat', size: 30000001 }];
  // En tandas: un lote revisa 100 ficheros como mucho.
  const checked = Array.from({ length: Math.ceil(inputs.length / 100) }, (_, i) => review(inputs.slice(100 * i, 100 * (i + 1)), DEFAULTS).files).flat();
  const excess = review(Array.from({ length: 101 }, () => file('{', 'L.dat')), DEFAULTS).files[100];
  const safe = review([...sampleFiles(), file(polygon([[0, 0], [1, 0], [1, 0], [1, 1]])),
    file(raw('Point', '[1,2]', '{"producercountry":"CO","area":"3"}')),
    file(raw('Point', '[1,2]', '{"ProducerCountry":"CO","producerName":"a","ProducerName":"b"}'))], { safe: true, requireCountry: false, cattle: true });
  return [...checked, excess, ...safe.files];
}

// Palabras españolas que no existen en la otra lengua. Los valores del corpus no las contienen.
const SPANISH = {
  en: /(?<![\p{L}«“])(el|la|los|las|un|una|de|del|que|con|sin|por|para|y|más|fila|filas|parcela|fichero|longitud|latitud|vértices?|polígonos?|lados|anillo|debe|hay|línea)(?![\p{L}»”])/iu,
  fr: /(?<![\p{L}«])(el|los|las|del|con|sin|por|para|más|fila|filas|parcela|fichero|longitud|latitud|vértices?|polígonos?|lados|anillo|debe|hay|línea)(?![\p{L}»])/iu,
};

test('CA30: las tres versiones llevan las mismas incidencias en el mismo orden, sin restos de español', () => {
  const files = corpus();
  assert.ok(files.length > 100);
  const seen = new Set();
  // Claves usadas por una incidencia o por el mensaje, incluidos los textos anidados.
  const walk = (value) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.key !== undefined) {
      seen.add(value.key);
      value.values.forEach(walk);
    }
  };
  for (const f of files) {
    for (const n of f.notes) walk(n.text);
    const es = supplierMessage(f);
    assert.equal(supplierMessage(f, 'es'), es);
    for (const lang of ['en', 'fr']) {
      const other = supplierMessage(f, lang);
      const [a, b] = [es.split('\n'), other.split('\n')];
      assert.equal(b.length, a.length, other);
      a.forEach((line, i) => {
        if (!line) return assert.equal(b[i], '');
        assert.notEqual(b[i], line);
        // Mismo número de parcela y fila al principio de cada incidencia.
        if (line.startsWith('- ')) assert.deepEqual(b[i].split(':')[0].match(/\d+/g), line.split(':')[0].match(/\d+/g), `${line}\n${b[i]}`);
      });
      const bare = other.replace(/«[^»\n]*»|“[^”\n]*”|<[^>\n]*>/g, '').replace(/\S+\.dat|proveedor-ficticio-\d\.\w+/g, '');
      assert.doesNotMatch(bare, SPANISH[lang], other);
    }
  }
  // Toda incidencia pasa por aquí salvo estas dos (fallo interno y lote de más de 100 MB): las cubre la prueba estática.
  const rare = ['Con este fichero el lote supera', 'Fallo inesperado'];
  const frame = new Set(source('export.js').filter((l) => l.tagged).map((l) => l.text)); // textos del propio mensaje
  const unexercised = [...CATALOG.keys()].filter((key) => !seen.has(key) && !frame.has(key) && !rare.some((start) => key.startsWith(start)));
  assert.deepEqual(unexercised, []);
});

test('CA30: saludo, resumen, ubicación y motivo de rechazo en el idioma elegido', () => {
  const f = one('id;lat;lon;ProducerCountry\nmal;99;2;ES\n');
  assert.match(supplierMessage(f, 'en'), /^Hello,[\s\S]*Plots read: 1\. Exportable: 0\. Excluded: 1\.[\s\S]*- Plot 1 \(“mal”\), row 2: The latitude “99”[\s\S]*Thank you\.$/);
  assert.match(supplierMessage(f, 'fr'), /^Bonjour,[\s\S]*Parcelles lues : 1\.[\s\S]*- Parcelle 1 \(« mal »\), ligne 2 : La latitude « 99 »[\s\S]*Merci\.$/);
  const broken = one('<kml><a></kml>');
  assert.match(supplierMessage(broken, 'en'), /could not check it: Line 1: /);
  assert.match(supplierMessage(broken, 'fr'), /pas pu le vérifier : Ligne 1 : /);
  assert.match(supplierMessage(one(polygon(closed([[0, 0], [2, 2], [2, 0], [0, 2]]))), 'en'), /vertices 1 and 3/);
  const many = one(`id;lat;lon\n${Array.from({ length: 300 }, (_, i) => `p${i};99;2`).join('\n')}`);
  assert.match(supplierMessage(many, 'en'), /and \d+ more/);
  assert.match(supplierMessage(many, 'fr'), /et \d+ autres/);
  // Los CSV siguen en español.
  assert.match(issuesCsv({ files: [f] }), /La latitud «99»/);
});

test('CA30: los valores del fichero no se traducen, no se reinterpretan ni añaden líneas', () => {
  const build = (v, name) => {
    const quoted = JSON.stringify(v);
    return review([file(`{"type":"Feature","id":${quoted},"geometry":{"type":${quoted},"coordinates":[]},"properties":{"ProducerCountry":${quoted},${quoted}:1}}`, name)], DEFAULTS).files[0];
  };
  const benign = build('abc', 'n');
  for (const value of ['__proto__', 'toString', 'constructor', 'longitud', 'sin nombre', '{0} {1}', '$& $1 $$', '<b>x</b>', 'a\nb\r\u2028\u2029\u0085c']) {
    const f = build(value, `n\n- ${value}`);
    for (const lang of LANGS) {
      const text = supplierMessage(f, lang);
      assert.equal(text.split(/[\n\r\u0085\u2028\u2029]/).length, supplierMessage(benign, lang).split('\n').length, `${lang} ${value}`);
      if (!/[\n\r]/.test(value)) assert.ok(text.split(value).length > 3, `${lang} ${value}\n${text}`);
    }
  }
  const columns = one(`id;lat;lon;__proto__;toString;sin nombre\n1;1;2;a;b;c\n`, { requireCountry: false });
  assert.match(supplierMessage(columns, 'en'), /“__proto__”, “toString”, “sin nombre”/);
});

test('CA30: los controles de dirección de un valor o del nombre del fichero no llegan al mensaje', () => {
  const bidi = '\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069';
  const content = collection(feature({ type: 'Point', coordinates: [200, 0] }, {}));
  const f = review([file(content, `a${bidi}b.geojson`)], DEFAULTS).files[0];
  for (const lang of LANGS) {
    const message = supplierMessage(f, lang);
    assert.match(message, /ab\.geojson/);
    assert.doesNotMatch(message, /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/);
  }
});

// --- CA31 ---

const shifted = /sin parte decimal.*coma decimal sin comillas/;

test('CA31: con separador coma, lat y lon sin parte decimal producen un aviso específico', () => {
  const head = 'id,lat,lon,ProducerCountry,Area\n';
  const f = one(`${head}P1,6,-1,CO,\n`);
  assert.equal(f.exportable, 1);
  assert.equal(messages(f, 'aviso').filter((m) => shifted.test(m)).length, 1);
  assert.equal(f.notes.find((n) => shifted.test(n.message)).line, 2);
  const several = one(`${head}P1,6.000001,-1.000001,CO,\nP1,6,"-1",CO,\nP1,+7,000125,CO,\n`);
  const found = several.notes.filter((n) => shifted.test(n.message));
  assert.deepEqual(found.map((n) => [n.line, /: 2\./.test(n.message)]), [[3, true]]);
  for (const content of [
    `${head}P1,6.5,-1,CO,\n`, `${head}P1,6,-1.5,CO,\n`, `${head}P1,"6,5","-1,5",CO,\n`, `${head}P1,,,CO,\n`, `${head}P1,x,y,CO,\n`,
    'id;lat;lon;ProducerCountry\nP1;6;-1;CO\n', 'id\tlat\tlon\tProducerCountry\nP1\t6\t-1\tCO\n',
  ]) assert.doesNotMatch(messages(one(content), 'aviso').join(), shifted, content);
});

// --- CA32 ---

// 3 000 cuadrados disjuntos en la misma franja de longitud, en millonésimas de grado.
const column = (extra = []) => raw('MultiPolygon', `[${[
  ...Array.from({ length: 3000 }, (_, i) => box(0, 20 * i, 10, 20 * i + 10)), ...extra].map((r) => ringText(r)).join(',')}]`);
const flip = (content) => content.replace(/\[(-?[\d.]+),(-?[\d.]+)\]/g, '[$2,$1]');

test('CA32: 3 000 cuadrados apilados se aceptan en menos de 2 s, en cualquier eje y con uno apartado', () => {
  const far = box(50000000, 0, 50000010, 10); // el eje de mayor extensión ya no es el de la columna
  for (const content of [column(), flip(column()), column([far])]) {
    const start = performance.now();
    const f = one(content);
    const ms = performance.now() - start;
    assert.deepEqual([f.exportable, messages(f, 'error')], [1, []]);
    assert.ok(ms < 2000, `${Math.round(ms)} ms`);
    assert.ok(f.parcels[0].work < 1e6, String(f.parcels[0].work));
  }
  assert.match(messages(one(column([box(5, 40005, 8, 40008)])), 'error').join(), /polígonos 2001 y 3001.*solapan/);
});

test('CA32: sin cálculo suficiente sigue siendo error, nunca «válido»', () => {
  const f = one(slanted());
  assert.equal(f.exportable, 0);
  assert.match(messages(f, 'error').join(), /No se ha podido comprobar.*polígonos/);
});
