// Interfaz. Todo el contenido del fichero se inserta como texto (nunca como HTML).
(function () {
  'use strict';
  const P = globalThis.Paridad;
  const $ = (id) => document.getElementById(id);
  const MAX_BYTES = 20 * 1024 * 1024;

  let data = null;
  let analysis = null;
  let loadId = 0;
  const justifications = new Map();

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }

  const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
  const decimals = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v) => (v === null ? '—' : euros.format(v));
  // El redondeo flotante puede dar -0,0000001, que se mostraría como «-0,00 %».
  const percent = (v) => (v === null ? 'No calculable'
    : Number.isFinite(v) ? `${decimals.format(Math.abs(v) < 0.005 ? 0 : v)} %` : '∞');
  const date = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
  const today = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const plural = (s) => (s === 'mujer' ? 'mujeres' : 'hombres');

  function table(caption, head, bodies) {
    const rows = (list) => list.map(([first, ...rest]) =>
      el('tr', {}, el('th', { scope: 'row' }, first), ...rest.map((c) => el('td', {}, c))));
    const node = el('table', {},
      el('caption', {}, caption),
      el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))),
      ...bodies.map(({ title, rows: list }) => el('tbody', {},
        title ? el('tr', { class: 'group' }, el('th', { colspan: head.length, scope: 'rowgroup' }, title)) : null,
        ...rows(list))));
    return el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': caption }, node);
  }

  function renderSummary() {
    const { company, indicators, headcount, threshold, report } = analysis;
    const stat = (label, value, note) => el('div', { class: 'stat' },
      el('p', { class: 'stat-label' }, label), el('p', { class: 'stat-value' }, value), el('p', { class: 'hint' }, note));
    $('cifras').replaceChildren(
      stat('Personas en el fichero', String(analysis.rowCount), `${company.people.mujer} mujeres · ${company.people.hombre} hombres`),
      stat('Brecha media anual', percent(indicators.gapMean.annual), `Por hora: ${percent(indicators.gapMean.hourly)}`),
      stat('Brecha mediana anual', percent(indicators.gapMedian.annual), `Por hora: ${percent(indicators.gapMedian.hourly)}`),
      stat('Umbral de justificación', threshold === null ? 'Sin umbral' : `${threshold} %`, `Plantilla: ${headcount}`),
    );

    const items = ['Llevar el registro retributivo de toda la plantilla, incluida la dirección.',
      'Informar al menos una vez al año a todo el personal de su derecho a solicitar y recibir información retributiva y del procedimiento para ejercerlo (art. 10.3 del RD 902/2020).'];
    items.push(threshold === null
      ? 'Con menos de 50 personas no se aplica el umbral de justificación en el registro.'
      : `Justificar en el registro las diferencias de media o mediana del ${threshold} % o más.`);
    items.push(report.required
      ? `Informe de brecha ${report.every}, respecto ${report.covers} (art. 11.3 del RD 902/2020); el primero, antes del ${date(report.first)}.`
      : 'Con menos de 50 personas no hay informe de brecha periódico.');
    if (headcount >= 150 && headcount < 250) {
      items.push('El periodo que cubre el primer informe está por confirmar.');
    }
    if (report.required) {
      items.push('Facilitar el indicador g) del informe a todas las personas trabajadoras y a su representación legal (art. 11.4 del RD 902/2020).');
    }
    if (headcount !== analysis.rowCount) {
      items.push(`Atención: la plantilla declarada (${headcount}) no coincide con las filas del fichero (${analysis.rowCount}).`);
    }
    $('obligaciones').replaceChildren(...items.map((t) => el('li', {}, t)));

    if (!analysis.flags.length) {
      $('avisos').replaceChildren(el('p', {}, threshold === null
        ? 'No se evalúan umbrales con esta plantilla.'
        : 'Ninguna diferencia de medias o medianas alcanza el umbral.'));
      return;
    }
    $('avisos').replaceChildren(...analysis.flags.map((f) => {
      const where = f.legal ? 'Toda la plantilla' : `${P.DIMENSIONS[f.dimension]}: ${f.group}`;
      const text = el('textarea', { rows: '3' });
      text.value = justifications.get(f.id) || '';
      const mirror = el('p', { class: 'print-only' }, text.value || 'Sin justificación registrada.');
      text.addEventListener('input', () => {
        justifications.set(f.id, text.value);
        mirror.textContent = text.value || 'Sin justificación registrada.';
      });
      const differences = f.items.map((d) => el('li', {},
        `${d.metric === 'mean' ? 'Media' : 'Mediana'} ${d.basis === 'annual' ? 'anual' : 'por hora'}: la de ${plural(d.higher)} supera a la otra en un ${percent(d.pct)}.`));
      return el('article', { class: f.legal ? 'flag legal' : 'flag' },
        el('h4', {}, where),
        el('p', {}, el('strong', {}, f.legal ? 'Requiere justificación.' : 'Revisión recomendada.')),
        el('ul', {}, ...differences),
        el('label', {}, `Justificación de «${where}», con criterios objetivos no relacionados con el sexo`, text),
        mirror);
    }));
  }

  function renderIndicators() {
    const i = analysis.indicators;
    const pair = (v) => [percent(v.annual), percent(v.hourly)];
    const main = table('Brechas globales', ['Indicador', 'Anual', 'Por hora'], [{ rows: [
      ['a) Brecha media', ...pair(i.gapMean)],
      ['b) Brecha media en complementos', ...pair(i.complementGapMean)],
      ['c) Brecha mediana', ...pair(i.gapMedian)],
      ['d) Brecha mediana en complementos', ...pair(i.complementGapMedian)],
    ] }]);
    const receiving = table('e) Personas que perciben complementos', ['Sexo', 'Proporción'], [{ rows: [
      ['Mujeres', percent(i.receivingComplements.mujer)],
      ['Hombres', percent(i.receivingComplements.hombre)],
    ] }]);
    const names = ['1.er cuartil (menor)', '2.º cuartil', '3.er cuartil', '4.º cuartil (mayor)'];
    const quartiles = table('f) Distribución por cuartiles de retribución por hora', ['Cuartil', 'Mujeres', 'Hombres', 'Reparto'],
      [{ rows: i.quartiles.map((q, n) => {
        const bar = el('div', { class: 'bar', 'aria-hidden': 'true' }, el('span', {}));
        bar.firstChild.style.width = `${q.pctMujer || 0}%`;
        return [names[n], percent(q.pctMujer), percent(q.pctHombre), bar];
      }) }]);
    const categories = table(
      `g) Brecha por ${analysis.values.length ? 'agrupación de igual valor' : 'grupo o puesto'} y concepto`,
      ['Concepto', 'Media anual', 'Media por hora'],
      i.categories.map((s) => ({
        title: `${s.group} (${s.people.mujer} mujeres, ${s.people.hombre} hombres)`,
        rows: s.rows.map((r) => [r.label, percent(r.annual.gapMean), percent(r.hourly.gapMean)]),
      })));
    $('indicadores').replaceChildren(main, receiving, quartiles, categories);
  }

  function renderRegister() {
    const sections = [analysis.company, ...analysis.groups, ...analysis.values];
    const label = (s) => (s.dimension === 'empresa' ? s.group : `${P.DIMENSIONS[s.dimension]}: ${s.group}`);
    const select = $('agrupacion');
    const previous = Number(select.value) || 0;
    select.replaceChildren(...sections.map((s, n) => el('option', { value: n }, label(s))));
    select.value = previous < sections.length ? previous : 0;
    $('tablas-registro').replaceChildren(...sections.map((s) => table(
      label(s),
      ['Concepto', 'Mujeres (n)', 'Media mujeres', 'Mediana mujeres', 'Hombres (n)', 'Media hombres', 'Mediana hombres', 'Brecha media', 'Brecha mediana'],
      [['annual', 'Cómputo anual'], ['hourly', 'Por hora']].map(([basis, title]) => ({
        title,
        rows: s.rows.map((r) => {
          const c = r[basis];
          return [r.label, String(c.mujer.n), money(c.mujer.mean), money(c.mujer.median), String(c.hombre.n),
            money(c.hombre.mean), money(c.hombre.median), percent(c.gapMean), percent(c.gapMedian)];
        }),
      })))));
    showSelectedSection();
  }

  function showSelectedSection() {
    [...$('tablas-registro').children].forEach((node, n) => node.classList.toggle('off-screen', n !== Number($('agrupacion').value)));
  }

  function renderCover() {
    $('portada').replaceChildren(
      el('h1', {}, `Registro retributivo${$('empresa').value ? ` · ${$('empresa').value}` : ''}`),
      el('p', {}, `Año de referencia: ${$('anio').value || '—'} · Generado el ${date(today())}`),
      el('p', {}, `Consulta a la representación legal: ${date($('consulta').value)}`));
  }

  function render() {
    if (!data) return; // ocultar el campo con foco durante una carga dispara su «change»
    const headcount = Math.floor(Number($('plantilla-total').value));
    analysis = P.analyze(data, { headcount: headcount > 0 ? headcount : undefined });
    renderSummary();
    renderIndicators();
    renderRegister();
    renderCover();
  }

  function clear() {
    data = null;
    analysis = null;
    justifications.clear();
    $('resultados').hidden = true;
    for (const id of ['cifras', 'obligaciones', 'avisos', 'indicadores', 'tablas-registro', 'agrupacion', 'personas', 'respuesta', 'portada', 'errores', 'lectura']) {
      $(id).replaceChildren();
    }
    for (const id of ['empresa', 'anio', 'plantilla-total', 'consulta', 'persona', 'fecha-solicitud']) $(id).value = '';
    $('estado').textContent = '';
  }

  const hasUnsaved = () => [...justifications.values()].some((v) => v.trim());
  const mayDiscard = () => !hasUnsaved() || confirm('Se perderán las justificaciones escritas. ¿Continuar?');

  function showErrors(errors, unit = 'Línea') {
    const shown = errors.slice(0, 50).map((e) => el('li', {},
      `${e.line ? `${unit} ${e.line}` : 'Fichero'}${e.column ? `, ${e.column}` : ''}: ${e.message}`));
    const rest = errors.length - shown.length;
    // Con el tope alcanzado la revisión se interrumpió: el recuento sería engañoso.
    if (rest > 0) shown.push(el('li', {}, errors.length >= P.MAX_ERRORS ? '… y hay más errores.' : `… y ${rest} errores más.`));
    $('errores').replaceChildren(el('p', {}, el('strong', {}, 'No se ha calculado nada. Corrige el fichero:')), el('ul', {}, ...shown));
  }

  // Solo los .xlsx traen hoja: se dice cuál se ha leído y qué conviene revisar.
  function showSheet({ sheet, warnings }) {
    $('lectura').replaceChildren(el('p', {}, `Hoja leída: «${sheet}».`),
      ...(warnings.length ? [el('ul', { class: 'warning' }, ...warnings.map((w) => el('li', {}, w)))] : []));
  }

  function load(parsed) {
    clear();
    if (parsed.sheet !== undefined) showSheet(parsed);
    if (parsed.errors.length) return showErrors(parsed.errors, parsed.sheet === undefined ? 'Línea' : 'Fila');
    data = parsed;
    $('anio').value = new Date().getFullYear() - 1;
    $('plantilla-total').value = data.people.length;
    $('fecha-solicitud').value = today();
    $('personas').replaceChildren(...data.people.map((p) => el('option', { value: p.id })));
    $('resultados').hidden = false;
    render();
    $('estado').textContent = `Fichero analizado: ${data.people.length} personas.`;
  }

  function download(name, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderResponse(event) {
    event.preventDefault();
    const id = $('persona').value.trim();
    const requested = $('fecha-solicitud').value;
    const r = P.infoRequest(data, id, requested);
    if (!r) {
      $('respuesta').replaceChildren(el('p', { class: 'error' }, `No existe ninguna persona con el código «${id}».`));
      return;
    }
    const kind = r.dimension === 'valor' ? 'trabajos de igual valor' : 'el mismo grupo o puesto';
    const print = el('button', { type: 'button', class: 'no-print' }, 'Imprimir solo la respuesta');
    print.addEventListener('click', () => {
      document.body.classList.add('print-response');
      window.print();
    });
    $('respuesta').replaceChildren(
      r.small.length ? el('div', { class: 'warning no-print' },
        el('p', {}, 'Aviso interno: estas medias son de una o dos personas, o quedan en una o dos al descontar a quien solicita (que conoce su propio sueldo), y pueden revelar retribuciones de personas concretas. Revisa la confidencialidad con tu delegado de protección de datos antes de entregar la respuesta.'),
        el('ul', {}, ...r.small.map((s) => el('li', {},
          `${s.label}${s.key.startsWith('extrasalarial:') ? ' (extrasalarial)' : ''}: ${s.n} ${s.n === 1 ? s.sex : plural(s.sex)}${
            s.others < s.n ? ` (${s.others} sin contar a quien solicita)` : ''}`)))) : '',
      el('article', { class: 'letter' },
        el('h3', {}, 'Respuesta a la solicitud de información retributiva'),
        el('p', {}, `${$('empresa').value || 'Empresa'} · Persona solicitante: ${r.id}`),
        el('p', {}, `Solicitud recibida el ${date(requested)}. Plazo máximo de respuesta: ${date(r.deadline)}. Año de referencia: ${$('anio').value || '—'}.`),
        table('Tu retribución', ['Concepto', 'Anual', 'Por hora'],
          [{ rows: r.own.map((c) => [c.label, money(c.annual), money(c.hourly)]) }]),
        table(`Retribución media por sexo en ${kind}: ${r.group}`,
          // Anual y por hora en columnas: la cabecera se repite al imprimir y cada página se entiende sola.
          ['Concepto', 'Mujeres (n)', 'Mujeres: media anual', 'Mujeres: media por hora',
            'Hombres (n)', 'Hombres: media anual', 'Hombres: media por hora'],
          [{ rows: r.averages.map(({ label, annual, hourly }) => [label,
            ...['mujer', 'hombre'].flatMap((s) => [String(annual[s].n), money(annual[s].mean), money(hourly[s].mean)])]) }]),
        el('p', {}, 'La retribución total incluye a todas las personas de la comparación; cada concepto se promedia solo entre quienes lo perciben, y (n) indica cuántas son. «—»: no hay ninguna persona de ese sexo con la que calcular la media.'),
        el('p', {}, 'Si la información es inexacta o está incompleta, puedes solicitar, personalmente o a través de tus representantes, aclaraciones y detalles adicionales y razonables sobre cualquiera de los datos facilitados, y recibir una respuesta motivada en el plazo de quince días desde la recepción de la solicitud de aclaración. Los datos sobre otras personas solo pueden usarse para ejercer el derecho a la igualdad retributiva.'),
        el('p', {}, 'Fecha de entrega: ____________   Firma: ____________')),
      print);
  }

  $('fichero').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || !mayDiscard()) return;
    const mine = ++loadId;
    clear();
    if (file.size > MAX_BYTES) return showErrors([{ line: 0, column: '', message: 'El fichero supera los 20 MB.' }]);
    $('estado').textContent = 'Leyendo el fichero…';
    try {
      const parsed = await P.parseFile(new Uint8Array(await file.arrayBuffer()));
      if (mine === loadId) load(parsed);
    } catch (error) {
      if (mine !== loadId) return;
      clear();
      showErrors([{ line: 0, column: '', message: `No se ha podido leer el fichero (${error.message}).` }]);
    }
  });
  $('ejemplo').addEventListener('click', () => {
    if (!mayDiscard()) return;
    loadId++;
    load(P.parsePayroll(P.sampleCsv()));
    $('empresa').value = 'Empresa de ejemplo (ficticia)';
    renderCover();
  });
  $('plantilla').addEventListener('click', () => download('plantilla-paridad.csv', '﻿' + P.templateCsv()));
  $('exportar').addEventListener('click', () => download('registro-retributivo.csv', P.registerToCsv(analysis)));
  $('borrar').addEventListener('click', () => { if (mayDiscard()) { loadId++; clear(); } });
  $('imprimir').addEventListener('click', () => window.print());
  $('plantilla-total').addEventListener('change', render);
  for (const id of ['empresa', 'anio', 'consulta']) $(id).addEventListener('input', renderCover);
  for (const id of ['empresa', 'anio', 'persona', 'fecha-solicitud']) {
    $(id).addEventListener('input', () => $('respuesta').replaceChildren()); // nunca imprimir una respuesta desfasada
  }
  $('agrupacion').addEventListener('change', showSelectedSection);
  $('solicitud').addEventListener('submit', renderResponse);
  window.addEventListener('afterprint', () => document.body.classList.remove('print-response'));
  window.addEventListener('beforeunload', (e) => { if (hasUnsaved()) e.preventDefault(); });
})();
