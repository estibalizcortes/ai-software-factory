// Pruebas de los criterios de docs/SPEC.md (CA1 a CA19, CA20 en rendimiento y límites, CA22).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/read.js');
Object.assign(P, require('../src/review.js'), require('../src/export.js'), require('../src/sample.js'));
const { BASE, stamp, csv, calls, times, cases } = require('./fixtures.js');

const bytes = (text) => new TextEncoder().encode(text);
const read = (text) => P.readCsv(bytes(text));
const OPTIONS = { sector: 'basico', cutoff: '2027-12-31', holidays: '', excludeAbandons: false, businessFive: false };
function run({ llamadas, casos }, options = {}) {
  return P.analyze({ calls: llamadas && read(llamadas), cases: casos && read(casos) }, { ...OPTIONS, ...options });
}
const indicator = (result, key) => result.indicators.find((i) => i.key === key);
const total = (result, key) => indicator(result, key).periods.find((p) => p.type === 'total');
const oks = (p) => [p.L1.ok, p.L2.ok, p.L3.ok];
const caseFindings = (result, article) => result.findings.filter((f) => f.article === article);
const i1 = (list, options) => total(run({ llamadas: calls(list) }, options), 'I1');

test('CA1: separadores, codificaciones, comillas y cabeceras sin mayúsculas ni acentos', () => {
  const text = 'ID;Inicio;Atención_Efectiva;extra\n"A;1";2027-01-04 10:00:00;2027-01-04 10:00:05;"x ""y"""\n';
  const latin = Uint8Array.from(Buffer.from(text, 'latin1'));
  const utf16 = (swap) => {
    const b = Buffer.from(`\ufeff${text}`, 'utf16le');
    return Uint8Array.from(swap ? b.swap16() : b);
  };
  for (const input of [bytes(text), bytes(`\ufeff${text}`), latin, utf16(false), utf16(true),
    bytes(text.replace(/;/g, ',').replace('"A,1"', '"A;1"')), bytes(text.replace(/;/g, '\t').replace('"A\t1"', '"A;1"'))]) {
    const file = P.readCsv(input);
    assert.equal(file.kind, 'calls');
    assert.equal(file.valid.length, 1);
    assert.equal(file.valid[0].id, 'A;1');
    assert.equal(file.valid[0].att - file.valid[0].start, 5);
    assert.match(file.notes.join(' '), /Columnas desconocidas.*extra/);
  }
  assert.match(P.readCsv(latin).notes.join(' '), /Windows-1252/);
});

test('CA1: tipo por la cabecera; repetidas, sin obligatorias o ilegibles se rechazan con motivo', () => {
  assert.equal(read(cases([['K', '2027-01-04 10:00', 'general', '', '']])).kind, 'cases');
  assert.equal(read('Clave;PRESENTADO;Tipo\n').kind, 'cases');
  const rejected = [
    ['id;inicio;Inicio\n', /repetida.*inicio/i],
    ['id;inicio;x;X\n', /repetida/i],
    ['id;fin\n1;2\n', /falta.*inicio/i],
    ['clave;presentado\n', /falta.*tipo/i],
    ['nombre;telefono\n', /falta/i],
    ['id;inicio;clave;presentado;tipo\n', /dos tipos/i],
    ['', /vacío/i],
    ['id;inicio\n"1;2\n', /comillas/i],
    ['PK\u0003\u0004\0\0', /binario/i],
  ];
  for (const [text, reason] of rejected) assert.throws(() => read(text), (e) => e instanceof P.Rejected && reason.test(e.message), JSON.stringify(text));
});

test('CA2: formatos de fecha, segundos obligatorios en llamadas y opcionales en casos, imposibles fuera', () => {
  const t = Date.UTC(2027, 0, 4, 10, 5, 7) / 1000;
  for (const ok of ['2027-01-04 10:05:07', '2027-01-04T10:05:07', '04/01/2027 10:05:07']) assert.deepEqual(P.parseDate(ok), { t, fuzz: 0 }, ok);
  assert.equal(P.parseDate('2027-01-04 10:05'), null);
  assert.deepEqual(P.parseDate('04/01/2027 10:05', true), { t: t - 7, fuzz: 59 });
  for (const bad of ['31/02/2027 10:00:00', '2027-02-29 10:00:00', '2027-01-04 24:00:00', '2027-01-04 10:60:00', '2027-01-04 10:00:60',
    '2027-13-01 10:00:00', '4/1/2027 10:00:00', '2027-01-04', '2027-01-04 10:00:00Z', '0027-01-04 10:00:00', '2027/01/04 10:00:00']) {
    assert.equal(P.parseDate(bad, true), null, bad);
  }
  assert.ok(P.parseDate('29/02/2028 23:59:59'));
});

test('CA3: filas de llamadas rechazadas con línea y motivo; válidas + rechazadas = filas', () => {
  const ok = '2027-01-04 10:00:00';
  const early = '2027-01-04 09:59:59';
  const rows = [
    ['A', ok, '', '', '', '', ''], // 2 válida
    ['B', '31/02/2027 10:00:00', '', '', '', '', ''],
    ['C', '', '', '', '', '', ''],
    ['', ok, '', '', '', '', ''],
    ['A', ok, '', '', '', '', ''],
    ['D', ok, early, '', '', '', ''],
    ['E', ok, '', '', '', early, ''],
    ['F', ok, '', early, '', '', ''],
    ['G', ok, '', ok, early, '', ''],
    ['H', ok, '', '', ok, '', ''],
    ['I', ok, '', '', '', '', 'nadie'],
    ['J', ok, '', '', '', ''],
    ['K', ok, '', '', '', '', 'Cliente', 'de más'],
    ['L', ok, 'ayer', '', '', '', ''],
    ['M', ok, ok, ok, ok, ok, 'EMPRESA'], // válida
  ];
  const file = read(csv(['id', 'inicio', 'atencion_efectiva', 'solicitud_agente', 'agente_conectado', 'fin', 'cortada_por'], rows));
  assert.equal(file.rows, 15);
  assert.equal(file.valid.length + file.rejected.length, file.rows);
  assert.deepEqual(file.valid.map((v) => v.id), ['A', 'M']);
  const reasons = [/inicio.*fecha/i, /inicio.*vacío/i, /id.*vacío/i, /repetido.*línea 2/i, /atencion_efectiva.*anterior/i, /fin.*anterior/i,
    /solicitud_agente.*anterior/i, /agente_conectado.*anterior/i, /sin solicitud/i, /cortada_por/i, /celdas/i, /celdas/i, /atencion_efectiva.*fecha/i];
  assert.deepEqual(file.rejected.map((r) => r.line), reasons.map((_, i) => i + 3));
  file.rejected.forEach((r, i) => assert.match(r.reason, reasons[i]));
});

test('CA3: filas de casos rechazadas; sin la columna solicitud_agente una conexión no invalida la fila', () => {
  const ok = '2027-01-04 10:00:00';
  const file = read(cases([
    ['A', ok, 'Facturación', '', ''],
    ['B', '', 'general', '', ''],
    ['C', ok, 'otro', '', ''],
    ['D', ok, '', '', ''],
    ['E', ok, 'general', '2027-01-04 09:59:59', ''],
    ['F', ok, 'general', '', '03/01/2027 10:00'],
    ['G', 'x', 'general', '', ''],
    ['H', '2027-01-04 10:00:30', 'general', '2027-01-04 10:00', ''], // mismo minuto, sin segundos
  ]));
  assert.deepEqual(file.valid.map((v) => [v.key, v.type]), [['A', 'facturacion'], ['H', 'general']]);
  assert.deepEqual(file.rejected.map((r) => r.line), [3, 4, 5, 6, 7, 8]);
  assert.equal(file.valid.length + file.rejected.length, file.rows);
  const noRequest = read(calls([{ att: 1, con: 5 }], ['id', 'inicio', 'atencion_efectiva', 'agente_conectado']));
  assert.equal(noRequest.rejected.length, 0);
});

test('CA4: 95 a 179 s y 5 a 600 s: L1 y L2 cumplen, L3 no (200,05 s)', () => {
  const p = i1([...times(95, { att: 179 }), ...times(5, { att: 600 })]);
  assert.deepEqual([p.n, p.attended, p.excluded], [100, 100, 0]);
  assert.deepEqual(oks(p), [true, true, false]);
  assert.match(p.L3.text, /200,05 s/);
  assert.equal(p.verdict, 'depende de la interpretación');
});

test('CA5: 94 a 10 s y 6 a 200 s: L1 no; L2 (12 s) y L3 (21,4 s) sí', () => {
  const p = i1([...times(94, { att: 10 }), ...times(6, { att: 200 })]);
  assert.deepEqual(oks(p), [false, true, true]);
  assert.match(p.L1.text, /94,00 %/);
  assert.match(p.L2.text, /12,00 s/);
  assert.match(p.L3.text, /21,40 s/);
  assert.equal(p.verdict, 'depende de la interpretación');
});

test('CA6: 180 s exactos no es inferior a tres minutos; las cifras se truncan y no contradicen', () => {
  assert.deepEqual(oks(i1([{ att: 180 }])), [false, false, false]);
  assert.equal(i1([{ att: 180 }]).verdict, 'no cumple en ninguna');
  assert.deepEqual(oks(i1([{ att: 179 }])), [true, true, true]);
  assert.equal(i1([{ att: 179 }]).verdict, 'cumple en las tres');
  // 999 a 180 s y 1 a 179: media 179,999 s; se muestra 179,99 y no 180,00.
  const under = i1([...times(999, { att: 180 }), { att: 179 }]);
  assert.equal(under.L3.ok, true);
  assert.match(under.L3.text, /179,99 s/);
  // 18 999 de 20 000 en plazo = 94,995 %: no cumple y no se muestra 95,00 %.
  const r = P.readings(Float64Array.from({ length: 20000 }, (_, i) => (i < 18999 ? 1 : 999)), 20000);
  assert.equal(r.L1.ok, false);
  assert.match(r.L1.text, /94,99 %/);
});

test('CA7: L2 usa 19 con N=20, 20 con N=21 y 95 con N=100; sin tantas atendidas no cumple', () => {
  for (const [n, need] of [[20, 19], [21, 20], [100, 95]]) {
    // Las «need» más cortas valen 100 s; el resto, enormes: solo cumple si se usan exactamente «need».
    const p = i1([...times(need, { att: 100 }), ...times(n - need, { att: 100000 })]);
    assert.equal(p.L2.ok, true, `N=${n}`);
    assert.match(p.L2.text, new RegExp(`100,00 s \\(${need} más cortas\\)`));
    const short = i1([...times(need - 1, { att: 1 }), ...times(n - need + 1, {})]);
    assert.equal(short.L2.ok, false);
    assert.match(short.L2.text, new RegExp(`${need - 1} atendidas de ${need}`));
  }
});

test('CA8: las no atendidas cuentan en N; la exclusión de abandonos cambia N y se informa', () => {
  const list = [...times(19, { att: 10, end: 60 }),
    { end: 179, cut: 'cliente' }, // abandono excluible
    { end: 180, cut: 'cliente' },
    { end: 10, cut: 'empresa' },
    { cut: 'cliente' }, // sin fin
    { att: 400, end: 500, cut: 'cliente' }];
  assert.deepEqual([i1(list).n, i1(list).excluded], [24, 0]);
  const p = i1(list, { excludeAbandons: true });
  assert.deepEqual([p.n, p.attended, p.excluded], [23, 20, 1]);
  // En I2 la espera del abandono se mide desde la solicitud.
  const r = run({ llamadas: calls([{ req: 100, end: 279, cut: 'cliente' }, { req: 100, end: 280, cut: 'cliente' }]) }, { excludeAbandons: true });
  assert.deepEqual([total(r, 'I2').n, total(r, 'I2').excluded], [1, 1]);
  assert.deepEqual([total(r, 'I1').n, total(r, 'I1').excluded], [2, 0]);
  assert.equal(i1([{ end: 5, cut: 'cliente' }], { excludeAbandons: true }).verdict, 'no evaluable');
});

test('CA9: atención efectiva a los 5 s y agente a los 300 s: I1 cumple e I2 no', () => {
  const r = run({ llamadas: calls([{ att: 5, req: 10, con: 310 }]) });
  assert.equal(total(r, 'I1').verdict, 'cumple en las tres');
  assert.equal(total(r, 'I2').verdict, 'no cumple en ninguna');
});

test('CA10: sin columnas o con N=0, «no evaluable»; solicitud sin conexión cuenta como no atendida', () => {
  const noI1 = run({ llamadas: calls([{ req: 1, con: 2 }], ['id', 'inicio', 'solicitud_agente', 'agente_conectado']) });
  assert.equal(total(noI1, 'I1').verdict, 'no evaluable');
  assert.match(indicator(noI1, 'I1').reason, /atencion_efectiva/);
  assert.equal(total(noI1, 'I2').verdict, 'cumple en las tres');
  for (const columns of [['id', 'inicio', 'solicitud_agente'], ['id', 'inicio', 'agente_conectado']]) {
    assert.equal(total(run({ llamadas: calls([{ req: 1 }], columns) }), 'I2').verdict, 'no evaluable');
  }
  assert.equal(total(run({ llamadas: calls([{ att: 1 }]) }), 'I2').verdict, 'no evaluable'); // N=0
  assert.equal(total(run({ llamadas: calls([]) }), 'I1').verdict, 'no evaluable');
  assert.equal(total(run({ casos: cases([]) }), 'I1').verdict, 'no evaluable');
  const pending = total(run({ llamadas: calls([{ req: 1 }]) }), 'I2');
  assert.deepEqual([pending.n, pending.attended, pending.verdict], [1, 0, 'no cumple en ninguna']);
});

test('CA10/17: una atención posterior a la fecha de corte o al fin de la llamada no cuenta', () => {
  const start = Date.UTC(2027, 0, 4, 23, 59, 0) / 1000;
  const r = run({ llamadas: calls([{ start, att: 59 }, { start, att: 60 }, { start: start + 60, att: 1 }]) }, { cutoff: '2027-01-04' });
  assert.deepEqual([total(r, 'I1').n, total(r, 'I1').attended, r.afterCut.calls], [2, 1, 1]);
  const after = run({ llamadas: calls([{ att: 20, req: 1, con: 30, end: 10 }]) });
  assert.equal(total(after, 'I1').attended, 0);
  assert.equal(total(after, 'I2').attended, 0);
  assert.equal(after.incoherent, 1);
});

test('CA3/8: una llamada con marcas incoherentes se señala por su línea y no se excluye como abandono', () => {
  const r = run({ llamadas: calls([{ att: 20, end: 10, cut: 'cliente' }]) }, { excludeAbandons: true });
  assert.deepEqual([total(r, 'I1').n, total(r, 'I1').excluded, total(r, 'I1').attended], [1, 0, 0]);
  assert.deepEqual(r.findings.map((f) => [f.line, f.article, f.status]), [[2, '10.3 y 8.2', 'revisar']]);
});

test('CA11: los plazos de casos anteriores al 28/12/2026 también se rotulan', () => {
  const label = (...dates) => run({ casos: cases(dates.map((d) => ['K', d, 'general', '', ''])) }).cases.previous;
  assert.equal(label('2026-12-27 23:59'), 'diagnóstico previo');
  assert.equal(label('2026-12-27 23:59', '2026-12-28 00:00'), 'incluye diagnóstico previo');
  assert.equal(label('2026-12-28 00:00'), '');
});

test('CA21: la lista de festivos del informe se recorta diciendo cuántos faltan', () => {
  const holidays = Array.from({ length: 28 }, (_, i) => `2027-02-${String(i + 1).padStart(2, '0')}`).join(' ');
  const r = run({ casos: cases([]) }, { holidays: `${holidays} a b c` });
  const shown = Object.fromEntries(P.describeOptions(r, 2));
  assert.equal(shown['Festivos aplicados'], '01/02/2027, 02/02/2027 y 26 más');
  assert.equal(shown['Festivos no reconocidos (no aplicados)'], 'a, b y 1 más');
  assert.match(Object.fromEntries(P.describeOptions(r))['Festivos aplicados'], /28\/02\/2027$/);
});

test('CA11: por mes, año y total, con el rótulo de diagnóstico previo', () => {
  const at = (text, att) => ({ start: P.parseDate(text).t, att });
  const r = run({ llamadas: calls([at('2026-11-10 10:00:00', 1), at('2026-12-27 23:59:59', 1), at('2026-12-28 00:00:00', 500), at('2027-01-05 10:00:00', 1)]) });
  const periods = indicator(r, 'I1').periods;
  assert.deepEqual(periods.map((p) => [p.type, p.label, p.n, p.previous]), [
    ['mes', 'noviembre 2026', 1, 'diagnóstico previo'],
    ['mes', 'diciembre 2026', 2, 'incluye diagnóstico previo'],
    ['mes', 'enero 2027', 1, ''],
    ['año', '2026', 3, 'incluye diagnóstico previo'],
    ['año', '2027', 1, ''],
    ['total', 'Total', 4, 'incluye diagnóstico previo'],
  ]);
  assert.equal(periods[1].verdict, 'no cumple en ninguna');
  assert.equal(periods[2].verdict, 'cumple en las tres');
});

test('CA12: art. 8.4 solo si corta la empresa, sin agente, con fin y 180 s o más', () => {
  const r = run({ llamadas: calls([
    { id: 'si', end: 180, cut: 'empresa' },
    { id: 'si-desde-solicitud', req: 100, end: 280, cut: 'empresa' },
    { id: 'no-179', end: 179, cut: 'empresa' },
    { id: 'no-desde-solicitud', req: 100, end: 279, cut: 'empresa' },
    { id: 'cliente', end: 900, cut: 'cliente' },
    { id: 'con-agente', req: 1, con: 2, end: 900, cut: 'empresa' },
    { id: 'sin-fin', cut: 'empresa' },
  ]) });
  assert.deepEqual(caseFindings(r, '8.4').map((f) => [f.id, f.status]), [['si', 'revisar'], ['si-desde-solicitud', 'revisar']]);
  assert.doesNotMatch(JSON.stringify(caseFindings(r, '8.4')), /incumpl/i);
  assert.match(run({ llamadas: calls([{ att: 1 }], ['id', 'inicio', 'atencion_efectiva']) }).cut.reason, /fin.*cortada_por/);
});

test('CA13: clave vacía o repetida es hallazgo y el caso se sigue evaluando', () => {
  const at = '2027-01-04 10:00';
  const r = run({ casos: cases([['', at, 'general', '', ''], ['K1', at, 'general', '', ''], ['K1', at, 'general', '', ''], ['K2', at, 'general', '', '']]) });
  assert.deepEqual(r.findings.filter((f) => ['11.1', 'comprobación propia'].includes(f.article)).map((f) => f.line), [2, 3, 4]);
  assert.equal(r.cases.rules.find((x) => x.article === '17.1').total, 4);
});

const resolved = (presented, done, options) => run({ casos: cases([['K', presented, 'general', '', done]]) }, options);
const rule = (r, article) => r.cases.rules.find((x) => x.article === article);

test('CA14: quince días hábiles con festivos; festivo mal escrito señalado', () => {
  const holidays = '08/12/2026\n2026-12-25';
  const onTime = resolved('2026-12-04 10:00', '2026-12-29 23:59:59', { holidays });
  assert.equal(rule(onTime, '17.1').counts['en plazo'], 1);
  assert.equal(caseFindings(onTime, '17.1').length, 0);
  const late = resolved('2026-12-04 10:00', '2026-12-30 00:00:00', { holidays });
  assert.deepEqual(caseFindings(late, '17.1').map((f) => f.status), ['fuera de plazo']);
  assert.match(caseFindings(late, '17.1')[0].detail, /29\/12\/2026/);
  for (const type of ['facturacion', 'continuidad']) {
    const r = run({ casos: cases([['K', '2026-12-04 10:00', type, '', '2026-12-30 10:00']]) }, { holidays });
    assert.equal(rule(r, '17.1').counts['fuera de plazo'], 1, type);
  }
  const bad = P.parseHolidays('08/12/2026, 25-12-2026; 31/02/2027 navidad');
  assert.deepEqual(bad.list, ['08/12/2026']);
  assert.deepEqual(bad.invalid, ['25-12-2026', '31/02/2027', 'navidad']);
  assert.deepEqual(resolved('2026-12-04 10:00', '', { holidays: 'navidad' }).holidays.invalid, ['navidad']);
});

test('CA15: continuidad en dos horas; no en otra empresa obligada', () => {
  const one = (responded, options) => run({ casos: cases([['K', '2027-01-04 10:00:00', 'continuidad', responded, '']]) }, options);
  assert.equal(rule(one('2027-01-04 12:00:00'), '17.2').counts['en plazo'], 1);
  assert.equal(rule(one('2027-01-04 12:00:01'), '17.2').counts['fuera de plazo'], 1);
  const other = one('2027-01-04 15:00:00', { sector: 'otro' });
  assert.match(rule(other, '17.2').reason, /no se evalúa/i);
  assert.equal(caseFindings(other, '17.2').length, 0);
  // Sin segundos, si el resultado depende de ellos no se da por «en plazo».
  const doubt = run({ casos: cases([['K', '2027-01-04 10:00', 'continuidad', '2027-01-04 12:00', '']]) });
  assert.equal(rule(doubt, '17.2').counts.revisar, 1);
  const sure = run({ casos: cases([['K', '2027-01-04 10:00', 'continuidad', '2027-01-04 11:58', '']]) });
  assert.equal(rule(sure, '17.2').counts['en plazo'], 1);
});

test('CA16: cinco días naturales por defecto o hábiles con el calendario', () => {
  const one = (responded, options) => rule(run({ casos: cases([['K', '2026-12-01 10:00', 'facturacion', responded, '']]) }, options), '17.3').counts;
  assert.equal(one('2026-12-06 23:59:59')['en plazo'], 1);
  assert.equal(one('2026-12-07 00:00:00')['fuera de plazo'], 1);
  // Hábiles: 2, 3, 4, 7 y (con el 8 festivo) 9 de diciembre.
  const business = { businessFive: true, holidays: '08/12/2026' };
  assert.equal(one('2026-12-09 23:59:59', business)['en plazo'], 1);
  assert.equal(one('2026-12-10 00:00:00', business)['fuera de plazo'], 1);
});

test('CA17: vencido solo si el final de la fecha de corte es posterior al plazo; hechos posteriores no ocurren', () => {
  const holidays = '08/12/2026 25/12/2026';
  assert.equal(rule(resolved('2026-12-04 10:00', '', { holidays, cutoff: '2026-12-29' }), '17.1').counts.pendiente, 1);
  assert.equal(rule(resolved('2026-12-04 10:00', '', { holidays, cutoff: '2026-12-30' }), '17.1').counts.vencido, 1);
  assert.equal(rule(resolved('2026-12-04 10:00', '2026-12-30 10:00', { holidays, cutoff: '2026-12-29' }), '17.1').counts.pendiente, 1);
  const r = resolved('2027-01-02 00:00', '', { cutoff: '2027-01-01' });
  assert.deepEqual([r.afterCut.cases, rule(r, '17.1').total, caseFindings(r, '11.1').length], [1, 0, 0]);
  const hours = (presented) => rule(run({ casos: cases([['K', presented, 'continuidad', '', '']]) }, { cutoff: '2027-01-04' }), '17.2').counts;
  assert.equal(hours('2027-01-04 21:59:59').pendiente, 1); // vence a las 23:59:59
  assert.equal(hours('2027-01-04 21:59:58').vencido, 1);
  // Sin la columna, no se sabe si hubo respuesta: no evaluable, ni vencido ni en plazo.
  const without = run({ casos: cases([['K', '2027-01-04 10:00', 'facturacion']], ['clave', 'presentado', 'tipo']) });
  for (const article of ['17.1', '17.3']) assert.match(rule(without, article).reason, /no evaluable/i);
});

test('CA17: una fecha de corte no válida se rechaza en vez de calcular', () => {
  assert.throws(() => run({ casos: cases([]) }, { cutoff: '2027-02-30' }), P.Rejected);
});

test('CA19: CSV de indicadores y hallazgos, protegido contra fórmulas', () => {
  assert.equal(P.csvCell('=1+1'), "'=1+1");
  assert.equal(P.csvCell('a;  @x'), '"a;  \'@x"');
  assert.equal(P.csvCell('\tx'), '"\'\tx"');
  assert.doesNotThrow(() => P.csvCell(`${' '.repeat(2e6)}=`));
  const llamadas = calls([{ id: '=cmd()', end: 300, cut: 'empresa' }, { id: 'B', att: -1 }]);
  const casos = cases([['@SUM(A1)', '2027-01-04 10:00', 'general', '', ''], ['@SUM(A1)', '2027-01-04 10:00', 'general', '', '']]);
  const files = { calls: { ...read(llamadas), name: 'l.csv' }, cases: { ...read(casos), name: '+c.csv' } };
  const r = P.analyze(files, OPTIONS);
  const indicators = P.indicatorsCsv(r);
  assert.match(indicators, /^\ufeffIndicador;/);
  assert.match(indicators, /I1[^\r]*;Total;[^\r]*no cumple en ninguna/);
  const findings = P.findingsCsv(r, files);
  assert.match(findings, /'=cmd\(\)/);
  assert.match(findings, /'@SUM\(A1\)/);
  assert.match(findings, /'\+c\.csv/);
  assert.match(findings, /Fila rechazada/);
  assert.doesNotMatch(indicators + findings, /(^|;)[=+@]/m);
  assert.doesNotMatch(indicators + findings, /cumple la ley/i);
});

test('CA20: límite de 200 000 filas y 100 000 llamadas en menos de 2 s', () => {
  const row = (i) => `${i};2027-01-04 10:00:00;2027-01-04 10:00:05;2027-01-04 10:00:06;2027-01-04 10:00:20;2027-01-04 10:05:00;cliente`;
  const file = (n) => `id;inicio;atencion_efectiva;solicitud_agente;agente_conectado;fin;cortada_por\n${Array.from({ length: n }, (_, i) => row(i)).join('\n')}`;
  assert.throws(() => read(file(200001)), /200 000/);
  assert.equal(read(file(200000)).valid.length, 200000);
  const big = bytes(file(100000));
  const start = performance.now();
  const r = P.analyze({ calls: P.readCsv(big) }, OPTIONS);
  const ms = performance.now() - start;
  assert.equal(total(r, 'I1').n, 100000);
  assert.ok(ms < 2000, `${ms} ms`);
  // 200 000 hallazgos no desbordan la pila.
  const many = `clave;presentado;tipo;resuelto\n${';2026-01-01 10:00;general;\n'.repeat(200000)}`;
  assert.equal(P.analyze({ cases: read(many) }, OPTIONS).findings.length, 400000);
  assert.equal(P.MAX_BYTES, 30 * 1024 * 1024);
});

test('CA22: el ejemplo inventado produce hallazgos de cada artículo, hoy o más adelante', () => {
  for (const today of ['2026-11-29', '2027-03-15']) {
    const sample = P.sample(today);
    const files = { calls: read(sample.calls), cases: read(sample.cases) };
    const r = P.analyze(files, { ...OPTIONS, cutoff: today });
    for (const article of ['8.4', '11.1', 'comprobación propia', '17.1', '17.2', '17.3']) assert.ok(caseFindings(r, article).length, `${today} ${article}`);
    assert.equal(r.afterCut.calls + r.afterCut.cases, 0);
    assert.equal(r.incoherent, 0);
    assert.deepEqual([files.calls.rejected.length, files.cases.rejected.length], [0, 1]);
    for (const key of ['I1', 'I2']) assert.notEqual(total(r, key).verdict, 'no evaluable');
  }
});
