// Exportación a CSV (separador «;») para hojas de cálculo en español.
(function (root) {
  'use strict';
  const { DISCLAIMER, BOUNDARY, CASE_NOTICES, describeOptions, sectorNotices } = typeof module !== 'undefined' ? require('./review.js') : root.Plazo;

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
  // Los CSV viajan sin el informe: llevan sector, opciones y avisos.
  const notes = (result) => [
    DISCLAIMER,
    ...describeOptions(result).map(([name, value]) => `${name}: ${value}`),
    ...sectorNotices(result.options.sector),
    ...CASE_NOTICES,
    ...result.cases.rules.flatMap((rule) => rule.notes),
    BOUNDARY,
    ...(result.cases.previous ? [`Plazos de casos: ${result.cases.previous} (anteriores al 28/12/2026).`] : []),
    ...[result.cut, ...result.cases.rules].filter((r) => r.reason).map((r) => `Art. ${r.article || '8.4'}. ${r.reason}`),
  ];

  const indicatorsCsv = (result) => toCsv([
    ['Indicador', 'Artículo', 'Tipo de periodo', 'Periodo', 'Diagnóstico previo', 'N', 'Atendidas', 'Excluidas',
      'L1', 'L1 cifra', 'L2', 'L2 cifra', 'L3', 'L3 cifra', 'Veredicto', 'Veredicto sin excluir', 'Motivo', 'Filas rechazadas de llamadas',
      'Llamadas posteriores al corte', 'Fecha de corte', 'Excluir abandonos', 'Sector'],
    ...result.indicators.flatMap((i) => i.periods.map((p) => [
      i.key, i.article, p.type, p.label, p.previous, p.n, p.attended, p.excluded,
      p.L1.label, p.L1.text, p.L2.label, p.L2.text, p.L3.label, p.L3.text, p.verdict, p.verdictAll, i.reason, result.rejected.calls,
      result.afterCut.calls, result.options.cutoff, result.options.excludeAbandons ? 'Sí' : 'No', result.options.sectorName,
    ])),
    ...notes(result).map((note) => ['Nota', note]),
  ]);

  // Lleva todos los hallazgos y todas las filas rechazadas, más lo que no se ha podido evaluar.
  function findingsCsv(result, files) {
    const fileNotes = Object.values(files).flatMap((file) => (file?.notes || []).map((note) => `${file.name}: ${note}`));
    return toCsv([
      ['Tipo', 'Fichero', 'Línea', 'Identificador o clave', 'Artículo', 'Estado', 'Detalle', 'Periodo'],
      ...result.findings.map((f) => ['Hallazgo', files[f.source].name, f.line, f.id, f.article, f.status, f.detail, f.previous ? 'diagnóstico previo' : '']),
      ...['calls', 'cases'].flatMap((kind) => (files[kind]?.rejected || []).map((r) => ['Fila rechazada', files[kind].name, r.line, '', '', 'rechazada', r.reason, ''])),
      ...[...notes(result), ...fileNotes].map((note) => ['Nota', '', '', '', '', '', note, '']),
    ]);
  }

  const api = { csvCell, indicatorsCsv, findingsCsv };
  root.Plazo = Object.assign(root.Plazo || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
