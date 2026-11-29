// Indicadores de espera (arts. 8.2 y 10.3), hallazgos (8.4 y 11.1) y plazos (17). Criterios en docs/SPEC.md.
(function (root) {
  'use strict';
  const { parseDate, Rejected, clip } = typeof module !== 'undefined' ? require('./read.js') : root.Plazo;

  const DAY = 86400;
  const LIMIT = 180; // segundos: «inferior a tres minutos»
  const TWO_HOURS = 7200;
  const APPLIES = Date.UTC(2026, 11, 28) / 1000; // antes: diagnóstico previo
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const SECTORS = { basico: 'Servicio básico (no financiero)', financiero: 'Servicio financiero', otro: 'Otra empresa obligada' };
  const DISCLAIMER = 'No certifica el cumplimiento de la ley, no es la auditoría del artículo 22 ni sustituye a la revisión jurídica.';
  const BOUNDARY = 'La frontera del 28/12/2026 es un cálculo propio: doce meses desde la entrada en vigor (DT única.1 y DF 8.ª).';
  const CASE_NOTICES = [
    'El art. 21.3 del TRLGDCU (DF 3.ª) fija quince días desde la presentación para «dar respuesta a las reclamaciones», sin decir «hábiles» en lo leído: su relación con el art. 17.1 debe verla un jurista. La app no lo aplica.',
    'Art. 13.3 (consulta, queja, reclamación o incidencia): si está incompleta, el plazo de resolución empieza con la subsanación y, sin subsanación, «se considerará resuelta» (la frase leída no nombra la queja). La app no aplica ninguna de las dos reglas: cuenta siempre desde «presentado».',
    'Interpretación propia: contar como naturales los cinco días del art. 17.3 (salvo que se elijan hábiles) y fijar el inicio del cómputo de los arts. 17.2 y 17.3 en «presentado».',
  ];
  const STATES = ['en plazo', 'fuera de plazo', 'vencido', 'pendiente', 'revisar'];

  const iso = (t) => new Date(t * 1000).toISOString();
  const showDate = (t) => iso(t).slice(0, 10).split('-').reverse().join('/');
  const showTime = ({ t, fuzz = 0 }) => `${showDate(t)} ${iso(t).slice(11, fuzz ? 16 : 19)}`;
  const dayOf = (t) => Math.floor(t / DAY);
  const endOfDay = (day) => (day + 1) * DAY - 1;

  function parseHolidays(text) {
    const days = new Set();
    const invalid = [];
    for (const token of text.split(/[\s,;]+/).filter(Boolean)) {
      const date = parseDate(`${token} 00:00:00`);
      if (date) days.add(dayOf(date.t));
      else invalid.push(token);
    }
    return { days, list: [...days].sort((a, b) => a - b).map((d) => showDate(d * DAY)), invalid };
  }

  // El día «count» hábil contado desde el siguiente a «day» (lunes a viernes salvo festivos).
  function addBusinessDays(day, count, holidays) {
    while (count > 0) {
      day++;
      const weekday = (day + 4) % 7; // 0 domingo, 6 sábado
      if (weekday !== 0 && weekday !== 6 && !holidays.has(day)) count--;
    }
    return day;
  }

  // --- Indicadores: aritmética entera; las cifras se truncan para no contradecir el resultado ---

  function decimals(num, den) {
    const whole = Math.floor(num / den);
    const hundredths = Math.floor(((num - whole * den) * 100) / den);
    return `${whole},${String(hundredths).padStart(2, '0')}`;
  }

  // «waits»: esperas de las atendidas (Float64Array); «n»: solicitudes que cuentan.
  function readings(waits, n) {
    if (!n) {
      const none = () => ({ ok: null, text: '—' });
      return { L1: none(), L2: none(), L3: none(), verdict: 'no evaluable' };
    }
    const sorted = Float64Array.from(waits).sort();
    const attended = sorted.length;
    const need = Math.floor((95 * n + 99) / 100); // ceil(95·n/100)
    let quick = 0;
    let sum = 0;
    let shortest = 0;
    for (let i = 0; i < attended; i++) {
      if (sorted[i] < LIMIT) quick++;
      sum += sorted[i];
      if (i < need) shortest += sorted[i];
    }
    const L1 = { ok: 100 * quick >= 95 * n, text: `${decimals(100 * quick, n)} % en menos de 180 s (${quick} de ${n})` };
    const L2 = attended < need
      ? { ok: false, text: `solo ${attended} atendidas de ${need} necesarias` }
      : { ok: shortest < LIMIT * need, text: `media ${decimals(shortest, need)} s (${need} más cortas)` };
    const L3 = {
      ok: 100 * attended >= 95 * n && sum < LIMIT * attended,
      text: `atendidas ${decimals(100 * attended, n)} %, media ${attended ? `${decimals(sum, attended)} s` : '—'}`,
    };
    const met = [L1, L2, L3].filter((l) => l.ok).length;
    const verdict = met === 3 ? 'cumple en las tres' : met === 0 ? 'no cumple en ninguna' : 'depende de la interpretación';
    return { L1, L2, L3, verdict };
  }

  // CA24: con filas rechazadas o de varias líneas (motivo en «doubt»), nada favorable se da por bueno.
  function judge(waits, n, doubt) {
    const result = readings(waits, n);
    let favourable = false;
    for (const key of ['L1', 'L2', 'L3']) {
      const { ok } = result[key];
      if (ok) favourable = true;
      result[key].label = ok === null ? 'no evaluable' : !ok ? 'no cumple' : doubt ? 'no concluyente' : 'cumple';
    }
    if (favourable && doubt) result.verdict = `no concluyente (hay ${doubt})`;
    return result;
  }

  const previousLabel = (early, all) => (!early ? '' : early === all ? 'diagnóstico previo' : 'incluye diagnóstico previo');

  const INDICATORS = [
    { key: 'I1', article: '10.3', title: 'Llamadas recibidas: espera hasta la atención efectiva', needs: ['atencion_efectiva'] },
    { key: 'I2', article: '8.2', title: 'Atención personalizada: espera desde que se pide un agente', needs: ['solicitud_agente', 'agente_conectado'] },
  ];

  function reviewCalls(file, cutEnd, excludeAbandons, findings) {
    const months = new Map();
    const years = new Map();
    const bucket = (type, label) => ({ type, label, calls: 0, early: 0, I1: { n: 0, excluded: 0, waits: [] }, I2: { n: 0, excluded: 0, waits: [] } });
    const total = bucket('total', 'Total');
    const at = (map, key, make) => map.get(key) || map.set(key, make()).get(key);
    const has = (name) => Boolean(file?.columns.includes(name));
    const canCut = has('fin') && has('cortada_por');
    let afterCut = 0;
    let incoherent = 0;
    for (const call of file?.valid || []) {
      const { start, cut, line, id } = call;
      if (start > cutEnd) { afterCut++; continue; }
      const happened = (t) => (t !== null && t <= cutEnd ? t : null);
      const end = happened(call.end);
      const req = happened(call.req);
      let att = happened(call.att);
      let con = happened(call.con);
      // Una atención o conexión posterior al fin de la llamada no la atendió: no se cuenta a favor.
      const odd = end !== null && [att, req, con].some((t) => t !== null && t > end);
      if (odd) {
        findings.push({
          source: 'calls', line, id, article: '10.3 y 8.2', status: 'revisar', previous: start < APPLIES,
          detail: 'Hay marcas posteriores al fin de la llamada: una atención o conexión así no se cuenta y la llamada no se excluye como abandono.',
        });
        incoherent++;
        if (att > end) att = null;
        if (con > end) con = null;
      }
      const date = new Date(start * 1000);
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth();
      const periods = [
        at(months, year * 12 + month, () => bucket('mes', `${MONTHS[month]} ${year}`)),
        at(years, year, () => bucket('año', String(year))),
        total,
      ];
      const count = (indicator, from, answered) => {
        // Con «agente_conectado» no es un abandono, aunque esa conexión no se cuente.
        const abandoned = excludeAbandons && !odd && call.con === null && answered === null && cut === 'cliente' && end !== null && end >= from && end - from < LIMIT;
        for (const period of periods) {
          const data = period[indicator];
          if (abandoned) data.excluded++;
          else {
            data.n++;
            if (answered !== null) data.waits.push(answered - from);
          }
        }
      };
      for (const period of periods) {
        period.calls++;
        if (start < APPLIES) period.early++;
      }
      count('I1', start, att);
      if (req !== null) count('I2', req, con);
      const from = req !== null && req <= end ? req : start;
      if (canCut && cut === 'empresa' && con === null && end !== null && end - from >= LIMIT) {
        findings.push({
          source: 'calls', line, id, article: '8.4', status: 'revisar', previous: start < APPLIES,
          detail: `Cortó la empresa sin agente tras ${end - from} s de espera${has('agente_conectado') ? '' : ' (sin columna «agente_conectado»: no consta si hubo agente)'}.`,
        });
      }
    }
    const sorted = (map) => [...map].sort((a, b) => a[0] - b[0]).map(([, period]) => period);
    const all = [...sorted(months), ...sorted(years), total];

    const indicators = INDICATORS.map((indicator) => {
      const missing = indicator.needs.filter((name) => !has(name));
      const reason = !file ? 'No evaluable: no se ha cargado un fichero de llamadas.'
        : missing.length ? `No evaluable: falta la columna ${missing.map((c) => `«${c}»`).join(' y ')}.` : null;
      const doubt = [file?.rejected.length && 'filas rechazadas', file?.multiline && 'filas de varias líneas'].filter(Boolean).join(' y ');
      const periods = (reason ? [total] : all).map((period) => {
        const { n, excluded, waits } = period[indicator.key];
        const left = reason ? 0 : excluded;
        return {
          type: period.type, label: period.label, previous: previousLabel(period.early, period.calls),
          n: reason ? null : n, attended: reason ? null : waits.length, excluded: reason ? null : excluded,
          ...judge(waits, reason ? 0 : n, doubt),
          // CA25: veredicto sin excluir, y reserva (sin color de cumplimiento).
          verdictAll: left ? judge(waits, n + left, doubt).verdict : null,
          reserved: Boolean(doubt || left),
        };
      });
      return { ...indicator, reason, periods };
    });
    const cutReason = !file ? 'No evaluable: no se ha cargado un fichero de llamadas.'
      : canCut ? null : 'No evaluable: el art. 8.4 necesita las columnas «fin» y «cortada_por».';
    return { indicators, cut: { reason: cutReason }, afterCut, incoherent };
  }

  const continuityNotes = (sector) => [
    'Art. 17.2: solo alcanza a contratos de tracto sucesivo; la respuesta debe informar de las causas conocidas y del plazo estimado de restablecimiento, que la app no comprueba.',
    ...(sector === 'financiero' ? ['Art. 17.2 en un servicio financiero: con la reserva de supletoriedad (art. 2.5); la normativa sectorial es preferente.'] : []),
  ];

  function reviewCases(file, { sector, cutEnd, businessFive, holidays }, findings) {
    const rules = [
      { article: '17.1', title: 'Resolución en 15 días hábiles (todos los casos)', field: 'resuelto', done: 'resolved', verb: 'resolución' },
      { article: '17.2', title: 'Continuidad en servicios básicos: respuesta en 2 horas desde «presentado» (inicio: interpretación propia)', field: 'respondido', done: 'responded', verb: 'respuesta', type: 'continuidad' },
      { article: '17.3', title: `Facturación o cobros: respuesta en 5 días ${businessFive ? 'hábiles' : 'naturales'} desde «presentado» (interpretación propia)`, field: 'respondido', done: 'responded', verb: 'respuesta', type: 'facturacion' },
    ].map((rule) => ({
      ...rule,
      notes: rule.article === '17.2' && sector !== 'otro' ? continuityNotes(sector) : [],
      reason: rule.article === '17.2' && sector === 'otro' ? 'No se evalúa: el plazo de dos horas del art. 17.2 es de los servicios básicos, no de otra empresa obligada.'
        : !file ? 'No evaluable: no se ha cargado un fichero de casos.'
          : file.columns.includes(rule.field) ? null : `No evaluable: falta la columna «${rule.field}».`,
      total: 0,
      counts: Object.fromEntries(STATES.map((s) => [s, 0])),
    }));
    const cases = (file?.valid || []).filter((c) => c.presented.t <= cutEnd);
    const keys = new Map();
    for (const { key } of cases) keys.set(key, (keys.get(key) || 0) + 1);

    for (const item of cases) {
      const { line, key, type, presented } = item;
      const add = (article, status, detail) => findings.push({ source: 'cases', line, id: key, article, status, detail, previous: presented.t < APPLIES });
      if (!key) add('11.1', 'revisar', 'Sin clave identificativa. Sobre las consultas, el art. 11.1 dice: «...únicamente será preceptiva en el supuesto de que las mismas requieran de acciones posteriores o se encuentren en el supuesto primero del artículo 12, no puedan ser contestadas durante el transcurso de la propia comunicación». La app no lo comprueba. En tracto sucesivo cabe identificar por usuario.');
      else if (keys.get(key) > 1) add('comprobación propia', 'revisar', `Comprobación propia, no de la ley: clave repetida en ${keys.get(key)} casos.`);
      for (const rule of rules) {
        if (rule.reason || (rule.type && rule.type !== type)) continue;
        const raw = item[rule.done];
        const done = raw && raw.t <= cutEnd ? raw : null;
        let status;
        let deadline;
        if (rule.article === '17.2') {
          const latest = presented.t + presented.fuzz + TWO_HOURS;
          deadline = showTime({ t: presented.t + TWO_HOURS, fuzz: presented.fuzz });
          if (!done) status = cutEnd > latest ? 'vencido' : 'pendiente';
          else if (done.t + done.fuzz <= presented.t + TWO_HOURS) status = 'en plazo';
          else status = done.t > latest ? 'fuera de plazo' : 'revisar';
        } else {
          const day = dayOf(presented.t);
          const last = rule.article === '17.1' ? addBusinessDays(day, 15, holidays)
            : businessFive ? addBusinessDays(day, 5, holidays) : day + 5;
          deadline = `${showDate(last * DAY)} 23:59:59`;
          if (!done) status = cutEnd > endOfDay(last) ? 'vencido' : 'pendiente';
          else status = done.t <= endOfDay(last) ? 'en plazo' : 'fuera de plazo';
        }
        rule.total++;
        rule.counts[status]++;
        if (status === 'en plazo' || status === 'pendiente') continue;
        const doubt = status === 'revisar' ? ' Faltan los segundos y el resultado depende de ellos.' : '';
        add(rule.article, status, `Presentado ${showTime(presented)}; plazo hasta ${deadline}; ${done ? `${rule.verb} ${showTime(done)}` : `sin ${rule.verb} a la fecha de corte`}.${doubt}`);
      }
    }
    const previous = previousLabel(cases.filter((c) => c.presented.t < APPLIES).length, cases.length);
    return { rules, previous, afterCut: (file?.valid.length || 0) - cases.length };
  }

  function analyze({ calls, cases }, options) {
    const { sector, cutoff, excludeAbandons, businessFive } = options;
    const cut = parseDate(`${cutoff} 00:00:00`);
    if (!cut) throw new Rejected('La fecha de corte no es válida.');
    if (!SECTORS[sector]) throw new Rejected('Sector desconocido.');
    const cutEnd = endOfDay(dayOf(cut.t));
    const holidays = parseHolidays(options.holidays);
    const findings = [];
    const fromCalls = reviewCalls(calls, cutEnd, excludeAbandons, findings);
    const fromCases = reviewCases(cases, { sector, cutEnd, businessFive, holidays: holidays.days }, findings);
    return {
      options: { sector, sectorName: SECTORS[sector], cutoff: showDate(cut.t), excludeAbandons, businessFive },
      holidays,
      indicators: fromCalls.indicators,
      cut: fromCalls.cut,
      incoherent: fromCalls.incoherent,
      cases: { rules: fromCases.rules, previous: fromCases.previous },
      afterCut: { calls: fromCalls.afterCut, cases: fromCases.afterCut },
      rejected: { calls: calls?.rejected.length || 0, cases: cases?.rejected.length || 0 },
      multiline: calls?.multiline || 0,
      multilineCases: cases?.multiline || 0,
      fileNotes: [calls, cases].flatMap((f) => (f?.notes || []).map((note) => `${f.name || f.label}: ${note}`)),
      findings,
    };
  }

  // Opciones usadas, para el informe y los CSV.
  // «max»: elementos de cada lista que se muestran; los CSV las llevan enteras.
  function describeOptions({ options: o, holidays }, max = Infinity) {
    const list = (items) => items.slice(0, max).join(', ') + (items.length > max ? ` y ${items.length - max} más` : '');
    return [
      ['Sector', o.sectorName],
      ['Fecha de corte', o.cutoff],
      ['Festivos aplicados', list(holidays.list) || 'Ninguno: solo se excluyen sábados y domingos'],
      ['Festivos no reconocidos (no aplicados)', list(max === Infinity ? holidays.invalid : holidays.invalid.map((s) => clip(s, 30))) || 'Ninguno'],
      ['Excluir abandonos de menos de 180 s', o.excludeAbandons ? 'Sí' : 'No'],
      ['Plazo de cinco días (art. 17.3)', o.businessFive ? 'Hábiles' : 'Naturales'],
    ];
  }

  function sectorNotices(sector) {
    return [
      'La ley es supletoria de la normativa general de consumo y de la sectorial; solo se declara preferente la sectorial (art. 2.4).',
      'En comunicaciones electrónicas rige la normativa sectorial y esta ley se aplica como supletoria (art. 2.6).',
      'Puede haber plazos sectoriales distintos de los que aquí se aplican (el art. 17.1 los reserva): compruébalo para tu actividad.',
      ...(sector === 'financiero' ? [
        'Servicio financiero (art. 2.5): la ley es supletoria y quedan excluidos los arts. 13.8, 18, 19, 21, 22 y 23 (no el 17). Lee estas cifras con esa reserva.',
        'Plazos propios en servicios financieros (DF 2.ª), que la app no aplica: Ley 44/2002, art. 29.5.b, un mes desde la presentación; en servicios de pago, art. 69 del Real Decreto-ley 19/2018.',
      ] : []),
    ];
  }

  const api = { STATES, DISCLAIMER, BOUNDARY, CASE_NOTICES, parseHolidays, readings, analyze, describeOptions, sectorNotices };
  root.Plazo = Object.assign(root.Plazo || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
