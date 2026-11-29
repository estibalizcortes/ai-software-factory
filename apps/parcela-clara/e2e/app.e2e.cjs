// Recorrido completo en un navegador real, abriendo index.html desde disco. Requiere Playwright.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');
const engine = process.env.E2E_BROWSER || 'chromium'; // la CI repite el recorrido en firefox y webkit
const { feature, collection, raw, ringText, star, manyPoints, kml, kmlPoint, data } = require('../test/fixtures.js');

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const shots = process.env.E2E_OUTPUT; // opcional: carpeta para capturas

const asFile = ([content, name = 'parcelas.geojson']) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) });
const text = (page, selector) => page.locator(selector).innerText();
const reviewed = (page) => page.locator('#estado').filter({ hasText: 'Revisión terminada' }).waitFor();
async function upload(page, ...files) {
  await page.setInputFiles('#ficheros', files.map(asFile));
  await reviewed(page);
}
async function downloaded(page, locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), locator.click()]);
  return { name: file.suggestedFilename(), text: fs.readFileSync(await file.path(), 'utf8') };
}
const summary = async (page) => Object.fromEntries(await page.$$eval('#resumen .stat', (nodes) => nodes.map((n) => [n.querySelector('dt').textContent, Number(n.querySelector('dd').textContent)])));
const noResults = async (page) => {
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await page.locator('#resumen *, #informes *, #parte *, #errores *').count(), 0);
  assert.equal(await page.locator('#excluidas').textContent(), '');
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
  const order = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => document.activeElement.id));
  }
  assert.deepEqual(order.slice(0, 5), ['exigir-pais', 'correcciones', 'ganado', 'ficheros', 'ejemplo']);
  await page.focus('#ejemplo');
  await page.keyboard.press('Enter');
  await reviewed(page);
  assert.deepEqual(await summary(page), { Ficheros: 3, 'Parcelas leídas': 8, Exportables: 5, Excluidas: 3, Errores: 4, Avisos: (await summary(page)).Avisos, Cambios: (await summary(page)).Cambios });
  assert.match(await text(page, '#excluidas'), /^3 parcelas quedan fuera del GeoJSON\. Hay 1 aviso de fichero/);
  assert.equal(await page.locator('.file-report').count(), 3);
  assert.match(await text(page, '#informes'), /GeoJSON[\s\S]*CSV[\s\S]*KML/);
  assert.match(await text(page, '#informes'), /Parcela 3 \(«Lote inventado 3[\s\S]*se cruzan/);
  assert.match(await text(page, '#informes'), /Parcela 3 \(«P-003»\), fila 6/);
  assert.equal(await page.locator('#errores *').count(), 0);
  ok('revisa el ejemplo inventado con el teclado desde file://');

  assert.deepEqual(await page.$$eval('input, select, textarea', (nodes) => nodes.filter((n) => !n.labels.length).map((n) => n.id)), []);
  assert.equal(await page.locator('table:not(:has(caption))').count(), 0);
  assert.equal(await page.locator('thead th:not([scope="col"]), tbody th:not([scope="row"])').count(), 0);
  assert.equal(await page.locator('#errores[role="alert"], #estado[role="status"]').count(), 2);
  assert.equal(await page.getAttribute('html', 'lang'), 'es');
  const names = await page.$$eval('#informes button', (nodes) => nodes.map((n) => n.getAttribute('aria-label')));
  assert.equal(new Set(names).size, names.length);
  if (shots) await page.screenshot({ path: path.join(shots, 'escritorio.png'), fullPage: true });
  ok('controles etiquetados, tablas con título y cabeceras, estado y errores anunciados');

  assert.match(await text(page, '#salida'), /su propia declaración[\s\S]*10 000 productores/);
  const geojson = await downloaded(page, page.locator('#geojson'));
  assert.equal(geojson.name, 'parcelas-parte-1-de-1.geojson');
  assert.equal(JSON.parse(geojson.text).features.length, 5);
  const issues = await downloaded(page, page.locator('#csv-incidencias'));
  assert.match(issues.text, /^\ufeffFichero;Gravedad;Parcela;Identificador;Fila;Descripción\r\n/);
  assert.match(issues.text, /proveedor-ficticio-2\.csv;Error;3;P-003;6;/);
  const changes = await downloaded(page, page.locator('#csv-cambios'));
  assert.match(changes.text, /truncadas[\s\S]*Anillos cerrados/);
  const message = await page.locator('textarea').first().inputValue();
  assert.match(message, /proveedor-ficticio-1\.geojson[\s\S]*Parcelas leídas: 4\. Exportables: 2\. Excluidas: 2\./);
  assert.equal((await downloaded(page, page.getByRole('button', { name: 'Descargar mensaje: proveedor-ficticio-1.geojson' }))).text, message);
  const copy = page.getByRole('button', { name: 'Copiar mensaje: proveedor-ficticio-1.geojson' });
  // Solo Chromium permite leer el portapapeles en pruebas; en los demás se comprueba el aviso.
  if (engine === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await copy.focus();
  await page.keyboard.press('Enter');
  if (engine === 'chromium') {
    await page.getByText('Mensaje copiado.').waitFor();
    assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'), message);
  } else await page.getByText(/Mensaje copiado\.|el texto está seleccionado/).waitFor();
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
  await copy.click();
  await page.getByText('el texto está seleccionado').waitFor();
  assert.equal(await page.evaluate(() => { const a = document.activeElement; return a.selectionEnd - a.selectionStart === a.value.length; }), true);
  ok('descarga GeoJSON, incidencias, cambios y mensaje al proveedor, y lo copia');

  const language = page.getByLabel('Idioma del mensaje para proveedor-ficticio-1.geojson');
  const area = page.locator('textarea').first();
  assert.deepEqual([await language.inputValue(), await area.getAttribute('lang')], ['es', 'es']);
  assert.deepEqual(await language.locator('option').allTextContents(), ['Español', 'English', 'Français']);
  // En Chromium, además con el teclado: la primera letra de la opción la elige.
  for (const [key, code, start] of [['e', 'en', /^Hello,\n[\s\S]*Plots read: 4\. Exportable: 2\. Excluded: 2\.[\s\S]*Thank you\.$/],
    ['f', 'fr', /^Bonjour,\n[\s\S]*Parcelles lues : 4\.[\s\S]*Merci\.$/]]) {
    if (code === 'en' || engine !== 'chromium') await language.selectOption(code);
    else {
      await language.focus();
      await page.keyboard.press(key);
    }
    const visible = await area.inputValue();
    assert.match(visible, start);
    assert.equal(await area.getAttribute('lang'), code);
    assert.equal((await downloaded(page, page.getByRole('button', { name: 'Descargar mensaje: proveedor-ficticio-1.geojson' }))).text, visible);
    await page.evaluate(() => { navigator.clipboard.writeText = async (value) => { window.copied = value; }; });
    await copy.click();
    await page.getByText('Mensaje copiado.').waitFor();
    assert.equal(await page.evaluate(() => window.copied), visible);
  }
  assert.equal(await page.locator('textarea').nth(1).getAttribute('lang'), 'es');
  await page.click('#ganado');
  await reviewed(page);
  assert.deepEqual([await language.inputValue(), await area.getAttribute('lang')], ['fr', 'fr']);
  assert.match(await area.inputValue(), /^Bonjour,/);
  await page.click('#ganado');
  await reviewed(page);
  await page.click('#ejemplo');
  await reviewed(page);
  assert.deepEqual([await language.inputValue(), await area.getAttribute('lang')], ['es', 'es']);
  assert.match(await page.getAttribute('html', 'lang'), /^es$/);
  assert.match((await downloaded(page, page.locator('#csv-incidencias'))).text, /^\ufeffFichero;Gravedad;/);
  ok('el mensaje se genera en español, inglés o francés; copiar y descargar usan el visible');

  await upload(page, [geojson.text, geojson.name]);
  const again = await summary(page);
  assert.deepEqual([again.Exportables, again.Errores, again.Cambios], [5, 0, 0]);
  assert.equal((await downloaded(page, page.locator('#geojson'))).text, geojson.text);
  assert.equal(await page.locator('#excluidas').getAttribute('data-level'), 'ok');
  ok('la salida vuelve a cargarse sin errores ni cambios');

  await page.click('#ejemplo');
  await reviewed(page);
  const toggle = async (id) => {
    await page.focus(id);
    await page.keyboard.press('Space');
    await reviewed(page);
    return summary(page);
  };
  assert.equal((await toggle('#correcciones')).Exportables, 6);
  assert.equal((await toggle('#exigir-pais')).Exportables, 6);
  assert.equal((await toggle('#ganado')).Exportables, 7);
  assert.equal((await toggle('#ganado')).Exportables, 6);
  await toggle('#exigir-pais');
  assert.equal((await toggle('#correcciones')).Exportables, 5);
  ok('cambiar una opción recalcula');

  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'ejemplo');
  if (shots) await page.screenshot({ path: path.join(shots, 'movil.png'), fullPage: true });
  const long = 'X'.repeat(300);
  await upload(page, [collection(feature(undefined, { ProducerCountry: long, ProductionPlace: long, [long]: 1 })), `${long.slice(0, 200)}.geojson`],
    [`{"${long}":1,"${long}":2}`, `${long.slice(0, 150)}.json`]);
  await fits(page, 'textos largos');
  await page.setViewportSize({ width: 1280, height: 900 });
  ok('sin desbordamiento horizontal a 375 px, también con textos largos');

  await page.click('#borrar');
  await noResults(page);
  assert.match(await text(page, '#estado'), /borrados/);
  assert.equal(await page.locator('#ficheros').inputValue(), '');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ficheros');
  await page.click('#ganado');
  await page.waitForTimeout(100);
  await noResults(page);
  await page.click('#ganado');
  await page.click('#ejemplo');
  await page.click('#borrar');
  await page.waitForTimeout(150);
  await noResults(page);
  ok('borrar elimina los datos de la página, también durante una revisión');

  const payload = '<img src=x onerror=window.__xss=1>';
  const escaped = payload.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  await upload(page,
    [collection(feature(undefined, { ProducerCountry: payload, [payload]: 1, ProductionPlace: payload })), 'img onerror.geojson'],
    [kml(`<Placemark><name>${escaped}</name>${data({ ProducerCountry: escaped })}${kmlPoint()}</Placemark>`), 'x.kml'],
    [`id;lat;lon;${payload}\n${payload};99;1;1`, 'x.csv']);
  assert.equal(await page.locator('main img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  for (const n of [0, 1, 2]) assert.match(await page.locator('.file-report').nth(n).innerText(), /<img src=x/);
  ok('el contenido de los ficheros se muestra como texto, nunca como HTML');

  await upload(page, ['{mal', 'roto.geojson'], [collection(feature()), 'bueno.geojson'], ['PK\u0003\u0004', 'mapa.kmz'],
    ['<!DOCTYPE kml><kml/>', 'dtd.kml'], [Buffer.alloc(30000001, 32), 'enorme.csv']);
  const errors = await text(page, '#errores');
  for (const pattern of [/4 ficheros/, /roto\.geojson: JSON no válido/, /mapa\.kmz: Es un KMZ/, /dtd\.kml: .*DOCTYPE/, /enorme\.csv: .*30 000 000/]) assert.match(errors, pattern);
  assert.equal((await summary(page)).Exportables, 1);
  assert.match(await text(page, '#excluidas'), /4 ficheros no se han podido revisar/);
  await upload(page, ['{mal', 'roto.geojson']);
  assert.equal(await page.locator('#salida').isVisible(), false);
  ok('los ficheros ilegibles se anuncian con su motivo y no impiden revisar los demás');

  await page.click('#borrar');
  await page.evaluate((content) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([content], 'arrastrado-1.geojson'));
    transfer.items.add(new File([content], 'arrastrado-2.geojson'));
    for (const type of ['dragover', 'drop']) document.querySelector('h1').dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }));
  }, collection(feature()));
  await reviewed(page);
  assert.equal((await summary(page)).Ficheros, 2);
  assert.match(await text(page, '#informes'), /arrastrado-2\.geojson[\s\S]*idéntica/);
  ok('acepta varios ficheros arrastrados');

  await upload(page, [kml(`<NetworkLink/><Placemark><name>B</name><polygon/></Placemark><Placemark>${data({ ProducerCountry: 'CO' })}${kmlPoint()}</Placemark>`), 'red.kml']);
  assert.equal((await summary(page)).Excluidas, 0);
  assert.equal(await page.locator('#excluidas').getAttribute('data-level'), 'aviso');
  assert.match(await text(page, '#excluidas'), /2 avisos de fichero: puede haber contenido sin revisar/);
  assert.match(await text(page, '#salida'), /25 000 000 bytes sumando todos sus ficheros, 1 000 productores por mercancía/);
  ok('el resumen no sale en verde si hay contenido sin revisar');

  await page.evaluate(() => { window.createURL = URL.createObjectURL; URL.createObjectURL = () => { throw new Error('sin memoria'); }; });
  for (const id of ['#geojson', '#csv-incidencias', '#csv-cambios']) {
    await page.click(id);
    assert.match(await text(page, '#fallo[role="alert"]'), /No se ha podido generar la descarga «parcelas.*sin memoria/);
  }
  await page.getByRole('button', { name: 'Descargar mensaje: red.kml' }).click();
  await page.locator('.file-report [role="status"]').filter({ hasText: 'No se ha podido generar la descarga' }).waitFor();
  await page.evaluate(() => { URL.createObjectURL = window.createURL; });
  await downloaded(page, page.locator('#csv-incidencias'));
  assert.equal(await text(page, '#fallo'), '');
  ok('un fallo de descarga se muestra y se anuncia');

  await upload(page, [collection(...Array.from({ length: 1001 }, (_, i) =>
    feature({ type: 'Point', coordinates: [i / 1000, 1] }, { ProducerCountry: 'CO', ProducerName: `Inventado ${i}` })))]);
  assert.equal(await page.locator('#parte option').count(), 2);
  await page.selectOption('#parte', '1');
  const second = await downloaded(page, page.locator('#geojson'));
  assert.equal(second.name, 'parcelas-parte-2-de-2.geojson');
  assert.equal(JSON.parse(second.text).features[0].properties.ProducerName, 'Inventado 1000');
  ok('reparte la descarga en partes de 1 000 productores');

  const timed = async (content, label) => {
    await page.click('#borrar');
    const start = Date.now();
    await upload(page, [content]);
    const ms = Date.now() - start;
    assert.ok(ms < 2000, `${label}: ${ms} ms`);
    return ms;
  };
  const polygonMs = await timed(raw('Polygon', ringText(star(10000))), 'polígono');
  assert.equal((await summary(page)).Exportables, 1);
  const pointsMs = await timed(manyPoints(10000), 'puntos');
  assert.equal((await summary(page)).Exportables, 10000);
  assert.equal(await page.locator('tbody tr').count(), 50);
  const next = page.getByRole('button', { name: /^Página siguiente/ });
  const previous = page.getByRole('button', { name: /^Página anterior/ });
  assert.equal(await previous.getAttribute('aria-disabled'), 'true');
  await next.focus();
  await page.keyboard.press('Enter');
  assert.match(await text(page, '.pager'), /Página 2 de 200 \(10000 filas\)/);
  assert.match(await page.locator('textarea').inputValue(), /y 9800 más/);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'paginación');
  await page.setViewportSize({ width: 1280, height: 900 });
  ok(`10 000 puntos en ${pointsMs} ms y un polígono de 10 000 vértices en ${polygonMs} ms, con listas paginadas`);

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
