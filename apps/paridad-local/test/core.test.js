'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeBytes, parseNumber, parsePayroll } = require('../src/csv.js');
const { gap, excess, quartiles, thresholdFor, obligations, analyze, addMonths, infoRequest } = require('../src/stats.js');
const { csvCell, registerToCsv } = require('../src/export.js');

const HEADER = 'id;sexo;grupo;horas;salario_base;complemento:Antigüedad;extrasalarial:Dietas';
const payroll = (...rows) => parsePayroll([HEADER, ...rows].join('\n'));
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

// Valores esperados calculados a mano.
const sample = () => payroll(
  'p1;mujer;A;1000;20.000,00;1.000;0',
  'p2;mujer;A;2000;30000;0;500',
  'p3;hombre;A;1000;30000;3000;0',
  'p4;hombre;A;1000;40000;1000;0',
);

test('números en formato español e inglés', () => {
  for (const [input, expected] of [
    ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1.234', 1234], ['1.234.567', 1234567], ['12,5', 12.5],
    ['12.5', 12.5], ['1500.00', 1500], ['0.500', 0.5], ['0,500', 0.5], [' 2 000 € ', 2000], ['1\u00a0234,5', 1234.5], ['1,234,567', 1234567], ['-3', -3], [' -   € ', 0],
  ]) assert.equal(parseNumber(input), expected, input);
  assert.equal(parseNumber(''), null);
  for (const bad of ['abc', '1,2,3', '1.23.4', '12€x', '1e5', '1.2,3.4', '1,760', '30,000', '18000 19000', '18000\n500', '1 2']) assert.ok(Number.isNaN(parseNumber(bad)), bad);
});

test('codificaciones de Excel', () => {
  assert.equal(decodeBytes(new Uint8Array([0xc3, 0xb1])), 'ñ');
  assert.equal(decodeBytes(new Uint8Array([0xf1])), 'ñ'); // Windows-1252
  assert.equal(decodeBytes(new Uint8Array([0xff, 0xfe, 0xf1, 0x00])), 'ñ'); // UTF-16
});

test('delimitadores, comillas, BOM y líneas vacías', () => {
  for (const d of [';', ',', '\t']) {
    const text = '﻿' + ['id', 'Sexo', 'GRUPO', 'Horas', 'Salario base'].join(d) + '\r\n\r\n' +
      ['"a""1"', 'F', '"Ventas, zona 1; norte"', '1700', '"20.000,50"'].join(d) + '\r\n';
    const r = parsePayroll(text);
    assert.deepEqual(r.errors, []);
    assert.equal(r.people[0].id, 'a"1');
    assert.equal(r.people[0].group, 'Ventas, zona 1; norte');
    assert.equal(r.people[0].amounts.salario_base, 20000.5);
  }
  assert.match(payroll('"p1;mujer;A;1;1;0;0').errors[0].message, /comillas/);
});

test('una comilla mal puesta nunca se traga filas', () => {
  const run = (...rows) => parsePayroll(['id;sexo;grupo;horas;salario_base', ...rows].join('\n'));
  const swallowed = run('a;mujer;"Almacen;1760;18000', 'b;hombre;B;1760;19000', 'c;mujer;"B";1760;20000');
  assert.match(swallowed.errors[0].message, /comillas/);
  assert.equal(swallowed.people.length, 0);
  assert.match(run('a;mujer;"Jefe" de turno;1;1').errors[0].message, /comillas/);
  assert.match(run('a;mujer;A;1;"18"000').errors[0].message, /comillas/);
  assert.match(run('a;mujer;"A', 'b";1;1').errors[0].message, /salto de línea/);
  assert.deepEqual(run('a;mujer;Jefe "A";1;1').errors, []); // comillas literales dentro de un campo sin entrecomillar
});

test('límites de tamaño con un mensaje claro', () => {
  const run = (n, group) => parsePayroll(['id;sexo;grupo;horas;salario_base',
    ...Array.from({ length: n }, (_, i) => `p${i};mujer;${group(i)};1;1`)].join('\n')).errors.map((e) => e.message).join();
  assert.match(run(50001, () => 'A'), /50\.000/);
  assert.match(run(501, (i) => `G${i}`), /500 grupos/);
  assert.equal(run(500, (i) => `G${i}`), '');
});

test('ningún dato dudoso pasa en silencio', () => {
  const r = payroll(
    'p1;mujer;A;0;100;0;0', 'p1;x;;10;-1;abc;0', ';hombre;A;10;;0;0', 'p4;hombre;A;10;100;0', 'p5;hombre;A;10;100;0;0;99',
  );
  assert.equal(r.people.length, 0);
  const seen = r.errors.map((e) => `${e.line}:${e.column}`.toLowerCase());
  for (const k of ['2:horas', '3:id', '3:sexo', '3:grupo', '3:salario_base', '3:antigüedad', '4:id', '4:salario_base', '5:', '6:']) {
    assert.ok(seen.includes(k), `falta ${k} en ${seen}`);
  }
});

test('columnas desconocidas, identificativas, repetidas o ausentes bloquean', () => {
  const run = (header) => parsePayroll(`${header}\na;mujer;A;1;1;1`).errors.map((e) => e.message).join(' ');
  assert.match(run('id;sexo;grupo;horas;salario_base;bonus'), /no reconocida/);
  assert.match(run('id;sexo;grupo;horas;salario_base;Nombre'), /identificativos/);
  assert.match(run('id;sexo;grupo;horas;salario_base;id'), /repetida/);
  assert.match(run('id;sexo;grupo;horas;complemento:x;complemento:y'), /obligatoria/);
  assert.match(run('id;sexo;grupo;horas;salario_base;constructor'), /no reconocida/);
});

test('«M» solo se acepta cuando es inequívoco', () => {
  const sexes = (...values) => {
    const r = payroll(...values.map((v, i) => `p${i};${v};A;1;1;0;0`));
    return r.errors.length ? 'error' : r.people.map((p) => p.sex[0]).join('');
  };
  assert.equal(sexes('M', 'H'), 'mh');
  assert.equal(sexes('M', 'V'), 'mh');
  assert.equal(sexes('F', 'M'), 'mh');
  assert.equal(sexes('M', 'M'), 'error');
  assert.equal(sexes('M', 'hombre'), 'error');
  assert.equal(sexes('F', 'H', 'M'), 'error');
  assert.equal(sexes('Mujer', 'Varón'), 'mh');
});

test('registro: media, mediana, anual, por hora y perceptores', () => {
  const a = analyze(sample());
  const [total] = a.company.rows;
  assert.equal(total.annual.mujer.mean, 25750); // (21000 + 30500) / 2
  assert.equal(total.annual.hombre.mean, 37000);
  close(total.annual.gapMean, ((37000 - 25750) / 37000) * 100);
  assert.equal(total.hourly.mujer.mean, 18.125); // (21 + 15,25) / 2
  assert.equal(total.hourly.hombre.median, 37);
  const row = (k) => a.company.rows.find((r) => r.key === k);
  assert.equal(row('complementos').annual.mujer.n, 1);
  assert.equal(row('complementos').annual.mujer.mean, 1000);
  assert.equal(row('complementos').annual.hombre.mean, 2000);
  assert.equal(row('complemento:antiguedad').label, 'Antigüedad');
  assert.equal(row('extrasalariales').annual.hombre.n, 0);
  assert.equal(row('extrasalariales').annual.gapMean, null);
});

test('siete indicadores', () => {
  const { indicators: i } = analyze(sample());
  close(i.gapMean.annual, ((37000 - 25750) / 37000) * 100);
  assert.equal(i.complementGapMean.annual, 50);
  assert.equal(i.complementGapMedian.annual, 50);
  close(i.gapMedian.annual, ((37000 - 25750) / 37000) * 100);
  assert.deepEqual(i.receivingComplements, { mujer: 50, hombre: 100 });
  assert.deepEqual(i.quartiles.map((q) => q.pctMujer), [100, 100, 0, 0]);
  assert.equal(i.categories[0].group, 'A');
});

test('sin complementos, esos indicadores no son calculables', () => {
  const a = analyze(parsePayroll('id;sexo;grupo;horas;salario_base\na;mujer;A;1;10\nb;hombre;A;1;20'));
  assert.equal(a.indicators.complementGapMean.annual, null);
  assert.deepEqual(a.indicators.receivingComplements, { mujer: 0, hombre: 0 });
});

test('cuartiles: los empates no dependen del orden del fichero', () => {
  const person = (sex, pay) => ({ sex, hours: 1, amounts: { s: pay } });
  const tied = [person('mujer', 10), person('mujer', 10), person('hombre', 10), person('hombre', 10)];
  for (const people of [tied, [...tied].reverse()]) {
    assert.deepEqual(quartiles(people).map((q) => q.pctMujer), [50, 50, 50, 50]);
  }
  const q = quartiles([1, 2, 3, 4, 5].map((n) => person(n < 3 ? 'mujer' : 'hombre', n)));
  q.forEach((x) => close(x.n, 1.25));
  assert.equal(q[0].pctMujer, 100);
  close(q[1].pctMujer, 60); // 0,75 de la 2.ª (mujer) + 0,5 de la 3.ª (hombre)
});

test('brecha y umbral', () => {
  assert.equal(gap(90, 100), 10);
  close(gap(110, 100), -10);
  assert.equal(gap(1, 0), null);
  assert.equal(excess(0, 5).pct, Infinity);
  assert.equal(excess(5, 5).higher, null);
  assert.equal(excess(110, 100).higher, 'mujer');
  assert.deepEqual([49, 50, 99, 100].map(thresholdFor), [null, 25, 25, 5]);
});

test('avisos: exactamente 5 % cuenta, 4,99 % no, y vale para ambos sentidos', () => {
  const run = (w, m, headcount = 100) => analyze(payroll(`a;mujer;A;1;${w};0;0`, `b;hombre;A;1;${m};0;0`), { headcount }).flags;
  const [legal, ...rest] = run('100', '105');
  assert.equal(legal.legal, true);
  assert.equal(legal.items.length, 4); // media y mediana, anual y por hora
  assert.equal(rest.length, 1); // revisión del grupo
  assert.equal(run('105', '100')[0].items[0].higher, 'mujer');
  assert.equal(run('100', '104,99').length, 0);
  assert.equal(run('100', '124,99', 50).length, 0);
  assert.equal(run('100', '125', 50).length, 2);
  assert.equal(run('100', '500', 49).length, 0);
});

test('avisos: basta con que supere el umbral la mediana', () => {
  const rows = [100, 100, 100].map((v, i) => `m${i};mujer;A;1;${v};0;0`)
    .concat([100, 106, 106].map((v, i) => `h${i};hombre;A;1;${v};0;0`));
  const [flag] = analyze(payroll(...rows), { headcount: 100 }).flags;
  assert.deepEqual(flag.items.map((d) => d.metric), ['median', 'median']); // la media solo difiere un 4 %
});

test('obligaciones por tamaño', () => {
  assert.equal(obligations(49).report.required, false);
  assert.deepEqual(obligations(149).report,
    { required: true, every: 'cada tres años', covers: 'de los tres años anteriores', first: '2031-06-08' });
  assert.equal(obligations(150).report.first, '2027-06-08');
  assert.equal(obligations(250).report.every, 'cada año');
});

test('CA24: periodo que cubre el informe según plantilla', () => {
  assert.deepEqual([49, 50, 249, 250].map((n) => obligations(n).report.covers),
    [null, 'de los tres años anteriores', 'de los tres años anteriores', 'del año natural anterior']);
});

test('la plantilla declarada manda sobre el número de filas', () => {
  assert.equal(analyze(sample()).threshold, null);
  assert.equal(analyze(sample(), { headcount: 120 }).threshold, 5);
});

test('solicitud de información', () => {
  assert.equal(addMonths('2026-12-31', 2), '2027-02-28');
  assert.equal(addMonths('2027-12-31', 2), '2028-02-29');
  assert.equal(addMonths('2026-11-28', 2), '2027-01-28');
  const r = infoRequest(sample(), 'p1', '2026-11-28');
  assert.equal(r.deadline, '2027-01-28');
  assert.equal(r.own[0].annual, 21000);
  assert.equal(r.own[0].hourly, 21);
  assert.equal(r.averages[0].annual.hombre.mean, 37000);
  assert.equal(infoRequest(sample(), 'nadie'), null);
});

// A: tres mujeres y tres hombres. B queda fuera de la comparación.
const concepts = () => parsePayroll([
  'id;sexo;grupo;horas;salario_base;pagas_extra;complemento:Noche;complemento:Idiomas;extrasalarial:Dietas',
  'm1;mujer;A;1000;10000;1000;300;0;0',
  'm2;mujer;A;2000;20000;1000;500;0;0',
  'm3;mujer;A;1000;30000;1000;0;0;0',
  'h1;hombre;A;1000;40000;0;100;200;50',
  'h2;hombre;A;1000;40000;0;100;400;50',
  'h3;hombre;A;1000;40000;0;100;0;50',
  'x;mujer;B;1;999999;9;9;9;9',
].join('\n'));

test('CA22: medias anual y por hora de cada concepto, entre quienes lo perciben', () => {
  const { averages } = infoRequest(concepts(), 'm1');
  assert.deepEqual(averages.map((c) => c.key), ['total', 'salario_base', 'pagas_extra', 'complementos',
    'complemento:noche', 'complemento:idiomas', 'extrasalariales', 'extrasalarial:dietas']);
  const row = (key) => averages.find((c) => c.key === key);
  const of = (key, basis, sex) => [row(key)[basis][sex].n, row(key)[basis][sex].mean];
  assert.deepEqual(of('salario_base', 'annual', 'mujer'), [3, 20000]);
  assert.deepEqual(of('salario_base', 'hourly', 'mujer'), [3, (10 + 10 + 30) / 3]);
  assert.deepEqual(of('complemento:noche', 'annual', 'mujer'), [2, 400]); // m3 no lo percibe
  assert.deepEqual(of('complemento:noche', 'hourly', 'mujer'), [2, (0.3 + 0.25) / 2]);
  assert.deepEqual(of('complemento:idiomas', 'annual', 'hombre'), [2, 300]);
  // Sin perceptoras: null (se muestra «—»), nunca 0.
  assert.deepEqual(of('complemento:idiomas', 'annual', 'mujer'), [0, null]);
  assert.deepEqual(of('extrasalarial:dietas', 'hourly', 'mujer'), [0, null]);
  assert.deepEqual(of('pagas_extra', 'annual', 'hombre'), [0, null]);
});

const seen = (data, id) => infoRequest(data, id).small.map((s) => `${s.key}:${s.sex}:${s.n}:${s.others}`);

test('CA23: nombra cada concepto y sexo con una o dos personas perceptoras', () => {
  // Los tres hombres no se avisan (quien solicita es mujer), ni un concepto sin perceptoras.
  assert.deepEqual(seen(concepts(), 'm1'), ['total:mujer:3:2', 'salario_base:mujer:3:2', 'pagas_extra:mujer:3:2',
    'complementos:mujer:2:1', 'complemento:noche:mujer:2:1', 'complemento:idiomas:hombre:2:2']);
  // Comparación total pequeña.
  assert.deepEqual(seen(sample(), 'p1').filter((s) => s.startsWith('total')), ['total:mujer:2:1', 'total:hombre:2:2']);
  const one = parsePayroll('id;sexo;grupo;horas;salario_base\na;mujer;A;1;10');
  assert.deepEqual(seen(one, 'a'), ['total:mujer:1:0', 'salario_base:mujer:1:0']);
});

test('CA23: avisa si al quitar a quien solicita quedan una o dos personas', () => {
  const data = (...rows) => parsePayroll(['id;sexo;grupo;horas;salario_base;complemento:Noche', ...rows,
    ...[1, 2, 3, 4].map((n) => `h${n};hombre;A;1;25000;0`)].join('\n'));
  // Con la media de las tres y su sueldo, quien cobra 20000 obtiene la media de las otras dos.
  const three = data('a;mujer;A;1;20000;0', 'b;mujer;A;1;30000;0', 'c;mujer;A;1;31000;0');
  assert.deepEqual(seen(three, 'a'), ['total:mujer:3:2', 'salario_base:mujer:3:2']);
  assert.deepEqual(seen(three, 'h1'), []); // de otro sexo: no se descuenta de las mujeres; entre los hombres quedan tres
  // Noche: tres perceptoras. Solo se descuenta a quien solicita si lo percibe.
  const four = data('a;mujer;A;1;20000;0', 'b;mujer;A;1;30000;5', 'c;mujer;A;1;31000;5', 'd;mujer;A;1;32000;5');
  assert.deepEqual(seen(four, 'a'), []);
  assert.deepEqual(seen(four, 'b'), ['complementos:mujer:3:2', 'complemento:noche:mujer:3:2']);
});

test('agrupación de igual valor', () => {
  const data = parsePayroll('id;sexo;grupo;valor;horas;salario_base\na;mujer;Admin;N1;1;10\nb;hombre;Almacén;N1;1;20');
  const a = analyze(data);
  assert.equal(a.values[0].rows[0].annual.gapMean, 50);
  assert.equal(a.indicators.categories, a.values);
  assert.equal(infoRequest(data, 'a').dimension, 'valor');
});

test('CSV exportado: sin fórmulas inyectables y con coma decimal', () => {
  for (const bad of ['=1+1', '+SUM(A1)', '-2', '@x', '\tx']) assert.ok(csvCell(bad).replace(/^"/, '').startsWith("'"), bad);
  assert.equal(csvCell(-12.346), '-12,35'); // un número negativo no es una fórmula
  assert.equal(csvCell('a;"b"'), '"a;""b"""');
  assert.equal(csvCell(null), '');
  // Abierto con otro separador tampoco puede aparecer una celda fórmula.
  assert.equal(csvCell('x,=1+1,z'), `"x,'=1+1,z"`);
  assert.equal(csvCell('x; "=1'), `"x; ""'=1"`);
  assert.equal(csvCell('x\t@a'), `"x\t'@a"`);
  assert.equal(csvCell('Zona norte, 2'), '"Zona norte, 2"');
  assert.equal(csvCell('a\tb'), '"a\tb"');
  const csv = registerToCsv(analyze(payroll('a;mujer;=HYPERLINK("x");1;10;0;0')));
  assert.ok(csv.startsWith('﻿Agrupación;'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
});

test('10 000 filas en menos de 2 s', () => {
  const rows = Array.from({ length: 10000 }, (_, i) =>
    `p${i};${i % 2 ? 'mujer' : 'hombre'};G${i % 30};${1000 + (i % 700)};${20000 + (i % 5000)};${i % 3 ? 100 : 0};0`);
  const t = performance.now();
  const a = analyze(payroll(...rows));
  assert.equal(a.rowCount, 10000);
  assert.ok(performance.now() - t < 2000);
});

test('csvCell: millones de espacios no desbordan la pila y la fórmula se sigue neutralizando', () => {
  const gap = ' '.repeat(10000000);
  assert.ok(csvCell(`x,${gap}=1`).includes(`${gap}'=1`));
  for (const space of ['\u00a0', '\v', '\u3000', '\ufeff', '" "']) assert.ok(csvCell(`a;${space}=1`).includes("'=1"), space);
});
