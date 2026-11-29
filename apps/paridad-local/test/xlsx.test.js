'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseFile } = require('../src/xlsx.js');
const { analyze } = require('../src/stats.js');
const { parsePayroll, MAX_ERRORS } = require('../src/csv.js');
const { csvCell } = require('../src/export.js');
const { zip, workbook, worksheet, sheetData, relationships, MAIN, REL } = require('./xlsx-build.js');

const HEADER = ['id', 'sexo', 'grupo', 'horas', 'salario_base'];
const ROW = [1, 'mujer', 'A', 1760, 20000];
const parse = (options) => parseFile(workbook(options));
const fixture = (name) => parseFile(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', name))));
const messages = (r) => r.errors.map((e) => `${e.line}:${e.column}: ${e.message}`).join('\n');
const ok = (r) => { assert.deepEqual(r.errors, []); return r; };
// Mensaje único de fichero rechazado.
const rejects = async (bytes, pattern) => {
  const r = await parseFile(bytes);
  assert.equal(r.people.length, 0);
  assert.match(messages(r), pattern);
};

test('detecta el tipo por el contenido: un CSV sigue su camino', async () => {
  const r = ok(await parseFile(Buffer.from('id;sexo;grupo;horas;salario_base\nPK;mujer;A;1;1.760')));
  assert.equal(r.sheet, undefined);
  assert.equal(r.people[0].amounts.salario_base, 1760);
});

test('las celdas numéricas no pasan por las reglas de texto; las de texto, sí', async () => {
  const r = ok(await parse({ rows: [[...HEADER, 'pagas_extra'], [1001, 'mujer', 2, 1.76, 37.125, 1760]] }));
  assert.deepEqual(r.people[0], { id: '1001', sex: 'mujer', group: '2', value: '', hours: 1.76, amounts: { salario_base: 37.125, pagas_extra: 1760 } });
  const text = await parse({ rows: [HEADER, [1, 'mujer', 'A', '1,760', '37.125']] });
  assert.match(messages(text), /^2:horas: .*ambiguos/);
  assert.equal(ok(await parse({ rows: [HEADER, [1, 'mujer', 'A', '1760', '37.125']] })).people[0].amounts.salario_base, 37125);
  assert.match(messages(await parse({ rows: [HEADER, [1, 'mujer', 'A', 1760, -1]] })), /2:salario_base: .*negativo/);
  assert.match(messages(await parse({ rows: [HEADER, [1, 'mujer', 'A', 0, 1]] })), /2:horas/);
  assert.match(messages(await parse({ rows: [HEADER, [1, 'mujer', 'A', 1760]] })), /2:salario_base: Importe vacío/);
  assert.match(messages(await parse({ rows: [HEADER, [1, 'mujer', 'A', 1760, '1\n2']] })), /salto de línea/);
});

test('códigos numéricos como texto fiel', async () => {
  const data = sheetData([HEADER]) + [
    '<c><v>12345678901234567890</v></c>', '<c s="1"><v>42</v></c>', '<c><v>1.5E+3</v></c>', '<c><v>1.1000000000000001</v></c>',
  ].map((id) => `<row>${id}${sheetData([ROW.slice(1)]).slice(5)}`).join('');
  const r = ok(await parse({ data, styles: '<numFmts><numFmt numFmtId="164" formatCode="00000"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs>' }));
  assert.deepEqual(r.people.map((p) => p.id), ['12345678901234567890', '00042', '1500', '1.1']);
  assert.match(messages(await parse({ rows: [HEADER, ROW, ['1', ...ROW.slice(1)]] })), /3:id: Código repetido/);
});

test('cadenas compartidas, texto enriquecido sin guías fonéticas, entidades y referencias omitidas', async () => {
  const strings = ['<si><t>id</t></si>', '<si><t>sexo</t></si>', '<si><t>grupo</t></si>', '<si><t>horas</t></si>', '<si><t>salario_base</t></si>',
    '<si><r><rPr><b/></rPr><t xml:space="preserve">I+D &amp; </t></r><r><t>&#x43;al<![CDATA[<idad>]]>_x0021_</t></r><rPh sb="0" eb="1"><t>FONÉTICA</t></rPh><phoneticPr fontId="0"/></si>'].join('');
  const header = [0, 1, 2, 3, 4].map((i) => `<c t="s"><v>${i}</v></c>`).join('');
  // Sin «r» en filas ni celdas; luego con referencias y huecos.
  const data = `<row>${header}</row><row><c><v>1</v></c><c t="str"><v>mujer</v></c><c t="s"><v>5</v></c><c><v>1</v></c><c><v>10</v></c></row>`
    + '<row r="7"><c r="A7"><v>2</v></c><c r="B7" t="inlineStr"><is><r><t>hom</t></r><r><t>bre</t></r></is></c><c r="C7" t="s"><v>5</v></c><c r="D7"><v>1</v></c><c r="E7" s="0"><v>2E1</v></c><c r="XFD7" s="0"/></row>'
    + '<row r="1048576" spans="1:1"><c r="XFD1048576"/></row>';
  const r = ok(await parse({ data, strings }));
  assert.deepEqual(r.people.map((p) => [p.sex, p.group, p.amounts.salario_base]),
    [['mujer', 'I+D & Cal<idad>!', 10], ['hombre', 'I+D & Cal<idad>!', 20]]);
});

test('prefijos de espacio de nombres, rutas absolutas y variante «strict»', async () => {
  for (const ns of [MAIN, 'http://purl.oclc.org/ooxml/spreadsheetml/main']) {
    const cell = (v) => `<x:c t="inlineStr"><x:is><x:t>${v}</x:t></x:is></x:c>`;
    const row = (values) => `<x:row>${values.map(cell).join('')}</x:row>`;
    const r = ok(await parseFile(zip({
      '_rels/.rels': relationships([['a', 'officeDocument', '/libro/principal.xml']]),
      'libro/principal.xml': `<x:workbook xmlns:x="${ns}" xmlns:q="${REL}"><x:sheets><x:sheet name="Única" sheetId="1" q:id="z"/></x:sheets></x:workbook>`,
      'libro/_rels/principal.xml.rels': relationships([['z', 'worksheet', '../libro/h.xml']]),
      'libro/h.xml': { data: `<x:worksheet xmlns:x="${ns}"><x:sheetData>${row(HEADER)}${row(ROW)}</x:sheetData></x:worksheet>`, method: 0 },
    })));
    assert.equal(r.sheet, 'Única');
    assert.equal(r.people.length, 1);
  }
});

test('primera hoja visible, avisos de hojas no leídas y de filas y columnas ocultas', async () => {
  const sheet = (name, id, state = '') => `<sheet name="${name}" sheetId="${id}" ${state} r:id="r${id}"/>`;
  const r = ok(await parse({
    rows: [HEADER], parts: {
      'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheet('Gráfico', 3)}${sheet('Secreta', 1, 'state="veryHidden"')}${sheet('Datos', 2)}${sheet('Más', 4)}</sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': relationships([['r1', 'worksheet', 'worksheets/no-existe.xml'], ['r2', 'worksheet', 'worksheets/sheet1.xml'], ['r3', 'chartsheet', 'c.xml'], ['r4', 'worksheet', 'x.xml']]),
      'xl/worksheets/sheet1.xml': worksheet(`${sheetData([HEADER])}<row r="2" hidden="1">${sheetData([ROW]).slice(5)}<row r="3" ht="0">${sheetData([[2, ...ROW.slice(1)]]).slice(5)}<row r="9" hidden="1"/>`,
        { before: '<cols><col min="3" max="16384" hidden="1"/></cols>' }),
    },
  }));
  assert.equal(r.sheet, 'Datos');
  assert.equal(r.people.length, 2);
  assert.deepEqual(r.warnings, [
    'No se han leído estas hojas: «Gráfico», «Secreta» (oculta), «Más».',
    'Hay filas ocultas o filtradas y se han incluido: 2, 3.',
    'Hay columnas ocultas y se han incluido: C («grupo»), D («horas»), E («salario_base»).',
  ]);
});

test('bloqueos con fila de Excel y columna', async () => {
  const styles = '<numFmts><numFmt numFmtId="164" formatCode="[h]:mm"/><numFmt numFmtId="165" formatCode="#,##0.00\\ [$€-C0A];[Red]\\-#,##0 &quot;días&quot;"/></numFmts>'
    + '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs>';
  const run = (cell, options = {}) => parse({
    data: `${sheetData([HEADER])}<row r="2">${sheetData([ROW.slice(0, 4)]).slice(5, -6)}${cell}</row>`, styles, ...options,
  });
  for (const [cell, pattern] of [
    ['<c t="e"><v>#N/A</v></c>', /error «#N\/A»/], ['<c t="e"><f>1/0</f><v>#DIV/0!</v></c>', /#DIV\/0!/],
    ['<c t="e"/>', /error «»/], ['<c t="b"><v>1</v></c>', /lógico/], ['<c s="1"><v>45000</v></c>', /fecha u hora/], ['<c s="2"><v>73.3</v></c>', /fecha u hora/],
    ['<c t="d"><v>2025-01-31</v></c>', /fecha u hora/], ['<c><f>1+1</f></c>', /sin|no tiene un valor/], ['<c><f>1+1</f><v></v></c>', /no tiene un valor/],
    ['<c t="str"><f>A1</f></c>', /no tiene un valor/], ['<c t="shared"><v>1</v></c>', /Tipo de celda/],
    ['<c><v>abc</v></c>', /no válido/], ['<c><v>1e999</v></c>', /no válido/], ['<c><v>0x10</v></c>', /no válido/],
    [`<c t="inlineStr"><is><t>${'9'.repeat(1001)}</t></is></c>`, /1000 caracteres/],
  ]) {
    const r = await run(cell);
    assert.equal(r.people.length, 0, cell);
    assert.equal(r.errors.length, 1, cell);
    assert.equal(r.errors[0].line, 2, cell);
    assert.equal(r.errors[0].column, 'columna E («salario_base»)', cell);
    assert.match(r.errors[0].message, pattern, cell);
  }
  ok(await run('<c s="3"><v>5</v></c>')); // un formato de moneda con corchetes y literales no es una fecha
  ok(await run('<c><f>2+3</f><v>5</v></c>'));
  const stale = { calc: '<calcPr fullCalcOnLoad="1"/>' };
  assert.match(messages(await run('<c><f>2+3</f><v>0</v></c>', stale)), /recalcular/);
  ok(await run('<c><v>5</v></c>', stale));
  // Una fórmula de texto vacía sí es un valor calculado.
  ok(await parse({ data: `${sheetData([[...HEADER, 'complemento:X']])}<row>${sheetData([ROW]).slice(5, -6)}<c t="str"><f>""</f><v></v></c></row>` }));
});

test('las celdas combinadas bloquean solo si tocan los datos', async () => {
  const run = (ref) => parse({ rows: [HEADER, ROW, [2, ...ROW.slice(1)]], after: `<mergeCells><mergeCell ref="${ref}"/></mergeCells>` });
  for (const [ref, row, column] of [['C2:C3', 2, 'C («grupo»)'], ['A1:B1', 1, 'A («id»)'], ['E3:E9', 3, 'E («salario_base»)'], ['A1:XFD1048576', 1, 'A («id»)']]) {
    const [error] = (await run(ref)).errors;
    assert.deepEqual([error.line, error.column], [row, `columna ${column}`], ref);
    assert.match(error.message, /combinadas/);
  }
  ok(await run('G1:H9'));
  ok(await run('A8:E9'));
});

test('datos fuera de la cabecera, columnas desconocidas y hoja vacía', async () => {
  assert.match(messages(await parse({ rows: [HEADER, [...ROW, 99]] })), /2:: Hay datos en columnas sin cabecera/);
  assert.match(messages(await parse({ rows: [[...HEADER, 'bonus'], ROW] })), /1:bonus: Columna no reconocida/);
  assert.match(messages(await parse({ data: `<row r="4">${sheetData([['Nómina']]).slice(5)}${sheetData([HEADER, ROW])}` })), /4:Nómina: Columna no reconocida/);
  const empty = await parse({ data: '' });
  assert.equal(empty.sheet, 'Hoja1');
  assert.match(messages(empty), /cabecera y al menos una fila/);
});

test('productores independientes: openpyxl, XlsxWriter y LibreOffice', async () => {
  const a = ok(await fixture('openpyxl.xlsx'));
  assert.equal(a.sheet, 'Nómina 2025');
  assert.equal(a.warnings.length, 3);
  assert.deepEqual(a.people.map((p) => p.id), ['00042', '00043', 'A-3', '1004']);
  assert.equal(a.people[0].group, 'I+D & <Calidad>');
  assert.deepEqual(a.people[0].amounts, { salario_base: 37.125, pagas_extra: 1.76, 'complemento:antiguedad': 0 });
  assert.deepEqual(a.people[2].amounts.salario_base, 20000.5);
  const b = ok(await fixture('xlsxwriter.xlsx'));
  assert.deepEqual(b.people.map((p) => p.group), ['Ventas "norte" & sur', 'Ventas _x000D_']);
  assert.match(messages(await fixture('xlsxwriter-formula.xlsx')), /2:columna E \(«salario_base»\): .*recalcular/);
  const c = ok(await fixture('libreoffice.xlsx'));
  assert.deepEqual(c.warnings, ['No se han leído estas hojas: «Otra».']);
  assert.deepEqual(c.people.map((p) => [p.id, p.group, p.hours, p.amounts.salario_base]), [['7', 'Almacén', 1760, 18000], ['8', 'Almacén', 1760, 20000.5]]);
  const d = await fixture('libreoffice-bloqueos.xlsx');
  assert.deepEqual(d.errors.map((e) => `${e.line}${e.column.split(' ')[1]}`), ['2C', '2D', '2E', '3D', '4C', '5C']);
  assert.match(messages(await fixture('libreoffice.xls')), /\.xls\)/);
  assert.match(messages(await fixture('libreoffice-cifrado.xlsx')), /contraseña/);
});

test('ZIP corrupto, cifrado, ZIP64 u otro formato: mensaje claro', async () => {
  const good = workbook({ rows: [HEADER, ROW] });
  ok(await parseFile(good));
  await rejects(good.subarray(0, good.length - 30), /dañado/);
  await rejects(Buffer.from('PK\x03\x04basura'), /dañado/);
  await rejects(Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(100)]), /dañado/);
  const flipped = Buffer.from(good);
  flipped[flipped.indexOf('xl/worksheets/sheet1.xml') + 40] ^= 0xff;
  await rejects(flipped, /dañado|XML no válido/);
  const part = (options) => workbook({ rows: [HEADER], parts: { 'xl/worksheets/sheet1.xml': { data: worksheet(sheetData([HEADER, ROW])), ...options } } });
  ok(await parseFile(part({})));
  await rejects(part({ crc: 1 }), /dañado/);
  await rejects(part({ method: 0, crc: 1 }), /dañado/);
  await rejects(part({ unpacked: 5 }), /dañado/);
  await rejects(part({ method: 12 }), /compresión/);
  await rejects(part({ flags: 1 }), /cifrado/);
  const patch = (offset, value, size = 4) => {
    const copy = Buffer.from(good);
    copy.writeUIntLE(value, copy.length - 22 + offset, size);
    return copy;
  };
  await rejects(patch(16, 0xffffffff), /ZIP64/);
  await rejects(patch(10, 0xffff, 2), /ZIP64/);
  await rejects(patch(16, 7), /dañado/);
  const locator = Buffer.alloc(20);
  locator.writeUInt32LE(0x07064b50);
  await rejects(Buffer.concat([good.subarray(0, -22), locator, good.subarray(-22)]), /ZIP64/);
  await rejects(zip({ mimetype: 'application/vnd.oasis.opendocument.spreadsheet', 'content.xml': '<a/>' }), /no es un libro \.xlsx/);
  await rejects(zip({}), /no es un libro \.xlsx/);
  await rejects(zip(Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`p${i}`, '']))), /2000 archivos/);
  await rejects(Buffer.from('d0cf11e0a1b11ae10000', 'hex'), /\.xls/);
});

test('XML hostil o estructura inesperada', async () => {
  const sheet = (xml) => workbook({ sheet: xml });
  await rejects(sheet(`<!DOCTYPE x [<!ENTITY a "aaaa">]>${worksheet('')}`), /DOCTYPE/);
  await rejects(sheet(`<worksheet xmlns="${MAIN}"><sheetData>`), /XML no válido/);
  await rejects(sheet(worksheet('<row><c><v>&otra;</v></c></row>')), /Entidad no admitida/);
  await rejects(sheet(Buffer.from([0x3c, 0xff, 0x3e])), /dañado/);
  await rejects(sheet(worksheet('', { after: '<a/>'.repeat(500001) })), /demasiados elementos/);
  for (const data of [
    '<row r="2"/><row r="2"/>', '<row r="3"/><row r="2"/>', '<row r="1048577"/>', '<row r="1"><c r="A2"><v>1</v></c></row>',
    '<row><c r="B1"/><c r="A1"/></row>', '<row><c r="XFE1"/></row>', '<row><c r="1A"/></row>', '<row><c><v>1</v><v>2</v></c></row>',
    '<row><c>7</c></row>', '<row><otra/></row>', '<otra/>', '<row><c t="s"><v>3</v></c></row>', '<row><c t="inlineStr"><v>3</v></c></row>',
    '<row><c t="inlineStr"><is><otra><t>x</t></otra></is></c></row>',
  ]) await rejects(sheet(worksheet(data)), /dañado/);
  await rejects(sheet(`<worksheet xmlns="${MAIN}"><sheetData/><sheetData/></worksheet>`), /dañado/);
});

test('límites: descompresión, columnas, filas y cadenas', async () => {
  // La cabecera ZIP miente sobre el tamaño: se mide mientras se descomprime.
  const bomb = workbook({ rows: [HEADER], parts: { 'xl/worksheets/sheet1.xml': { data: Buffer.alloc(101 * 1024 * 1024, 32), unpacked: 10 } } });
  assert.ok(bomb.length < 1024 * 1024);
  await rejects(bomb, /100 MB/);
  // Dos partes que solo juntas superan el límite.
  const half = Buffer.alloc(60 * 1024 * 1024, 32);
  const strings = Buffer.concat([Buffer.from(`<sst xmlns="${MAIN}">`), half, Buffer.from('</sst>')]);
  await rejects(workbook({ rows: [HEADER], strings: '', parts: { 'xl/sharedStrings.xml': strings, 'xl/worksheets/sheet1.xml': half } }), /100 MB/);

  // Una referencia lejana no reserva una cuadrícula: solo produce un error, y al momento.
  const t = performance.now();
  const far = await parse({ data: `${sheetData([HEADER, ROW])}<row r="1048576"><c r="XFD1048576"><v>1</v></c></row>` });
  assert.match(messages(far), /1048576:columna XFD: .*200 columnas/);
  assert.ok(performance.now() - t < 500);

  const rows = (n) => `${sheetData([HEADER])}${Array.from({ length: n }, (_, i) => `<row>${sheetData([[i, ...ROW.slice(1)]]).slice(5)}`).join('')}`;
  assert.equal(ok(await parse({ data: rows(50000) })).people.length, 50000);
  await rejects(workbook({ data: rows(50001) }), /50\.000 filas/);
  await rejects(workbook({ rows: [HEADER], strings: '<si/>'.repeat(500001) }), /demasiadas cadenas/);
  const many = await parse({ data: '<row><c t="b"><v>1</v></c></row>'.repeat(1500) });
  assert.equal(many.errors.length, 1000);
});

test('10 000 filas de .xlsx en menos de 2 s', async () => {
  const bytes = workbook({
    rows: [[...HEADER, 'pagas_extra', 'complemento:A', 'extrasalarial:B'], ...Array.from({ length: 10000 }, (_, i) =>
      [`p${i}`, i % 2 ? 'mujer' : 'hombre', `G${i % 30}`, 1000 + (i % 700), 20000.5 + (i % 5000), 100, i % 3 ? 100 : 0, 0])],
  });
  const t = performance.now();
  const a = analyze(ok(await parseFile(bytes)));
  assert.equal(a.rowCount, 10000);
  assert.ok(performance.now() - t < 2000, `${performance.now() - t} ms`);
});

test('revisión independiente de la v0.2: casos hostiles y de formato', async () => {
  const sheets = Array.from({ length: 20000 }, (_, i) => `<sheet name="h${i}" sheetId="${i + 1}" r:id="no"/>`).join('');
  const links = Array.from({ length: 20000 }, (_, i) => [`x${i}`, 'worksheet', 'worksheets/sheet1.xml']);
  const start = Date.now();
  await rejects(workbook({ rows: [HEADER, ROW], parts: {
    'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relationships(links),
  } }), /ninguna hoja/);
  assert.ok(Date.now() - start < 2000);

  // Un segundo sheetData de otro espacio de nombres no aporta personas.
  const foreign = worksheet(sheetData([HEADER, ROW])).replace('</worksheet>',
    `<z:sheetData xmlns:z="urn:z"><z:row r="3">${sheetData([['FANTASMA', ...ROW.slice(1)]]).slice(5, -6).replace(/<(\/?)(?=[a-z])/g, '<$1z:')}</z:row></z:sheetData></worksheet>`);
  await rejects(workbook({ sheet: foreign }), /dañado/);

  const dated = (styles, s) => parse({ data: sheetData([HEADER]) + `<row>${sheetData([ROW.slice(0, 4)]).slice(5, -6)}<c s="${s}"><v>45000</v></c></row>`, styles });
  for (const code of ['WW', 'Q']) {
    assert.match(messages(await dated(`<numFmts><numFmt numFmtId="164" formatCode="${code}"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs>`, 1)), /fecha/);
  }
  assert.match(messages(await dated('<cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs>', 1)), /no define/);
  assert.match(messages(await dated(undefined, 7)), /no define/);

  await rejects(workbook({ rows: [HEADER, ROW], after: `<mergeCells><mergeCell ref="${'A1:'.repeat(5)}"/></mergeCells>` }), /dañado/);

  const attributes = Array.from({ length: 100 }, (_, i) => `a${i}="1"`).join(' ');
  await rejects(workbook({ rows: [HEADER, ROW], after: `<x ${attributes}/>`.repeat(21000) }), /demasiados elementos o atributos/);
  // Un libro legítimo con 60.000 estilos de muchos atributos se sigue leyendo.
  const xf = '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1" indent="1" textRotation="0" shrinkToFit="0" readingOrder="1"/></xf>';
  ok(await parse({ rows: [HEADER, ROW], styles: `<cellXfs>${xf.repeat(60000)}</cellXfs>` }));

  const many = await parsePayroll(`id;sexo;grupo;horas;salario_base\n${'x;x;;x;x\n'.repeat(3000)}`);
  assert.ok(many.errors.length >= MAX_ERRORS && many.errors.length < MAX_ERRORS + 10);

  const cell = csvCell('complemento:Plus\n=HYPERLINK("http://example.invalid")');
  assert.ok(!/[\r\n][\s"]*[=+\-@]/.test(cell), cell);
});
