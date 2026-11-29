'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeXml, parseXml, XmlError } = require('../src/xml.js');
const sepa = require('../src/sepa.js');
const { csvCell, operationsToCsv, findingsToCsv } = require('../src/export.js');
const { sampleXml } = require('../src/sample.js');
const { IBAN, TODAY, transfer, debit, message, bulk } = require('./fixtures.js');

const { analyze, checkIban, isBic, checkCreditorId, parseDecimal, formatAmount, isoDate, isoDateTime, verdict, Rejected } = sepa;
const run = (xml) => analyze(parseXml(xml), TODAY);
const lines = (result, level) => result.findings.filter((f) => f.level === level)
  .map((f) => `${f.lote ?? '-'}.${f.op ?? '-'} ${f.field}: ${f.message}`);
const errors = (o) => lines(run(message(o)), 'error');
const warnings = (o) => lines(run(message(o)), 'aviso');
const one = (list, pattern) => {
  assert.equal(list.length, 1, `se esperaba un hallazgo ${pattern}: ${JSON.stringify(list)}`);
  assert.match(list[0], pattern);
};
const bytes = (text, encoding = 'utf8') => new Uint8Array(Buffer.from(text, encoding));
const rejectsXml = (xml, pattern, line) => assert.throws(() => parseXml(xml), (e) => {
  assert.ok(e instanceof XmlError, String(e));
  assert.match(e.message, pattern);
  if (line) assert.equal(e.line, line, e.message);
  return true;
}, xml.slice(0, 80));

// --- Lector XML ---

test('XML: elementos, atributos, espacios de nombres, texto, comentarios, CDATA y entidades', () => {
  const root = parseXml('\ufeff<?xml version="1.0"?>\r\n<!-- c --><?pi x?>\r\n<p:a xmlns:p="urn:p" xmlns="urn:d" k = \'1 &amp; 2\' p:z="3">' +
    '<b>x &lt;&gt;&quot;&apos; &#241;&#x20AC;&#x1F600;<!-- dentro --><![CDATA[<c>&amp;]]>y</b><p:c xmlns:p="urn:otro"/><vacio /></p:a >\n<!-- fin -->\n');
  assert.equal(root.name, 'a');
  assert.equal(root.uri, 'urn:p');
  assert.equal(root.attrs.k, '1 & 2');
  assert.deepEqual(root.children.map((c) => [c.name, c.uri]), [['b', 'urn:d'], ['c', 'urn:otro'], ['vacio', 'urn:d']]);
  assert.equal(root.children[0].text, 'x <>"\' ñ€😀<c>&amp;y');
});

test('XML: rechaza DOCTYPE y entidades externas', () => {
  rejectsXml('<?xml version="1.0"?>\n<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]>\n<a>&x;</a>', /DOCTYPE/, 2);
  rejectsXml('<!DOCTYPE lolz [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><lolz>&b;</lolz>', /DOCTYPE/);
  rejectsXml('<a><!ELEMENT a ANY></a>', /DOCTYPE|DTD/);
  rejectsXml('<a>&externa;</a>', /Entidad no admitida/);
});

test('XML: mal formado, con número de línea', () => {
  const cases = [
    ['<a>\n<b>\n</a>', /Se cierra <\/a> pero está abierto <b>/, 3],
    ['<a>\n<b></b>', /sin cerrar/, 2],
    ['<a/>\n<b/>', /más de un elemento raíz/, 2],
    ['<a/>\nsobra', /fuera del elemento raíz/],
    ['</a>', /sin apertura/],
    ['<a x="1" x="2"/>', /repetido/],
    ['<a x=1/>', /comillas/],
    ['<a x="1"y="2"/>', /mal formada/],
    ['<a x/>', /no tiene valor/],
    ['<a x="<"/>', /«<»/],
    ['<a x="1/>', /sin cerrar/],
    ['<a\n', /sin cerrar/],
    ['<a>1 & 2</a>', /«&»/],
    ['<a>&#0;</a>', /Entidad no admitida/],
    ['<a>&#xD800;</a>', /Entidad no admitida/],
    ['<a>&#99999999999;</a>', /Entidad no admitida/],
    ['<a>\u0001</a>', /Carácter no permitido/],
    ['<a>\n\n]]></a>', /]]>/, 3],
    ['<a><!-- sin fin</a>', /Comentario sin cerrar/],
    ['<a><!-- a -- b --></a>', /--/],
    ['<a><![CDATA[x</a>', /CDATA sin cerrar/],
    ['<![CDATA[x]]><a/>', /CDATA fuera/],
    ['<a><?pi </a>', /proceso sin cerrar/],
    [' <?xml version="1.0"?><a/>', /solo puede ir al principio/],
    ['<1a/>', /no válido/],
    ['<a:b:c/>', /no válido/],
    ['<a>< b/></a>', /no válido/],
    ['<p:a/>', /sin declarar/],
    ['<a p:x="1"/>', /sin declarar/],
    ['<a><p:b xmlns:p="urn:p"/><p:c/></a>', /sin declarar/],
    ['', /ningún elemento/],
  ];
  for (const [xml, pattern, line] of cases) rejectsXml(xml, pattern, line);
});

test('XML: profundidad, tamaño, número de elementos y de atributos', () => {
  const deep = (n) => '<a>'.repeat(n) + '</a>'.repeat(n);
  assert.equal(parseXml(deep(64)).name, 'a');
  rejectsXml(deep(65), /Anidamiento excesivo/);
  rejectsXml('<a>'.repeat(1000000), /Anidamiento excesivo/);
  rejectsXml(`<a>${' '.repeat(20 * 1024 * 1024)}</a>`, /20 MB/);
  assert.throws(() => decodeXml(new Uint8Array(20 * 1024 * 1024 + 1)), /20 MB/);
  rejectsXml(`<a>${'<b/>'.repeat(1500000)}</a>`, /demasiados elementos/);
  rejectsXml(`<a ${Array.from({ length: 101 }, (_, i) => `x${i}="1"`).join(' ')}/>`, /Demasiados atributos/);
});

test('codificaciones: UTF-8 con y sin BOM e ISO-8859-1 declarada', () => {
  const xml = '<a>Peña</a>';
  assert.equal(parseXml(decodeXml(bytes(xml))).text, 'Peña');
  assert.equal(parseXml(decodeXml(bytes(`\ufeff<?xml version="1.0" encoding="utf-8"?>${xml}`))).text, 'Peña');
  const latin = `<?xml version="1.0" encoding="ISO-8859-1"?>${xml}`;
  assert.equal(parseXml(decodeXml(bytes(latin, 'latin1'))).text, 'Peña');
  // El byte 0x80 en ISO-8859-1 es U+0080, no el euro de Windows-1252.
  assert.equal(decodeXml(new Uint8Array([...bytes(latin.replace('Peña', ''), 'latin1'), 0x80])).at(-1), '\u0080');
  assert.throws(() => decodeXml(bytes('<a>\nPeña</a>', 'latin1')), (e) => e.line === 2 && /UTF-8/.test(e.message));
  assert.throws(() => decodeXml(bytes('<?xml version="1.0" encoding="windows-1252"?><a/>')), /no admitida/);
  assert.throws(() => decodeXml(bytes(`\ufeff${latin}`)), /declara otra/);
  assert.throws(() => decodeXml(new Uint8Array([0xff, 0xfe, 0x3c, 0])), /UTF-16/);
});

test('entradas maliciosas terminan pronto', () => {
  const MB = 1024 * 1024;
  const inputs = [
    `<a ${' '.repeat(5 * MB)}`, `<a x="${'"'.repeat(5 * MB)}`, `<a>${'&'.repeat(5 * MB)}</a>`,
    `<a>${'&amp;'.repeat(MB)}</a>`, `<a>${'<!---->x'.repeat(MB)}</a>`, `<${'a'.repeat(5 * MB)}`,
    `<a:${':'.repeat(MB)}/>`, `<a>${']'.repeat(5 * MB)}</a>`, `<?xml ${'?'.repeat(5 * MB)}`,
  ];
  for (const input of inputs) {
    const start = performance.now();
    try { parseXml(input); } catch (e) { assert.ok(e instanceof XmlError, String(e)); }
    assert.ok(performance.now() - start < 3000, input.slice(0, 20));
  }
  // Campos enormes dentro de un mensaje válido.
  const start = performance.now();
  const r = run(message({
    name: ' \t'.repeat(MB) + 'ñ', created: 'T'.repeat(MB), nb: '9'.repeat(MB), sum: `${' '.repeat(MB)}x`,
    txs: [transfer({ amount: '9'.repeat(MB), iban: `ES${'1'.repeat(MB)}` })],
  }));
  findingsToCsv(r);
  operationsToCsv(r);
  assert.ok(performance.now() - start < 3000, `${performance.now() - start} ms`);
  assert.ok(r.counts.error >= 4);
});

// --- Validaciones elementales, calculadas a mano ---

test('IBAN: mod 97 y longitud por país', () => {
  // BBAN 99990000000000000001 + «ES00» (E = 14, S = 28) → 99990000000000000001142800.
  // 9999·10^22 + 1·10^6 + 142800; mod 97: 9999≡8, 10^22≡25 → 200≡6; 10^6≡27; 142800≡16; 6+27+16 = 49.
  // Dígitos de control: 98 − 49 = 49.
  assert.equal(checkIban(IBAN[0]), null);
  for (const iban of IBAN.slice(1)) assert.equal(checkIban(iban), null, iban);
  assert.match(checkIban('ES5099990000000000000001').message, /mod 97/);
  assert.match(checkIban('ES9299990000000000000030').message, /mod 97/);
  assert.match(checkIban('ES499999000000000000001').message, /longitud 23; en ES son 24/);
  assert.match(checkIban('ES49 9999 0000 0000 0000 0001').message, /formato/);
  assert.match(checkIban('es4999990000000000000001').message, /formato/);
  assert.match(checkIban('').message, /formato/);
  // Cuenta …0002: el término de 10^6 pasa de 27 a 54; 6+54+16 = 76; control 98 − 76 = 22 (IBAN[1]).
  assert.equal(checkIban('XX0012345678901').level, 'error');
  // País fuera de la tabla: «XX» = 3333; 12345678901·10^6 + 333300 → control calculado 98 − resto.
  const body = '12345678901';
  const check = String(98n - (BigInt(`${body}333300`) % 97n)).padStart(2, '0');
  assert.equal(checkIban(`XX${check}${body}`).level, 'aviso');
});

test('BIC', () => {
  for (const ok of ['ZZZZESZZ', 'ZZZZESZZXXX', 'A1B2ES2XXXX']) assert.ok(isBic(ok), ok);
  for (const bad of ['', 'ZZZZESZ', 'ZZZZESZZXX', 'zzzzeszz', 'ZZZZ12ZZ', 'ZZZZ ESZZ', 'ZZZZESZZXXXX']) assert.ok(!isBic(bad), bad);
});

test('identificador de acreedor AT-02', () => {
  // NIF ficticio B00000000 + «ES00» (B = 11) → 1100000000142800 = 11·10^14 + 142800.
  // 10^14 ≡ 53; 11·53 = 583 ≡ 1; 142800 ≡ 16; total 17; control 98 − 17 = 81. El sufijo «000» no cuenta.
  assert.equal(checkCreditorId('ES81000B00000000'), null);
  assert.equal(checkCreditorId('ES81999B00000000'), null);
  assert.equal(checkCreditorId('ES82000B00000000').level, 'error');
  assert.equal(checkCreditorId('ES81000B00000001').level, 'error');
  assert.equal(checkCreditorId('ES81000').level, 'error');
  // Diez caracteres: 11·10^15 + 142800; 10^15 ≡ 45; 11·45 ≡ 10; +16 = 26; control 98 − 26 = 72.
  assert.match(checkCreditorId('ES72000B000000000').message, /longitud 17/);
  assert.match(checkCreditorId('DE98ZZZ09999999999').message, /no es español/);
});

test('importes exactos con BigInt', () => {
  const v = (t) => parseDecimal(t).value;
  assert.equal(v('0.1') + v('0.2'), v('0.30'));
  assert.equal(formatAmount(v('9007199254740993.01') + v('0.01')), '9.007.199.254.740.993,02');
  assert.equal(formatAmount(v('1234567.8')), '1.234.567,80');
  assert.equal(formatAmount(v('-0.005')), '-0,005');
  assert.equal(formatAmount(v('100')), '100,00');
  assert.equal(formatAmount(v(' +.5 '), false), '0,50');
  for (const bad of ['', '.', '1,50', '1.234,5', '1e3', 'abc', '--1', '1 000', '1'.repeat(41), `1.${'0'.repeat(18)}`]) {
    assert.equal(parseDecimal(bad), null, bad);
  }
});

test('fechas', () => {
  assert.equal(isoDate('2028-02-29'), '2028-02-29');
  assert.equal(isoDate('2026-12-01+01:00'), '2026-12-01');
  assert.equal(isoDateTime('2026-12-01T23:59:59.5Z'), '2026-12-01');
  for (const bad of ['2026-02-29', '2026-13-01', '01/12/2026', '2026-1-1', '']) assert.equal(isoDate(bad), null, bad);
  for (const bad of ['2026-12-01', '2026-12-01T25:00:00', '2026-12-01T10:00', 'T10:00:00', '2026-12-01T10:00:00T']) assert.equal(isoDateTime(bad), null, bad);
});

// --- Mensajes completos ---

test('las cuatro versiones sin hallazgos', () => {
  for (const version of ['pain.001.001.03', 'pain.001.001.09', 'pain.008.001.02', 'pain.008.001.08']) {
    const r = run(message({ version }));
    assert.deepEqual(r.findings, [], version);
    assert.equal(r.version, version);
    assert.equal(r.operations.length, 1);
    assert.equal(formatAmount(r.total), '10,00');
    assert.deepEqual(r.parties, ['Ordenante Ficticio']);
    assert.match(verdict(r.counts), /Sin errores ni avisos en las comprobaciones/);
  }
  assert.equal(run(message({ version: 'pain.008.001.08' })).partyTitle, 'Acreedor');
});

test('prefijo de espacio de nombres en todo el documento', () => {
  const xml = message().replace(/<(\/?)([A-Za-z])/g, '<$1s:$2').replace('xmlns=', 'xmlns:s=');
  assert.deepEqual(run(xml).findings, []);
});

test('rechaza lo que no es una versión admitida', () => {
  const doc = (ns, body = '<CstmrCdtTrfInitn/>', name = 'Document') => `<${name} xmlns="${ns}">${body}</${name}>`;
  const ns = 'urn:iso:std:iso:20022:tech:xsd:pain.001.001.03';
  for (const xml of [
    doc('urn:iso:std:iso:20022:tech:xsd:pain.001.001.02'), doc('urn:iso:std:iso:20022:tech:xsd:pain.002.001.03'),
    doc('urn:iso:std:iso:20022:tech:xsd:pain.008.001.09'), doc('urn:iso:std:iso:20022:tech:xsd:pain.001.003.03'),
    doc(`${ns}x`), '<Document><CstmrCdtTrfInitn/></Document>', doc(ns, '', 'Otro'), '<html><body/></html>',
    doc(ns, '<CstmrDrctDbtInitn/>'), doc(ns, ''), doc(ns, '<CstmrCdtTrfInitn/><CstmrCdtTrfInitn/>'),
  ]) assert.throws(() => run(xml), Rejected, xml);
});

test('NbOfTxs y CtrlSum de cabecera y de lote', () => {
  const txs = [transfer({ e2e: 'A', amount: '0.10' }), transfer({ e2e: 'B', amount: '0.20' })];
  assert.deepEqual(run(message({ nb: '2', sum: '0.30', txs })).findings, []);
  assert.deepEqual(run(message({ nb: '2', sum: '0.3000', txs })).findings, []);
  one(errors({ nb: '3', batchNb: '2', sum: '0.30', txs }), /^-\.- NbOfTxs: .*«3» y hay 2/);
  one(errors({ nb: '2', batchNb: '1', sum: '0.30', txs }), /^1\.- NbOfTxs: .*«1» y hay 2/);
  one(errors({ nb: '2', sum: '0.31', batchSum: '0.30', txs }), /^-\.- CtrlSum: .*0,31 y los importes suman 0,30/);
  one(errors({ nb: '2', sum: '0.30', batchSum: '0.29', txs }), /^1\.- CtrlSum/);
  one(errors({ nb: '2', sum: '0.30000000000000004', batchSum: '0.30', txs }), /CtrlSum/);
  one(errors({ nb: 'dos', batchNb: '2', sum: '0.30', txs }), /NbOfTxs/);
  one(errors({ sum: '10,00', batchSum: '10.00' }), /no es un número/);
  one(errors({ nb: null, batchNb: '1' }), /^-\.- NbOfTxs: Falta/);
  const optional = run(message({ sum: null, batchSum: null, batchNb: null }));
  assert.deepEqual(optional.counts, { error: 0, aviso: 3 });
  assert.match(verdict(optional.counts), /Sin errores en lo comprobado, pero hay 3 avisos/);
});

test('importes: positivos, dos decimales y EUR', () => {
  const amount = (value, sum = value, extra = {}) => errors({ sum, txs: [transfer({ amount: value, ...extra })] });
  one(amount('0.00'), /no es positivo/);
  one(amount('-5.00'), /no es positivo/);
  one(amount('1.001'), /más de 2 decimales/);
  one(amount('10.00', '10.00', { ccy: 'USD' }), /Moneda «USD»/);
  one(amount('10.00', '10.00', { ccy: null }), /sin indicar/);
  assert.equal(run(message({ txs: [transfer({ ccy: 'USD' })] })).total, null);
  const unreadable = run(message({ txs: [transfer({ amount: '10,00' })] }));
  assert.equal(unreadable.total, null);
  assert.deepEqual(lines(unreadable, 'error').map((l) => l.split(':')[0]),
    ['1.1 Amt/InstdAmt', '1.- CtrlSum', '-.- CtrlSum']);
  assert.match(amount(null)[0], /Falta el importe/);
});

test('EndToEndId ausente o repetido', () => {
  one(errors({ txs: [transfer({ e2e: null })] }), /^1\.1 PmtId\/EndToEndId: Falta/);
  one(errors({ txs: [transfer({ e2e: ' ' })] }), /Falta/);
  const two = (e2e) => run(message({ nb: '2', sum: '20.00', txs: [transfer({ e2e }), transfer({ e2e })] }));
  one(lines(two('X'), 'error'), /^1\.2 .*repetido .*lote 1, operación 1/);
  assert.deepEqual(two('NOTPROVIDED').counts, { error: 0, aviso: 1 });
  // También entre lotes.
  const xml = message({ nb: '2', sum: '20.00', batchNb: '1', batchSum: '10.00' });
  const batch = xml.slice(xml.indexOf('<PmtInf>'), xml.indexOf('</PmtInf>') + 9);
  const r = run(xml.replace(batch, batch + batch));
  one(lines(r, 'error'), /^2\.1 .*repetido/);
  assert.match(r.findings[0].where, /Lote 2, operación 1 \(EndToEndId: R-1\)/);
});

test('campos obligatorios en transferencias', () => {
  one(errors({ msgId: null }), /MsgId: Falta/);
  one(errors({ created: null }), /CreDtTm: Falta/);
  one(errors({ created: 'ayer' }), /CreDtTm: .*no es una fecha/);
  one(errors({ name: null }), /Dbtr\/Nm: Falta el nombre del ordenante/);
  one(errors({ iban: null }), /DbtrAcct\/Id\/IBAN: Falta/);
  one(errors({ txs: [transfer({ name: null })] }), /^1\.1 Cdtr\/Nm: Falta/);
  one(errors({ txs: [transfer({ iban: null })] }), /^1\.1 CdtrAcct\/Id\/IBAN: Falta/);
  one(errors({ txs: [transfer({ iban: 'ES5099990000000000000001' })] }), /^1\.1 CdtrAcct\/Id\/IBAN: .*mod 97/);
});

test('campos obligatorios e identificador de acreedor en adeudos', () => {
  const version = 'pain.008.001.02';
  const dd = (o) => errors({ version, ...o });
  one(dd({ name: null }), /Cdtr\/Nm: Falta el nombre del acreedor/);
  one(dd({ iban: null }), /CdtrAcct/);
  one(dd({ txs: [debit({ name: null })] }), /Dbtr\/Nm: Falta el nombre del deudor/);
  one(dd({ txs: [debit({ iban: null })] }), /DbtrAcct/);
  one(dd({ txs: [debit({ mandate: null })] }), /MndtId: Falta/);
  one(dd({ txs: [debit({ signed: null })] }), /DtOfSgntr: Falta/);
  one(dd({ txs: [debit({ signed: '2025-02-30' })] }), /no válida/);
  one(dd({ creditor: null }), /^1\.- CdtrSchmeId: Falta/);
  one(dd({ creditor: 'ES82000B00000000' }), /^1\.- CdtrSchmeId: .*dígito de control/);
  // El identificador puede venir en cada operación.
  assert.deepEqual(dd({ creditor: null, txs: [debit({ creditor: 'ES81000B00000000' })] }), []);
  one(dd({ creditor: null, txs: [debit({ creditor: 'ES82000B00000000' })] }), /^1\.1 .*dígito de control/);
  one(dd({ creditor: null, nb: '2', sum: '20.00', txs: [debit({ creditor: 'ES81000B00000000' }), debit({ e2e: 'R-2' })] }), /^1\.2 CdtrSchmeId: Falta/);
});

test('BIC en cualquier posición', () => {
  one(errors({ txs: [transfer({ extra: '<CdtrAgt><FinInstnId><BIC>MAL</BIC></FinInstnId></CdtrAgt>' })] }), /^1\.1 CdtrAgt\/FinInstnId\/BIC: BIC «MAL»/);
  one(errors({ txs: [transfer({ extra: '<CdtrAgt><FinInstnId><BICFI></BICFI></FinInstnId></CdtrAgt>' })] }), /BICFI/);
  assert.deepEqual(errors({ txs: [transfer({ extra: '<CdtrAgt><FinInstnId><BICFI>ZZZZESZZXXX</BICFI></FinInstnId></CdtrAgt>' })] }), []);
});

test('avisos: caracteres, longitudes, fecha pasada y dirección', () => {
  const only = (o, pattern) => {
    const r = run(message(o));
    assert.equal(r.counts.error, 0, JSON.stringify(r.findings));
    one(lines(r, 'aviso'), pattern);
  };
  only({ name: 'Peña &amp; Cía' }, /caracteres|Caracteres.*ñ & í/);
  assert.deepEqual(warnings({ name: "Abc xyz 09 /-?:().,'+" }), []);
  only({ msgId: 'M'.repeat(36) }, /MsgId: Longitud 36: el máximo es 35/);
  assert.deepEqual(warnings({ msgId: 'M'.repeat(35), name: 'N'.repeat(70) }), []);
  only({ name: 'N'.repeat(71) }, /Longitud 71: el máximo es 70/);
  only({ txs: [transfer({ e2e: 'E'.repeat(36) })] }, /EndToEndId: Longitud 36/);
  only({ version: 'pain.008.001.02', txs: [debit({ mandate: 'M'.repeat(36) })] }, /MndtId: Longitud 36/);
  only({ date: '2026-11-27' }, /La fecha de ejecución \(27\/11\/2026\) ya ha pasado/);
  assert.deepEqual(warnings({ date: TODAY }), []);
  only({ version: 'pain.008.001.08', date: '2020-01-01' }, /fecha de cobro/);
  only({ version: 'pain.001.001.09', date: '2020-01-01' }, /ya ha pasado/);
  only({ date: null }, /ausente o ilegible/);
  only({ date: '1/12/2026' }, /ausente o ilegible/);
  const address = (inner) => ({ txs: [transfer({ extra: `<UltmtCdtr><PstlAdr>${inner}</PstlAdr></UltmtCdtr>` })] });
  const free = '<AdrLine>Calle Inventada 1</AdrLine><AdrLine>Villaficticia</AdrLine>';
  only(address(free), /en septiembre de 2026.*por fijar \(EPC153-22 v2\.2\)/);
  assert.doesNotMatch(warnings(address(free))[0], /9\/9/);
  only(address(`<Ctry>ES</Ctry>${free}`), /AdrLine/);
  assert.deepEqual(run(message(address(`<TwnNm>Villa</TwnNm><Ctry>ES</Ctry>${free}`))).findings, []);
  assert.deepEqual(run(message(address('<StrtNm>Calle</StrtNm>'))).findings, []);
});

test('nada sin revisar pasa como correcto', () => {
  const edit = (from, to) => lines(run(message().replace(from, to)), 'error');
  one(edit('</InstdAmt>', '</InstdAmt><InstdAmt Ccy="EUR">999.00</InstdAmt>'), /repetido/);
  one(edit('</GrpHdr>', '</GrpHdr><GrpHdr/>'), /repetido/);
  one(edit('</PmtInf>', `</PmtInf>${transfer({ e2e: 'Z' })}`), /inesperado junto a los lotes/);
  one(edit('<PmtInfId>', `<Grupo>${transfer({ e2e: 'Z' })}</Grupo><PmtInfId>`), /lugar inesperado/);
  one(edit('</PmtInf>', '<x:CdtTrfTxInf xmlns:x="urn:otro"/></PmtInf>'), /otro espacio de nombres/);
  one(edit('</CdtTrfTxInf>', '<DrctDbtTxInf/></CdtTrfTxInf>'), /lugar inesperado/);
  one(edit('</Document>', '<Extra/></Document>'), /inesperado en Document/);
  assert.match(lines(run(message().replace('<PmtInfId>', '<Raro/><PmtInfId>')), 'aviso')[0], /no reconocido/);
  for (const end of ['</CdtTrfTxInf>', '</CstmrCdtTrfInitn>']) {
    const extra = run(message().replace(end, `<SplmtryData><Envlp><x:a xmlns:x="urn:otro"/></Envlp></SplmtryData>${end}`));
    assert.deepEqual(extra.counts, { error: 0, aviso: 1 });
    assert.match(extra.findings[0].message, /no se han revisado/);
  }
  const empty = message({ nb: '0', sum: '0', txs: [] });
  one(lines(run(empty), 'error'), /no contiene operaciones/);
  assert.equal(run(empty).total, null);
  const noBatches = run(empty.replace(/<PmtInf>[\s\S]*<\/PmtInf>/, ''));
  one(lines(noBatches, 'error'), /ningún lote/);
  assert.match(lines(run(message().replace(/<GrpHdr>.*<\/GrpHdr>/, '')), 'error')[0], /Falta la cabecera/);
});

test('el ejemplo ficticio tiene exactamente los errores y avisos previstos', () => {
  const r = run(sampleXml(TODAY));
  assert.deepEqual(r.counts, { error: 3, aviso: 2 });
  assert.deepEqual(r.findings.map((f) => `${f.level} ${f.lote}.${f.op} ${f.field.split('/').at(-1)}`), [
    'error 1.2 IBAN', 'error 2.2 EndToEndId', 'error 2.null CtrlSum', 'aviso 2.1 Nm', 'aviso 2.2 PstlAdr',
  ]);
  // 1250,00 + 980,50 + 1100,25 + 300,20 + 45,00 = 3675,95
  assert.equal(formatAmount(r.total), '3.675,95');
  assert.match(verdict(r.counts), /3 errores y 2 avisos/);
});

test('CSV protegido contra fórmulas, también tras separadores internos', () => {
  for (const [input, expected] of [
    ['=1+1', "'=1+1"], ['+34', "'+34"], ['-2', "'-2"], ['@x', "'@x"], ['  =1', "  '=1"],
    ['a;=1', '"a;\'=1"'], ['a,=1', '"a,\'=1"'], ['a\t=1', '"a\t\'=1"'], ['a\n=1', '"a\n\'=1"'], ['a;"=1"', '"a;""\'=1"""'],
    ['\tx', '"\'\tx"'], ['\rx', '"\'\rx"'], ['normal - texto', 'normal - texto'], [null, ''], [7, '7'], [-125n * 10n ** 15n, '-1,25'],
  ]) assert.equal(csvCell(input), expected, String(input));
  const start = performance.now();
  csvCell('\t'.repeat(1000000));
  csvCell(`;${' '.repeat(1000000)}`);
  assert.ok(performance.now() - start < 1000);
});

test('CSV de operaciones y hallazgos', () => {
  const r = run(message({ txs: [transfer({ name: '=HYPERLINK("x");=2', amount: '1234.50' })], sum: '1234.50' }));
  const operations = operationsToCsv(r).split('\r\n');
  assert.equal(operations[0], '\ufeffLote;Operación;EndToEndId;Beneficiario;IBAN;Importe;Moneda;Fecha;Mandato');
  assert.equal(operations[1], `1;1;R-1;"'=HYPERLINK(""x"");'=2";${IBAN[1]};1234,50;EUR;01/12/2026;`);
  const findings = findingsToCsv(r).split('\r\n');
  assert.equal(findings[0], '\ufeffGravedad;Lote;Operación;EndToEndId;Campo;Descripción');
  assert.match(findings[1], /^Aviso;1;1;R-1;Cdtr\/Nm;/);
});

test('el listado de hallazgos se acota sin falsear el recuento', () => {
  const r = run(message({ txs: [transfer({ extra: '<IBAN>x</IBAN>'.repeat(50010) })] }));
  assert.equal(r.counts.error, 50010);
  assert.equal(r.findings.filter((f) => f.level === 'error').length, 50000);
  assert.match(findingsToCsv(r), /Nota;.*10 hallazgos más/);
});

test('10 000 operaciones en menos de 3 s', () => {
  const xml = bytes(bulk(10000));
  const start = performance.now();
  const r = run(decodeXml(xml));
  const ms = performance.now() - start;
  assert.equal(r.operations.length, 10000);
  assert.equal(formatAmount(r.total), '100,00');
  assert.deepEqual(r.findings, []);
  assert.ok(ms < 3000, `${ms} ms`);
});

// --- Defectos de la revisión independiente ---

test('texto suelto en cualquier contenedor es un error', () => {
  for (const version of ['pain.001.001.03', 'pain.008.001.02']) {
    const dd = version.startsWith('pain.008');
    const tx = dd ? 'DrctDbtTxInf' : 'CdtTrfTxInf';
    const initiation = dd ? 'CstmrDrctDbtInitn' : 'CstmrCdtTrfInitn';
    const document = `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:${version}">`;
    for (const after of [document, `<${initiation}>`, '<GrpHdr>', '<PmtInf>', `<${tx}>`, '<PmtId>']) {
      for (const stray of ['999999.00 BASURA', '<![CDATA[x]]>', '\u00a0']) {
        const xml = message({ version }).replace(after, after + stray);
        assert.ok(xml.includes(stray), after);
        one(lines(run(xml), 'error'), /Texto suelto/);
      }
    }
  }
});

test('IBAN y BIC con elementos hijos son un error', () => {
  for (const name of ['BIC', 'BICFI', 'BICOrBEI', 'AnyBIC']) {
    one(errors({ txs: [transfer({ extra: `<CdtrAgt><${name}><V>MAL</V></${name}></CdtrAgt>` })] }), /no se puede validar/);
  }
  const charges = '<ChrgsAcct><Id><IBAN><V>ES00</V></IBAN></Id></ChrgsAcct>';
  one(lines(run(message().replace('<PmtInfId>', `${charges}<PmtInfId>`)), 'error'), /^1\.- ChrgsAcct\/Id\/IBAN: .*no se puede validar/);
});

test('CtrlSum y NbOfTxs presentes pero ilegibles son un error', () => {
  for (const bad of ['', ' ', '999.00<x/>', '<x>10.00</x>']) {
    for (const [o, where] of [[{ sum: bad, batchSum: '10.00' }, '-.- CtrlSum'], [{ batchSum: bad }, '1.- CtrlSum'],
      [{ nb: bad, batchNb: '1' }, '-.- NbOfTxs'], [{ batchNb: bad }, '1.- NbOfTxs']]) {
      const r = run(message(o));
      const unreadable = lines(r, 'error').filter((l) => l.includes('ilegible'));
      one(unreadable, /ilegible/);
      assert.ok(unreadable[0].startsWith(where), `${where} ${bad}`);
      assert.equal(r.counts.aviso, 0, bad);
    }
  }
});

test('identificador de acreedor ilegible, aunque haya otro válido en el lote', () => {
  const version = 'pain.008.001.02';
  for (const bad of ['', 'ES81000B00000000<x/>']) {
    one(errors({ version, txs: [debit({ creditor: bad })] }).filter((l) => l.includes('ilegible')), /^1\.1 /);
    one(errors({ version, creditor: bad }).filter((l) => l.includes('ilegible')), /^1\.- /);
  }
});

test('CA11: identificador de acreedor sin distinguir mayúsculas ni espacios; signos nacionales fuera del dígito', () => {
  assert.equal(checkCreditorId('es81000b00000000'), null);
  for (const version of ['pain.008.001.02', 'pain.008.001.08']) {
    const check = (creditor) => run(message({ version, creditor }));
    for (const spaced of [' ES81000B00000000 ', 'ES81 000 B000 00000', 'es81 000b0000 0000']) {
      assert.equal(checkCreditorId(spaced).level, 'aviso', spaced);
      const r = check(spaced);
      assert.equal(r.counts.error, 0, spaced);
      one(lines(r, 'aviso'), /CdtrSchmeId: .*lleva espacios/);
    }
    for (const signs of ['ES81000B-00000000', 'ES81000.B00000000']) {
      assert.deepEqual(check(signs).counts, { error: 0, aviso: 1 }, signs);
      assert.match(checkCreditorId(signs).message, /^lleva caracteres que no son letras ni cifras/);
    }
    // Un signo fuera del juego SEPA sigue dando su propio aviso de caracteres.
    assert.deepEqual(check('ES81000B00000000\u00a0').counts, { error: 0, aviso: 2 });
    // El sufijo vacío, los signos en las posiciones 1 a 7, otro espacio en blanco delante y el dígito malo siguen siendo error.
    for (const bad of ['ES81   B00000000', 'ES81###B00000000', '\nES81000B00000000', '.ES81000B00000000', 'ES81000---', 'ES82 000B-00000000']) {
      assert.equal(checkCreditorId(bad)?.level, 'error', JSON.stringify(bad));
      assert.equal(check(bad).counts.error, 1, JSON.stringify(bad));
    }
    assert.match(lines(check('DE98 ZZZ 09999999999'), 'aviso')[0], /lleva espacios.*no es español/);
  }
  // Antes «E S…» era aviso (no se reconocía como español): en .02 no pasa a error.
  assert.deepEqual(run(message({ version: 'pain.008.001.02', creditor: 'E S82000B00000000' })).counts, { error: 0, aviso: 1 });
  assert.deepEqual(run(message({ version: 'pain.008.001.08', creditor: 'E S82000B00000000' })).counts, { error: 1, aviso: 0 });
});

// --- Reglas de las guías del EPC (v0.2): error en .09 y .08, aviso en .03 y .02 ---

const VERSIONS = ['pain.001.001.03', 'pain.001.001.09', 'pain.008.001.02', 'pain.008.001.08'];

// El mensaje solo produce los hallazgos esperados, con la gravedad que toca a su versión.
function guideRule(version, o, ...fields) {
  const r = run(message({ version, ...o }));
  const level = /0[89]$/.test(version) ? 'error' : 'aviso';
  assert.deepEqual(r.findings.map((f) => `${f.level} ${f.lote ?? '-'} ${f.field.split('/').at(-1)}`),
    fields.map((field) => `${level} ${field}`), `${version} ${JSON.stringify(o).slice(0, 200)}`);
}

test('CA8: sin NbOfTxs o CtrlSum', () => {
  for (const version of VERSIONS) {
    guideRule(version, { sum: null, batchSum: '10.00' }, '- CtrlSum');
    guideRule(version, { batchSum: null }, '1 CtrlSum');
    guideRule(version, { batchNb: null }, '1 NbOfTxs');
    // La cabecera sin NbOfTxs ya era error en todas las versiones.
    one(errors({ version, nb: null, batchNb: '1' }), /^-\.- NbOfTxs: Falta/);
  }
});

test('CA9: fecha de ejecución o cobro ausente o ilegible; la pasada sigue siendo aviso', () => {
  for (const version of VERSIONS) {
    const name = version.startsWith('pain.008') ? 'ReqdColltnDt' : 'ReqdExctnDt';
    for (const date of [null, '', '1/12/2026', '2026-02-30']) guideRule(version, { date }, `1 ${name}`);
    const past = run(message({ version, date: '2020-01-01' }));
    assert.deepEqual(past.counts, { error: 0, aviso: 1 }, version);
  }
});

test('CA10: barras en MsgId, PmtInfId, EndToEndId y MndtId', () => {
  for (const version of VERSIONS) {
    const dd = version.startsWith('pain.008');
    for (const bad of ['/A', 'A/', 'A//B', '/']) {
      guideRule(version, { msgId: bad }, '- MsgId');
      guideRule(version, { txs: [(dd ? debit : transfer)({ e2e: bad })] }, '1 EndToEndId');
      if (dd) guideRule(version, { txs: [debit({ mandate: bad })] }, '1 MndtId');
      const r = run(message({ version }).replace('>L-1<', `>${bad}<`));
      assert.deepEqual(r.findings.map((f) => [f.level, f.field]), [[/0[89]$/.test(version) ? 'error' : 'aviso', 'PmtInfId']]);
    }
    guideRule(version, { msgId: 'A/B/C', txs: [(dd ? debit : transfer)({ e2e: 'R/1' })] });
  }
});

test('CA12: importe máximo 999999999,99', () => {
  for (const version of VERSIONS) {
    const tx = version.startsWith('pain.008') ? debit : transfer;
    const amount = (value) => ({ sum: value, txs: [tx({ amount: value })] });
    guideRule(version, amount('999999999.99'));
    guideRule(version, amount('1000000000.00'), '1 InstdAmt');
  }
});

test('CA13: dirección híbrida con más de dos AdrLine o alguna de más de 70 caracteres', () => {
  const address = (party, ...free) => `<${party}><PstlAdr><TwnNm>Villa</TwnNm><Ctry>ES</Ctry>${free.map((l) => `<AdrLine>${l}</AdrLine>`).join('')}</PstlAdr></${party}>`;
  const long = 'L'.repeat(70);
  for (const version of VERSIONS) {
    const own = version.startsWith('pain.008') ? 'Cdtr' : 'Dbtr';
    const other = own === 'Cdtr' ? 'Dbtr' : 'Cdtr';
    for (const party of [own, other]) {
      // La parte del lote va en su propio elemento; la contraparte, en el de la operación.
      const check = (...free) => run(message({ version }).replace(`<${party}><Nm>`,
        `<${party}>${address(party, ...free).slice(party.length + 2, -(party.length + 3))}<Nm>`));
      assert.deepEqual(check(long, long).findings, [], `${version} ${party}`);
      for (const free of [['a', 'b', 'c'], [`${long}L`]]) {
        const r = check(...free);
        assert.deepEqual(r.counts, { error: 0, aviso: 1 }, `${version} ${party}`);
        assert.match(r.findings[0].message, /híbrida: .*dos líneas libres \(AdrLine\) de 70/);
      }
    }
    // La fuente solo respalda el límite en ordenante/beneficiario y deudor/acreedor.
    const tx = version.startsWith('pain.008') ? debit : transfer;
    const xml = message({ version, txs: [tx()] }).replace('<PmtId>', `${address('UltmtDbtr', 'a', 'b', 'c')}<PmtId>`);
    assert.deepEqual(run(xml).findings, [], version);
  }
});

const creditorFindings = (version, creditor) => run(message({ version, creditor })).findings
  .filter((f) => f.field === 'CdtrSchmeId').map((f) => `${f.level} ${f.message.split('»: ').at(-1)}`);

test('M1: un identificador de acreedor con signos nunca queda sin aviso; longitud sin signos', () => {
  // B0000000 (sin signos) + «ES00» → 11·10^13 + 142800; 10^13 ≡ 15 (mod 97); 11·15 ≡ 68; +16 = 84; control 98 − 84 = 14.
  for (const version of ['pain.008.001.02', 'pain.008.001.08']) {
    for (const id of ['ES14000B000-0000', 'ES14000B000/0000']) {
      one(creditorFindings(version, id), /^aviso longitud 15; la habitual en España es 16; lleva caracteres que no son letras ni cifras/);
    }
    // El texto de los signos va al final de los demás avisos; los signos no alargan la longitud.
    one(creditorFindings(version, 'ES81 000B-0000-0000'), /^aviso lleva espacios, [^;]*; lleva caracteres que no son/);
    one(creditorFindings(version, 'DE98ZZZ-09999999999'), /^aviso no es español: [^;]*; lleva caracteres que no son/);
  }
});

test('M1: barras en el identificador de acreedor, con aviso propio', () => {
  for (const version of ['pain.008.001.02', 'pain.008.001.08']) {
    const found = creditorFindings(version, 'ES81000//B0000//0000//');
    assert.equal(found.length, 2, JSON.stringify(found));
    assert.match(found[0], /^aviso lleva caracteres que no son/);
    assert.match(found[1], /^aviso empieza o acaba en «\/» o contiene «\/\/»/);
    for (const id of ['ES81000B00000000/', 'ES81000B0000//0000', 'ES81000B00000000/ /']) {
      assert.ok(creditorFindings(version, id).some((f) => /^aviso empieza o acaba/.test(f)), id);
    }
    assert.ok(!creditorFindings(version, 'ES81000B0000/0000').some((f) => /empieza o acaba/.test(f)));
    // También en el identificador de la operación.
    const own = run(message({ version, creditor: null, txs: [debit({ creditor: 'ES81000B00000000//' })] }));
    assert.equal(own.counts.error, 0);
    assert.ok(own.findings.some((f) => f.op === 1 && /empieza o acaba/.test(f.message)));
  }
});

test('M1: identificador de acreedor de más de 35 caracteres', () => {
  for (const [version, level] of [['pain.008.001.02', 'aviso'], ['pain.008.001.08', 'error']]) {
    const long = (n) => `ES81000B00000000${'-'.repeat(n - 16)}`;
    for (const id of [long(36), long(216)]) {
      const found = creditorFindings(version, id);
      assert.ok(found.includes(`${level} supera el máximo de 35 caracteres.`), JSON.stringify(found));
      assert.equal(run(message({ version, creditor: id })).counts.error, level === 'error' ? 1 : 0);
    }
    assert.ok(!creditorFindings(version, long(35)).some((f) => /35/.test(f)));
    assert.ok(!creditorFindings(version, `  ${long(35)}  `).some((f) => /35/.test(f)));
  }
});

// Sustituye el elemento de fecha completo y devuelve la gravedad de sus hallazgos y la fecha leída.
function dated(version, inner) {
  const name = version.startsWith('pain.008') ? 'ReqdColltnDt' : 'ReqdExctnDt';
  const r = run(message({ version }).replace(new RegExp(`<${name}>.*</${name}>`), `<${name}>${inner}</${name}>`));
  return { levels: r.findings.map((f) => f.level), date: r.operations[0].date, errors: r.counts.error };
}
const DAY = '2026-12-01';
const TIME = `${DAY}T10:00:00`;

test('B1: en .08, ReqdColltnDt es solo una fecha', () => {
  assert.deepEqual(dated('pain.008.001.08', DAY), { levels: [], date: DAY, errors: 0 });
  for (const inner of [TIME, `<Dt>${DAY}</Dt>`, `<DtTm>${TIME}</DtTm>`, `${DAY}<Dt>${DAY}</Dt>`]) {
    const r = dated('pain.008.001.08', inner);
    assert.ok(r.errors >= 1, inner);
    assert.equal(r.date, '', inner);
  }
});

test('B1: en .09, ReqdExctnDt lleva exactamente un Dt o un DtTm', () => {
  for (const inner of [`<Dt>${DAY}</Dt>`, `<DtTm>${TIME}</DtTm>`, `<DtTm>${TIME}+01:00</DtTm>`]) {
    assert.deepEqual(dated('pain.001.001.09', inner), { levels: [], date: DAY, errors: 0 }, inner);
  }
  for (const inner of [DAY, '', `<Dt>${DAY}</Dt><DtTm>${TIME}</DtTm>`, `<Dt>${DAY}</Dt><Dt>${DAY}</Dt>`, '<DtTm>basura</DtTm>',
    `<DtTm>${DAY}</DtTm>`, `<Dt>${TIME}</Dt>`, `<Dt>${DAY}</Dt><Otro/>`, `<toString>${DAY}</toString>`, '<Dt/>']) {
    const r = dated('pain.001.001.09', inner);
    assert.ok(r.errors >= 1, inner);
    assert.equal(r.date, '', inner);
  }
});

test('B1: en .03 y .02 las formas de fecha nuevas no son error', () => {
  for (const version of ['pain.001.001.03', 'pain.008.001.02']) {
    for (const inner of [TIME, `<Dt>${DAY}</Dt>`, `<Dt>${DAY}</Dt><DtTm>${TIME}</DtTm>`, `<DtTm>${DAY}</DtTm>`, '<DtTm>basura</DtTm>', '']) {
      assert.equal(dated(version, inner).errors, 0, `${version} ${inner}`);
    }
  }
});

test('B2: barras en InstrId', () => {
  for (const version of VERSIONS) {
    const tx = version.startsWith('pain.008') ? debit : transfer;
    const withId = (id) => message({ version, txs: [tx()] }).replace('<PmtId>', `<PmtId><InstrId>${id}</InstrId>`);
    for (const bad of ['/A', 'A/', 'A//B']) {
      const r = run(withId(bad));
      assert.deepEqual(r.findings.map((f) => [f.level, f.field]), [[/0[89]$/.test(version) ? 'error' : 'aviso', 'PmtId/InstrId']], version);
    }
    assert.deepEqual(run(withId('A/B')).findings, []);
  }
});

test('B2: barras en OrgnlMndtId', () => {
  for (const [version, level] of [['pain.008.001.02', 'aviso'], ['pain.008.001.08', 'error']]) {
    const withId = (id) => message({ version })
      .replace('</MndtRltdInf>', `<AmdmntInfDtls><OrgnlMndtId>${id}</OrgnlMndtId></AmdmntInfDtls></MndtRltdInf>`);
    for (const bad of ['/A', 'A/', 'A//B']) {
      assert.deepEqual(run(withId(bad)).findings.map((f) => [f.level, f.field.split('/').at(-1)]), [[level, 'OrgnlMndtId']], version);
    }
    assert.deepEqual(run(withId('A/B')).findings, []);
  }
});

test('XML: declaración, instrucciones de proceso, atributos y nombres estrictos', () => {
  for (const xml of ['<?xml basura <<< ?><a/>', '<?xml version="1.0" encoding=UTF-8?><a/>', '<?xml?><a/>', '<?xml ?><a/>',
    '<?xml encoding="UTF-8"?><a/>', '<?xml version=1.0?><a/>', '<?xml version="1.0"encoding="UTF-8"?><a/>',
    '<?xml version="1.0" standalone="quizá"?><a/>', '<?xml version="1.0" otro="1"?><a/>', '<?xml version="1.0\'?><a/>']) {
    rejectsXml(xml, /Declaración XML/, 1);
  }
  for (const xml of ['<??><a/>', '<a><??></a>', '<? pi?><a/>', '<?1?><a/>', '<?pi"x"?><a/>', '<a/><?XML x?>']) rejectsXml(xml, /./);
  rejectsXml('<a xmlns:p="u" xmlns:q="u"\np:x="1" q:x="2"/>', /repetido/);
  for (const name of ['·', '-a', '.a', '\u0300a', 'a\u00a0', 'a×b', '\u2028', 'a:·']) rejectsXml(`<${name}/>`, /no válido/);
  rejectsXml('<a ·="1"/>', /no válido/);
  // Lo válido sigue entrando.
  for (const xml of [
    '<?xml version="1.0"?><a/>', "<?xml version='1.0' encoding='utf-8' standalone='no' ?><a/>",
    '<?xml\nversion = "1.0"\nencoding = "ISO-8859-1"\nstandalone="yes"\n?>\n<a/>', '<?xml-stylesheet href="x"?><a/>',
    '<?pi?><a><?otra ? > ?></a>', '<a xmlns:p="u" xmlns:q="v" p:x="1" q:x="2" x="3"/>', '<año·1-._ ñ="1"/>', '<𐐷a𐐷/>',
  ]) assert.ok(parseXml(xml), xml);
  const start = performance.now();
  for (const input of [`<?xml version="1.0"${' '.repeat(5e6)}x?><a/>`, `<?xml${'\n'.repeat(5e6)}`, `<${'𐐷'.repeat(2e6)}`, `<?${'a'.repeat(5e6)}`]) {
    assert.throws(() => parseXml(input), XmlError);
  }
  assert.ok(performance.now() - start < 3000);
});

test('un fichero bancario completo y correcto sigue sin hallazgos', () => {
  const party = (tag, name) => `<${tag}><Nm>${name}</Nm><PstlAdr><StrtNm>Calle Inventada</StrtNm><TwnNm>Villa</TwnNm><Ctry>ES</Ctry><AdrLine>Piso 1</AdrLine><AdrLine>Puerta 2</AdrLine></PstlAdr></${tag}>`;
  const agent = (tag, bic) => `<${tag}><FinInstnId><${bic}>ZZZZESZZXXX</${bic}></FinInstnId></${tag}>`;
  for (const version of ['pain.001.001.03', 'pain.001.001.09', 'pain.008.001.02', 'pain.008.001.08']) {
    const dd = version.startsWith('pain.008');
    const bic = /\.0(3|2)$/.test(version) ? 'BIC' : 'BICFI';
    const own = dd ? 'Cdtr' : 'Dbtr';
    const other = dd ? 'Dbtr' : 'Cdtr';
    const xml = message({ version })
      .replace('<?xml version="1.0" encoding="UTF-8"?>', '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>\n<!-- generado -->')
      .replace('<Document ', '<Document xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="urn:x x.xsd" ')
      .replace('</GrpHdr>', '<InitgPty><Nm>Presentador Ficticio</Nm><Id><OrgId><Othr><Id>B00000000</Id></Othr></OrgId></Id></InitgPty></GrpHdr>')
      .replace('<PmtInfId>L-1</PmtInfId>', '<PmtInfId>L-1</PmtInfId><PmtMtd>TRF</PmtMtd><BtchBookg>true</BtchBookg><PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf><ChrgBr>SLEV</ChrgBr>')
      .replace(`<${own}><Nm>Ordenante Ficticio</Nm></${own}>`, party(own, 'Ordenante Ficticio') + agent(`${own}Agt`, bic))
      .replace(`<${other}><Nm>`, `${agent(`${other}Agt`, bic)}<RmtInf><Ustrd>Cuota 1</Ustrd></RmtInf><${other}><Nm>`)
      .replace(/\n/g, '\r\n\t');
    const r = run(decodeXml(bytes(`\ufeff${xml}`)));
    assert.deepEqual(r.findings, [], version);
  }
});

test('csvCell: millones de espacios no desbordan la pila y la fórmula se sigue neutralizando', () => {
  const gap = ' '.repeat(10000000);
  assert.ok(csvCell(`x,${gap}=1`).includes(`${gap}'=1`));
  for (const space of ['\u00a0', '\v', '\u3000', '\ufeff', '" "']) assert.ok(csvCell(`a;${space}=1`).includes("'=1"), space);
});
