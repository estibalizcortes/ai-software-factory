// Exportación a CSV (separador «;», coma decimal) para hojas de cálculo en español.
(function (root) {
  'use strict';
  const { formatAmount, showDate } = typeof module !== 'undefined' ? require('./sepa.js') : root.Remesa;

  // Un texto que empiece como una fórmula puede ejecutarse; también tras un separador o un salto de línea,
  // porque quien abra el CSV puede elegir otro y partir la celda.
  // Una sola clase (\s sin tabulador ni saltos, y comillas): un grupo repetido desborda la pila.
  const FORMULA = /(^|[;,\t\r\n])([ "\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*)(?=[=+\-@])/g;

  function csvCell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'bigint') return formatAmount(value, false); // importe propio: no es una fórmula
    if (typeof value === 'number') return String(value);
    let text = value.replace(FORMULA, "$1$2'");
    if (/^[\t\r\n]/.test(text)) text = `'${text}`;
    return /[";,\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  const toCsv = (rows) => `\ufeff${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;

  const operationsToCsv = (result) => toCsv([
    ['Lote', 'Operación', 'EndToEndId', result.otherTitle, 'IBAN', 'Importe', 'Moneda', 'Fecha', 'Mandato'],
    ...result.operations.map((o) => [o.lote, o.op, o.e2e, o.name, o.iban, o.amount ?? 'Ausente o ilegible', o.currency,
      o.date ? showDate(o.date) : '', o.mandate]),
  ]);

  // Si hay hallazgos no listados, el CSV lo dice: no debe parecer completo.
  function omittedNote({ counts, findings }) {
    const omitted = counts.error + counts.aviso - findings.length;
    return omitted ? `Hay ${omitted} hallazgos más que no se listan.` : '';
  }

  const findingsToCsv = (result) => toCsv([
    ['Gravedad', 'Lote', 'Operación', 'EndToEndId', 'Campo', 'Descripción'],
    ...result.findings.map((f) => [f.level === 'error' ? 'Error' : 'Aviso', f.lote, f.op, f.e2e, f.field, f.message]),
    ...(omittedNote(result) ? [['Nota', '', '', '', '', omittedNote(result)]] : []),
  ]);

  const api = { csvCell, operationsToCsv, findingsToCsv, omittedNote };
  root.Remesa = Object.assign(root.Remesa || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
