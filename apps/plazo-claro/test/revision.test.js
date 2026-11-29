// Hallazgos de la revisión independiente (CA13, CA15, CA23 a CA25 y avisos asociados).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/read.js');
Object.assign(P, require('../src/review.js'), require('../src/export.js'), require('../src/sample.js'));
const { calls, times, cases, csv } = require('./fixtures.js');

const read = (text) => P.readCsv(new TextEncoder().encode(text));
const OPTIONS = { sector: 'basico', cutoff: '2027-12-31', holidays: '', excludeAbandons: false, businessFive: false };
const analyze = (files, options) => P.analyze(files, { ...OPTIONS, ...options });
const total = (r, key) => r.indicators.find((i) => i.key === key).periods.find((p) => p.type === 'total');
const rule = (r, article) => r.cases.rules.find((x) => x.article === article);
const withRejected = (list) => `${calls(list)}MAL;ayer;;;;;\n`;
const INCONCLUSIVE = 'no concluyente (hay filas rechazadas)';

test('CA15 (C1): el 17.2 se evalúa en básicos y financieros, no en otra empresa obligada', () => {
  const file = read(cases([['K', '2027-01-04 10:00:00', 'continuidad', '2027-01-04 12:00:01', '']]));
  for (const sector of ['basico', 'financiero']) {
    const r = analyze({ cases: file }, { sector });
    assert.equal(rule(r, '17.2').counts['fuera de plazo'], 1, sector);
    const notes = rule(r, '17.2').notes.join(' ');
    assert.match(notes, /tracto sucesivo/);
    assert.match(notes, /causas conocidas.*restablecimiento.*no comprueba/);
    assert.equal(/supletori/.test(notes), sector === 'financiero');
  }
  const other = analyze({ cases: file }, { sector: 'otro' });
  assert.match(rule(other, '17.2').reason, /no se evalúa/i);
  assert.equal(rule(other, '17.2').total, 0);
  assert.deepEqual(['basico', 'financiero', 'otro'].map((sector) => analyze({ cases: file }, { sector }).options.sectorName),
    ['Servicio básico (no financiero)', 'Servicio financiero', 'Otra empresa obligada']);
});

test('CA13 (A1): clave vacía o repetida es «revisar»; la repetida, comprobación propia', () => {
  const at = '2027-01-04 10:00';
  const r = analyze({ cases: read(cases([['', at, 'general', '', at], ['K', at, 'general', '', at], ['K', at, 'general', '', at]])) });
  assert.deepEqual(r.findings.map((f) => [f.line, f.article, f.status]),
    [[2, '11.1', 'revisar'], [3, 'comprobación propia', 'revisar'], [4, 'comprobación propia', 'revisar']]);
  // Frase literal del art. 11.1, sin resumirla.
  assert.ok(r.findings[0].detail.includes('«...únicamente será preceptiva en el supuesto de que las mismas requieran de acciones posteriores o se encuentren en el supuesto primero del artículo 12, no puedan ser contestadas durante el transcurso de la propia comunicación»'));
  assert.match(r.findings[0].detail, /consultas.*tracto sucesivo.*usuario/);
  assert.match(r.findings[1].detail, /comprobación propia, no de la ley/i);
});

test('CA23 (A2, M3, M4, bajos 3 y 8): avisos en pantalla y en los dos CSV, con sector y sin certificar', () => {
  const always = [/art\. 2\.4/, /comunicaciones electrónicas.*art\. 2\.6/];
  for (const sector of ['basico', 'financiero', 'otro']) {
    const notices = P.sectorNotices(sector).join('\n');
    for (const pattern of always) assert.match(notices, pattern, sector);
    assert.equal(/29\.5\.b.*un mes desde la presentación.*art\. 69.*19\/2018/.test(notices), sector === 'financiero');
    assert.equal(/art\. 2\.5.*13\.8, 18, 19, 21, 22 y 23.*no el 17/.test(notices), sector === 'financiero');
  }
  const deadlines = P.CASE_NOTICES.join('\n');
  assert.match(deadlines, /21\.3 del TRLGDCU.*DF 3\.ª.*quince días desde la presentación.*hábiles.*jurista/);
  assert.match(deadlines, /13\.3.*incompleta.*subsanación.*desde «presentado»/);
  assert.match(deadlines, /interpretación propia.*naturales.*inicio del cómputo.*17\.2 y 17\.3/i);
  const files = { calls: { ...read(calls([{ att: 1 }])), name: 'l.csv' }, cases: { ...read(cases([])), name: 'c.csv' } };
  const r = analyze(files, { sector: 'financiero' });
  assert.match(rule(r, '17.2').title, /interpretación propia/);
  assert.match(rule(r, '17.3').title, /naturales.*interpretación propia/);
  for (const text of [P.indicatorsCsv(r), P.findingsCsv(r, files)]) {
    for (const pattern of [...always, /Sector: Servicio financiero/, /No certifica el cumplimiento/, /29\.5\.b/, /21\.3 del TRLGDCU/,
      /13\.3/, /interpretación propia/i, /restablecimiento/, /28\/12\/2026.*cálculo propio/]) assert.match(text, pattern);
    assert.doesNotMatch(text, /(^|;)[=+@]/m);
    assert.doesNotMatch(text, /cumple la ley/i);
  }
});

test('CA24: con filas rechazadas, nada con una lectura favorable se da como veredicto', () => {
  const cases24 = [times(1, { att: 1 }), [...times(95, { att: 179 }), ...times(5, { att: 600 })]];
  for (const list of cases24) {
    const files = { calls: { ...read(withRejected(list)), name: 'l.csv' } };
    const r = analyze(files);
    const p = total(r, 'I1');
    assert.equal(p.verdict, INCONCLUSIVE);
    assert.equal(p.L1.label, 'no concluyente');
    for (const period of r.indicators[0].periods) assert.equal(period.verdict, INCONCLUSIVE);
    const exported = P.indicatorsCsv(r);
    assert.match(exported, /no concluyente \(hay filas rechazadas\)/);
    assert.doesNotMatch(exported, /;cumple(;| en las tres| )|depende de la interpretación/);
  }
  assert.equal(total(analyze({ calls: read(withRejected([{ att: 999 }])) }), 'I1').verdict, 'no cumple en ninguna');
  assert.equal(total(analyze({ calls: read(withRejected([])) }), 'I1').verdict, 'no evaluable');
  // Las filas rechazadas de casos no afectan a las llamadas.
  const clean = analyze({ calls: read(calls([{ att: 1 }])), cases: read(cases([['K', '', 'general', '', '']])) });
  assert.deepEqual([total(clean, 'I1').verdict, total(clean, 'I1').L1.label, total(clean, 'I1').reserved], ['cumple en las tres', 'cumple', false]);
});

test('CA25: con abandonos excluidos se da también el veredicto sin excluir y sin color', () => {
  const file = read(calls([...times(19, { att: 10, end: 60 }), ...times(2, { end: 20, cut: 'cliente' })]));
  const p = total(analyze({ calls: file }, { excludeAbandons: true }), 'I1');
  assert.deepEqual([p.n, p.excluded, p.verdict, p.verdictAll, p.reserved], [19, 2, 'cumple en las tres', 'no cumple en ninguna', true]);
  const off = total(analyze({ calls: file }), 'I1');
  assert.deepEqual([off.verdictAll, off.reserved], [null, false]);
  assert.match(P.indicatorsCsv(analyze({ calls: file }, { excludeAbandons: true })), /Veredicto sin excluir[\s\S]*;cumple en las tres;no cumple en ninguna;/);
});

test('CA25 (bajo 6): una llamada con agente_conectado nunca se excluye como abandono', () => {
  const after = { req: 1, con: 100, end: 50, cut: 'cliente' }; // conexión posterior al fin
  const start = Date.UTC(2027, 0, 4, 23, 59, 50) / 1000;
  const cut = { start, req: 1, con: 60, end: 5, cut: 'cliente' }; // conexión posterior al corte
  const connected = { req: 1, con: 5, end: 60, cut: 'cliente' }; // sin atención efectiva, pero con agente
  const r = analyze({ calls: read(calls([after, cut, connected])) }, { excludeAbandons: true, cutoff: '2027-01-04' });
  for (const key of ['I1', 'I2']) assert.deepEqual([total(r, key).n, total(r, key).excluded], [3, 0], key);
});

test('bajo 7: un campo entrecomillado con saltos de línea se avisa', () => {
  const file = read(csv(['id', 'inicio', 'nota'], [['A', '2027-01-04 10:00:00', '"x\nB;2027-01-04 10:00:00;y"'], ['C', '2027-01-04 10:00:00', 'z']]));
  assert.equal(file.rows, 2);
  assert.match(file.notes.join(' '), /varias líneas.*línea 2.*absorbido/);
  assert.doesNotMatch(read(calls([{ att: 1 }])).notes.join(' '), /varias líneas/);
});

test('N3: redacción de los arts. 2.4, 2.6, 13.3 y 21.3', () => {
  const notices = P.sectorNotices('basico').join('\n');
  assert.match(notices, /supletoria de la normativa general de consumo y de la sectorial; solo se declara preferente la sectorial \(art\. 2\.4\)/);
  assert.match(notices, /comunicaciones electrónicas rige la normativa sectorial y esta ley se aplica como supletoria \(art\. 2\.6\)/);
  assert.doesNotMatch(notices, /se aplican con preferencia/);
  const deadlines = P.CASE_NOTICES.join('\n');
  assert.match(deadlines, /quince días desde la presentación para «dar respuesta a las reclamaciones»/);
  assert.match(deadlines, /13\.3.*consulta, queja, reclamación o incidencia.*sin subsanación, «se considerará resuelta»/);
});

test('N4 (CA24): una fila multilínea en las llamadas, también la cabecera, deja el resultado no concluyente', () => {
  const absorbed = csv(['id', 'inicio', 'atencion_efectiva', 'nota'],
    [['A', '2027-01-04 10:00:00', '2027-01-04 10:00:01', '"x\nB;2027-01-04 10:00:00;;y"']]);
  const header = 'id;inicio;atencion_efectiva;"nota\nB;2027-01-04 10:00:00;;y"\nA;2027-01-04 10:00:00;2027-01-04 10:00:01;z\n';
  for (const text of [absorbed, header]) {
    const r = analyze({ calls: { ...read(text), name: 'l.csv' } });
    const p = total(r, 'I1');
    assert.deepEqual([p.verdict, p.L1.label, p.reserved], ['no concluyente (hay filas de varias líneas)', 'no concluyente', true]);
    const exported = P.indicatorsCsv(r);
    assert.match(exported, /no concluyente \(hay filas de varias líneas\)/);
    assert.match(exported, /Nota;"?l\.csv: Filas que ocupan varias líneas/);
  }
  const both = analyze({ calls: read(`${absorbed}MAL;ayer;;\n`) });
  assert.equal(total(both, 'I1').verdict, 'no concluyente (hay filas rechazadas y filas de varias líneas)');
  // Las notas de fichero viajan en el CSV de indicadores; las multilínea de casos no afectan a las llamadas.
  const other = analyze({ calls: { ...read(calls([{ att: 1 }])), name: 'l.csv' }, cases: { ...read('clave;presentado;tipo;x\nK;2027-01-04 10:00;general;"a\nb"\n'), name: 'c.csv' } });
  assert.equal(total(other, 'I1').verdict, 'cumple en las tres');
  assert.match(P.indicatorsCsv(other), /Nota;"?c\.csv: Columnas desconocidas/);
  assert.deepEqual([other.multiline, other.multilineCases], [0, 1]); // CA27
});
