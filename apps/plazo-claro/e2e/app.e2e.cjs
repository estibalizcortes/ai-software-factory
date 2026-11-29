// Recorrido completo en un navegador real, abriendo index.html desde disco. Requiere Playwright.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');
const engine = process.env.E2E_BROWSER || 'chromium'; // la CI repite el recorrido en firefox y webkit
const { calls, times, cases } = require('../test/fixtures.js');

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const shots = process.env.E2E_OUTPUT; // opcional: carpeta para capturas y PDF

const asFile = ([name, content]) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(content) });
const text = (page, selector) => page.locator(selector).innerText();
const status = (page, pattern) => page.locator('#estado').filter({ hasText: pattern }).waitFor();
async function upload(page, ...files) {
  await page.setInputFiles('#ficheros', files.map(asFile));
  await status(page, 'Revisión terminada');
}
async function downloaded(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return { name: file.suggestedFilename(), text: fs.readFileSync(await file.path(), 'utf8') };
}
const noResults = async (page) => {
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await page.locator('#resumen *, #avisos *, #indicadores *, #plazos *, #hallazgos *, #rechazadas *, #opciones *').count(), 0);
};
const fits = async (page, what) => {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 375, `desbordamiento horizontal (${what}): ${width}px`);
};
const totalRow = (page, key) => page.getByRole('table', { name: `Indicador ${key} por mes, año y total` }).locator('tbody tr').last().innerText();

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
  await status(page, 'Revisión terminada');
  assert.match(await text(page, '#estado'), /llamadas, 400 filas válidas y 0 rechazadas; casos, 11 filas válidas y 1 rechazada/);
  assert.match(await text(page, '#resumen'), /llamadas-ejemplo-inventado\.csv: 400 filas/);
  assert.match(await text(page, '#avisos'), /plazos sectoriales[\s\S]*Columnas desconocidas[\s\S]*cola/);
  assert.doesNotMatch(await text(page, '#avisos'), /art\. 2\.5/);
  for (const key of ['I1', 'I2']) assert.match(await totalRow(page, key), /Total[\s\S]*(cumple en las tres|no cumple en ninguna|depende)/);
  assert.ok(await page.locator('#indicadores .badge.good').count() > 0);
  assert.match(await text(page, '#avisos'), /art\. 2\.4[\s\S]*art\. 2\.6/);
  assert.match(await text(page, '#plazos'), /21\.3 del TRLGDCU[\s\S]*13\.3[\s\S]*Interpretación propia/);
  assert.match(await text(page, '#plazos tbody tr >> nth=1'), /tracto sucesivo[\s\S]*restablecimiento[\s\S]*no comprueba/);
  assert.match(await text(page, '#hallazgos'), /Comprobación propia, revisar: 2/);
  for (const article of ['8.4', '11.1', '17.1', '17.2', '17.3']) assert.ok((await text(page, '#hallazgos')).includes(`Art. ${article}`), article);
  assert.match(await text(page, '#rechazadas'), /línea 13[\s\S]*respondido» anterior/);
  assert.doesNotMatch(await text(page, 'body'), /cumple la ley/i);
  ok('revisa el ejemplo inventado con el teclado desde file://');

  assert.doesNotMatch(await text(page, '#resultados'), /pueden haber absorbido casos/);
  assert.deepEqual(await page.$$eval('input, select, textarea', (nodes) => nodes.filter((n) => !n.labels.length).map((n) => n.id)), []);
  assert.equal(await page.locator('table:not(:has(caption))').count(), 0);
  assert.equal(await page.locator('thead th:not([scope="col"]), tbody th:not([scope="row"])').count(), 0);
  assert.equal(await page.locator('#errores[role="alert"], #aviso-opciones[role="alert"], #estado[role="status"]').count(), 3);
  assert.equal(await page.getAttribute('html', 'lang'), 'es');
  if (shots) await page.screenshot({ path: path.join(shots, 'escritorio.png'), fullPage: true });
  ok('controles etiquetados, tablas con título y cabeceras, estado y errores anunciados');

  const indicators = await downloaded(page, '#csv-indicadores');
  assert.equal(indicators.name, 'plazo-claro-indicadores.csv');
  assert.match(indicators.text, /^\ufeffIndicador;Artículo;/);
  const findings = await downloaded(page, '#csv-hallazgos');
  assert.match(findings.text, /Hallazgo;casos-ejemplo-inventado\.csv;\d+;EJ-C-008;comprobación propia;revisar;/);
  assert.match(findings.text, /Fila rechazada;casos-ejemplo-inventado\.csv;13;/);
  for (const csv of [indicators.text, findings.text]) assert.match(csv, /No certifica el cumplimiento[\s\S]*Sector: Servicio básico[\s\S]*art\. 2\.6/);
  ok('descarga los CSV de indicadores y de hallazgos');

  await page.evaluate(() => { window.print = () => { window.printed = true; }; });
  await page.click('#imprimir');
  assert.equal(await page.evaluate(() => window.printed), true);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('button:visible, input:visible, select:visible, textarea:visible').count(), 0);
  for (const id of ['#resumen', '#indicadores', '#plazos', '#hallazgos', '#rechazadas', '#opciones', '#t-metodo']) assert.equal(await page.locator(id).isVisible(), true, id);
  assert.match(await text(page, '#resultados'), /L2:[\s\S]*Fecha de corte/i);
  if (shots && engine === 'chromium') await page.pdf({ path: path.join(shots, 'informe.pdf'), preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  ok('el informe impreso lleva resumen, resultados, rechazadas, método y opciones, sin controles');

  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'ejemplo');
  // Hallazgos y filas rechazadas se leen en el móvil sin desplazar la tabla.
  for (const id of ['#hallazgos', '#rechazadas']) assert.equal(await page.locator(`${id} .table-scroll`).evaluate((n) => n.scrollWidth <= n.clientWidth), true, id);
  if (shots) await page.screenshot({ path: path.join(shots, 'movil.png'), fullPage: true });
  const long = 'X'.repeat(300);
  await upload(page, [`${'n'.repeat(150)}.csv`, calls([{ id: long, end: 900, cut: 'empresa' }, { id: long }]).replace('cortada_por', `cortada_por;${long}`).replace(/\n(.+)/g, '\n$1;')]);
  await page.fill('#festivos', long);
  await page.locator('#festivos').blur();
  await page.locator('#aviso-opciones p').waitFor();
  await fits(page, 'textos largos');
  await page.setInputFiles('#ficheros', asFile([`${long.slice(0, 150)}.csv`, `${long};${long}\n`]));
  await page.locator('#errores p').first().waitFor();
  await fits(page, 'mensaje de error largo');
  await page.fill('#festivos', '');
  await page.locator('#festivos').blur();
  await page.setViewportSize({ width: 1280, height: 900 });
  ok('sin desbordamiento horizontal a 375 px, también con textos largos');

  // Opciones: recalculan. CA14 y CA18.
  await upload(page, ['casos.csv', cases([['K1', '2026-12-04 10:00', 'general', '', '2026-12-29 10:00'], ['K2', '2027-01-04 10:00:00', 'continuidad', '2027-01-04 13:00:00', '2027-01-05 10:00']])]);
  const plazos = () => page.$$eval('#plazos tbody tr', (rows) => rows.map((r) => [...r.cells].slice(1).map((c) => c.textContent).join(' ')));
  await page.fill('#corte', '2027-03-01');
  await page.locator('#corte').dispatchEvent('change');
  assert.deepEqual((await plazos()).slice(0, 2), ['2 1 1 0 0 0', '1 0 1 0 0 0']);
  await page.fill('#festivos', '08/12/2026\n25/12/2026');
  await page.locator('#festivos').blur();
  assert.equal((await plazos())[0], '2 2 0 0 0 0');
  assert.match(await text(page, '#estado'), /Recalculado/);
  await page.selectOption('#sector', 'financiero');
  assert.equal((await plazos())[1], '1 0 1 0 0 0');
  assert.match(await text(page, '#plazos tbody tr >> nth=1'), /reserva de supletoriedad/);
  assert.match(await text(page, '#avisos'), /art\. 2\.5[\s\S]*29\.5\.b[\s\S]*19\/2018/);
  assert.match(await text(page, '#aviso-sector[role="status"]'), /art\. 2\.5/);
  await page.selectOption('#sector', 'otro');
  assert.match((await plazos())[1], /No se evalúa/);
  await page.selectOption('#sector', 'financiero');
  assert.match(await text(page, '#indicadores'), /No evaluable: no se ha cargado un fichero de llamadas/);
  assert.match(await totalRow(page, 'I1'), /no evaluable/);
  await page.fill('#festivos', 'mañana');
  await page.locator('#festivos').blur();
  assert.match(await text(page, '#aviso-opciones'), /Festivos no reconocidos.*«mañana»/);
  // Fecha vacía o incompleta (valor «»): no se escribe en el campo, no hay cifras y se pide.
  await page.fill('#corte', '');
  const asksDate = async () => {
    assert.equal(await page.locator('#corte').inputValue(), '');
    assert.equal(await page.locator('#resultados').isVisible(), false);
    assert.match(await text(page, '#aviso-opciones[role="alert"]'), /Falta la fecha de corte o está incompleta/);
    assert.equal(await text(page, '#estado'), '');
  };
  await asksDate();
  await page.selectOption('#sector', 'basico'); // otro cambio no tapa la petición
  await asksDate();
  await page.selectOption('#sector', 'financiero');
  await page.fill('#corte', '2027-03-01');
  assert.equal(await page.locator('#resultados').isVisible(), true);
  assert.doesNotMatch(await text(page, '#aviso-opciones'), /fecha de corte/);
  // Basta con «input»: no quedan cifras mientras se edita.
  await page.locator('#corte').evaluate((n) => { n.value = ''; n.dispatchEvent(new Event('input', { bubbles: true })); });
  await asksDate();
  // Un recálculo que falla se anuncia y no deja el mensaje anterior ni cifras.
  await page.fill('#corte', '1999-01-01');
  await page.locator('#corte').dispatchEvent('change');
  assert.match(await text(page, '#aviso-opciones'), /fecha de corte no es válida/);
  assert.equal(await text(page, '#estado'), 'No se ha podido recalcular: no se muestran cifras.');
  assert.equal(await page.locator('#resultados').isVisible(), false);
  // El informe impreso lleva todos los festivos aplicados; la pantalla dice cuántos faltan.
  await page.fill('#corte', '2027-03-01');
  await page.locator('#corte').dispatchEvent('change');
  await page.fill('#festivos', Array.from({ length: 45 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)).join(' '));
  await page.locator('#festivos').blur();
  assert.match(await text(page, '#opciones'), /y 5 más/);
  assert.doesNotMatch(await text(page, '#opciones'), /14\/02\/2027/);
  await page.emulateMedia({ media: 'print' });
  assert.match(await text(page, '#opciones'), /14\/02\/2027/);
  assert.doesNotMatch(await text(page, '#opciones'), /y 5 más/);
  await page.emulateMedia({ media: 'screen' });
  await page.selectOption('#sector', 'basico');
  await page.fill('#festivos', '');
  await page.locator('#festivos').blur();
  await page.fill('#corte', '2027-12-31');
  await page.locator('#corte').dispatchEvent('change');
  ok('cambiar festivos, fecha de corte o sector recalcula y avisa');

  // Cargar después el otro tipo conserva el primero; la exclusión de abandonos cambia N.
  await upload(page, ['llamadas.csv', calls([...times(19, { att: 10, end: 60 }), { end: 20, cut: 'cliente' }])]);
  assert.match(await text(page, '#resumen'), /llamadas\.csv[\s\S]*casos\.csv/);
  assert.match(await totalRow(page, 'I1'), /95,00 %[\s\S]*20\s+19\s+0/);
  await page.check('#abandonos');
  assert.match(await totalRow(page, 'I1'), /Sin excluir abandonos: cumple en las tres[\s\S]*100,00 %[\s\S]*19\s+19\s+1/);
  assert.equal(await page.getByRole('table', { name: 'Indicador I1 por mes, año y total' }).locator('.badge.good').count(), 0);
  await page.uncheck('#abandonos');
  ok('llamadas y casos juntos; la exclusión de abandonos cambia N y se ve el veredicto sin excluir');

  await upload(page, ['con-rechazo.csv', `${calls([{ att: 1 }])}MAL;ayer;;;;;\n`]);
  assert.match(await totalRow(page, 'I1'), /no concluyente \(hay filas rechazadas\)/);
  assert.equal(await page.locator('#indicadores .badge.good').count(), 0);
  const bodies = (await page.locator('#indicadores tbody').allInnerTexts()).join('\n');
  assert.doesNotMatch(bodies, /(^|\n|\t)cumple|depende/); // ni una lectura ni un veredicto favorables
  await page.emulateMedia({ media: 'print' });
  assert.match(await totalRow(page, 'I1'), /no concluyente \(hay filas rechazadas\)/);
  await page.emulateMedia({ media: 'screen' });
  assert.match((await downloaded(page, '#csv-indicadores')).text, /;Total;[^\r]*no concluyente \(hay filas rechazadas\)/);
  ok('con filas rechazadas, nada favorable se da como veredicto en pantalla, impresión ni CSV');

  // Cambiar una opción mientras se lee otro fichero no devuelve las cifras anteriores.
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return new Promise((resolve) => { window.release = () => { delete File.prototype.arrayBuffer; resolve(read.call(this)); }; });
    };
  });
  await page.setInputFiles('#ficheros', asFile(['lento.csv', calls([{ att: 2 }])]));
  await page.check('#abandonos');
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await text(page, '#estado'), 'Analizando…');
  await page.evaluate(() => window.release());
  await status(page, 'Revisión terminada');
  assert.match(await text(page, '#resumen'), /lento\.csv/);
  await page.uncheck('#abandonos');
  ok('una opción cambiada durante la lectura no muestra cifras antiguas');

  await upload(page, ['casos-multilinea.csv', 'clave;presentado;tipo;nota\nK;2027-01-04 10:00;general;"a\nb"\n']);
  for (const selector of ['#plazos', '#hallazgos']) assert.match(await text(page, selector), /casos que ocupan varias líneas \(1\)[\s\S]*absorbido casos/);
  ok('CA27: las filas de varias líneas de casos se avisan en «Plazos» y en «Hallazgos»');

  await page.click('#borrar');
  await noResults(page);
  assert.match(await text(page, '#estado'), /borrados/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ficheros');
  assert.equal(await page.locator('#ficheros').inputValue(), '');
  await page.selectOption('#sector', 'otro');
  await noResults(page);
  await page.selectOption('#sector', 'basico');
  ok('borrar elimina los datos de la página y no vuelven al cambiar opciones');

  const dropped = await page.evaluateHandle((content) => {
    const data = new DataTransfer();
    data.items.add(new File([content], 'soltado.csv', { type: 'text/csv' }));
    return data;
  }, calls([{ att: 1 }]));
  await page.dispatchEvent('#zona', 'drop', { dataTransfer: dropped });
  await status(page, 'Revisión terminada');
  assert.match(await text(page, '#resumen'), /soltado\.csv/);
  ok('carga un fichero arrastrado');

  const payload = '<img src=x onerror=window.__xss=1>';
  await upload(page,
    [`${payload.replace(/[<>]/g, '')}.csv`, calls([{ id: payload, end: 900, cut: 'empresa' }]).replace('cortada_por', `cortada_por;${payload}`).replace(/\n(.+)/g, '\n$1;')],
    ['casos.csv', cases([[payload, '2027-01-04 10:00', 'general', '', ''], [payload, '2027-01-04 10:00', payload, '', '']])]);
  await page.fill('#festivos', payload);
  await page.locator('#festivos').blur();
  assert.equal(await page.locator('main img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  for (const id of ['#avisos', '#hallazgos', '#aviso-opciones', '#opciones']) assert.match(await text(page, id), /<img/, id);
  await page.fill('#festivos', '');
  await page.locator('#festivos').blur();
  ok('el contenido de los ficheros se muestra como texto, nunca como HTML');

  const rejected = [
    [[['a.csv', 'id;fin\n1;2\n']], /a\.csv: Faltan columnas obligatorias.*«inicio»/],
    [[['b.csv', 'id;inicio;ID\n']], /Cabecera repetida/],
    [[['c.csv', '']], /vacío/],
    [[['d.csv', calls([])], ['e.csv', calls([])]], /dos ficheros de llamadas/],
    [[['bien.csv', calls([{ att: 1 }])], ['mal.csv', 'x;y\n']], /mal\.csv/],
    [[['grande.csv', Buffer.alloc(30 * 1024 * 1024 + 1, 32)]], /30 MB/],
  ];
  for (const [files, expected] of rejected) {
    await page.click('#ejemplo');
    await page.setInputFiles('#ficheros', files.map(asFile));
    await page.locator('#errores p').first().waitFor();
    assert.match(await text(page, '#errores'), expected);
    await noResults(page);
    assert.equal(await text(page, '#estado'), '');
  }
  await upload(page, ['ok.csv', calls([{ att: 1 }])]);
  assert.equal(await text(page, '#errores'), '');
  ok('un fichero rechazado anuncia el motivo y no deja resultados anteriores');

  await page.click('#borrar');
  await page.fill('#corte', '2027-12-31');
  await page.locator('#corte').dispatchEvent('change');
  const rows = Array.from({ length: 100000 }, (_, i) => `${i};2027-01-04 10:00:00;2027-01-04 10:00:05;2027-01-04 10:00:06;${i % 2 ? '2027-01-04 10:00:20' : ''};2027-01-04 10:05:00;empresa`);
  const header = 'id;inicio;atencion_efectiva;solicitud_agente;agente_conectado;fin;cortada_por';
  // Se mide en la página, desde que se elige el fichero hasta que está el informe: sin el envío desde Playwright.
  await page.evaluate(() => {
    const state = document.getElementById('estado');
    let start;
    document.addEventListener('change', () => { start = performance.now(); }, { capture: true, once: true });
    new MutationObserver((_, observer) => {
      if (!state.textContent.startsWith('Revisión terminada')) return;
      observer.disconnect();
      document.body.getBoundingClientRect(); // incluye la maquetación
      window.reviewMs = Math.round(performance.now() - start);
    }).observe(state, { childList: true });
  });
  await upload(page, ['grande.csv', `${header}\n${rows.join('\n')}\n`]);
  const ms = await page.evaluate(() => window.reviewMs);
  assert.ok(ms < 2000, `${ms} ms`);
  assert.match(await totalRow(page, 'I1'), /100000\s+100000\s+0/);
  assert.equal(await page.locator('#hallazgos tbody tr').count(), 200);
  assert.match(await text(page, '#hallazgos'), /Se muestran 200 de 50000 filas: faltan 49800/);
  assert.equal((await downloaded(page, '#csv-hallazgos')).text.split('\r\n').filter((l) => l.startsWith('Hallazgo;')).length, 50000);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'lista recortada');
  await page.setViewportSize({ width: 1280, height: 900 });
  ok(`100 000 llamadas revisadas en ${ms} ms, con la lista recortada y el CSV completo`);

  assert.deepEqual(requests.filter((u) => !/^(file|blob|data):/.test(u)), []);
  assert.deepEqual(problems, []);
  ok('sin peticiones de red ni errores de consola en todo el recorrido');

  assert.match(await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'), /default-src 'none';.*connect-src 'none'/);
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
