// Recorrido completo en un navegador real, abriendo index.html desde disco. Requiere Playwright.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');
const engine = process.env.E2E_BROWSER || 'chromium'; // la CI repite el recorrido en firefox y webkit
const { message, transfer, debit, bulk } = require('../test/fixtures.js');

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const shots = process.env.E2E_OUTPUT; // opcional: carpeta para capturas y PDF

const upload = (page, content, name = 'remesa.xml') =>
  page.setInputFiles('#fichero', { name, mimeType: 'text/xml', buffer: Buffer.from(content) });
const text = (page, selector) => page.locator(selector).innerText();
async function downloaded(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return fs.readFileSync(await file.path(), 'utf8');
}
const noResults = async (page) => {
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await page.locator('#resultados table, #resumen *, #hallazgos *, #operaciones *').count(), 0);
  assert.equal(await page.locator('#veredicto').textContent(), '');
};
const fits = async (page, what) => {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 375, `desbordamiento horizontal (${what}): ${width}px`);
};

(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 }, locale: 'es-ES' });
  const page = await context.newPage();
  const problems = [];
  const requests = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  context.on('request', (r) => requests.push(r.url()));
  let step = 0;
  const ok = (name) => console.log(`ok ${++step} - ${name}`);

  await page.goto(pageUrl);
  await noResults(page);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
  await page.focus('#ejemplo');
  await page.keyboard.press('Enter');
  await page.locator('#resultados').waitFor();
  assert.match(await text(page, '#estado'), /5 operaciones, 3 errores y 2 avisos/);
  assert.match(await text(page, '#veredicto'), /Revisa antes de enviar: 3 errores y 2 avisos/);
  const summary = await text(page, '#resumen');
  for (const expected of [/pain\.001\.001\.09/, /Asociacion Ejemplo Ficticio/, /5 en 2 lotes/, /3\.675,95 EUR/]) assert.match(summary, expected);
  assert.equal(await page.locator('#hallazgos tbody tr').count(), 5);
  assert.match(await text(page, '#hallazgos tbody tr >> nth=0'), /Lote 1, operación 2 \(EndToEndId: NOMINA-002\)[\s\S]*Error[\s\S]*mod 97/);
  assert.equal(await page.locator('#operaciones tbody tr').count(), 5);
  ok('revisa el ejemplo ficticio con el teclado desde file://');

  assert.deepEqual(await page.$$eval('input', (nodes) => nodes.filter((n) => !n.labels.length).map((n) => n.id)), []);
  assert.equal(await page.locator('table:not(:has(caption))').count(), 0);
  assert.equal(await page.locator('thead th:not([scope="col"]), tbody th:not([scope="row"])').count(), 0);
  assert.equal(await page.locator('#errores[role="alert"], #estado[role="status"]').count(), 2);
  assert.equal(await page.getAttribute('html', 'lang'), 'es');
  ok('controles etiquetados, tablas con título y cabeceras, estado y errores anunciados');

  if (shots) await page.screenshot({ path: path.join(shots, 'escritorio.png'), fullPage: true });

  const operations = await downloaded(page, '#csv-operaciones');
  assert.match(operations, /^\ufeffLote;Operación;EndToEndId;Beneficiario;IBAN;Importe;/);
  assert.match(operations, /1;1;NOMINA-001;Persona Ficticia Uno;ES2299990000000000000002;1250,00;EUR;/);
  const findings = await downloaded(page, '#csv-hallazgos');
  assert.equal(findings.trim().split('\r\n').length, 6);
  assert.match(findings, /Error;2;;;CtrlSum;/);
  ok('exporta operaciones y hallazgos a CSV');

  await page.evaluate(() => { window.print = () => { window.printed = true; }; });
  await page.click('#imprimir');
  assert.equal(await page.evaluate(() => window.printed), true);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('button:visible, input:visible').count(), 0);
  assert.equal(await page.locator('#veredicto').isVisible(), true);
  if (shots) await page.pdf({ path: path.join(shots, 'informe.pdf'), preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  ok('el informe impreso lleva resumen, hallazgos y operaciones, sin controles');

  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'ejemplo');
  assert.equal(await page.locator('#hallazgos .table-scroll').evaluate((n) => n.scrollWidth <= n.clientWidth), true);
  if (shots) await page.screenshot({ path: path.join(shots, 'movil.png'), fullPage: true });
  const long = 'X'.repeat(300);
  await upload(page, message({ name: long, msgId: long, txs: [transfer({ name: long, e2e: long, iban: long, amount: long })] }), `${long}.xml`.slice(-200));
  await page.locator('#resultados').waitFor();
  await fits(page, 'textos largos');
  await upload(page, `<${long}/>`);
  await page.locator('#errores p').waitFor();
  await fits(page, 'mensaje de error largo');
  await page.setViewportSize({ width: 1280, height: 900 });
  ok('sin desbordamiento horizontal a 375 px, también con textos largos');

  await page.click('#ejemplo');
  await page.click('#borrar');
  await noResults(page);
  assert.match(await text(page, '#estado'), /borrados/);
  assert.equal(await page.locator('#fichero').inputValue(), '');
  ok('borrar elimina los datos de la página');

  const payload = '<img src=x onerror=window.__xss=1>';
  const escaped = payload.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  await upload(page, message({
    name: escaped, msgId: `<![CDATA[${payload}]]>`,
    txs: [transfer({ name: `<![CDATA[${payload}]]>`, e2e: escaped, iban: escaped, extra: `<CdtrAgt><FinInstnId><BIC>${escaped}</BIC></FinInstnId></CdtrAgt>` })],
  }), payload.replace(/[<>]/g, '') + '.xml');
  await page.locator('#resultados').waitFor();
  assert.equal(await page.locator('main img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  for (const id of ['#resumen', '#hallazgos', '#operaciones']) assert.match(await text(page, id), /<img src=x/, id);
  ok('el contenido del XML se muestra como texto, nunca como HTML');

  const rejected = [
    ['<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>', /DOCTYPE/],
    [message().replace('</GrpHdr>', ''), /Línea \d+: Se cierra/],
    [message({ version: 'pain.001.001.02' }), /No es un pain\.001/],
    ['id;nombre\n1;a\n', /fuera del elemento raíz/],
    ['', /ningún elemento/],
    [Buffer.alloc(20 * 1024 * 1024 + 1, 32), /20 MB/],
  ];
  for (const [content, expected] of rejected) {
    await page.click('#ejemplo');
    await page.locator('#resultados').waitFor();
    await upload(page, content);
    await page.locator('#errores p').waitFor();
    assert.match(await text(page, '#errores'), expected);
    assert.match(await text(page, '#errores'), /No se ha revisado/);
    await noResults(page);
    assert.equal(await text(page, '#estado'), '');
  }
  await upload(page, message());
  await page.locator('#resultados').waitFor();
  assert.equal(await text(page, '#errores'), '');
  assert.match(await text(page, '#veredicto'), /Sin errores ni avisos/);
  assert.match(await text(page, '#hallazgos'), /No hay hallazgos/);
  if (shots) await page.screenshot({ path: path.join(shots, 'sin-hallazgos.png') });
  ok('un fichero rechazado anuncia el motivo y no deja resultados anteriores');

  const latin = message({ version: 'pain.008.001.08', name: 'Peña Ficción', txs: [debit()] }).replace('UTF-8', 'ISO-8859-1');
  await upload(page, Buffer.from(latin, 'latin1'));
  await page.locator('#resultados').waitFor();
  assert.match(await text(page, '#resumen'), /Acreedor[\s\S]*Peña Ficción/);
  assert.match(await text(page, '#operaciones thead'), /Deudor[\s\S]*Mandato/);
  ok('revisa un adeudo declarado en ISO-8859-1');

  await page.click('#borrar');
  const big = bulk(10000);
  const start = Date.now();
  await upload(page, big);
  await page.locator('#resultados').waitFor();
  const ms = Date.now() - start;
  assert.ok(ms < 3000, `${ms} ms`);
  assert.match(await text(page, '#resumen'), /10000 en 1 lote[\s\S]*100,00 EUR/);
  assert.equal(await page.locator('#operaciones tbody tr').count(), 100);
  const next = page.getByRole('button', { name: 'Página siguiente de operaciones del fichero' });
  const previous = page.getByRole('button', { name: 'Página anterior de operaciones del fichero' });
  assert.equal(await previous.getAttribute('aria-disabled'), 'true');
  await next.focus();
  await page.keyboard.press('Enter');
  assert.match(await text(page, '#operaciones .pager'), /Página 2 de 100/);
  assert.match(await text(page, '#operaciones tbody th >> nth=0'), /^1\.101$/);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('#operaciones tbody tr').count(), 2000);
  await page.emulateMedia({ media: 'print' });
  assert.match(await text(page, '#operaciones p.print-only'), /primeras 2000 de 10000/);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('#operaciones tbody tr').count(), 100);
  assert.equal((await downloaded(page, '#csv-operaciones')).trim().split('\r\n').length, 10001);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'paginación');
  await page.setViewportSize({ width: 1280, height: 900 });
  ok(`10 000 operaciones en ${ms} ms, paginadas, impresas con límite y exportadas completas`);

  await upload(page, message({ nb: '150', sum: '1500.00', txs: Array.from({ length: 150 }, () => transfer()) }));
  await page.locator('#hallazgos .pager').waitFor();
  await page.getByRole('button', { name: 'Página siguiente de errores y avisos' }).click();
  assert.equal(await page.locator('#hallazgos tbody tr').count(), 49);
  ok('los hallazgos se paginan');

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
  assert.deepEqual(await page.evaluate(async () => [localStorage.length, sessionStorage.length, document.cookie,
    (await indexedDB.databases()).length]), [0, 0, '', 0]);
  assert.deepEqual(await context.cookies(), []);
  ok('la CSP bloquea cualquier envío y no se guarda nada en el navegador');

  await browser.close();
  console.log(`${step} comprobaciones superadas`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
