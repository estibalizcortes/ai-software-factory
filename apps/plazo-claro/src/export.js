// Exportación a CSV (separador «;») para hojas de cálculo en español.
(function (root) {
  'use strict';
  const { describeOptions } = typeof module !== 'undefined' ? require('./review.js') : root.Plazo;

  // Un texto que empiece como una fórmula puede ejecutarse; también tras un separador o un salto de línea,
  // porque quien abra el CSV puede elegir otro y partir la celda.
  // Una sola clase (\s sin tabulador ni saltos, y comillas): un grupo repetido desborda la pila.
  const FORMULA = /(^|[;,\t\r\n])([ "\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*)(?=[=+\-@])/g;

  function csvCell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return String(value);
    let text = value.replace(FORMULA, "$1$2'");
    if (/^[\t\r\n]/.test(text)) text = `'${text}`;
    return /[";,\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  const toCsv = (rows) => `\ufeff${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
  const met = ({ ok }) => (ok === null ? 'no evaluable' : ok ? 'cumple' : 'no cumple');

  const indicatorsCsv = (result) => toCsv([
    ['Indicador', 'Artículo', 'Tipo de periodo', 'Periodo', 'Diagnóstico previo', 'N', 'Atendidas', 'Excluidas',
      'L1', 'L1 cifra', 'L2', 'L2 cifra', 'L3', 'L3 cifra', 'Veredicto', 'Motivo', 'Filas rechazadas de llamadas',
      'Llamadas posteriores al corte', 'Fecha de corte', 'Excluir abandonos'],
    ...result.indicators.flatMap((i) => i.periods.map((p) => [
      i.key, i.article, p.type, p.label, p.previous, p.n, p.attended, p.excluded,
      met(p.L1), p.L1.text, met(p.L2), p.L2.text, met(p.L3), p.L3.text, p.verdict, i.reason, result.rejected.calls,
      result.afterCut.calls, result.options.cutoff, result.options.excludeAbandons ? 'Sí' : 'No',
    ])),
  ]);

  // Lleva todos los hallazgos y todas las filas rechazadas, más lo que no se ha podido evaluar.
  function findingsCsv(result, files) {
    const notes = [
      ...describeOptions(result).map(([name, value]) => `${name}: ${value}`),
      ...(result.cases.previous ? [`Plazos de casos: ${result.cases.previous} (anteriores al 28/12/2026).`] : []),
      ...[result.cut, ...result.cases.rules].filter((r) => r.reason).map((r) => `Art. ${r.article || '8.4'}. ${r.reason}`),
    ];
    return toCsv([
      ['Tipo', 'Fichero', 'Línea', 'Identificador o clave', 'Artículo', 'Estado', 'Detalle', 'Periodo'],
      ...result.findings.map((f) => ['Hallazgo', files[f.source].name, f.line, f.id, f.article, f.status, f.detail, f.previous ? 'diagnóstico previo' : '']),
      ...['calls', 'cases'].flatMap((kind) => (files[kind]?.rejected || []).map((r) => ['Fila rechazada', files[kind].name, r.line, '', '', 'rechazada', r.reason, ''])),
      ...notes.map((note) => ['Nota', '', '', '', '', '', note, '']),
    ]);
  }

  const api = { csvCell, indicatorsCsv, findingsCsv };
  root.Plazo = Object.assign(root.Plazo || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
