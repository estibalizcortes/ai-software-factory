// Casos de la revisión independiente del 29/11/2026. B2 y B3 se comprueban en e2e/.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const U = { ...require('../src/read.js'), ...require('../src/review.js'), ...require('../src/export.js'), ...require('../src/sample.js') };
const { HEADER, csv, times } = require('./fixtures.js');

const TODAY = '2026-11-29';
const read = (text, options) => U.readCsv(new TextEncoder().encode(text), { today: TODAY, ...options });
const run = (rows, { confirmed, ...options } = {}) => U.review(read(csv(rows), options), { confirmed });
const group = (result, importer) => result.groups.find((g) => g.importer === importer);
const NO = 'NO SUPERA con estas filas';
const meta = { name: 'a.csv', today: TODAY, decimal: ',' };

// --- C1 ---
const STANDARD = HEADER.join(',');
const SWAPPED = 'importador,fecha_despacho,codigo_nc,pais_origen,referencia,masa_neta_kg';
const START = 'ESX,2026-03-02,72085120,TR';
const SPLIT = /posible número partido por la coma\. Escribe la masa completa entre comillas en la celda «masa_neta_kg».*«;»/;

test('C1: un número partido por la coma rechaza la fila y no deja «NO SUPERA»', () => {
  const cases = [
    [STANDARD, `${START},60,000`], // masa 60, referencia «000»
    [SWAPPED, `${START},60,000`], // referencia «60», masa «000»
    [STANDARD, `${START},50000,5`],
    [SWAPPED, `${START},50000,5`], // referencia «50000», masa «5»
    [STANDARD, `${START},60, 000 `],
    ['importador,fecha_despacho,codigo_nc,pais_origen,masa_neta_kg,otra', `${START},60,000`], // columna desconocida
    ['importador,fecha_despacho,codigo_nc,pais_origen,masa_neta_kg,', `${START},60,000`], // sin nombre
    ['importador,fecha_despacho,codigo_nc,pais_origen,,masa_neta_kg', `${START},60,000`],
  ];
  for (const [header, row] of cases) {
    const file = read(`${header}\n${row}\n`);
    assert.deepEqual([file.valid.length, file.rejected.length], [0, 1], `${header} | ${row}`);
    assert.match(file.rejected[0].reason, SPLIT);
  }
  const mixed = U.review(read(`${STANDARD}\n${START},1000,DOC-1\n${START},60,000\n`));
  assert.equal(mixed.groups[0].result, 'INDETERMINADO');
});

test('C1: con comillas, con referencias de texto o con «;» y tabulador las filas se aceptan', () => {
  const accepted = [
    [STANDARD, `${START},"60,000","000"`, 60000],
    [STANDARD, `${START},500,"12"`, 500000],
    [STANDARD, `${START},500,DOC-1`, 500000],
    [SWAPPED, `${START},DOC-1,500`, 500000],
    [SWAPPED, `${START},"60",500`, 500000],
    [SWAPPED, `${START},1,"60000"`, 60000000], // N2: entre comillas la masa está entera
    [STANDARD, `${START},"60000",1`, 60000000],
    ['importador,fecha_despacho,pais_origen,codigo_nc,masa_neta_kg,referencia', 'ESX,2026-03-02,TR,72085120,500,DOC', 500000],
    [HEADER.join(';'), `${START.replace(/,/g, ';')};500;1`, 500000],
    [HEADER.join('\t'), `${START.replace(/,/g, '\t')}\t500\t1`, 500000],
  ];
  for (const [header, row, grams] of accepted) {
    const file = read(`${header}\n${row}\n`);
    assert.deepEqual(file.rejected, [], row);
    assert.equal(file.valid[0].grams, grams);
  }
});

// --- A1 ---
test('A1: el mismo importador escrito con espacios, invisibles o acentos distintos es uno solo', () => {
  const variants = ['ACME Compañía', 'acme  compañía', 'ACME\u00a0Compañía', 'ACME\u200b Compañía', 'ACME Compan\u0303i\u0301a', '\u202eACME Compa\u200bñía\u202c', '\ufeffACME Compañía '];
  const result = run(variants.map((importador) => ({ importador, masa_neta_kg: '8000', referencia: 'D\u200b-1' })));
  assert.deepEqual(result.groups.map((g) => [g.importer, g.safe, g.result]), [['ACME Compañía', 56000000, 'SUPERA']]);
  assert.equal(result.duplicates[0].lines.length, variants.length);
  assert.doesNotMatch(U.detailCsv(result, { ...meta, name: 'a\u202evsc.csv' }).slice(1), /\p{Cf}/u); // salvo el BOM
  assert.match(U.detailCsv(result, { ...meta, name: 'a\u202evsc.csv' }), /Fichero: avsc\.csv/);
  assert.equal(U.clip('a\u2066b\u200fc'), 'abc');
  assert.match(run([{ importador: '\u200b\u202e' }]).rejected[0].reason, /importador/);
});

test('A1: importadores casi iguales que juntos pasarían de 50 t se avisan y ninguno es «NO SUPERA»', () => {
  const pair = (a, b) => run([{ importador: 'ACME SL', masa_neta_kg: a }, { importador: 'ACME-S.L.', masa_neta_kg: b }]);
  const over = pair('30000', '20000,001');
  assert.deepEqual(over.groups.map((g) => g.result), ['INDETERMINADO', 'INDETERMINADO']);
  for (const g of over.groups) {
    assert.match(g.similar, /casi iguales.*juntos podrían pasar de 50 000 kg/);
    assert.ok(g.reasons.includes(g.similar));
  }
  assert.match(U.summaryCsv(over, meta), /Importadores casi iguales \(/);
  const exact = pair('30000', '20000'); // juntos 50 000 justos
  assert.deepEqual(exact.groups.map((g) => [g.result, g.similar]), [[NO, ''], [NO, '']]);
  const one = pair('60000', '1');
  assert.deepEqual(one.groups.map((g) => g.result), ['SUPERA', 'INDETERMINADO']);
  assert.ok(one.groups.every((g) => g.similar));
  const doubtful = run([{ importador: 'AB1', masa_neta_kg: '30000' }, { importador: 'AB 1', masa_neta_kg: '30000', pais_origen: 'DE' }]);
  assert.ok(doubtful.groups.every((g) => g.result === 'INDETERMINADO'));
  const years = run([{ importador: 'AB1', masa_neta_kg: '30000', fecha_despacho: '2026-01-01' }, { importador: 'AB-1', masa_neta_kg: '30000', fecha_despacho: '2027-01-01' }], { today: '2027-12-31' });
  assert.ok(years.groups.every((g) => g.result === NO && !g.similar));
  // Muchos casi iguales: el aviso no los enumera todos ni se vuelve cuadrático.
  const many = run(Array.from({ length: 5000 }, (_, i) => ({ importador: `A${'-'.repeat(1 + (i % 40))}${' .'.repeat(Math.floor(i / 40))}B`, masa_neta_kg: '20' })));
  assert.match(many.groups[0].similar, /y 4996 más/);
});

// --- A2 ---
test('A2: valor ambiguo es 1 a 3 cifras sin cero inicial, el separador elegido y 3 cifras', () => {
  const flags = (masses, decimal) => read(csv(masses.map((masa_neta_kg) => ({ masa_neta_kg }))), { decimal }).valid.map((r) => r.ambiguous);
  assert.deepEqual(flags(['45,000', '1,000', '999,999', '0,500', '1234,000', '45,00', '45,0', '45000'], ','),
    [true, true, true, false, false, false, false, false]);
  assert.deepEqual(flags(['45.000', '0.500', '45.00'], '.'), [true, false, false]);
});

test('A2: si leídos como miles se podría pasar, INDETERMINADO salvo confirmación', () => {
  const rows = [{ masa_neta_kg: '45,000' }, { masa_neta_kg: '45,000' }];
  const open = run(rows);
  assert.deepEqual([open.groups[0].safe, open.groups[0].result, open.ambiguous], [90000, 'INDETERMINADO', 2]);
  assert.match(open.groups[0].reasons.join(' '), /45,000.*línea 2.*90.000,000 kg.*En mi fichero la coma es decimal, no de miles/);
  assert.match(U.warnings(open).join(' '), /ambiguos.*No has confirmado/);
  assert.match(U.detailCsv(open, meta), /;COMPUTA;[^\r]*;Sí\r\n/);
  const sure = run(rows, { confirmed: true });
  assert.deepEqual([sure.groups[0].result, sure.groups[0].reasons], [NO, []]);
  assert.match(U.warnings(sure).join(' '), /Has marcado/);
  const point = run([{ masa_neta_kg: '51.000' }], { decimal: '.' });
  assert.equal(point.groups[0].result, 'INDETERMINADO');
  assert.match(point.groups[0].reasons.join(' '), /el punto es decimal/);
  // En el límite: 50 000 como miles no pasa; 50 001 sí.
  assert.equal(run([{ masa_neta_kg: '50,000' }]).groups[0].result, NO);
  assert.equal(run([{ masa_neta_kg: '50,001' }]).groups[0].result, 'INDETERMINADO');
  // Segura más dudosa; las que no suman no cuentan.
  assert.equal(run([{ masa_neta_kg: '30,000' }, { masa_neta_kg: '30,000', pais_origen: 'DE' }]).groups[0].result, 'INDETERMINADO');
  assert.equal(run([{ masa_neta_kg: '900,000', pais_origen: 'CH' }, { masa_neta_kg: '900,000', codigo_nc: '72044900' }]).groups[0].result, NO);
  // La confirmación no tapa otras dudas, y SUPERA sigue siéndolo.
  assert.equal(run([{ masa_neta_kg: '45,000' }, { masa_neta_kg: 'x' }], { confirmed: true }).groups[0].result, 'INDETERMINADO');
  assert.equal(run([{ masa_neta_kg: '60000' }, { masa_neta_kg: '45,000' }]).groups[0].result, 'SUPERA');
  assert.equal(U.review(read(U.sample())).ambiguous, 0);
});

// --- A3 y M1 ---
test('A3: territorios de la Unión y SJ son DUDOSA, no COMPUTA', () => {
  for (const pais_origen of ['MC', 'RE', 'GP', 'MQ', 'GF', 'YT', 'MF', 'AX', 'SJ']) {
    const [row] = run([{ pais_origen }]).rows;
    assert.equal(row.state, 'DUDOSA', pais_origen);
    assert.match(row.reason, pais_origen === 'SJ' ? /lo engloba en NO.*dudoso/ : /territorio aduanero de la Unión \(art\. 4/);
    assert.equal(run([{ pais_origen, codigo_nc: '31056000' }]).rows[0].state, 'FUERA_ANEXO_I');
  }
});

test('M1: XS y XK son terceros países', () => {
  for (const pais_origen of ['XS', 'XK', 'xk']) assert.equal(run([{ pais_origen }]).rows[0]?.state, 'COMPUTA', pais_origen);
});

// --- M2 y B5 ---
test('M2 y B5: los límites citan militar, perfeccionamiento activo, origen, declaración, umbral anual y código sin validar', () => {
  const limits = U.LIMITS.join(' ');
  for (const phrase of [/militares \(art\. 2\.3\)/, /perfeccionamiento activo \(art\. 2\.1\).*\(art\. 3\.15\)/, /no preferencial \(art\. 2\.5\)/,
    /declaración en aduana \(art\. 2 bis\.1\)/, /cada año.*\(art\. 2 bis\.3\).*50 toneladas/, /No comprueba que el código NC exista/]) assert.match(limits, phrase);
});

// --- B1 ---
test('B1: dice cuándo SUPERA solo gracias a filas repetidas', () => {
  const twice = run(times(2, { masa_neta_kg: '30000', referencia: 'D-1' })).groups[0];
  assert.deepEqual([twice.result, twice.byRepeats, twice.safe - twice.surplus], ['SUPERA', true, 30000000]);
  const anyway = run([...times(2, { masa_neta_kg: '60000', referencia: 'D-1' })]).groups[0];
  assert.equal(anyway.byRepeats, false);
  // Con masas distintas se cuenta la menor, sea cual sea el orden.
  for (const order of [['40000', '5000', '20000'], ['5000', '20000', '40000'], ['20000', '40000', '5000']]) {
    const g = run(order.map((masa_neta_kg) => ({ masa_neta_kg, referencia: 'D-1' }))).groups[0];
    assert.deepEqual([g.byRepeats, g.safe - g.surplus], [true, 5000000]);
  }
  assert.equal(run([{ masa_neta_kg: '60000' }]).groups[0].byRepeats, false);
  assert.match(U.summaryCsv(run(times(2, { masa_neta_kg: '30000', referencia: 'D-1' })), meta), /;Sí;;0\r\n/);
});

// --- Segunda ronda ---
// Disposiciones de columnas en las que un número partido cuadra en celdas porque falta otra.
const LAYOUTS = [
  [STANDARD, (n) => `${START},${n}`],
  [SWAPPED, (n) => `${START},${n}`],
  [STANDARD.replace(',referencia', ',observaciones'), (n) => `${START},${n}`],
  [SWAPPED.replace(',referencia', ',observaciones'), (n) => `${START},${n}`],
  ['masa_neta_kg,referencia,importador,fecha_despacho,codigo_nc,pais_origen', (n) => `${n},ESX,2026-03-02,72085120,TR`],
  ['fecha_despacho,codigo_nc,pais_origen,masa_neta_kg,importador', (n) => `2026-03-02,72085120,TR,${n}`],
];
const NUMBERS = ['60,000', '60,000.00', '60,000.5', '60,000 kg', '60,000kg', '60,000.00 KG', '60,000 kg netos', '1,234,567',
  '50000,5', '50000,0005', '50000,5000', '50000,5 kg', '50000,25kgs', '12500,2500 (t)', '1.234,5000', '60.000,50 kg'];

test('N1: ninguna cola numérica tras una coma sin comillas deja una fila aceptada', () => {
  for (const decimal of [',', '.']) {
    for (const [header, row] of LAYOUTS) {
      for (const number of NUMBERS) {
        const file = read(`${header}\n${row(number)}\n`, { decimal });
        assert.deepEqual([file.valid.length, file.rejected.length], [0, 1], `${decimal} | ${header} | ${number}`);
      }
    }
  }
  for (const number of ['60,000.00', '60,000.5', '60,000 kg', '50000,0005']) {
    const file = read(`${STANDARD}\n${START},${number}\n`);
    assert.match(file.rejected[0].reason, SPLIT, number);
    assert.deepEqual(U.review(file).groups, []);
  }
  // Defensa aparte, con cualquier separador: «000.00» no son 0 kg.
  for (const mass of ['000.00', '000', '00', '007', '0005']) {
    assert.match(run([{ masa_neta_kg: mass }], { decimal: '.' }).rejected[0].reason, /empieza por un cero/, mass);
  }
  for (const mass of ['0', '0.5', '0.000']) assert.equal(run([{ masa_neta_kg: mass }], { decimal: '.' }).rows.length, 1, mass);
});

test('N2: la masa entre comillas no se rechaza por sus vecinas, ni reabre los casos de N1', () => {
  const accepted = [
    [STANDARD, `${START},"500",1234`, ',', 500000],
    [STANDARD, `${START},"60,5",000`, ',', 60500],
    [STANDARD, `${START},"60.5",5 kg`, '.', 60500],
    [SWAPPED, `${START},50000,"5000"`, ',', 5000000],
  ];
  for (const [header, row, decimal, grams] of accepted) {
    const file = read(`${header}\n${row}\n`, { decimal });
    assert.deepEqual([file.rejected, file.valid[0]?.grams], [[], grams], row);
  }
  // Sin comillas, cifras que no pueden ser la cola de otra se aceptan.
  for (const [row, decimal] of [['500,DOC-1', ','], ['500,26ES002801000001A1', ','], ['500,2026/17', ','], ['500,12 GALVANIZADO', ','], ['500,', ','], ['60.5,123456', '.']]) {
    assert.deepEqual(read(`${STANDARD}\n${START},${row}\n`, { decimal }).rejected, [], row);
  }
  for (const [header, row] of [['importador,fecha_despacho,pais_origen,masa_neta_kg,codigo_nc', 'ESX,2026-03-02,TR,500,72085120'], [STANDARD.replace('pais_origen,masa_neta_kg', 'masa_neta_kg,pais_origen'), 'ESX,2026-03-02,72085120,500,TR,DOC']]) {
    assert.deepEqual(read(`${header}\n${row}\n`).rejected, [], row);
  }
  // El número completo entre comillas llega entero: o no vale como masa o se lee con sus avisos.
  for (const decimal of [',', '.']) {
    for (const [header, row] of LAYOUTS) {
      for (const number of [...NUMBERS, '000.00', '000', '0005']) {
        const file = read(`${header}\n${row(`"${number}"`)}\n`, { decimal });
        for (const g of U.review(file).groups) {
          // Solo valen «60,000» y «50000,5» con su separador: 60 kg ambiguos o 50 000,5 kg.
          assert.ok((decimal === ',' && ['60,000', '50000,5'].includes(number)), `${decimal} | ${header} | ${number}`);
          assert.notEqual(g.result, NO);
        }
      }
    }
  }
});

test('N3: parecidos por acentos, marcas, ancho completo o caracteres ignorables se avisan sin sumarse', () => {
  const filler = String.fromCodePoint(0x3164);
  const wide = (s) => String.fromCodePoint(...[...s].map((c) => (c === ' ' ? 0x3000 : c.codePointAt(0) + 0xfee0)));
  for (const [a, b] of [['ACME COMPAÑIA', 'ACME COMPANIA'], ['García SL', 'GARCIA SL'], [wide('ACME SL'), 'ACME SL'], [`ACME${filler}SL`, 'ACME SL'], [`ACME SL${filler}`, 'ACME SL'], [`AC${String.fromCodePoint(0x34f)}ME`, 'ACME']]) {
    const result = run([{ importador: a, masa_neta_kg: '30000' }, { importador: b, masa_neta_kg: '30000' }]);
    assert.deepEqual(result.groups.map((g) => [g.safe, g.result, Boolean(g.similar)]), [[30000000, 'INDETERMINADO', true], [30000000, 'INDETERMINADO', true]], `${a} / ${b}`);
  }
  // Homóglifos de otro alfabeto: documentado que no se detectan.
  const cyrillic = run([{ importador: `${String.fromCodePoint(0x410)}CME`, masa_neta_kg: '30000' }, { importador: 'ACME', masa_neta_kg: '30000' }]);
  assert.ok(cyrillic.groups.every((g) => g.result === NO && !g.similar));
});

test('N4: nombres enormes casi iguales no bloquean (menos de 3 s)', () => {
  // Tres nombres de unos 5 MB y 2 000 cortos que quedan iguales a ellos: antes se recortaban en cada grupo.
  const rows = [
    ...[1, 2, 3].map((i) => ({ importador: `A${'.'.repeat(5e6 + i)}`, masa_neta_kg: '20000' })),
    ...Array.from({ length: 2000 }, (_, i) => ({ importador: `A${i.toString(2).replace(/0/g, '-').replace(/1/g, '_')}`, masa_neta_kg: '20' })),
  ];
  const bytes = new TextEncoder().encode(csv(rows));
  assert.ok(bytes.length > 15e6 && bytes.length <= U.MAX_BYTES);
  const start = performance.now();
  const result = U.review(U.readCsv(bytes, { today: TODAY }));
  U.warnings(result);
  const ms = performance.now() - start;
  assert.equal(result.groups.length, 2003);
  assert.match(result.groups[0].similar, /y 1999 más/);
  assert.ok(ms < 3000, `${Math.round(ms)} ms`);
});

test('B1: también sin referencia, si SUPERA solo gracias a filas idénticas', () => {
  const only = (rows) => run(rows).groups[0];
  const twice = only(times(2, { masa_neta_kg: '30000' }));
  assert.deepEqual([twice.result, twice.byRepeats, twice.safe - twice.surplus], ['SUPERA', true, 30000000]);
  for (const other of [{ fecha_despacho: '2026-03-03' }, { codigo_nc: '76011010' }, { pais_origen: 'CN' }, { masa_neta_kg: '29999' }, { referencia: 'D-1' }]) {
    assert.equal(only([{ masa_neta_kg: '30000' }, { masa_neta_kg: '30000', ...other }]).byRepeats, false, JSON.stringify(other));
  }
  assert.equal(only(times(3, { masa_neta_kg: '60000' })).byRepeats, false);
});
