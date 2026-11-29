// Cálculo del registro retributivo, indicadores, umbrales y obligaciones. Sin DOM.
(function (root) {
  'use strict';

  const SEXES = ['mujer', 'hombre'];
  const EPSILON = 1e-9; // 105 frente a 100 debe contar como 5 %

  const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  function median(v) {
    if (!v.length) return null;
    const s = [...v].sort((a, b) => a - b);
    const mid = s.length >> 1;
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  // Brecha sobre la retribución de los hombres (art. 2 bis.4).
  const gap = (women, men) => (women === null || men === null || men === 0 ? null : ((men - women) / men) * 100);

  // «Un sexo supera al otro en un X %»: (mayor − menor) / menor.
  function excess(women, men) {
    if (women === null || men === null) return null;
    const hi = Math.max(women, men);
    const lo = Math.min(women, men);
    const pct = hi === lo ? 0 : lo === 0 ? Infinity : ((hi - lo) / lo) * 100;
    return { pct, higher: hi === lo ? null : women > men ? 'mujer' : 'hombre' };
  }

  function listConcepts(concepts) {
    const sum = (keys) => (p) => keys.reduce((a, k) => a + p.amounts[k], 0);
    const one = (c) => ({ key: c.key, label: c.label, amount: sum([c.key]) });
    const ofType = (type) => concepts.filter((c) => c.type === type);
    const out = [{ key: 'total', label: 'Retribución total', amount: sum(concepts.map((c) => c.key)), everyone: true }];
    out.push(...ofType('salario_base').map(one), ...ofType('pagas_extra').map(one));
    for (const [type, key, label] of [
      ['complemento', 'complementos', 'Complementos salariales (suma)'],
      ['extrasalarial', 'extrasalariales', 'Percepciones extrasalariales (suma)'],
    ]) {
      const list = ofType(type);
      if (list.length) out.push({ key, label, amount: sum(list.map((c) => c.key)) }, ...list.map(one));
    }
    return out;
  }

  // Salvo el total, cada concepto se promedia entre quienes lo perciben.
  function compare(people, concept) {
    const values = { annual: { mujer: [], hombre: [] }, hourly: { mujer: [], hombre: [] } };
    for (const p of people) {
      const amount = concept.amount(p);
      if (!concept.everyone && !(amount > 0)) continue;
      values.annual[p.sex].push(amount);
      values.hourly[p.sex].push(amount / p.hours);
    }
    const result = { key: concept.key, label: concept.label };
    for (const basis of ['annual', 'hourly']) {
      const [w, m] = SEXES.map((s) => {
        const v = values[basis][s];
        return { n: v.length, mean: mean(v), median: median(v) };
      });
      result[basis] = { mujer: w, hombre: m, gapMean: gap(w.mean, m.mean), gapMedian: gap(w.median, m.median) };
    }
    return result;
  }

  const countBySex = (people) => ({
    mujer: people.filter((p) => p.sex === 'mujer').length,
    hombre: people.filter((p) => p.sex === 'hombre').length,
  });

  function groupBy(people, field) {
    const map = new Map();
    for (const p of people) {
      if (!map.has(p[field])) map.set(p[field], []);
      map.get(p[field]).push(p);
    }
    return [...map].sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }));
  }

  // Cuatro tramos de igual tamaño; un empate que cruza una frontera se reparte según su composición.
  function quartiles(people) {
    const sorted = people
      .map((p) => ({ sex: p.sex, pay: Object.values(p.amounts).reduce((a, b) => a + b, 0) / p.hours }))
      .sort((a, b) => a.pay - b.pay);
    const size = sorted.length / 4;
    const out = [0, 1, 2, 3].map(() => ({ mujer: 0, hombre: 0 }));
    for (let start = 0; start < sorted.length;) {
      let end = start + 1;
      // Tolerancia relativa: 0,1+0,2 y 0,3 son el mismo salario.
      while (end < sorted.length && sorted[end].pay - sorted[start].pay <= Math.abs(sorted[start].pay) * EPSILON) end++;
      const block = sorted.slice(start, end);
      const share = countBySex(block);
      out.forEach((q, i) => {
        const overlap = Math.max(0, Math.min(end, (i + 1) * size) - Math.max(start, i * size));
        for (const s of SEXES) q[s] += (overlap * share[s]) / block.length;
      });
      start = end;
    }
    return out.map((q) => {
      const n = q.mujer + q.hombre;
      return { n, pctMujer: n ? (q.mujer / n) * 100 : null, pctHombre: n ? (q.hombre / n) * 100 : null };
    });
  }

  function thresholdFor(headcount) {
    if (headcount >= 100) return 5;
    return headcount >= 50 ? 25 : null;
  }

  function obligations(headcount) {
    let report;
    if (headcount >= 250) report = { required: true, every: 'cada año', covers: 'del año natural anterior', first: '2027-06-08' };
    else if (headcount >= 50) {
      const first = headcount >= 150 ? '2027-06-08' : '2031-06-08';
      report = { required: true, every: 'cada tres años', covers: 'de los tres años anteriores', first };
    } else report = { required: false, every: null, covers: null, first: null };
    return { threshold: thresholdFor(headcount), report };
  }

  // Un aviso por agrupación. Cuentan media y mediana (art. 6.b RD 902/2020), anual y por hora.
  function findFlags(sections, threshold) {
    if (threshold === null) return [];
    return sections.flatMap((section) => {
      const total = section.rows[0];
      const items = [];
      for (const basis of ['annual', 'hourly']) {
        for (const metric of ['mean', 'median']) {
          const e = excess(total[basis].mujer[metric], total[basis].hombre[metric]);
          if (e && e.pct >= threshold - EPSILON) items.push({ basis, metric, pct: e.pct, higher: e.higher });
        }
      }
      if (!items.length) return [];
      const { dimension, group } = section;
      return [{ id: JSON.stringify([dimension, group]), dimension, group, items, legal: dimension === 'empresa' }];
    });
  }

  function analyze(data, options = {}) {
    const { people } = data;
    const headcount = options.headcount || people.length;
    const concepts = listConcepts(data.concepts);
    const section = (dimension, group, members) => ({
      dimension, group, people: countBySex(members), rows: concepts.map((c) => compare(members, c)),
    });
    const company = section('empresa', 'Toda la plantilla', people);
    const groups = groupBy(people, 'group').map(([g, m]) => section('grupo', g, m));
    const values = people.some((p) => p.value) ? groupBy(people, 'value').map(([g, m]) => section('valor', g, m)) : [];

    const row = (key) => company.rows.find((r) => r.key === key);
    const complements = row('complementos');
    const pick = (r, field) => ({ annual: r ? r.annual[field] : null, hourly: r ? r.hourly[field] : null });
    const receiving = (s) => {
      const total = company.people[s];
      return total ? ((complements ? complements.annual[s].n : 0) / total) * 100 : null;
    };
    const indicators = {
      gapMean: pick(row('total'), 'gapMean'),
      complementGapMean: pick(complements, 'gapMean'),
      gapMedian: pick(row('total'), 'gapMedian'),
      complementGapMedian: pick(complements, 'gapMedian'),
      receivingComplements: { mujer: receiving('mujer'), hombre: receiving('hombre') },
      quartiles: quartiles(people),
      categories: values.length ? values : groups,
    };
    const { threshold, report } = obligations(headcount);
    return {
      headcount, rowCount: people.length, company, groups, values, indicators, threshold, report,
      flags: findFlags([company, ...groups, ...values], threshold),
    };
  }

  // Suma meses de calendario; si el día no existe en el mes destino, usa el último.
  function addMonths(isoDate, months) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
  }

  // Respuesta al derecho de información (art. 10). SMALL_GROUP es un criterio prudente propio, no legal.
  const SMALL_GROUP = 3;
  function infoRequest(data, id, requestDate) {
    const person = data.people.find((p) => p.id === id);
    if (!person) return null;
    const dimension = person.value ? 'valor' : 'grupo';
    const field = person.value ? 'value' : 'group';
    const peers = data.people.filter((p) => p[field] === person[field]);
    const concepts = listConcepts(data.concepts);
    const averages = concepts.map((c) => compare(peers, c));
    // n: en el total, toda la agrupación; en cada concepto, solo quienes lo perciben.
    // others: n sin quien solicita, que conoce su importe y puede descontarlo de la media.
    const small = concepts.flatMap((c, i) => SEXES.map((sex) => {
      const { n } = averages[i].annual[sex];
      const included = sex === person.sex && (c.everyone || c.amount(person) > 0);
      return { key: c.key, label: c.label, sex, n, others: n - (included ? 1 : 0) };
    }).filter((s) => s.n > 0 && s.others < SMALL_GROUP));
    return {
      id, sex: person.sex, dimension, group: person[field], hours: person.hours,
      own: concepts.map((c) => ({ label: c.label, annual: c.amount(person), hourly: c.amount(person) / person.hours })),
      averages,
      small,
      deadline: requestDate ? addMonths(requestDate, 2) : null,
    };
  }

  const api = { mean, median, gap, excess, quartiles, thresholdFor, obligations, analyze, addMonths, infoRequest };
  root.Paridad = Object.assign(root.Paridad || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
