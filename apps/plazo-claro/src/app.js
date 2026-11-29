// Interfaz. Todo el contenido de los ficheros se inserta como texto (nunca como HTML).
(function () {
  'use strict';
  const P = globalThis.Plazo;
  const $ = (id) => document.getElementById(id);
  const SHOWN = 200; // filas por lista en pantalla y en papel; los CSV las llevan todas

  let files = {}; // { calls, cases }, cada uno la lectura más su nombre
  let result = null;
  let loadId = 0;
  let loading = false; // mientras se lee una selección no se vuelven a mostrar cifras anteriores

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.append(...children.filter((c) => c !== null && c !== undefined && c !== ''));
    return node;
  }
  const today = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const spanish = (date) => date.split('-').reverse().join('/');
  const reference = (article) => (/^\d/.test(article) ? `art. ${article}` : article);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const warn = (message) => el('p', { class: 'warning' }, message);
  // «doubt»: un resultado con reservas (filas rechazadas o multilínea, o abandonos excluidos) no se pinta en verde.
  const badge = (text, doubt = false) => el('span', {
    class: `badge ${/^(no cumple|fuera|vencido)/.test(text) ? 'bad' : /^cumple/.test(text) && !doubt ? 'good' : 'doubt'}`,
  }, text);

  function table(caption, head, rows, className = '') {
    return el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': caption },
      el('table', { class: className },
        el('caption', {}, caption),
        el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', {}, ...rows.map(([first, ...rest]) => el('tr', {}, el('th', { scope: 'row' }, first), ...rest.map((c) => (c instanceof HTMLTableCellElement ? c : el('td', {}, c))))))));
  }
  // Lista recortada: dice cuántas filas faltan.
  const trimmed = (caption, head, items, toCells, where) => [
    table(caption, head, items.slice(0, SHOWN).map(toCells), 'long'),
    items.length > SHOWN ? warn(`Se muestran ${SHOWN} de ${items.length} filas: faltan ${items.length - SHOWN}. Están todas en ${where}.`) : null,
  ];

  const options = () => ({
    sector: $('sector').value,
    cutoff: $('corte').value,
    holidays: $('festivos').value,
    excludeAbandons: $('abandonos').checked,
    businessFive: $('habiles').checked,
  });

  const rejectedWarning = (kind) => (result.rejected[kind]
    ? warn(`Atención: ${count(result.rejected[kind], 'fila rechazada', 'filas rechazadas')} del fichero de ${files[kind].label} no entra${result.rejected[kind] === 1 ? '' : 'n'} en estas cifras (ver «Filas rechazadas»).`)
    : null);

  const casesMultilineWarning = () => (result.multilineCases
    ? warn(`Atención: hay filas del fichero de casos que ocupan varias líneas (${result.multilineCases}). Unas comillas mal puestas pueden haber absorbido casos.`)
    : null);

  function renderSummary() {
    const stats = [['Informe generado', spanish(today())]];
    for (const [kind, label] of [['calls', 'Llamadas'], ['cases', 'Casos']]) {
      const file = files[kind];
      stats.push([label, file
        ? `${P.clip(file.name, 80)}: ${count(file.rows, 'fila', 'filas')}, ${count(file.valid.length, 'válida', 'válidas')} y ${count(file.rejected.length, 'rechazada', 'rechazadas')}`
        : 'Sin fichero']);
    }
    if (result.afterCut.calls) stats.push(['Llamadas posteriores al corte (fuera de N)', String(result.afterCut.calls)]);
    if (result.afterCut.cases) stats.push(['Casos presentados después del corte (fuera)', String(result.afterCut.cases)]);
    $('resumen').replaceChildren(...stats.map(([term, value]) => el('div', { class: 'stat' }, el('dt', {}, term), el('dd', {}, value))));
    const notes = Object.values(files).flatMap((file) => file.notes.map((note) => `${P.clip(file.name, 80)}: ${note}`));
    $('avisos').replaceChildren(...[...P.sectorNotices(result.options.sector), ...notes].map(warn));
  }

  function renderIndicators() {
    const sections = result.indicators.flatMap((indicator) => [
      el('h3', {}, `${indicator.key} · ${indicator.title} (art. ${indicator.article})`),
      indicator.reason ? warn(indicator.reason) : null,
      rejectedWarning('calls'),
      result.multiline
        ? warn(`Atención: hay filas del fichero de llamadas que ocupan varias líneas (${result.multiline}) y pueden haber absorbido llamadas.`) : null,
      result.incoherent
        ? warn(`${count(result.incoherent, 'llamada tiene', 'llamadas tienen')} marcas posteriores a su fin: esas atenciones o conexiones no se cuentan. Están en «Hallazgos».`) : null,
      table(`Indicador ${indicator.key} por mes, año y total`,
        ['Periodo', 'Veredicto', 'L1: 95 % en menos de 180 s', 'L2: media del 95 % más corto', 'L3: 95 % atendidas y media', 'N', 'Atendidas', 'Excluidas'],
        indicator.periods.map((p) => {
          const reading = (r) => (r.ok === null ? '—' : el('div', {}, badge(r.label, p.reserved), r.text));
          return [
          el('div', {}, p.type === 'año' ? `Año ${p.label}` : p.label, p.previous ? el('span', { class: 'sub' }, p.previous) : null),
          el('div', {}, badge(p.verdict, p.reserved),
            p.verdictAll ? el('span', { class: 'sub' }, `Sin excluir abandonos: ${p.verdictAll}`) : null,
            result.rejected.calls ? el('span', { class: 'sub' }, 'con filas rechazadas fuera') : null),
          reading(p.L1), reading(p.L2), reading(p.L3),
          ...[p.n, p.attended, p.excluded].map((v) => el('td', { class: 'number' }, v === null ? '—' : String(v))),
          ];
        }), 'indicator'),
    ]);
    $('indicadores').replaceChildren(...sections.filter(Boolean));
  }

  function renderRules() {
    const rows = result.cases.rules.map((rule) => [
      el('div', {}, `Art. ${rule.article} · ${rule.title}`, ...rule.notes.map((note) => el('span', { class: 'sub' }, note))),
      ...(rule.reason
        ? [el('td', { colspan: String(P.STATES.length + 1) }, rule.reason)]
        : [String(rule.total), ...P.STATES.map((state) => String(rule.counts[state]))]),
    ]);
    $('plazos').replaceChildren(...[
      rejectedWarning('cases'),
      casesMultilineWarning(),
      result.cases.previous ? warn(`Estas cifras: ${result.cases.previous} (casos presentados antes del 28/12/2026).`) : null,
      ...P.CASE_NOTICES.map(warn),
      table('Resultado de cada plazo', ['Plazo', 'Casos', 'En plazo', 'Fuera de plazo', 'Vencidos', 'Pendientes', 'A revisar'], rows),
    ].filter(Boolean));
  }

  function renderFindings() {
    const { findings, cut } = result;
    const totals = new Map();
    for (const f of findings) {
      const name = `${/^\d/.test(f.article) ? `Art. ${f.article}` : 'Comprobación propia'}, ${f.status}`;
      totals.set(name, (totals.get(name) || 0) + 1);
    }
    const summary = [...totals].sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }));
    $('hallazgos').replaceChildren(...[
      cut.reason ? warn(`Art. 8.4. ${cut.reason}`) : null,
      rejectedWarning('calls'),
      rejectedWarning('cases'),
      casesMultilineWarning(),
      ...(findings.length ? [
        el('ul', {}, ...summary.map(([name, n]) => el('li', {}, `${name}: ${n}`))),
        ...trimmed('Hallazgos por fila', ['Fichero y línea', 'Hallazgo'], findings, (f) => [
          `${P.clip(files[f.source].name, 40)}, línea ${f.line}`,
          el('div', {}, badge(`${f.status} · ${reference(f.article)}`), f.detail,
            el('span', { class: 'sub' }, `${f.source === 'calls' ? 'Identificador' : 'Clave'}: ${P.clip(f.id) || 'sin clave'}${f.previous ? ' · diagnóstico previo' : ''}`)),
        ], 'el CSV de hallazgos'),
      ] : [el('p', {}, 'No hay hallazgos en lo que se ha podido evaluar.')]),
    ].filter(Boolean));
  }

  function renderRejected() {
    const rows = Object.values(files).flatMap((file) => file.rejected.map((r) => ({ name: file.name, ...r })));
    $('rechazadas').replaceChildren(...(rows.length
      ? trimmed('Filas que no entran en el cálculo', ['Fichero y línea', 'Motivo'], rows, (r) => [`${P.clip(r.name, 40)}, línea ${r.line}`, r.reason], 'el CSV de hallazgos').filter(Boolean)
      : [el('p', {}, 'Ninguna.')]));
  }

  function renderOptions() {
    const full = P.describeOptions(result);
    // En pantalla, las listas largas se recortan; el informe impreso las lleva enteras.
    $('opciones').replaceChildren(el('dl', { class: 'stats' }, ...P.describeOptions(result, 40).map(([term, short], i) => el('div', { class: 'stat' },
      el('dt', {}, term),
      el('dd', {}, ...(full[i][1] === short ? [short] : [el('span', { class: 'no-print' }, short), el('span', { class: 'print-only' }, full[i][1])]))))));
  }

  // Recalcula todo con los ficheros cargados y las opciones actuales.
  function recompute() {
    const chosen = options();
    const { invalid } = P.parseHolidays(chosen.holidays);
    $('aviso-opciones').replaceChildren(...(invalid.length
      ? [el('p', {}, `Festivos no reconocidos, no se aplican: ${invalid.slice(0, 10).map((s) => `«${P.clip(s, 30)}»`).join(', ')}${invalid.length > 10 ? ` y ${invalid.length - 10} más` : ''}.`)]
      : []));
    // Región viva: solo cambia (y se anuncia) cuando cambia el sector.
    if ($('aviso-sector').dataset.sector !== chosen.sector) {
      $('aviso-sector').dataset.sector = chosen.sector;
      $('aviso-sector').replaceChildren(...P.sectorNotices(chosen.sector).map(warn));
    }
    result = null;
    $('resultados').hidden = true;
    // No se escribe en el campo mientras se edita (se perdería lo tecleado): sin fecha, se pide.
    if (!chosen.cutoff) $('aviso-opciones').append(el('p', {}, 'Falta la fecha de corte o está incompleta: indícala. Mientras tanto no se muestran cifras.'));
    if (!chosen.cutoff || loading || (!files.calls && !files.cases)) return;
    try {
      result = P.analyze(files, chosen);
      renderSummary();
      renderIndicators();
      renderRules();
      renderFindings();
      renderRejected();
      renderOptions();
      $('resultados').hidden = false;
    } catch (error) {
      result = null;
      $('aviso-opciones').append(el('p', {}, `No se ha podido recalcular: ${error.message}`));
    }
  }

  function clear() {
    files = {};
    result = null;
    loading = false;
    $('resultados').hidden = true;
    for (const id of ['avisos', 'resumen', 'indicadores', 'plazos', 'hallazgos', 'rechazadas', 'opciones', 'errores', 'estado']) $(id).replaceChildren();
  }

  function showErrors(messages) {
    clear();
    $('errores').replaceChildren(el('p', {}, el('strong', {}, 'No se ha cargado nada y no quedan datos anteriores.')),
      ...messages.map((message) => el('p', {}, message)));
  }

  // Una selección se carga entera o no se carga: nunca quedan cifras de un fichero que no es el elegido.
  function add(read) {
    $('errores').replaceChildren();
    const replaced = read.filter((f) => files[f.kind]).map((f) => f.label);
    for (const file of read) files[file.kind] = file;
    recompute();
    $('estado').textContent = result
      ? `Revisión terminada: ${read.map((f) => `${f.label}, ${count(f.valid.length, 'fila válida', 'filas válidas')} y ${count(f.rejected.length, 'rechazada', 'rechazadas')}`).join('; ')}.${replaced.length ? ` Sustituye al fichero anterior de ${replaced.join(' y ')}.` : ''}`
      : 'Ficheros leídos; corrige las opciones para ver el resultado.';
  }

  async function load(selected) {
    if (!selected.length) return;
    const mine = ++loadId;
    loading = true;
    $('errores').replaceChildren();
    $('resultados').hidden = true; // mientras se lee no se muestran cifras de otros ficheros
    $('estado').textContent = 'Analizando…';
    const read = [];
    const errors = [];
    for (const file of selected) {
      try {
        if (file.size > P.MAX_BYTES) throw new P.Rejected('El fichero supera los 30 MB.');
        const parsed = { ...P.readCsv(new Uint8Array(await file.arrayBuffer())), name: file.name };
        if (read.some((f) => f.kind === parsed.kind)) throw new P.Rejected(`Has elegido dos ficheros de ${parsed.label}: únelos en uno solo.`);
        read.push(parsed);
      } catch (error) {
        const reason = error instanceof P.Rejected ? error.message : `No se ha podido leer (${error.message}).`;
        errors.push(`${P.clip(file.name, 80)}: ${reason}`);
      }
      if (mine !== loadId) return;
    }
    loading = false;
    if (errors.length) showErrors(errors);
    else add(read);
  }

  function download(name, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $('ficheros').addEventListener('change', (event) => {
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
    $('corte').value = today();
    const sample = P.sample(today());
    add([['llamadas', sample.calls], ['casos', sample.cases]]
      .map(([name, text]) => ({ ...P.readCsv(new TextEncoder().encode(text)), name: `${name}-ejemplo-inventado.csv` })));
  });
  function optionChanged() {
    recompute();
    if (loading || (!files.calls && !files.cases)) return;
    // Sin fecha, la petición ya se anuncia en su aviso: el estado no la pisa.
    const failed = $('corte').value ? 'No se ha podido recalcular: no se muestran cifras.' : '';
    $('estado').textContent = result ? 'Recalculado con las nuevas opciones.' : failed;
  }
  for (const id of ['sector', 'corte', 'festivos', 'abandonos', 'habiles']) $(id).addEventListener('change', optionChanged);
  // Al vaciarse la fecha no esperan a «change» las cifras anteriores.
  $('corte').addEventListener('input', () => { if (!$('corte').value) optionChanged(); });
  $('borrar').addEventListener('click', () => {
    loadId++;
    clear();
    $('estado').textContent = 'Datos borrados.';
    $('ficheros').focus();
  });
  $('csv-indicadores').addEventListener('click', () => download('plazo-claro-indicadores.csv', P.indicatorsCsv(result)));
  $('csv-hallazgos').addEventListener('click', () => download('plazo-claro-hallazgos.csv', P.findingsCsv(result, files)));
  $('imprimir').addEventListener('click', () => window.print());

  $('corte').value = today();
  recompute();
})();
