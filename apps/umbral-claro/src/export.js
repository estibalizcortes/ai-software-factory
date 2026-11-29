// Exportación a CSV (separador «;») para hojas de cálculo en español.
(function (root) {
  'use strict';
  const U = typeof module !== 'undefined' ? { ...require('./read.js'), ...require('./review.js') } : root.Umbral;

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
  const TEMPLATE = toCsv([U.COLUMNS]);
  const kg = (grams) => U.formatKg(grams, '');

  // Los CSV viajan sin la pantalla: llevan fichero, recuento, avisos, límites y fuentes.
  const notes = (result, meta) => [
    `Umbral Claro. Fichero: ${U.clip(meta.name, 200)}. Generado el ${U.formatDate(meta.today)}. Separador decimal de entrada: ${meta.decimal === ',' ? 'coma' : 'punto'}.`,
    `Filas de datos: ${result.fileRows}; válidas: ${result.rows.length}; rechazadas: ${result.rejected.length}.`,
    'Umbral aplicado: 50 000 kg de masa neta por importador y año natural; exactamente 50 000 kg no lo supera.',
    ...U.warnings(result),
    ...U.LIMITS,
    ...U.SOURCES.map(([name, url]) => `${name}: ${url}`),
  ];

  const summaryCsv = (result, meta) => toCsv([
    ['Importador', 'Año', 'Resultado', 'Masa segura (kg)', 'Masa dudosa (kg)', 'Segura más dudosa (kg)',
      ...U.SECTORS.flatMap((s) => [`${s.name}: segura (kg)`, `${s.name}: dudosa (kg)`]),
      'Electricidad e hidrógeno: filas', 'Electricidad e hidrógeno: kg (no suman)', 'Filas fuera del anexo I', 'Filas con origen del anexo III',
      'Pasa de 50 000 kg el', 'Línea en que pasa', 'Aviso 80 % (criterio propio)', 'Motivo',
      'Supera solo por filas repetidas', 'Aviso de importadores casi iguales', 'Valores ambiguos (filas)'],
    ...result.groups.map((g) => [
      g.importer, g.year, g.result, kg(g.safe), kg(g.doubt), kg(g.safe + g.doubt),
      ...U.SECTORS.flatMap((s) => [kg(g.sectors[s.name]?.safe || 0), kg(g.sectors[s.name]?.doubt || 0)]),
      g.excluded.ELECTRICIDAD_HIDROGENO, kg(g.apartGrams), g.excluded.FUERA_ANEXO_I, g.excluded.ORIGEN_ANEXO_III,
      g.crossing ? U.formatDate(g.crossing.date) : '', g.crossing?.line, g.near ? 'Sí' : 'No', g.reasons.join(' '),
      g.byRepeats ? 'Sí' : 'No', g.similar, g.ambiguous,
    ]),
    ...notes(result, meta).map((note) => ['Nota', note]),
  ]);

  // Todas las filas, válidas y rechazadas.
  const detailCsv = (result, meta) => toCsv([
    ['Tipo', 'Línea', 'Importador', 'Fecha de despacho', 'Código NC', 'País de origen', 'Masa neta (kg)', 'Referencia',
      'Referencia repetida', 'Sector', 'Estado', 'Motivo', 'Masa ambigua (¿miles?)'],
    ...result.rows.map((r) => ['Fila válida', r.line, r.importer, U.formatDate(r.date), r.code, r.country, kg(r.grams), r.ref,
      r.repeated ? 'Sí' : 'No', r.sector, r.state, r.reason, r.ambiguous ? 'Sí' : 'No']),
    ...result.rejected.map((r) => ['Fila rechazada', r.line, '', '', '', '', '', '', '', '', 'RECHAZADA', r.reason]),
    ...notes(result, meta).map((note) => ['Nota', '', '', '', '', '', '', '', '', '', '', note]),
  ]);

  const api = { csvCell, TEMPLATE, summaryCsv, detailCsv };
  root.Umbral = Object.assign(root.Umbral || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
