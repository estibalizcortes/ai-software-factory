// Pruebas de los criterios comprobables de docs/SPEC.md. Los de navegador (CA10, CA11) se completan en e2e/.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const U = { ...require('../src/read.js'), ...require('../src/review.js'), ...require('../src/export.js'), ...require('../src/sample.js') };
const { HEADER, csv, times } = require('./fixtures.js');

const TODAY = '2026-11-29';
const bytes = (text) => new TextEncoder().encode(text);
const read = (text, options) => U.readCsv(bytes(text), { today: TODAY, ...options });
const run = (rows, options) => U.review(read(csv(rows), options));
const only = (rows, options) => {
  const result = run(rows, options);
  assert.equal(result.groups.length, 1);
  return result.groups[0];
};
const stateOf = (row) => run([row]).rows[0].state;
const rejects = (text, reason) => assert.throws(() => read(text), (e) => e instanceof U.Rejected && reason.test(e.message), JSON.stringify(text.slice(0, 80)));
const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('CA1: separadores, comillas, codificaciones y cabeceras sin mayúsculas ni acentos', () => {
  const text = 'IMPORTADOR;Fecha_Despacho;Código_NC;País_Origen;masa_neta_kg;nota\n"Añ;1";02/03/2026;7208 51.20;tr;1000,5;"x ""y"""\n';
  const latin = Uint8Array.from(Buffer.from(text, 'latin1'));
  const utf16 = (swap) => {
    const b = Buffer.from(`\ufeff${text}`, 'utf16le');
    return Uint8Array.from(swap ? b.swap16() : b);
  };
  const withTabs = text.replace(/;/g, '\t').replace('"Añ\t1"', '"Añ;1"');
  const withCommas = text.replace(/;/g, ',').replace('"Añ,1"', '"Añ;1"').replace('1000,5', '"1000,5"');
  for (const input of [bytes(text), bytes(`\ufeff${text}`), latin, utf16(false), utf16(true), bytes(withTabs), bytes(withCommas)]) {
    const file = U.readCsv(input, { today: TODAY });
    assert.deepEqual(file.rejected, []);
    assert.deepEqual(file.valid, [{ line: 2, importer: 'Añ;1', date: '2026-03-02', code: '72085120', country: 'TR', grams: 1000500, ambiguous: false, ref: '' }]);
    assert.match(file.notes.join(' '), /Columnas desconocidas.*nota/);
  }
  assert.match(U.readCsv(latin, { today: TODAY }).notes.join(' '), /Windows-1252/);
  assert.doesNotMatch(read(text).notes.join(' '), /Windows-1252/);
});

test('CA1: cabecera repetida, columna obligatoria ausente o comillas sin cerrar rechazan el fichero con motivo', () => {
  const header = HEADER.join(';');
  rejects(`${header};Importador\n`, /repetida.*importador/i);
  rejects(`${header};x;X\n`, /repetida/i);
  for (const column of HEADER.slice(0, 5)) rejects(`${HEADER.filter((c) => c !== column).join(';')}\n`, new RegExp(`Faltan.*«${column}»`));
  assert.equal(read(`${HEADER.slice(0, 5).join(';')}\n`).rows, 0); // «referencia» es opcional
  rejects(`${header}\n"a;2026-01-01\n`, /comillas sin cerrar/);
  rejects(`${header}\n"a"b;2026-01-01\n`, /comillas mal puestas/);
  rejects('', /vacío/);
  rejects('PK\u0003\u0004\0\0', /binario/);
  rejects(`${header}${';x'.repeat(200)}\n`, /200 columnas/);
});

test('CA1: límites de 20 MB y 100 000 filas', () => {
  assert.equal(U.MAX_BYTES, 20 * 1024 * 1024);
  assert.throws(() => U.readCsv(new Uint8Array(U.MAX_BYTES + 1)), /20 MB/);
  const file = (n) => csv(times(n, {}));
  assert.equal(read(file(100000)).valid.length, 100000);
  rejects(file(100001), /100 000 filas/);
});

test('CA2: cada fila inválida se rechaza con línea y motivo; válidas + rechazadas = filas de datos', () => {
  const bad = [
    [{ importador: '' }, /importador/],
    [{ fecha_despacho: '' }, /fecha_despacho/],
    [{ fecha_despacho: '31/02/2026' }, /fecha_despacho/],
    [{ fecha_despacho: '2026-02-29' }, /fecha_despacho/],
    [{ fecha_despacho: '2026-13-01' }, /fecha_despacho/],
    [{ fecha_despacho: '2/3/2026' }, /fecha_despacho/],
    [{ fecha_despacho: '2026-03-02 10:00' }, /fecha_despacho/],
    [{ fecha_despacho: '0026-03-02' }, /desde el año 2000/],
    [{ fecha_despacho: '2026-11-30' }, /posterior a hoy/],
    [{ codigo_nc: '7208' }, /codigo_nc/],
    [{ codigo_nc: '720851200' }, /codigo_nc/],
    [{ codigo_nc: '7208512A' }, /codigo_nc/],
    [{ pais_origen: '' }, /pais_origen/],
    [{ pais_origen: 'TUR' }, /pais_origen/],
    [{ pais_origen: 'ZZ' }, /pais_origen/],
    [{ pais_origen: 'ß' }, /pais_origen/],
    [{ pais_origen: 'EL' }, /pais_origen/],
    [{ masa_neta_kg: '' }, /masa_neta_kg/],
    [{ masa_neta_kg: '-1' }, /masa_neta_kg/],
    [{ masa_neta_kg: '1,2345' }, /masa_neta_kg/],
    [{ masa_neta_kg: '1 000' }, /masa_neta_kg/],
    [{ masa_neta_kg: '1e3' }, /masa_neta_kg/],
    [{ masa_neta_kg: ',5' }, /masa_neta_kg/],
    [{ masa_neta_kg: '1000000000' }, /masa_neta_kg/],
    [{ masa_neta_kg: '1000.5' }, /lleva punto.*coma/],
    [{ masa_neta_kg: '1.000,5' }, /separador de miles/],
  ];
  const file = read(csv([{}, ...bad.map(([row]) => row), { fecha_despacho: TODAY, masa_neta_kg: '0' }]));
  assert.equal(file.rows, bad.length + 2);
  assert.equal(file.valid.length, 2);
  assert.equal(file.valid.length + file.rejected.length, file.rows);
  bad.forEach(([row, reason], i) => {
    assert.equal(file.rejected[i].line, i + 3);
    assert.match(file.rejected[i].reason, reason, JSON.stringify(row));
  });
  const cells = read(`${HEADER.join(';')}\na;2026-01-01;72085120;TR;1\nb;2026-01-01;72085120;TR;1;r;de más\n`);
  assert.equal(cells.rejected.length, 2);
  assert.match(cells.rejected[0].reason, /5 celdas.*6/);
});

test('CA2: separador decimal elegido; el otro rechaza la fila', () => {
  const rows = [{ masa_neta_kg: '1,5' }, { masa_neta_kg: '2.25' }, { masa_neta_kg: '3' }];
  const comma = read(csv(rows));
  assert.deepEqual(comma.valid.map((r) => r.grams), [1500, 3000]);
  assert.deepEqual(comma.rejected.map((r) => r.line), [3]);
  const point = read(csv(rows), { decimal: '.' });
  assert.deepEqual(point.valid.map((r) => r.grams), [2250, 3000]);
  assert.deepEqual(point.rejected.map((r) => r.line), [2]);
  assert.match(point.rejected[0].reason, /lleva coma.*punto/);
});

test('CA2: filas de varias líneas y filas de solo separadores se avisan; nada se descarta en silencio', () => {
  const file = read(`${csv([{ referencia: '"una\ndos"' }, {}])};;;;;\n\n`);
  assert.equal(file.multiline, 1);
  assert.equal(file.rows, 2);
  assert.deepEqual(file.valid.map((r) => r.line), [2, 4]);
  assert.match(file.notes.join(' '), /varias líneas.*1 \(la primera, en la línea 2\)/);
  assert.match(file.notes.join(' '), /solo separadores.*1 \(la primera, en la línea 5\)/);
  // También la cabecera puede tragarse filas.
  assert.equal(read(`${HEADER.join(';')};"x\ny"\n`).multiline, 1);
});

test('CA3: anexo I por prefijo, con sus excepciones', () => {
  const sectors = {
    Cemento: ['25231000', '25232100', '25232900', '25233000', '25239000', '2523900010'],
    'Hierro y acero': ['72011011', '72021100', '72024100', '72026000', '72051000', '72085120', '72299000', '26011200', '73011000', '73021010', '73030010', '73041100',
      '73051100', '73061100', '73071100', '73081000', '73090010', '73101000', '73110011', '73181500', '73269030'],
    Fertilizantes: ['28080000', '28141000', '28142000', '28342100', '31021010', '31059080', '31052010'],
    Aluminio: ['76011000', '76031000', '76041010', '76051100', '76061130', '76071111', '76081000', '76090000', '76101000', '76110000', '76121000', '76130000', '76141000', '76161000'],
  };
  for (const [sector, list] of Object.entries(sectors)) {
    for (const code of list) {
      const [row] = run([{ codigo_nc: code }]).rows;
      assert.deepEqual([row.state, row.sector], ['COMPUTA', sector], code);
      assert.ok(row.reason);
    }
  }
  const outside = [
    '31056000', '72023000', '72040000', '72041000', '72044910', '7204499000',
    '72022100', '72022900', '72025000', '72027000', '72028000', '72029100', '72029200', '72029300', '72029910', '72029930', '72029980',
    '25070020', '25232000', '25240000', '26011100', '28342900', '31010000', '31031100', '31042010', '31011000',
    '73121061', '73151100', '73170020', '73190000', '73211100', '73251000', '76020011', '76151010', '27011100', '39011010', '84713000',
  ];
  for (const code of outside) {
    const [row] = run([{ codigo_nc: code }]).rows;
    assert.deepEqual([row.state, row.sector], ['FUERA_ANEXO_I', 'Ninguno'], code);
  }
});

test('CA3: estados con motivo y sector, y su precedencia', () => {
  const expected = [
    [{}, 'COMPUTA', 'Hierro y acero'],
    [{ codigo_nc: '25070080' }, 'DUDOSA', 'Cemento'],
    [{ codigo_nc: '72044990' }, 'FUERA_ANEXO_I', 'Ninguno'],
    [{ codigo_nc: '72044990', pais_origen: 'CH' }, 'FUERA_ANEXO_I', 'Ninguno'],
    [{ pais_origen: 'CH' }, 'ORIGEN_ANEXO_III', 'Hierro y acero'],
    [{ codigo_nc: '28041000', pais_origen: 'NO' }, 'ORIGEN_ANEXO_III', 'Hidrógeno'],
    [{ codigo_nc: '28041000' }, 'ELECTRICIDAD_HIDROGENO', 'Hidrógeno'],
    [{ codigo_nc: '2716000000', pais_origen: 'XC' }, 'ELECTRICIDAD_HIDROGENO', 'Electricidad'],
    [{ fecha_despacho: '2025-12-31' }, 'ANTERIOR_A_2026', 'Hierro y acero'],
    [{ fecha_despacho: '2025-12-31', codigo_nc: '84713000' }, 'ANTERIOR_A_2026', 'Ninguno'],
  ];
  for (const [row, state, sector] of expected) {
    const [got] = run([row]).rows;
    assert.deepEqual([got.state, got.sector], [state, sector], JSON.stringify(row));
    assert.ok(got.reason.length > 10);
  }
});

test('CA4: dudosas y orígenes del anexo III; la duda solo aplica a códigos del anexo I', () => {
  const members = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
  assert.equal(members.length, 27);
  for (const country of [...members, 'EU', 'XI', 'XC', 'XL', 'EA']) {
    assert.equal(stateOf({ pais_origen: country }), 'DUDOSA', country);
    assert.equal(stateOf({ pais_origen: country, codigo_nc: '31056000' }), 'FUERA_ANEXO_I', country);
  }
  for (const country of ['IS', 'LI', 'NO', 'CH', 'ch']) assert.equal(stateOf({ pais_origen: country }), 'ORIGEN_ANEXO_III', country);
  for (const country of ['TR', 'CN', 'GB', 'US', 'MA']) assert.equal(stateOf({ pais_origen: country }), 'COMPUTA', country);
  assert.equal(stateOf({ codigo_nc: '2507008000' }), 'DUDOSA');
  const both = run([{ codigo_nc: '25070080', pais_origen: 'XL' }]).rows[0].reason;
  assert.match(both, /caolínicas.*Ceuta o Melilla/);
  assert.equal(U.ISO.length, 249);
  assert.equal(new Set(U.ISO).size, 249);
});

test('CA5: 50 000,000 kg no supera y 50 000,001 kg sí, en gramos enteros', () => {
  const exact = only([{ masa_neta_kg: '50000,000' }]);
  assert.deepEqual([exact.safe, exact.result], [50000000, 'NO SUPERA con estas filas']);
  const over = only([{ masa_neta_kg: '50000,001' }]);
  assert.deepEqual([over.safe, over.result], [50000001, 'SUPERA']);
  assert.equal(only([{ masa_neta_kg: '50000.001' }], { decimal: '.' }).result, 'SUPERA');
  // 100 000 filas de 0,5 kg: 50 000 kg justos.
  // Y 0,1 + 0,2 en gramos son exactamente 0,300 kg.
  assert.equal(only([{ masa_neta_kg: '0,1' }, { masa_neta_kg: '0,2' }]).safe, 300);
  assert.equal(only(times(100000, { masa_neta_kg: '0,5' })).safe, 50000000);
  assert.equal(only(times(100000, { masa_neta_kg: '0,5' })).result, 'NO SUPERA con estas filas');
  const split = only([...times(3, { masa_neta_kg: '16666,667' })]);
  assert.deepEqual([split.safe, split.result], [50000001, 'SUPERA']);
  assert.equal(U.parseGrams('1,05', ','), 1050);
  assert.equal(U.formatKg(50000001, ''), '50000,001');
  assert.equal(U.formatKg(50000001), '50\u00a0000,001');
  assert.equal(U.formatKg(5), '0,005');
});

test('CA5: suma por importador (sin distinguir mayúsculas) y año, entre sectores; el hidrógeno no suma', () => {
  const sectors = ['25232900', '72085120', '31021010', '76061130'].map((codigo_nc) => ({ codigo_nc, masa_neta_kg: '12500' }));
  const all = only([...sectors, { codigo_nc: '28041000', masa_neta_kg: '90000' }, { codigo_nc: '27160000', masa_neta_kg: '90000' }]);
  assert.deepEqual([all.safe, all.doubt, all.result, all.apartGrams, all.excluded.ELECTRICIDAD_HIDROGENO],
    [50000000, 0, 'NO SUPERA con estas filas', 180000000, 2]);
  assert.deepEqual(Object.keys(all.sectors), ['Cemento', 'Hierro y acero', 'Fertilizantes', 'Aluminio']);
  const merged = only([{ importador: 'es-abc', masa_neta_kg: '30000' }, { importador: 'ES-ABC', masa_neta_kg: '30000' }]);
  assert.deepEqual([merged.importer, merged.result], ['es-abc', 'SUPERA']);
  // Cambio de año: 31/12/2025 no se evalúa; 2026 y 2027 no se mezclan.
  const years = U.review(U.readCsv(bytes(csv([
    { fecha_despacho: '2025-12-31', masa_neta_kg: '90000' },
    { fecha_despacho: '31/12/2026', masa_neta_kg: '30000' },
    { fecha_despacho: '01/01/2027', masa_neta_kg: '30000' },
  ])), { today: '2027-06-01' }));
  assert.deepEqual(years.groups.map((g) => [g.year, g.safe, g.result]), [['2026', 30000000, 'NO SUPERA con estas filas'], ['2027', 30000000, 'NO SUPERA con estas filas']]);
  assert.equal(years.counts.ANTERIOR_A_2026, 1);
  assert.match(U.warnings(years).join(' '), /anteriores a 2026: 1/);
  assert.equal(run([{ importador: 'A' }, { importador: 'B' }]).groups.length, 2);
});

test('CA6: SUPERA, NO SUPERA con estas filas o INDETERMINADO', () => {
  const result = (rows) => run(rows).groups[0].result;
  const safe = (kg) => ({ masa_neta_kg: kg });
  const doubt = (kg) => ({ masa_neta_kg: kg, pais_origen: 'DE' });
  assert.equal(result([safe('30000'), doubt('20000')]), 'NO SUPERA con estas filas');
  assert.equal(result([safe('30000'), doubt('20000,001')]), 'INDETERMINADO');
  assert.equal(result([doubt('60000')]), 'INDETERMINADO');
  assert.equal(result([safe('50000'), doubt('0,001')]), 'INDETERMINADO');
  assert.equal(result([safe('50000,001'), doubt('9'), { masa_neta_kg: 'mal' }]), 'SUPERA');
  assert.equal(result([safe('1'), { masa_neta_kg: 'mal' }]), 'INDETERMINADO');
  assert.equal(result([safe('1'), { importador: '' }]), 'INDETERMINADO'); // rechazada de quien sea
  const multi = run([safe('1'), { referencia: '"a\nb"', pais_origen: 'CH' }]).groups[0];
  assert.equal(multi.result, 'INDETERMINADO');
  assert.match(multi.reasons.join(' '), /varias líneas/);
  const reasons = run([safe('30000'), doubt('30000'), { masa_neta_kg: 'x' }]).groups[0].reasons.join(' ');
  assert.match(reasons, /masa dudosa.*filas rechazadas/);
  const empty = run([{ masa_neta_kg: 'x' }]);
  assert.deepEqual([empty.groups, empty.rejected.length], [[], 1]);
  const order = run([{ importador: 'C', ...safe('1') }, { importador: 'B', ...doubt('60000') }, { importador: 'A', ...safe('60000') }]);
  assert.deepEqual(order.groups.map((g) => g.result), U.RESULTS);
});

test('CA6: ningún texto de la interfaz ni de las exportaciones dice «exento» ni «cumple»', () => {
  for (const file of ['index.html', 'src/read.js', 'src/review.js', 'src/export.js', 'src/sample.js', 'src/app.js']) {
    assert.doesNotMatch(source(file), /exent|cumple/i, file);
  }
  const result = U.review(read(U.sample()));
  const meta = { name: 'e.csv', today: TODAY, decimal: ',' };
  for (const text of [U.summaryCsv(result, meta), U.detailCsv(result, meta)]) assert.doesNotMatch(text, /exent|cumple/i);
});

test('CA7: primera fecha y línea en que el acumulado seguro pasa de 50 000 kg', () => {
  const group = only([
    { fecha_despacho: '2026-09-01', masa_neta_kg: '30000' }, // 2
    { fecha_despacho: '2026-02-01', masa_neta_kg: '20000' }, // 3
    { fecha_despacho: '2026-03-01', masa_neta_kg: '40000', pais_origen: 'DE' }, // 4: dudosa, no acumula
    { fecha_despacho: '2026-05-01', masa_neta_kg: '30000' }, // 5: llega a 50 000 sin pasar
    { fecha_despacho: '2026-05-01', masa_neta_kg: '0,001' }, // 6: pasa
    { fecha_despacho: '2026-05-01', masa_neta_kg: '10' }, // 7
  ]);
  assert.deepEqual(group.crossing, { date: '2026-05-01', line: 6 });
  assert.equal(only([{ masa_neta_kg: '50000' }]).crossing, null);
});

test('CA7: aviso propio desde el 80 % (40 000 kg seguros)', () => {
  assert.equal(only([{ masa_neta_kg: '39999,999' }]).near, false);
  assert.equal(only([{ masa_neta_kg: '40000' }]).near, true);
  assert.equal(only([{ masa_neta_kg: '50000' }]).near, true);
  assert.equal(only([{ masa_neta_kg: '50000,001' }]).near, false);
  assert.equal(only([{ masa_neta_kg: '45000', pais_origen: 'DE' }]).near, false);
});

test('CA8: par importador y referencia repetido se avisa sin eliminar filas', () => {
  const result = run([
    { referencia: 'D-1', masa_neta_kg: '30000' },
    { referencia: 'D-1', masa_neta_kg: '30000', importador: 'prueba-1' },
    { referencia: 'D-1', importador: 'OTRO' },
    { referencia: '' }, { referencia: '' },
  ]);
  assert.deepEqual(result.duplicates, [{ importer: 'PRUEBA-1', ref: 'D-1', lines: [2, 3] }]);
  assert.deepEqual(result.rows.map((r) => r.repeated), [true, true, false, false, false]);
  assert.equal(result.rows.length, 5);
  assert.equal(result.groups.find((g) => g.importer === 'PRUEBA-1').safe, 62000000);
  assert.match(U.warnings(result).join(' '), /repetidos: 1/);
});

test('CA9: resumen y detalle en CSV con «;», BOM, coma decimal, subtotales y todas las filas', () => {
  const result = run([{ masa_neta_kg: '50000,001', referencia: 'D-1' }, { codigo_nc: '76061130', masa_neta_kg: '2,5', pais_origen: 'DE' }, { masa_neta_kg: 'mal' }]);
  const meta = { name: 'datos.csv', today: TODAY, decimal: ',' };
  const summary = U.summaryCsv(result, meta);
  assert.match(summary, /^\ufeffImportador;Año;Resultado;.*Aluminio: segura \(kg\);Aluminio: dudosa \(kg\)/);
  assert.match(summary, /\r\nPRUEBA-1;2026;SUPERA;"50000,001";"2,500";"50002,501";"0,000";"0,000";"50000,001";"0,000";"0,000";"0,000";"0,000";"2,500";0;"0,000";0;0;02\/03\/2026;2;No;/);
  assert.match(summary, /Nota;.*datos\.csv[\s\S]*rechazadas: 1[\s\S]*representante aduanero indirecto[\s\S]*29\/11\/2026/);
  const detail = U.detailCsv(result, meta);
  assert.match(detail, /\r\nFila válida;2;PRUEBA-1;02\/03\/2026;72085120;TR;"50000,001";D-1;No;Hierro y acero;COMPUTA;/);
  assert.match(detail, /\r\nFila válida;3;.*;DE;"2,500";;No;Aluminio;DUDOSA;/);
  assert.match(detail, /\r\nFila rechazada;4;.*;RECHAZADA;/);
});

test('CA9: protección contra fórmulas, también tras separadores internos', () => {
  assert.equal(U.csvCell('=1+1'), "'=1+1");
  for (const start of ['+', '-', '@']) assert.equal(U.csvCell(`${start}x`), `'${start}x`);
  assert.equal(U.csvCell('  =x'), "  '=x");
  assert.equal(U.csvCell('a;=x'), '"a;\'=x"');
  assert.equal(U.csvCell('a,+x'), '"a,\'+x"');
  assert.equal(U.csvCell('a\t@x'), '"a\t\'@x"');
  assert.equal(U.csvCell('a\n-x'), '"a\n\'-x"');
  assert.equal(U.csvCell('a; "=x'), '"a; ""\'=x"');
  assert.equal(U.csvCell('\tx'), '"\'\tx"');
  assert.equal(U.csvCell('a-b=c'), 'a-b=c');
  const result = run([{ importador: '=HYPERLINK(1)', referencia: '"x;=cmd"' }]);
  const meta = { name: '=nombre.csv', today: TODAY, decimal: ',' };
  const detail = U.detailCsv(result, meta);
  assert.match(detail, /;'=HYPERLINK\(1\);/);
  assert.match(detail, /"x;'=cmd"/);
  assert.match(U.summaryCsv(result, meta), /\r\n'=HYPERLINK\(1\);/);
  assert.doesNotMatch(detail, /(^|[;\r\n])"?[=+@-]/);
});

test('CA9: la plantilla se puede cargar y el ejemplo ficticio muestra los tres resultados y todos los estados', () => {
  assert.equal(U.TEMPLATE, `\ufeff${HEADER.join(';')}\r\n`);
  assert.equal(read(U.TEMPLATE).rows, 0);
  const result = U.review(read(U.sample()));
  assert.equal(result.rejected.length, 0);
  assert.deepEqual(result.groups.map((g) => [g.importer, g.result, g.near]), [
    ['FICTICIO-A', 'SUPERA', false], ['FICTICIO-C', 'INDETERMINADO', false], ['FICTICIO-B', 'NO SUPERA con estas filas', true],
  ]);
  assert.ok(Object.values(result.counts).every((n) => n > 0));
  assert.equal(result.duplicates.length, 1);
  assert.ok(result.rows.length > 100, 'da para paginar');
});

test('CA10: CSP sin red y código sin red, almacenamiento ni inserción de HTML', () => {
  assert.match(source('index.html'), /Content-Security-Policy" content="default-src 'none';[^"]*connect-src 'none'/);
  assert.doesNotMatch(source('index.html'), /<script(?![^>]*src="src\/)|https?:\/\//);
  for (const file of ['src/read.js', 'src/review.js', 'src/export.js', 'src/sample.js', 'src/app.js']) {
    assert.doesNotMatch(source(file), /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, file);
  }
  assert.match(source('index.html'), /<html lang="es">/);
});

test('CA12: 100 000 filas se analizan en menos de 3 s', () => {
  const codes = ['72085120', '25232900', '31021010', '76061130', '72044990', '28041000', '25070080'];
  for (const importers of [50, 100000]) { // pocos importadores y el peor caso: uno por fila
    const input = bytes(csv(Array.from({ length: 100000 }, (_, i) => ({
      importador: `PRUEBA-${i % importers}`, fecha_despacho: `2026-${String(1 + (i % 11)).padStart(2, '0')}-15`,
      codigo_nc: codes[i % codes.length], pais_origen: i % 11 ? 'TR' : 'DE', masa_neta_kg: '123,456', referencia: `D-${i % 90000}`,
    }))));
    const start = performance.now();
    const result = U.review(U.readCsv(input, { today: TODAY }));
    const ms = performance.now() - start;
    assert.equal(result.rows.length, 100000);
    assert.ok(ms < 3000, `${importers} importadores: ${Math.round(ms)} ms`);
  }
});

test('CA13: límites con alcance, presunciones y fecha de las reglas, en pantalla y en los CSV', () => {
  const limits = U.LIMITS.join(' ');
  for (const phrase of [/filas que aportas/, /libre práctica por cuenta del importador indicado/, /representante aduanero indirecto/, /29\/11\/2026/, /20\/10\/2025/, /sin cotejo humano ni jurídico/]) {
    assert.match(limits, phrase);
  }
  const csvText = U.summaryCsv(run([{}]), { name: 'a.csv', today: TODAY, decimal: ',' });
  for (const limit of U.LIMITS) assert.ok(csvText.includes(limit), limit);
  assert.match(source('src/app.js'), /\['limites', 'limites-informe'\][\s\S]*U\.LIMITS/);
});
