// Exportación del registro a CSV (separador «;», coma decimal) para Excel en español.
(function (root) {
  'use strict';

  function csvCell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(Math.round(value * 100) / 100).replace('.', ',') : '';
    // Un texto que empiece así puede ejecutarse como fórmula; también tras un separador o un salto
    // de línea, porque quien abra el CSV puede elegir otro y partir la celda.
    // Una sola clase (\s sin tabulador ni saltos, y comillas): un grupo repetido desborda la pila.
    let text = value.replace(/(^|[,;\t\r\n])([ "\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*)(?=[=+\-@])/g, "$1$2'");
    if (/^[\t\r\n]/.test(text)) text = `'${text}`;
    return /[";,\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  const DIMENSIONS = { empresa: 'Empresa', grupo: 'Grupo o puesto', valor: 'Igual valor' };

  function registerToCsv(analysis) {
    const lines = [[
      'Agrupación', 'Nombre', 'Concepto', 'Cómputo', 'Mujeres (n)', 'Media mujeres', 'Mediana mujeres',
      'Hombres (n)', 'Media hombres', 'Mediana hombres', 'Brecha media %', 'Brecha mediana %',
    ]];
    for (const section of [analysis.company, ...analysis.groups, ...analysis.values]) {
      for (const row of section.rows) {
        for (const [basis, label] of [['annual', 'Anual'], ['hourly', 'Por hora']]) {
          const c = row[basis];
          lines.push([
            DIMENSIONS[section.dimension], section.group, row.label, label,
            c.mujer.n, c.mujer.mean, c.mujer.median, c.hombre.n, c.hombre.mean, c.hombre.median, c.gapMean, c.gapMedian,
          ]);
        }
      }
    }
    return '﻿' + lines.map((l) => l.map(csvCell).join(';')).join('\r\n') + '\r\n';
  }

  const api = { csvCell, registerToCsv, DIMENSIONS };
  root.Paridad = Object.assign(root.Paridad || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
