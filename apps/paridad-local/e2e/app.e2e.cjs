// Recorrido completo en un navegador real, abriendo index.html desde disco. Requiere Playwright.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');
const engine = process.env.E2E_BROWSER || 'chromium'; // la CI repite el recorrido en firefox y webkit
const { parsePayroll } = require('../src/csv.js');
const { workbook } = require('../test/xlsx-build.js');

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const shots = process.env.E2E_OUTPUT; // opcional: carpeta para capturas y PDF

const upload = (page, content, name = 'nomina.csv') =>
  page.setInputFiles('#fichero', { name, mimeType: 'text/csv', buffer: Buffer.from(content) });
const fixture = (name) => fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', name));
// La lectura de un .xlsx es asíncrona: se espera a que aparezca el texto.
const shows = (page, selector, pattern) => page.locator(selector).filter({ hasText: pattern }).waitFor();
const text = (page, selector) => page.locator(selector).innerText();
async function downloaded(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return fs.readFileSync(await file.path(), 'utf8');
}

(async () => {
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 }, locale: 'es-ES' });
  const page = await context.newPage();
  const problems = [];
  const requests = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  page.on('request', (r) => requests.push(r.url()));
  let step = 0;
  const ok = (name) => console.log(`ok ${++step} - ${name}`);

  await page.goto(pageUrl);
  assert.equal(await page.locator('#resultados').isVisible(), false);
  await page.focus('#ejemplo');
  await page.keyboard.press('Enter');
  await page.locator('#resultados').waitFor();
  assert.match(await text(page, '#estado'), /124 personas/);
  assert.match(await text(page, '#cifras'), /5 %/);
  assert.equal(await page.locator('#indicadores table').count(), 4);
  assert.ok(await page.locator('.flag.legal').count() >= 1);
  assert.doesNotMatch(await page.locator('#documento').textContent(), /-0,00 %/);
  ok('carga el ejemplo con teclado desde file:// y muestra indicadores y avisos');

  const unlabelled = await page.$$eval('input, select, textarea', (nodes) => nodes.filter((n) => !n.labels.length).map((n) => n.id));
  assert.deepEqual(unlabelled, []);
  const names = await page.$$eval('textarea', (nodes) => nodes.map((n) => n.labels[0].textContent));
  assert.equal(new Set(names).size, names.length);
  assert.equal(await page.locator('table:not(:has(caption))').count(), 0);
  ok('todos los controles tienen etiqueta y las tablas título');

  if (shots) await page.screenshot({ path: path.join(shots, 'escritorio.png') });

  const note = 'Complemento ligado a turnos nocturnos según convenio.';
  await page.locator('.flag textarea').first().fill(note);
  await page.fill('#plantilla-total', '60');
  await page.locator('#plantilla-total').dispatchEvent('change');
  assert.match(await text(page, '#cifras'), /25 %/);
  assert.match(await text(page, '#obligaciones'), /no coincide/);
  await page.fill('#plantilla-total', '124');
  await page.locator('#plantilla-total').dispatchEvent('change');
  assert.equal(await page.locator('.flag textarea').first().inputValue(), note);
  ok('la plantilla cambia el umbral y la justificación se conserva');

  await page.locator('.flag textarea').first().fill(`${note}\nSegundo párrafo.`);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.flag p.print-only').first().evaluate((n) => getComputedStyle(n).whiteSpace), 'pre-wrap');
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.flag textarea').first().fill(note);

  await page.selectOption('#agrupacion', '1');
  assert.equal(await page.locator('#tablas-registro > div:visible').count(), 1);
  assert.match(await text(page, '#tablas-registro > div:visible caption'), /Grupo o puesto/);
  ok('el selector muestra una agrupación del registro');

  const csv = await downloaded(page, '#exportar');
  assert.match(csv, /^﻿?Agrupación;Nombre;Concepto/);
  assert.ok(csv.split('\r\n').length > 100);
  const template = await downloaded(page, '#plantilla');
  assert.deepEqual(parsePayroll(template).errors, []);
  ok('exporta el registro y la plantilla descargada es válida');

  await page.fill('#persona', 'E0001');
  await page.fill('#fecha-solicitud', '2026-11-28');
  await page.click('#solicitud button');
  assert.match(await text(page, '#respuesta'), /28\/01\/2027/);
  await page.fill('#persona', 'NO-EXISTE');
  assert.equal(await text(page, '#respuesta'), '');
  await page.click('#solicitud button');
  assert.match(await text(page, '#respuesta'), /No existe/);
  await page.fill('#persona', 'E0001');
  await page.click('#solicitud button');
  ok('prepara la respuesta con su plazo y retira la desfasada');

  await page.fill('#empresa', 'Ficticia SL');
  await page.click('#solicitud button');
  await page.emulateMedia({ media: 'print' });
  const registerTables = await page.locator('#tablas-registro > div').count();
  assert.equal(await page.locator('#tablas-registro > div:visible').count(), registerTables);
  assert.equal(await page.locator('textarea:visible').count(), 0);
  assert.equal(await page.locator('#solicitudes').isVisible(), false);
  assert.match(await text(page, '#portada'), /Ficticia SL/);
  assert.equal(await page.getByText(note).filter({ visible: true }).count(), 1);
  if (shots) await page.pdf({ path: path.join(shots, 'informe.pdf'), preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => { window.print = () => { window.printed = document.body.className; }; });
  await page.getByRole('button', { name: 'Imprimir solo la respuesta' }).click();
  assert.equal(await page.evaluate(() => window.printed), 'print-response');
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('#documento').isVisible(), false);
  assert.equal(await page.locator('.letter').isVisible(), true);
  assert.equal(await page.locator('.warning:visible').count(), 0);
  if (shots) await page.pdf({ path: path.join(shots, 'respuesta.pdf'), preferCSSPageSize: true });
  await page.evaluate(() => document.body.classList.remove('print-response'));
  await page.emulateMedia({ media: 'screen' });
  ok('la impresión incluye todo el registro y la respuesta se imprime sola');

  await page.setViewportSize({ width: 375, height: 800 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 375, `desbordamiento horizontal: ${width}px`);
  if (shots) await page.screenshot({ path: path.join(shots, 'movil.png') });
  ok('sin desbordamiento horizontal a 375 px');

  page.once('dialog', (d) => d.dismiss());
  await page.click('#borrar');
  assert.equal(await page.locator('#resultados').isVisible(), true);
  page.once('dialog', (d) => d.accept());
  await page.click('#borrar');
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await page.locator('table, #personas option, #agrupacion option, #respuesta *').count(), 0);
  assert.deepEqual(await page.$$eval('#resultados input', (nodes) => nodes.map((n) => n.value).filter(Boolean)), []);
  ok('borrar pide confirmación si hay justificaciones y elimina los datos de la página');

  const header = 'id;sexo;grupo;horas;salario_base';
  const payload = '<img src=x onerror=window.__xss=1>';
  await upload(page, `${header}\n${payload};mujer;${payload};1;10\nb;hombre;B;1;20\n`);
  await page.locator('#resultados').waitFor();
  assert.equal(await page.locator('main img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.match(await text(page, '#indicadores'), /<img src=x/);
  ok('el contenido del fichero se muestra como texto');

  await upload(page, `${header}\na;mujer;A;0;10\n`);
  await page.locator('#errores li').waitFor();
  assert.match(await text(page, '#errores'), /Línea 2, horas/);
  assert.equal(await page.locator('#resultados').isVisible(), false);
  ok('un fichero erróneo muestra fila y columna y retira los resultados anteriores');

  await upload(page, Buffer.from(`${header}\na;mujer;Almac\xe9n;1;10\nb;hombre;B;1;20\n`, 'latin1'));
  await page.locator('#resultados').waitFor();
  assert.match(await text(page, '#indicadores'), /Almacén/);
  ok('lee un CSV en Windows-1252');

  const columns = ['id', 'sexo', 'grupo', 'horas', 'salario_base'];
  await page.setViewportSize({ width: 1280, height: 900 });
  await upload(page, fixture('openpyxl.xlsx'), 'nomina.xlsx');
  await shows(page, '#estado', '4 personas');
  assert.match(await text(page, '#lectura'), /Hoja leída: «Nómina 2025»/);
  assert.match(await text(page, '#lectura'), /«Notas» \(oculta\), «Resumen»/);
  assert.match(await text(page, '#lectura'), /filas ocultas.*4/);
  assert.match(await text(page, '#lectura'), /columnas ocultas.*G/);
  assert.equal(await page.locator('#lectura').getAttribute('role'), 'status');
  assert.equal(await page.locator('#lectura ul').isVisible(), true);
  assert.equal(await text(page, '#errores'), '');
  assert.match(await text(page, '#indicadores'), /I\+D & <Calidad>/);
  await page.fill('#persona', '00042');
  await page.click('#solicitud button');
  assert.match(await text(page, '#respuesta'), /37,13/);
  if (shots) await page.screenshot({ path: path.join(shots, 'xlsx.png') });
  await upload(page, fixture('libreoffice.xlsx'), 'sin-extension');
  await shows(page, '#estado', '2 personas');
  assert.match(await text(page, '#lectura'), /«Datos»[\s\S]*«Otra»/);
  assert.equal(await text(page, '#respuesta'), '');
  ok('abre .xlsx de openpyxl y LibreOffice por su contenido, con la hoja leída y sus avisos');

  await upload(page, fixture('libreoffice-bloqueos.xlsx'), 'errores.xlsx');
  await shows(page, '#errores', 'No se ha calculado nada');
  assert.match(await text(page, '#errores'), /Fila 2, columna D \(«horas»\): La celda contiene el error «#DIV\/0!»/);
  assert.match(await text(page, '#errores'), /Fila 5, columna C \(«grupo»\): Celdas combinadas/);
  assert.match(await text(page, '#lectura'), /«Datos»/);
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await page.locator('table').count(), 0);
  await upload(page, workbook({ rows: [columns, [1, 'mujer', 'A', 0, 10]] }), 'horas.xlsx');
  await shows(page, '#errores', 'Fila 2, horas');
  const bomb = workbook({ rows: [columns], parts: { 'xl/worksheets/sheet1.xml': { data: Buffer.alloc(101 * 1024 * 1024, 32), unpacked: 10 } } });
  for (const [content, expected] of [
    [fixture('libreoffice.xls'), 'antiguo'],
    [fixture('libreoffice-cifrado.xlsx'), 'contraseña'],
    [fixture('openpyxl.xlsx').subarray(0, 3000), 'dañado'],
    [workbook({ rows: [columns], parts: { 'xl/worksheets/sheet1.xml': { data: '<a/>', crc: 1 } } }), 'dañado'],
    [bomb, '100 MB'],
    [Buffer.alloc(20 * 1024 * 1024 + 1), '20 MB'],
  ]) {
    await upload(page, content, 'malo.xlsx');
    await shows(page, '#errores', expected);
    assert.equal(await text(page, '#lectura'), '');
    assert.equal(await page.locator('#errores li').count(), 1);
  }
  await upload(page, `${columns.join(';')}\na;mujer;A;1;10\nb;hombre;A;1;20\n`);
  await shows(page, '#estado', '2 personas');
  assert.equal(await text(page, '#errores') + await text(page, '#lectura'), '');
  ok('los .xlsx erróneos u hostiles indican el problema y retiran resultados y avisos anteriores');

  const hostile = '<img src=x onerror=window.__xss=1>';
  const escaped = hostile.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const long = 'x'.repeat(300);
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  await page.setViewportSize({ width: 375, height: 800 });
  await upload(page, workbook({
    rows: [columns, [1, 'mujer', hostile, 1, 10], [2, 'hombre', 'B', 1, 20]],
    parts: { 'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${escaped}" sheetId="1" r:id="rId1"/><sheet name="${long}" sheetId="2" r:id="rId9"/></sheets></workbook>` },
  }), 'hostil.xlsx');
  await shows(page, '#estado', '2 personas');
  assert.match(await text(page, '#lectura'), /<img src=x/);
  assert.match(await text(page, '#indicadores'), /<img src=x/);
  assert.equal(await page.locator('main img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
  if (shots) await page.screenshot({ path: path.join(shots, 'xlsx-movil.png') });
  await upload(page, workbook({ rows: [[...columns, long], [1, 'mujer', 'A', 1, 10, 1]] }), 'ancho.xlsx');
  await shows(page, '#errores', 'no reconocida');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
  await page.setViewportSize({ width: 1280, height: 900 });
  ok('el .xlsx se muestra como texto y no desborda a 375 px');

  // 30 complementos con nombres largos sin espacios; «Idiomas» solo lo percibe un hombre.
  const extras = Array.from({ length: 30 }, (_, i) => `Complemento${i}${'x'.repeat(i ? 0 : 150)}deConvenio`);
  const many = [[...columns, ...extras.map((n) => `complemento:${n}`), 'complemento:Idiomas', 'extrasalarial:Idiomas'].join(';'),
    ...Array.from({ length: 8 }, (_, i) => [`p${i}`, i < 4 ? 'mujer' : 'hombre', 'G'.repeat(120), 1000, 20000,
      ...extras.map(() => 100), i === 4 ? 700 : 0, i < 2 ? 40 : 0].join(';'))].join('\n');
  await page.setViewportSize({ width: 375, height: 800 });
  await upload(page, many);
  await shows(page, '#estado', '8 personas');
  await page.fill('#persona', 'p0');
  await page.click('#solicitud button');
  const means = page.locator('.letter table').nth(1);
  // Total, salario base, 2 filas de suma, 31 complementos y 1 extrasalarial.
  assert.equal(await means.locator('tbody tr').count(), 36);
  const cells = (name) => means.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name, exact: true }) })
    .evaluateAll((rows) => rows.map((r) => [...r.cells].map((c) => c.textContent.replace(/\s/g, ' '))));
  assert.deepEqual(await cells('Salario base'),
    [['Salario base', '4', '20.000,00 €', '20,00 €', '4', '20.000,00 €', '20,00 €']]);
  assert.deepEqual((await cells('Idiomas'))[0], ['Idiomas', '0', '—', '—', '1', '700,00 €', '0,70 €']);
  assert.equal((await cells(extras[29])).length, 1);
  ok('CA22: la respuesta desglosa cada concepto por sexo, anual y por hora, con «—» sin perceptores');

  assert.deepEqual(await page.locator('#respuesta .warning li').allTextContents(),
    ['Idiomas: 1 hombre', 'Percepciones extrasalariales (suma): 2 mujeres (1 sin contar a quien solicita)',
      'Idiomas (extrasalarial): 2 mujeres (1 sin contar a quien solicita)']);
  // Art. 10.2: por quién puede pedirse la aclaración y desde cuándo corren los quince días.
  assert.match(await text(page, '.letter'), /personalmente o a través de tus representantes, aclaraciones/);
  assert.match(await text(page, '.letter'), /quince días desde la recepción de la solicitud de aclaración/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
  if (shots) await page.screenshot({ path: path.join(shots, 'respuesta-movil.png'), fullPage: true });
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.body.classList.add('print-response'));
  assert.equal(await page.locator('#respuesta .warning').isVisible(), false);
  assert.equal(await page.locator('.letter').isVisible(), true);
  // Ancho útil de un A4 apaisado con 12 mm de margen: 273 mm, unos 1032 px.
  await page.setViewportSize({ width: 1032, height: 700 });
  const overflow = await page.$$eval('.letter table', (nodes) => nodes.map((n) => n.getBoundingClientRect().right
    - n.closest('.letter').getBoundingClientRect().right));
  assert.ok(overflow.every((px) => px <= 0), `la tabla se sale de la carta: ${overflow}`);
  if (shots) await page.pdf({ path: path.join(shots, 'respuesta-complementos.pdf'), preferCSSPageSize: true });
  await page.evaluate(() => document.body.classList.remove('print-response'));
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 1280, height: 900 });
  ok('CA23: el aviso nombra concepto y sexo, no se imprime y la carta con muchos complementos no desborda');

  await upload(page, [columns.join(';'), 'a;mujer;A;1;20000', 'b;mujer;A;1;30000', 'c;mujer;A;1;31000'].join('\n'));
  await shows(page, '#estado', '3 personas');
  await page.fill('#persona', 'a');
  await page.click('#solicitud button');
  assert.deepEqual(await page.locator('#respuesta .warning li').allTextContents(),
    ['Retribución total: 3 mujeres (2 sin contar a quien solicita)', 'Salario base: 3 mujeres (2 sin contar a quien solicita)']);
  ok('CA23: tres personas contando a quien solicita también avisan');

  const duties = async (headcount) => {
    await page.fill('#plantilla-total', String(headcount));
    await page.locator('#plantilla-total').dispatchEvent('change');
    return text(page, '#obligaciones');
  };
  const small = await duties(49);
  assert.match(small, /al menos una vez al año.*procedimiento.*art\. 10\.3/);
  assert.doesNotMatch(small, /art\. 11|indicador g/);
  const triennial = /cada tres años, respecto de los tres años anteriores/;
  for (const [headcount, period] of [[50, triennial], [149, triennial], [150, triennial], [249, triennial],
    [250, /cada año, respecto del año natural anterior/]]) {
    const list = await duties(headcount);
    assert.equal(/periodo que cubre el primer informe está por confirmar/.test(list), headcount >= 150 && headcount < 250, `${headcount}`);
    assert.match(list, /art\. 10\.3/);
    assert.match(list, period);
    assert.match(list, /indicador g\).*todas las personas trabajadoras y a su representación legal.*art\. 11\.4/);
  }
  ok('CA24: el panel recuerda los arts. 10.3, 11.3 y 11.4 según la plantilla');

  await upload(page, fixture('openpyxl.xlsx'), 'nomina.xlsx');
  await shows(page, '#estado', '4 personas');
  await page.click('#borrar');
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await text(page, '#lectura'), '');
  // Mientras se descomprime, el usuario pide el ejemplo: la lectura atrasada no lo pisa.
  await page.evaluate(async (base64) => {
    const input = document.getElementById('fichero');
    const files = new DataTransfer();
    files.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'lento.xlsx'));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    document.getElementById('ejemplo').click();
    await globalThis.Paridad.parseFile(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
    await new Promise((resolve) => setTimeout(resolve, 200));
  }, fixture('openpyxl.xlsx').toString('base64'));
  assert.match(await text(page, '#estado'), /124 personas/);
  assert.equal(await text(page, '#lectura'), '');
  ok('borrar retira los avisos y una lectura atrasada no pisa la acción posterior');

  const large = workbook({ rows: [columns, ...Array.from({ length: 10000 }, (_, i) => [`p${i}`, i % 2 ? 'mujer' : 'hombre', `G${i % 30}`, 1760, 20000.5 + i])] });
  await page.fill('#plantilla-total', '60'); // con foco al cargar: no debe fallar mientras no hay datos
  const started = Date.now();
  await upload(page, large, 'grande.xlsx');
  await shows(page, '#estado', '10000 personas');
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 2000, `${elapsed} ms`);
  ok(`10 000 filas de .xlsx leídas y mostradas en ${elapsed} ms`);

  assert.deepEqual(requests.filter((u) => !/^(file|blob|data):/.test(u)), []);
  assert.deepEqual(problems, []);
  ok('sin peticiones de red ni errores de consola en todo el recorrido');

  // El evento es igual en los tres motores (el texto de la consola, no) y prueba que bloquea la CSP.
  const blocked = await page.evaluate(() => new Promise((resolve) => {
    let directive = 'sin evento de la CSP';
    document.addEventListener('securitypolicyviolation', (e) => { directive = e.violatedDirective; }, { once: true });
    fetch('https://example.com/').then(() => resolve('enviado'), () => setTimeout(() => resolve(directive), 200));
  }));
  assert.equal(blocked, 'connect-src');
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  ok('la CSP bloquea cualquier envío y no se guarda nada en el navegador');

  await browser.close();
  console.log(`${step} comprobaciones superadas`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
