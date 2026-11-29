// Interfaz. Todo el contenido de los ficheros se inserta como texto (nunca como HTML).
(function () {
  'use strict';
  const P = globalThis.Parcela;
  const $ = (id) => document.getElementById(id);
  const PAGE = 50;
  const LANGUAGES = { es: 'Español', en: 'English', fr: 'Français' };

  let inputs = [];
  let report = null;
  let parts = [];
  let loadId = 0;
  let languages = []; // idioma elegido para el mensaje de cada fichero; se conserva al recalcular

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const stats = (pairs) => pairs.map(([term, value]) => el('div', { class: 'stat' }, el('dt', {}, term), el('dd', {}, String(value))));

  function paged(caption, notes) {
    const pages = Math.max(1, Math.ceil(notes.length / PAGE));
    let page = 0;
    const body = el('tbody', {});
    const table = el('table', {},
      el('caption', {}, caption),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Ubicación'), el('th', { scope: 'col' }, 'Detalle'))),
      body);
    const position = el('p', { role: 'status' });
    const previous = el('button', { type: 'button', class: 'secondary', 'aria-label': `Página anterior: ${caption}` }, 'Anterior');
    const next = el('button', { type: 'button', class: 'secondary', 'aria-label': `Página siguiente: ${caption}` }, 'Siguiente');
    function show(n) {
      page = Math.min(Math.max(n, 0), pages - 1);
      body.replaceChildren(...notes.slice(page * PAGE, (page + 1) * PAGE).map((note) => el('tr', {},
        el('th', { scope: 'row' }, P.where(note)),
        el('td', {}, el('strong', { class: `level ${note.level}` }, P.LEVELS[note.level]), ` · ${note.message}`))));
      position.textContent = `Página ${page + 1} de ${pages} (${notes.length} filas)`;
      // aria-disabled en lugar de disabled: el foco del teclado no se pierde en los extremos.
      previous.setAttribute('aria-disabled', String(page === 0));
      next.setAttribute('aria-disabled', String(page === pages - 1));
    }
    previous.addEventListener('click', () => show(page - 1));
    next.addEventListener('click', () => show(page + 1));
    show(0);
    return [el('div', { class: 'table-scroll' }, table), pages > 1 ? el('div', { class: 'actions pager' }, previous, position, next) : null];
  }

  function fileCard(file, index) {
    const area = el('textarea', { rows: '8', readonly: '' });
    const status = el('p', { class: 'hint', role: 'status' });
    const name = P.clip(file.name, 120);
    const language = el('select', {}, ...P.LANGS.map((code) => el('option', { value: code, lang: code }, LANGUAGES[code])));
    // Copiar y descargar toman el texto del cuadro: siempre el idioma visible.
    const write = () => {
      area.lang = language.value;
      area.value = P.supplierMessage(file, language.value);
    };
    language.value = languages[index] || 'es';
    language.addEventListener('change', () => {
      languages[index] = language.value;
      status.textContent = '';
      write();
    });
    write();
    const copy = el('button', { type: 'button', class: 'secondary', 'aria-label': `Copiar mensaje: ${name}` }, 'Copiar mensaje');
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(area.value);
        status.textContent = 'Mensaje copiado.';
      } catch {
        area.focus();
        area.select();
        status.textContent = 'El navegador no permite copiar: el texto está seleccionado, cópialo con el teclado.';
      }
    });
    const save = el('button', { type: 'button', class: 'secondary', 'aria-label': `Descargar mensaje: ${name}` }, 'Descargar mensaje');
    save.addEventListener('click', () => download(`mensaje-proveedor-${index + 1}.txt`, () => area.value, 'text/plain;charset=utf-8', status));
    const ordered = ['error', 'aviso', 'cambio'].flatMap((level) => file.notes.filter((n) => n.level === level));
    return el('section', { class: 'card file-report' },
      el('h2', {}, name),
      el('dl', { class: 'stats' }, ...stats([
        ['Tipo detectado', file.type],
        ['Parcelas leídas', file.read],
        ['Exportables', file.exportable],
        ['Excluidas', file.excluded],
        ['Errores', file.counts.error],
        ['Avisos', file.counts.aviso],
      ])),
      ...(ordered.length ? paged(`Incidencias y cambios de ${name}`, ordered) : [el('p', {}, 'Sin errores, avisos ni cambios en las comprobaciones realizadas.')]),
      el('label', { class: 'language' }, `Idioma del mensaje para ${name}`, language),
      el('label', {}, `Mensaje para el proveedor de ${name}`, area),
      el('div', { class: 'actions' }, copy, save),
      status);
  }

  function render() {
    $('resumen').replaceChildren(...stats([
      ['Ficheros', report.files.length],
      ['Parcelas leídas', report.read],
      ['Exportables', report.exportable],
      ['Excluidas', report.excluded],
      ['Errores', report.errors],
      ['Avisos', report.warnings],
      ['Cambios', report.changes],
    ]));
    const unread = report.unreadable ? ` Además, ${plural(report.unreadable, 'fichero no se ha podido revisar', 'ficheros no se han podido revisar')}: sus parcelas no están en el recuento ni en el GeoJSON.` : '';
    const general = report.files.reduce((n, f) => n + (f.error ? 0 : f.notes.filter((note) => note.unchecked).length), 0);
    const unchecked = general ? ` Hay ${plural(general, 'aviso de fichero', 'avisos de fichero')}: puede haber contenido sin revisar o sin exportar.` : '';
    $('excluidas').textContent = `${plural(report.excluded, 'parcela queda', 'parcelas quedan')} fuera del GeoJSON.${unread}${unchecked}`;
    $('excluidas').dataset.level = report.excluded || report.unreadable ? 'error' : general ? 'aviso' : 'ok';
    parts = P.splitParts(report);
    $('salida').hidden = !parts.length;
    $('parte').replaceChildren(...parts.map((part, i) => el('option', { value: String(i) },
      `${i + 1} de ${parts.length}: ${plural(part.features.length, 'parcela', 'parcelas')}, ${plural(part.producers.size, 'productor', 'productores')}`)));
    const hidden = report.files.length - P.LIMITS.files;
    $('informes').replaceChildren(...report.files.slice(0, P.LIMITS.files).map(fileCard),
      ...(hidden > 0 ? [el('p', {}, `No se muestran ${hidden} ficheros más, sin revisar por superar el máximo: constan en el CSV de incidencias.`)] : []));
    const failed = report.files.filter((f) => f.error);
    $('errores').replaceChildren(...(failed.length ? [
      el('p', {}, el('strong', {}, `No se ${failed.length === 1 ? 'ha podido revisar 1 fichero' : `han podido revisar ${failed.length} ficheros`}.`)),
      el('ul', {}, ...failed.slice(0, 10).map((f) => el('li', {}, `${P.clip(f.name, 120)}: ${f.error}`))),
      failed.length > 10 ? el('p', {}, `Y ${failed.length - 10} más: consulta sus informes.`) : null,
    ].filter(Boolean) : []));
    $('resultados').hidden = false;
    $('estado').textContent = `Revisión terminada: ${plural(report.files.length, 'fichero', 'ficheros')}, ${report.read} parcelas leídas, ${report.exportable} exportables, ${report.excluded} excluidas; ${report.errors} errores y ${report.warnings} avisos.`;
  }

  function clearResults() {
    report = null;
    parts = [];
    $('resultados').hidden = true;
    for (const id of ['resumen', 'excluidas', 'parte', 'fallo', 'informes', 'errores', 'estado']) $(id).replaceChildren();
    delete $('excluidas').dataset.level;
  }

  // Deja pintar el estado antes de un cálculo largo; una carga o un borrado posteriores lo anulan.
  function run() {
    const mine = ++loadId;
    clearResults();
    $('estado').textContent = 'Revisando…';
    setTimeout(() => {
      if (mine !== loadId) return;
      try {
        report = P.review(inputs, {
          safe: $('correcciones').checked,
          requireCountry: $('exigir-pais').checked,
          cattle: $('ganado').checked,
        });
        render();
      } catch (error) {
        clearResults();
        $('errores').replaceChildren(el('p', {}, `No se ha podido completar la revisión (${error.message}).`));
      }
    }, 30);
  }

  async function load(files) {
    if (!files.length) return;
    const mine = ++loadId;
    clearResults();
    inputs = [];
    languages = [];
    $('estado').textContent = 'Leyendo ficheros…';
    let total = 0;
    const read = [];
    for (const [index, file] of files.entries()) {
      const entry = { name: file.name, size: file.size };
      // Lo que supera los límites no se lee: la revisión explica el motivo.
      if (index < P.LIMITS.files && file.size <= P.LIMITS.fileBytes && total + file.size <= P.LIMITS.totalBytes) {
        try {
          entry.bytes = new Uint8Array(await file.arrayBuffer());
          total += file.size;
        } catch (error) {
          entry.readError = error.name;
        }
      }
      if (mine !== loadId) return;
      read.push(entry);
    }
    inputs = read;
    run();
  }

  // «status»: región anunciada donde se explica un fallo al generar el fichero.
  function download(name, build, type, status = $('fallo')) {
    status.textContent = '';
    try {
      const url = URL.createObjectURL(new Blob([build()], { type }));
      el('a', { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      status.textContent = `No se ha podido generar la descarga «${name}» (${error.message}).`;
    }
  }

  $('ficheros').addEventListener('change', (event) => {
    const files = [...event.target.files];
    event.target.value = ''; // permite volver a elegir los mismos ficheros corregidos
    load(files);
  });
  // En toda la página: soltar un fichero fuera de sitio no debe abrirlo ni perder la revisión.
  const carriesFiles = (event) => event.dataTransfer?.types.includes('Files');
  window.addEventListener('dragover', (event) => { if (carriesFiles(event)) event.preventDefault(); });
  window.addEventListener('drop', (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    load([...event.dataTransfer.files]);
  });
  for (const id of ['exigir-pais', 'correcciones', 'ganado']) {
    $(id).addEventListener('change', () => { if (inputs.length) run(); });
  }
  $('ejemplo').addEventListener('click', () => {
    loadId++;
    inputs = P.sampleFiles();
    languages = [];
    run();
  });
  $('borrar').addEventListener('click', () => {
    loadId++;
    inputs = [];
    languages = [];
    clearResults();
    $('estado').textContent = 'Datos borrados.';
    $('ficheros').focus();
  });
  $('geojson').addEventListener('click', () => {
    const index = Number($('parte').value);
    download(`parcelas-parte-${index + 1}-de-${parts.length}.geojson`, () => P.partText(parts[index]), 'application/geo+json');
  });
  $('csv-incidencias').addEventListener('click', () => download('parcelas-incidencias.csv', () => P.issuesCsv(report), 'text/csv;charset=utf-8'));
  $('csv-cambios').addEventListener('click', () => download('parcelas-cambios.csv', () => P.changesCsv(report), 'text/csv;charset=utf-8'));
})();
