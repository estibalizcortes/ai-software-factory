// Interfaz. Todo el contenido del fichero se inserta como texto (nunca como HTML).
(function () {
  'use strict';
  const R = globalThis.Remesa;
  const $ = (id) => document.getElementById(id);
  const PAGE = 100;
  const PRINT_LIMIT = 2000; // shortcut: filas por tabla en el informe impreso; el CSV lleva todas

  let result = null;
  let lists = [];
  let loadId = 0;

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }

  const today = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const clip = (s, max = 140) => (s.length > max ? `${s.slice(0, max)}…` : s);

  // Tabla paginada en pantalla; al imprimir muestra hasta PRINT_LIMIT filas.
  function paged(box, caption, head, items, toCells) {
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    let page = 0;
    const body = el('tbody', {});
    const table = el('table', {},
      el('caption', {}, caption),
      el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))),
      body);
    const draw = (from, to) => body.replaceChildren(...items.slice(from, to).map((item) => {
      const [first, ...rest] = toCells(item);
      return el('tr', {}, el('th', { scope: 'row' }, first), ...rest.map((c) => el('td', {}, c)));
    }));
    const position = el('p', { role: 'status' });
    const previous = el('button', { type: 'button', class: 'secondary', 'aria-label': `Página anterior de ${caption.toLowerCase()}` }, 'Anterior');
    const next = el('button', { type: 'button', class: 'secondary', 'aria-label': `Página siguiente de ${caption.toLowerCase()}` }, 'Siguiente');
    function show(n) {
      page = Math.min(Math.max(n, 0), pages - 1);
      draw(page * PAGE, (page + 1) * PAGE);
      position.textContent = `Página ${page + 1} de ${pages} (${items.length} filas)`;
      // aria-disabled en lugar de disabled: el foco del teclado no se pierde en los extremos.
      previous.setAttribute('aria-disabled', String(page === 0));
      next.setAttribute('aria-disabled', String(page === pages - 1));
    }
    previous.addEventListener('click', () => show(page - 1));
    next.addEventListener('click', () => show(page + 1));
    box.replaceChildren(
      el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': caption }, table),
      pages > 1 ? el('div', { class: 'actions pager no-print' }, previous, position, next) : '',
      items.length > PRINT_LIMIT ? el('p', { class: 'print-only' },
        `El informe impreso muestra las primeras ${PRINT_LIMIT} de ${items.length} filas. Exporta el CSV para el listado completo.`) : '');
    show(0);
    return { print: () => draw(0, PRINT_LIMIT), restore: () => show(page) };
  }

  function render(fileName) {
    const { findings, operations } = result;
    $('veredicto').textContent = R.verdict(result.counts);
    $('veredicto').dataset.level = result.counts.error ? 'error' : result.counts.aviso ? 'aviso' : 'ok';
    const names = result.parties.slice(0, 3).map((n) => clip(n)).join(' · ');
    const stats = [
      ['Fichero', clip(fileName)],
      ['Tipo', `${result.label}, versión ${result.version}`],
      [result.partyTitle, result.parties.length > 3 ? `${names} y ${result.parties.length - 3} más` : names || 'No consta'],
      ['Operaciones', `${operations.length} en ${result.batches} ${result.batches === 1 ? 'lote' : 'lotes'}`],
      ['Importe total', result.total === null ? 'No calculable (sin operaciones, importes ilegibles o en otra moneda)' : `${R.formatAmount(result.total)} EUR`],
      ['Identificador del mensaje', clip(result.msgId) || 'No consta'],
      ['Revisado el', R.showDate(today())],
    ];
    $('resumen').replaceChildren(...stats.map(([term, value]) => el('div', { class: 'stat' }, el('dt', {}, term), el('dd', {}, value))));

    lists = [];
    if (!findings.length) {
      $('hallazgos').replaceChildren(el('p', {}, 'No hay hallazgos en las comprobaciones realizadas.'));
    } else {
      const box = el('div', {});
      // Dos columnas: la descripción se lee en un móvil sin desplazar la tabla.
      lists.push(paged(box, 'Errores y avisos', ['Ubicación', 'Hallazgo'], findings, (f) => [
        f.where,
        el('div', {},
          el('strong', { class: `level ${f.level}` }, f.level === 'error' ? 'Error' : 'Aviso'), ` · ${f.message}`,
          el('div', { class: 'hint' }, `Campo: ${f.field}`)),
      ]));
      const note = R.omittedNote(result);
      $('hallazgos').replaceChildren(note ? el('p', { class: 'warning' }, note) : '', box);
    }

    const adeudos = result.kind === '008';
    lists.push(paged($('operaciones'), 'Operaciones del fichero',
      ['Lote y operación', 'EndToEndId', result.otherTitle, 'IBAN', 'Importe', adeudos ? 'Fecha de cobro' : 'Fecha de ejecución', ...(adeudos ? ['Mandato'] : [])],
      operations, (o) => [
        `${o.lote}.${o.op}`,
        clip(o.e2e) || 'No consta',
        clip(o.name) || 'No consta',
        clip(o.iban, 40) || 'No consta',
        o.amount === null ? 'Ausente o ilegible' : `${R.formatAmount(o.amount)} ${clip(o.currency, 10)}`,
        o.date ? R.showDate(o.date) : 'No consta',
        ...(adeudos ? [clip(o.mandate) || 'No consta'] : []),
      ]));
  }

  function clear() {
    result = null;
    lists = [];
    $('resultados').hidden = true;
    for (const id of ['veredicto', 'resumen', 'hallazgos', 'operaciones', 'errores', 'estado']) $(id).replaceChildren();
    delete $('veredicto').dataset.level;
  }

  function showError(message) {
    clear();
    $('errores').replaceChildren(el('p', {}, el('strong', {}, 'No se ha revisado el fichero. '), message));
  }

  function load(bytes, fileName) {
    clear();
    try {
      result = R.analyze(R.parseXml(R.decodeXml(bytes)), today());
      render(fileName);
    } catch (error) {
      const expected = error instanceof R.XmlError || error instanceof R.Rejected;
      return showError(expected ? error.message : `Fallo inesperado al analizarlo (${error.message}).`);
    }
    $('resultados').hidden = false;
    $('estado').textContent = `Fichero revisado: ${result.operations.length} operaciones, ${result.counts.error} errores y ${result.counts.aviso} avisos.`;
    return undefined;
  }

  function download(name, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $('fichero').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = ''; // permite volver a elegir el mismo fichero corregido
    if (!file) return;
    const mine = ++loadId;
    clear();
    if (file.size > R.MAX_BYTES) return showError('El fichero supera los 20 MB.');
    $('estado').textContent = 'Analizando…';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (mine === loadId) load(bytes, file.name);
    } catch (error) {
      if (mine === loadId) showError(`No se ha podido leer (${error.message}).`);
    }
    return undefined;
  });
  $('ejemplo').addEventListener('click', () => {
    loadId++;
    load(new TextEncoder().encode(R.sampleXml(today())), 'ejemplo-ficticio.xml');
  });
  $('borrar').addEventListener('click', () => {
    loadId++;
    clear();
    $('estado').textContent = 'Datos borrados.';
    $('fichero').focus();
  });
  $('csv-operaciones').addEventListener('click', () => download('remesa-operaciones.csv', R.operationsToCsv(result)));
  $('csv-hallazgos').addEventListener('click', () => download('remesa-hallazgos.csv', R.findingsToCsv(result)));
  $('imprimir').addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => lists.forEach((list) => list.print()));
  window.addEventListener('afterprint', () => lists.forEach((list) => list.restore()));
})();
