// Interfaz. Todo el contenido del fichero se inserta como texto (nunca como HTML).
(function () {
  'use strict';
  const U = globalThis.Umbral;
  const $ = (id) => document.getElementById(id);
  const SHOWN = 200; // resultados, rechazadas y repetidas en pantalla; los CSV lo llevan todo
  const PAGE = 100;

  let current = null; // { name, bytes }
  let result = null;
  let meta = null;
  let page = 0;
  let loadId = 0;

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.append(...children.filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
    return node;
  }
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const warn = (message) => el('p', { class: 'warning' }, message);
  const mass = (grams) => `${U.formatKg(grams)}\u00a0kg`;
  const tone = { SUPERA: 'bad', INDETERMINADO: 'doubt', 'NO SUPERA con estas filas': 'plain' };

  // El recuadro solo es una región enfocable cuando la tabla se desplaza dentro de él.
  const scrollable = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const scrolls = target.scrollWidth > target.clientWidth;
      for (const [name, value] of [['tabindex', '0'], ['role', 'region'], ['aria-label', target.querySelector('caption').textContent]]) {
        if (scrolls) target.setAttribute(name, value);
        else target.removeAttribute(name);
      }
    }
  });
  function table(caption, head, rows, numeric = []) {
    const cell = (tag, attrs, content, i) => el(tag, numeric.includes(i) ? { ...attrs, class: 'number' } : attrs, content);
    const box = el('div', { class: 'table-scroll' },
      el('table', {},
        el('caption', {}, caption),
        el('thead', {}, el('tr', {}, ...head.map((h, i) => cell('th', { scope: 'col' }, h, i)))),
        el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((c, i) => cell(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c, i)))))));
    scrollable.observe(box);
    return box;
  }
  // Lista recortada: dice cuántos faltan.
  const trimmed = (items, render, what, where) => [
    ...[render(items.slice(0, SHOWN))].flat(),
    items.length > SHOWN ? warn(`Se muestran ${SHOWN} de ${items.length} ${what}: faltan ${items.length - SHOWN}. La lista completa está en ${where}.`) : null,
  ].filter(Boolean);

  const tally = () => U.RESULTS.map((name) => `${result.groups.filter((g) => g.result === name).length} ${name}`).join(' · ');

  function renderSummary() {
    const stats = [
      ['Fichero', U.clip(meta.name, 80)],
      ['Informe generado', U.formatDate(meta.today)],
      ['Separador decimal', meta.decimal === ',' ? 'Coma' : 'Punto'],
      ['Filas de datos', `${result.fileRows}: ${count(result.rows.length, 'válida', 'válidas')} y ${count(result.rejected.length, 'rechazada', 'rechazadas')}`],
      ['Resultados por importador y año', tally()],
      ['Estado de las filas válidas', Object.entries(U.STATES).map(([state, label]) => `${label}: ${result.counts[state]}`).join(' · ')],
    ];
    $('resumen').replaceChildren(...stats.map(([term, value]) => el('div', { class: 'stat' }, el('dt', {}, term), el('dd', {}, value))));
    $('avisos').replaceChildren(...U.warnings(result).map(warn));
    $('confirmacion').hidden = !result.ambiguous;
    $('confirmado-texto').textContent = U.confirmLabel(meta.decimal);
  }

  // Nombres largos: principio, final y línea, para que dos títulos no salgan iguales.
  const title = ({ importer, line, year }) => `${importer.length > 80 ? `${importer.slice(0, 40)}…${importer.slice(-30)} (desde la línea ${line})` : importer} · ${year}`;

  function groupCard(group) {
    const sectors = U.SECTORS.filter((s) => group.sectors[s.name]).map((s) => {
      const part = group.sectors[s.name];
      return [s.name, String(part.rows), U.formatKg(part.safe), U.formatKg(part.doubt)];
    });
    const rows = Object.values(group.sectors).reduce((n, s) => n + s.rows, 0);
    const excluded = Object.entries(group.excluded).filter(([, n]) => n).map(([state, n]) => `${U.STATES[state]}: ${n}`);
    const apart = group.excluded.ELECTRICIDAD_HIDROGENO;
    const name = title(group);
    const reasons = group.reasons.filter((r) => r !== group.similar); // ese va destacado aparte
    return el('article', { class: 'group' },
      el('h3', {}, name),
      el('p', { class: `badge ${tone[group.result]}` }, group.result),
      el('p', {}, 'Masa segura: ', el('strong', {}, mass(group.safe)), ' · Masa dudosa: ', el('strong', {}, mass(group.doubt)), ' · Umbral: 50\u00a0000\u00a0kg'),
      group.crossing && el('p', {}, `El acumulado seguro, ordenado por fecha y línea, pasa de 50\u00a0000\u00a0kg el ${U.formatDate(group.crossing.date)}, en la línea ${group.crossing.line}.`),
      group.byRepeats && warn(`Supera solo contando filas repetidas (mismo importador y referencia o, sin referencia, filas idénticas): contando una de cada, la masa segura sería ${mass(group.safe - group.surplus)}. Comprueba si están duplicadas.`),
      group.similar && warn(group.similar),
      reasons.length > 0 && el('ul', {}, ...reasons.map((r) => el('li', {}, r))),
      group.near && warn('Aviso propio, no legal: la masa segura llega al 80 % del umbral (40\u00a0000\u00a0kg) o más.'),
      apart > 0 && warn(`Electricidad o hidrógeno: ${count(apart, 'fila', 'filas')} (${mass(group.apartGrams)} declarados) que no suman. El art. 2 bis no se les aplica (art. 2 bis.4): revísalas aparte.`),
      sectors.length
        ? table(`Subtotales por sector de ${name}`, ['Sector', 'Filas', 'Segura (kg)', 'Dudosa (kg)'],
          [...sectors, ['Total', String(rows), U.formatKg(group.safe), U.formatKg(group.doubt)]], [1, 2, 3])
        : el('p', {}, 'Ninguna fila suma ni es dudosa.'),
      excluded.length > 0 && el('p', { class: 'hint' }, `Filas que no suman: ${excluded.join(' · ')}.`));
  }

  function renderGroups() {
    $('grupos').replaceChildren(...(result.groups.length
      ? trimmed(result.groups, (items) => items.map(groupCard), 'resultados', 'el CSV de resumen')
      : [warn(`No hay filas válidas con despacho en 2026 o posterior: no se puede dar ningún resultado.${result.rejected.length ? ' Revisa las filas rechazadas.' : ''}`)]));
  }

  function renderLists() {
    $('rechazadas').replaceChildren(...(result.rejected.length
      ? trimmed(result.rejected, (items) => table('Filas que no entran en las sumas', ['Línea', 'Motivo'],
        items.map((r) => [String(r.line), r.reason])), 'filas rechazadas', 'el CSV de detalle')
      : [el('p', {}, 'Ninguna.')]));
    $('repetidas').replaceChildren(...(result.duplicates.length
      ? trimmed(result.duplicates, (items) => table('Mismo importador y referencia en varias filas', ['Importador', 'Referencia', 'Líneas'],
        items.map((d) => [U.clip(d.importer), U.clip(d.ref), `${d.lines.slice(0, 20).join(', ')}${d.lines.length > 20 ? ` y ${d.lines.length - 20} más` : ''}`])),
      'pares repetidos', 'el CSV de detalle (columna «Referencia repetida»)')
      : [el('p', {}, 'Ninguna.')]));
  }

  function renderRows() {
    const total = result.rows.length;
    const pages = Math.max(1, Math.ceil(total / PAGE));
    page = Math.min(Math.max(page, 0), pages - 1);
    const shown = result.rows.slice(page * PAGE, (page + 1) * PAGE);
    $('filas').replaceChildren(total
      ? table('Estado de cada fila válida', ['Línea', 'Estado, sector y motivo', 'Importador y referencia', 'Despacho', 'Código y origen', 'Masa neta'],
        shown.map((r) => [
          String(r.line),
          el('div', { class: 'reason' }, el('strong', {}, U.STATES[r.state]), ` · ${r.sector}`, el('span', { class: 'sub' }, r.reason)),
          el('div', {}, U.clip(r.importer), r.ref && el('span', { class: 'sub' }, `${U.clip(r.ref)}${r.repeated ? ' · repetida' : ''}`)),
          U.formatDate(r.date),
          el('div', {}, r.code, el('span', { class: 'sub' }, `Origen ${r.country}`)),
          el('div', {}, mass(r.grams), r.ambiguous && el('span', { class: 'sub' }, '¿miles?')),
        ]), [5])
      : el('p', {}, 'No hay filas válidas.'));
    $('pagina').textContent = total
      ? `Página ${page + 1} de ${pages}: filas válidas ${page * PAGE + 1} a ${page * PAGE + shown.length} de ${total}.`
      : '';
    // aria-disabled en vez de disabled: el foco no se pierde al llegar al extremo.
    for (const [id, off] of [['primera', page === 0], ['anterior', page === 0], ['siguiente', page === pages - 1], ['ultima', page === pages - 1]]) {
      $(id).setAttribute('aria-disabled', String(off));
    }
  }

  function clear() {
    current = null;
    result = null;
    meta = null;
    page = 0;
    $('resultados').hidden = true;
    $('confirmado').checked = false;
    $('confirmacion').hidden = true;
    for (const id of ['resumen', 'avisos', 'grupos', 'rechazadas', 'repetidas', 'filas', 'pagina', 'errores', 'estado']) $(id).replaceChildren();
  }

  function fail(name, error) {
    clear();
    const reason = error instanceof U.Rejected ? error.message : `No se ha podido leer (${error.message}).`;
    $('errores').replaceChildren(el('p', {}, el('strong', {}, 'No se ha cargado nada y no quedan resultados anteriores.')),
      el('p', {}, `${U.clip(name, 80)}: ${reason}`));
  }

  // Lee y calcula de nuevo desde los bytes con el separador decimal elegido.
  function analyze(verb) {
    const { name, bytes } = current;
    try {
      meta = { name, today: U.localToday(), decimal: $('decimal').value };
      result = U.review(U.readCsv(bytes, meta), { confirmed: $('confirmado').checked });
      page = 0;
      renderSummary();
      renderGroups();
      renderLists();
      renderRows();
      $('resultados').hidden = false;
      $('estado').textContent = `${verb}: ${count(result.rows.length, 'fila válida', 'filas válidas')} y ${count(result.rejected.length, 'rechazada', 'rechazadas')}. Resultados: ${tally()}.`;
    } catch (error) {
      fail(name, error);
    }
  }

  async function load(selected) {
    if (!selected.length) return;
    const mine = ++loadId;
    clear(); // mientras se lee no quedan cifras de otro fichero
    $('estado').textContent = 'Analizando…';
    const [file] = selected;
    try {
      if (selected.length > 1) throw new U.Rejected('Carga un solo fichero cada vez.');
      if (file.size > U.MAX_BYTES) throw new U.Rejected('El fichero supera los 20 MB.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (mine !== loadId) return;
      current = { name: file.name, bytes };
      analyze('Análisis terminado');
    } catch (error) {
      if (mine === loadId) fail(file.name, error);
    }
  }

  function download(name, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $('fichero').addEventListener('change', (event) => {
    const selected = [...event.target.files];
    event.target.value = ''; // permite volver a elegir el mismo fichero corregido
    load(selected);
  });
  // Soltar fuera de la zona tampoco debe abrir el fichero en la pestaña.
  const withFiles = (event) => event.dataTransfer?.types.includes('Files'); // el texto arrastrado sigue su curso
  document.addEventListener('dragover', (event) => {
    if (!withFiles(event)) return;
    event.preventDefault();
    $('zona').classList.add('over');
  });
  document.addEventListener('dragleave', (event) => { if (!event.relatedTarget) $('zona').classList.remove('over'); });
  document.addEventListener('drop', (event) => {
    if (!withFiles(event)) return;
    event.preventDefault();
    $('zona').classList.remove('over');
    load([...event.dataTransfer.files]);
  });
  $('ejemplo').addEventListener('click', () => {
    loadId++;
    clear();
    $('decimal').value = ','; // el ejemplo usa coma
    current = { name: 'ejemplo-ficticio.csv', bytes: new TextEncoder().encode(U.sample()) };
    analyze('Análisis terminado');
  });
  $('decimal').addEventListener('change', () => {
    $('confirmado').checked = false; // lo confirmado era sobre el otro separador
    if (current) analyze('Recalculado');
  });
  $('confirmado').addEventListener('change', () => { if (current) analyze('Recalculado'); });
  $('borrar').addEventListener('click', () => {
    loadId++;
    clear();
    $('decimal').value = ',';
    $('estado').textContent = 'Datos borrados.';
    $('fichero').focus();
  });
  const go = (to) => { page = to; renderRows(); };
  $('primera').addEventListener('click', () => go(0));
  $('anterior').addEventListener('click', () => go(page - 1));
  $('siguiente').addEventListener('click', () => go(page + 1));
  $('ultima').addEventListener('click', () => go(Infinity));
  $('plantilla').addEventListener('click', () => download('umbral-claro-plantilla.csv', U.TEMPLATE));
  $('csv-resumen').addEventListener('click', () => download('umbral-claro-resumen.csv', U.summaryCsv(result, meta)));
  $('csv-detalle').addEventListener('click', () => download('umbral-claro-detalle.csv', U.detailCsv(result, meta)));
  $('imprimir').addEventListener('click', () => window.print());

  // Textos fijos: límites, fuentes y tabla de códigos salen de las mismas reglas que se aplican.
  for (const id of ['limites', 'limites-informe']) $(id).replaceChildren(...U.LIMITS.map((text) => el('li', {}, text)));
  $('fuentes').replaceChildren(...U.SOURCES.map(([name, url]) => el('li', {}, el('a', { href: url, rel: 'noreferrer', target: '_blank' }, name))));
  const codeList = (codes) => codes.join(', ') || '—';
  $('codigos').replaceChildren(
    table('Códigos por sector', ['Sector', 'Computa', 'Dudoso', 'No computa'],
      U.SECTORS.map((s) => [s.name, codeList(s.yes), codeList(s.doubt), codeList(s.no)])),
    el('p', {}, `Aparte, no cuentan para el umbral: ${Object.entries(U.APART).map(([code, name]) => `${name.toLowerCase()} (${code})`).join(' e ')}.`));
  clear();
})();
