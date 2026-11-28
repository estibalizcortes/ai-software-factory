// Recorrido completo en un navegador real, abriendo index.html desde disco. Requiere Playwright.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { parsePayroll } = require('../src/csv.js');

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const shots = process.env.E2E_OUTPUT; // opcional: carpeta para capturas y PDF

const upload = (page, content, name = 'nomina.csv') =>
  page.setInputFiles('#fichero', { name, mimeType: 'text/csv', buffer: Buffer.from(content) });
const text = (page, selector) => page.locator(selector).innerText();
async function downloaded(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return fs.readFileSync(await file.path(), 'utf8');
}

(async () => {
  const browser = await chromium.launch();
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

  assert.deepEqual(requests.filter((u) => !/^(file|blob|data):/.test(u)), []);
  assert.deepEqual(problems, []);
  ok('sin peticiones de red ni errores de consola en todo el recorrido');

  const blocked = await page.evaluate(() => fetch('https://example.com/').then(() => 'enviado', () => 'bloqueado'));
  assert.equal(blocked, 'bloqueado');
  assert.ok(problems.some((p) => p.includes('Content Security Policy')));
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  ok('la CSP bloquea cualquier envío y no se guarda nada en el navegador');

  await browser.close();
  console.log(`${step} comprobaciones superadas`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
