// Recorrido completo en un navegador real, abriendo index.html desde disco. Requiere Playwright.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');
const engine = process.env.E2E_BROWSER || 'chromium'; // la CI repite el recorrido en firefox y webkit
const { HEADER, csv, times } = require('../test/fixtures.js');

const pageUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const shots = process.env.E2E_OUTPUT; // opcional: carpeta para capturas y PDF

const asFile = ([name, content]) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(content) });
const text = (page, selector) => page.locator(selector).innerText();
// El texto en pantalla separa millares con espacio de no separación.
const flat = async (page, selector) => (await text(page, selector)).replace(/\u00a0/g, ' ');
const status = (page, pattern) => page.locator('#estado').filter({ hasText: pattern }).waitFor();
async function upload(page, name, content) {
  await page.setInputFiles('#fichero', asFile([name, content]));
  await status(page, 'Análisis terminado');
}
async function downloaded(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return { name: file.suggestedFilename(), text: fs.readFileSync(await file.path(), 'utf8') };
}
const noResults = async (page) => {
  assert.equal(await page.locator('#resultados').isVisible(), false);
  assert.equal(await page.locator('#resumen *, #avisos *, #grupos *, #rechazadas *, #repetidas *, #filas *').count(), 0);
};
const fits = async (page, what) => {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 375, `desbordamiento horizontal (${what}): ${width}px`);
};
// Un recuadro de tabla visible es región enfocable si, y solo si, su tabla se desplaza (se espera al observador).
const regionsMatch = (page) => page.waitForFunction(() => [...document.querySelectorAll('.table-scroll')].filter((n) => n.checkVisibility()).every((n) => {
  const scrolls = n.scrollWidth > n.clientWidth;
  return scrolls === (n.getAttribute('role') === 'region') && scrolls === (n.getAttribute('tabindex') === '0') && scrolls === n.hasAttribute('aria-label');
}));
// Textos visibles por debajo del contraste AA (4,5:1; 3:1 en texto grande).
const lowContrast = (page) => page.evaluate(() => {
  const rgb = (value) => value.match(/[\d.]+/g).map(Number);
  const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const background = (node) => {
    for (let n = node; n; n = n.parentElement) {
      const color = rgb(getComputedStyle(n).backgroundColor);
      if (color[3] !== 0) return color;
    }
    return [255, 255, 255];
  };
  return [...document.querySelectorAll('body *:not(option)')]
    .filter((n) => n.getClientRects().length && [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()))
    .map((n) => {
      const style = getComputedStyle(n);
      const [a, b] = [light(rgb(style.color)), light(background(n))].sort((x, y) => y - x);
      const size = parseFloat(style.fontSize);
      const needed = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
      return (a + 0.05) / (b + 0.05) < needed ? `${n.tagName} «${n.textContent.slice(0, 40)}»` : null;
    }).filter(Boolean);
});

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
  assert.match(await text(page, '#limites'), /filas que aportas[\s\S]*libre práctica por cuenta del importador indicado[\s\S]*representante aduanero indirecto[\s\S]*29\/11\/2026/);
  assert.equal(await page.locator('#limites').isVisible(), true);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
  await page.focus('#ejemplo');
  await page.keyboard.press('Enter');
  await status(page, 'Análisis terminado');
  assert.match(await text(page, '#estado'), /139 filas válidas y 0 rechazadas\. Resultados: 1 SUPERA · 1 INDETERMINADO · 1 NO SUPERA con estas filas/);
  const cards = await page.locator('#grupos article').allInnerTexts().then((all) => all.map((t) => t.replace(/\u00a0/g, ' ')));
  assert.match(cards[0], /FICTICIO-A · 2026\s+SUPERA[\s\S]*52 050,000 kg[\s\S]*pasa de 50 000 kg el \d\d\/\d\d\/2026, en la línea 41[\s\S]*Hierro y acero/);
  assert.match(cards[1], /FICTICIO-C · 2026\s+INDETERMINADO[\s\S]*Masa dudosa: 25 500,500 kg[\s\S]*se pasaría de 50 000 kg/);
  assert.match(cards[2], /FICTICIO-B · 2026\s+NO SUPERA con estas filas[\s\S]*44 005,000 kg[\s\S]*Aviso propio, no legal[\s\S]*art\. 2 bis\.4[\s\S]*Fuera del anexo I: 2/);
  assert.match(await text(page, '#avisos'), /referencia repetidos: 1[\s\S]*anteriores a 2026: 1/);
  assert.match(await text(page, '#repetidas'), /FICTICIO-C[\s\S]*139, 140/);
  assert.match(await text(page, '#limites-informe'), /representante aduanero indirecto/);
  ok('analiza el ejemplo ficticio con el teclado desde file:// y muestra los tres resultados');

  await page.$$eval('details', (all) => all.forEach((d) => { d.open = true; }));
  assert.doesNotMatch(await text(page, 'body'), /exent|cumple/i);
  assert.deepEqual(await page.$$eval('input, select', (nodes) => nodes.filter((n) => !n.labels.length).map((n) => n.id)), []);
  assert.equal(await page.locator('table:not(:has(caption))').count(), 0);
  assert.equal(await page.locator('thead th:not([scope="col"]), tbody th:not([scope="row"])').count(), 0);
  assert.equal(await page.locator('#errores[role="alert"], #estado[role="status"], #pagina[role="status"]').count(), 3);
  assert.equal(await page.getAttribute('html', 'lang'), 'es');
  assert.deepEqual(await lowContrast(page), []);
  await page.$$eval('details', (all) => all.forEach((d) => { d.open = false; }));
  if (shots) await page.screenshot({ path: path.join(shots, 'escritorio.png'), fullPage: true });
  ok('controles etiquetados, tablas con título y cabeceras, avisos anunciados y contraste AA del texto');
  await regionsMatch(page);
  assert.equal(await page.locator('.table-scroll[role="region"], .table-scroll[tabindex]').count(), 0);
  assert.equal(await page.locator('#confirmacion').isVisible(), false); // el ejemplo no tiene valores ambiguos

  assert.match(await text(page, '#pagina'), /Página 1 de 2: filas válidas 1 a 100 de 139/);
  assert.equal(await page.getAttribute('#anterior', 'aria-disabled'), 'true');
  await page.focus('#siguiente');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // en el extremo no hace nada ni pierde el foco
  assert.match(await text(page, '#pagina'), /Página 2 de 2: filas válidas 101 a 139 de 139/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'siguiente');
  assert.equal(await page.locator('#filas tbody tr').count(), 39);
  await page.click('#primera');
  assert.equal(await page.locator('#filas tbody tr').count(), 100);
  await page.click('#ultima');
  assert.match(await text(page, '#pagina'), /Página 2 de 2/);
  await page.click('#anterior');
  assert.match(await text(page, '#pagina'), /Página 1 de 2/);
  ok('la tabla de filas se pagina con teclado y ratón');

  const summary = await downloaded(page, '#csv-resumen');
  assert.equal(summary.name, 'umbral-claro-resumen.csv');
  assert.match(summary.text, /^\ufeffImportador;Año;Resultado;[\s\S]*\r\nFICTICIO-A;2026;SUPERA;"52050,000";/);
  const detail = await downloaded(page, '#csv-detalle');
  assert.equal(detail.text.split('\r\n').filter((l) => l.startsWith('Fila válida;')).length, 139);
  for (const file of [summary, detail]) assert.match(file.text, /ejemplo-ficticio\.csv[\s\S]*representante aduanero indirecto[\s\S]*29\/11\/2026/);
  const template = await downloaded(page, '#plantilla');
  assert.deepEqual([template.name, template.text], ['umbral-claro-plantilla.csv', `\ufeff${HEADER.join(';')}\r\n`]);
  ok('descarga el resumen, el detalle completo y la plantilla');

  await page.evaluate(() => { window.print = () => { window.printed = true; }; });
  await page.click('#imprimir');
  assert.equal(await page.evaluate(() => window.printed), true);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('button:visible, input:visible, select:visible').count(), 0);
  for (const id of ['#resumen', '#avisos', '#grupos', '#rechazadas', '#repetidas', '#filas', '#pagina', '#limites-informe']) assert.equal(await page.locator(id).isVisible(), true, id);
  if (shots && engine === 'chromium') await page.pdf({ path: path.join(shots, 'informe.pdf'), preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  ok('el informe impreso lleva resultados, avisos, filas y límites, sin controles');

  await page.setViewportSize({ width: 375, height: 800 });
  // Las fuentes de la CI son más anchas que las de otros equipos: se repite con una ancha forzada y algo de
  // holgura, que queda puesta para el resto de las comprobaciones a 375 px.
  for (const [fontFamily, letterSpacing] of [['', ''], ['"DejaVu Sans", Verdana, sans-serif', '.03em']]) {
    const font = fontFamily ? 'fuente ancha' : 'fuente del sistema';
    await page.evaluate((style) => Object.assign(document.body.style, style), { fontFamily, letterSpacing });
    await fits(page, `ejemplo, ${font}`);
    // Los resultados van antes que la lista de límites, que sigue a la vista (CA13).
    assert.ok((await page.locator('#resultados').boundingBox()).y < (await page.locator('#limites').boundingBox()).y);
    assert.equal(await page.locator('#limites').isVisible(), true);
    await regionsMatch(page);
    // Los subtotales se leen en el móvil sin desplazar la tabla.
    assert.equal(await page.$$eval('#grupos .table-scroll', (all) => all.filter((n) => n.scrollWidth > n.clientWidth).length), 0, font);
    assert.equal(await page.locator('#grupos .table-scroll[tabindex]').count(), 0, font);
    await page.$$eval('details', (all) => all.forEach((d) => { d.open = true; }));
    await fits(page, `detalles abiertos, ${font}`);
    await regionsMatch(page);
    assert.equal(await page.locator('#filas .table-scroll[role="region"][tabindex="0"]').count(), 1, font);
    await page.$$eval('details', (all) => all.forEach((d) => { d.open = false; }));
    if (shots) await page.screenshot({ path: path.join(shots, fontFamily ? 'movil-fuente-ancha.png' : 'movil.png'), fullPage: true });
  }
  const long = 'X'.repeat(300);
  const longRows = csv([{ importador: long, referencia: long, masa_neta_kg: '45000' }, { importador: long, referencia: long }, { masa_neta_kg: 'mal' }]);
  await upload(page, `${'n'.repeat(150)}.csv`, longRows.replace('referencia', `referencia;${long}`).replace(/\n(.+)/g, '\n$1;'));
  await fits(page, 'textos largos');
  await page.setInputFiles('#fichero', asFile([`${long.slice(0, 150)}.csv`, `${long};${long}\n`]));
  await page.locator('#errores p').first().waitFor();
  await fits(page, 'mensaje de error largo');
  await page.setViewportSize({ width: 1280, height: 900 });
  ok('sin desbordamiento horizontal de página a 375 px, también con textos largos');

  await upload(page, 'decimales.csv', csv([{ masa_neta_kg: '60000,5' }, { masa_neta_kg: '2.5' }]));
  assert.match(await flat(page, '#grupos'), /SUPERA[\s\S]*60 000,500 kg/);
  assert.match(await text(page, '#rechazadas'), /3\s+«masa_neta_kg» lleva punto/);
  await page.selectOption('#decimal', '.');
  await status(page, 'Recalculado');
  assert.match(await flat(page, '#grupos'), /INDETERMINADO[\s\S]*Masa segura: 2,500 kg/);
  assert.match(await text(page, '#rechazadas'), /2\s+«masa_neta_kg» lleva coma/);
  assert.match(await text(page, '#resumen'), /Punto/);
  assert.match((await downloaded(page, '#csv-resumen')).text, /Separador decimal de entrada: punto/);
  await page.selectOption('#decimal', ',');
  assert.match(await flat(page, '#grupos'), /60 000,500 kg/);
  ok('cambiar el separador decimal recalcula desde el fichero');

  // Mientras se lee otro fichero no quedan cifras anteriores, tampoco al cambiar el separador.
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return new Promise((resolve) => { window.release = () => { delete File.prototype.arrayBuffer; resolve(read.call(this)); }; });
    };
  });
  await page.setInputFiles('#fichero', asFile(['lento.csv', csv([{ masa_neta_kg: '7' }])]));
  await page.selectOption('#decimal', '.');
  await noResults(page);
  assert.equal(await text(page, '#estado'), 'Analizando…');
  await page.evaluate(() => window.release());
  await status(page, 'Análisis terminado');
  assert.match(await text(page, '#resumen'), /lento\.csv[\s\S]*Punto/);
  await page.selectOption('#decimal', ',');
  ok('durante la lectura no se muestran resultados antiguos');

  const tooMany = csv(times(100001, {}));
  const rejected = [
    [['a.csv', 'importador;fecha_despacho\n'], /a\.csv: Faltan columnas obligatorias.*«codigo_nc»/],
    [['b.csv', `${HEADER.join(';')};Importador\n`], /Cabecera repetida/],
    [['c.csv', `${HEADER.join(';')}\n"a;b\n`], /comillas sin cerrar/],
    [['d.csv', ''], /vacío/],
    [['grande.csv', Buffer.alloc(20 * 1024 * 1024 + 1, 32)], /20 MB/],
    [['filas.csv', tooMany], /100 000 filas/],
  ];
  for (const [file, expected] of rejected) {
    await page.click('#ejemplo');
    await page.setInputFiles('#fichero', asFile(file));
    await page.locator('#errores p').first().waitFor();
    assert.match(await text(page, '#errores'), expected);
    await noResults(page);
    assert.equal(await text(page, '#estado'), '');
  }
  await upload(page, 'ok.csv', csv([{}]));
  assert.equal(await text(page, '#errores'), '');
  assert.doesNotMatch(await text(page, '#resultados'), /FICTICIO/);
  ok('un fichero rechazado anuncia el motivo y no deja resultados; al cargar otro no queda nada del anterior');

  await page.selectOption('#decimal', '.');
  await page.click('#borrar');
  await noResults(page);
  assert.equal(await page.locator('#decimal').inputValue(), ',');
  assert.match(await text(page, '#estado'), /borrados/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'fichero');
  assert.equal(await page.locator('#fichero').inputValue(), '');
  await page.selectOption('#decimal', '.');
  await noResults(page);
  await page.selectOption('#decimal', ',');
  ok('borrar elimina los datos de la página y no vuelven al cambiar opciones');

  const drop = async (...files) => {
    const data = await page.evaluateHandle((all) => {
      const transfer = new DataTransfer();
      for (const [name, content] of all) transfer.items.add(new File([content], name, { type: 'text/csv' }));
      return transfer;
    }, files);
    await page.dispatchEvent('#zona', 'drop', { dataTransfer: data });
  };
  await drop(['soltado.csv', csv([{}])]);
  await status(page, 'Análisis terminado');
  assert.match(await text(page, '#resumen'), /soltado\.csv/);
  await drop(['uno.csv', csv([{}])], ['dos.csv', csv([{}])]);
  await page.locator('#errores p').first().waitFor();
  assert.match(await text(page, '#errores'), /un solo fichero/);
  await noResults(page);
  ok('carga un fichero arrastrado y rechaza dos a la vez');

  const payload = '<img src=x onerror=window.__xss=1>';
  const hostile = csv([{ importador: payload, referencia: payload }, { importador: payload, referencia: payload }, { pais_origen: payload }])
    .replace('referencia', `referencia;${payload}`).replace(/\n(.+)/g, '\n$1;');
  await upload(page, `${payload.replace(/[<>]/g, '')}.csv`, hostile);
  assert.equal(await page.locator('main img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  for (const id of ['#avisos', '#grupos', '#repetidas', '#filas']) assert.match(await text(page, id), /<img/, id);
  ok('el contenido del fichero se muestra como texto, nunca como HTML');

  const comma = `${HEADER.join(',')}\nESX,2026-03-02,72085120,TR,1000,DOC\nESX,2026-03-02,72085120,TR,60,000\n`;
  await upload(page, 'coma.csv', comma);
  assert.match(await text(page, '#rechazadas'), /3\s+«masa_neta_kg»: posible número partido por la coma/);
  assert.match(await text(page, '#grupos'), /INDETERMINADO/);
  assert.doesNotMatch(await text(page, '#grupos'), /NO SUPERA/);
  ok('un número partido por la coma se rechaza y no deja «NO SUPERA»');

  const miles = csv(times(2, { masa_neta_kg: '45,000' }));
  const unconfirmed = async () => {
    assert.equal(await page.locator('#confirmado').isChecked(), false);
    assert.match(await flat(page, '#grupos'), /INDETERMINADO[\s\S]*leídos como miles[\s\S]*90 000,000 kg/);
  };
  await upload(page, 'miles.csv', miles);
  await unconfirmed();
  assert.equal(await page.getByLabel('En mi fichero la coma es decimal, no de miles').isVisible(), true);
  assert.deepEqual(await lowContrast(page), []);
  await page.focus('#confirmado');
  await page.keyboard.press('Space');
  await status(page, 'Recalculado');
  assert.match(await text(page, '#grupos'), /NO SUPERA con estas filas/);
  assert.match(await text(page, '#avisos'), /Has marcado «En mi fichero la coma es decimal/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'confirmado');
  assert.match((await downloaded(page, '#csv-resumen')).text, /Has marcado/);
  await upload(page, 'miles.csv', miles); // cargar la restablece
  await unconfirmed();
  await page.check('#confirmado');
  await page.selectOption('#decimal', '.'); // cambiar de separador también
  assert.equal(await page.locator('#confirmado').isChecked(), false);
  await page.selectOption('#decimal', ',');
  await unconfirmed();
  await page.check('#confirmado');
  await page.click('#borrar');
  assert.equal(await page.locator('#confirmado').isChecked(), false);
  assert.equal(await page.locator('#confirmacion').isVisible(), false);
  await upload(page, 'miles.csv', miles);
  await unconfirmed();
  await page.click('#ejemplo');
  assert.equal(await page.locator('#confirmacion').isVisible(), false);
  ok('los valores ambiguos impiden «NO SUPERA» hasta que se confirma, y la casilla se restablece');

  const longName = (middle) => `${'Importadora inventada '.repeat(4)}${middle}${' de nombre muy largo'.repeat(4)}`;
  await upload(page, 'in\u202evsc.csv', csv([
    { importador: longName('UNO'), masa_neta_kg: '30000', referencia: 'D-1' },
    { importador: longName('UNO'), masa_neta_kg: '30000', referencia: 'D-1' },
    { importador: longName('DOS') },
    { importador: 'ACME SL', masa_neta_kg: '30000' },
    { importador: 'ACME-S.L.', masa_neta_kg: '30000' },
    { importador: 'PRUE\u202eBA', masa_neta_kg: '5' },
  ]));
  const titles = await page.locator('#grupos h3').allInnerTexts();
  assert.equal(new Set(titles).size, 5);
  assert.ok(titles.some((t) => /…[\s\S]*\(desde la línea 4\) · 2026/.test(t)), titles.join(' | '));
  assert.match(await flat(page, '#grupos'), /Supera solo contando filas[\s\S]*sería 30 000,000 kg/);
  assert.equal(await page.locator('#grupos article', { hasText: 'Importadores casi iguales' }).count(), 2);
  assert.doesNotMatch(await page.locator('#resultados').textContent(), /\p{Cf}/u);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'avisos de revisión');
  await regionsMatch(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  ok('avisa de repeticiones y de importadores casi iguales, distingue nombres largos y oculta controles bidi');

  const big = csv(Array.from({ length: 100000 }, (_, i) => ({
    importador: `PRUEBA-${i % 1000}`, masa_neta_kg: i % 2 ? '1234,567' : 'mal', referencia: `D-${i % 40000}`,
  })));
  // Se mide en la página, desde que se elige el fichero hasta que está el informe: sin el envío desde Playwright.
  await page.evaluate(() => {
    const state = document.getElementById('estado');
    let start;
    document.addEventListener('change', () => { start = performance.now(); }, { capture: true, once: true });
    new MutationObserver((_, observer) => {
      if (!state.textContent.startsWith('Análisis terminado')) return;
      observer.disconnect();
      document.body.getBoundingClientRect(); // incluye la maquetación
      window.reviewMs = Math.round(performance.now() - start);
    }).observe(state, { childList: true });
  });
  await upload(page, 'cien-mil.csv', big);
  const ms = await page.evaluate(() => window.reviewMs);
  assert.ok(ms < 3000, `${ms} ms`);
  assert.equal(await page.locator('#filas tbody tr').count(), 100);
  assert.equal(await page.locator('#grupos article').count(), 200);
  assert.match(await text(page, '#grupos'), /Se muestran 200 de 500 resultados: faltan 300/);
  assert.match(await text(page, '#rechazadas'), /Se muestran 200 de 50000 filas rechazadas/);
  assert.equal((await downloaded(page, '#csv-detalle')).text.split('\r\n').filter((l) => l.startsWith('Fila ')).length, 100000);
  await page.setViewportSize({ width: 375, height: 800 });
  await fits(page, 'listas recortadas');
  await page.setViewportSize({ width: 1280, height: 900 });
  ok(`100 000 filas analizadas y pintadas en ${ms} ms, con listas recortadas y CSV completo`);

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
