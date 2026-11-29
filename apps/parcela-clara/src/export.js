// Textos de salida: informes CSV (separador «;») y mensaje para el proveedor. Script clásico: file:// y require() en Node.
(function (root) {
  'use strict';
  const { clip } = typeof module !== 'undefined' ? require('./read.js') : root.Parcela;

  const MESSAGE_LINES = 200;

  // De Paridad Local, con la expresión regular sin grupo repetido.
  function csvCell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(Math.round(value * 100) / 100).replace('.', ',') : '';
    // Un texto que empiece así puede ejecutarse como fórmula; también tras un separador o un salto
    // de línea, porque quien abra el CSV puede elegir otro y partir la celda.
    // Una sola clase de caracteres (los de \s salvo tabulador y saltos, y las comillas): sin grupo
    // repetido, que desbordaba la pila con millones de espacios.
    let text = value.replace(/(^|[,;\t\r\n])([ "\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*)(?=[=+\-@])/g, "$1$2'");
    if (/^[\t\r\n]/.test(text)) text = `'${text}`;
    return /[";,\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  const toCsv = (rows) => `\ufeff${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;

  const oneLine = (text) => text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ');

  function where({ parcel, line }) {
    if (!parcel) return 'Fichero';
    const id = parcel.id ? ` («${oneLine(clip(parcel.id, 60))}»)` : '';
    return `Parcela ${parcel.position}${id}${line ? `, fila ${line}` : ''}`;
  }

  const LEVELS = { error: 'Error', aviso: 'Aviso', cambio: 'Cambio' };

  const rows = (report, levels, toRow) => report.files.flatMap((file) => file.notes
    .filter((n) => levels.includes(n.level))
    .map((n) => toRow(file, n, [n.parcel?.position, n.parcel?.id, n.line])));

  const issuesCsv = (report) => toCsv([
    ['Fichero', 'Gravedad', 'Parcela', 'Identificador', 'Fila', 'Descripción'],
    ...rows(report, ['error', 'aviso'], (file, n, at) => [file.name, LEVELS[n.level], ...at, n.message]),
  ]);

  const changesCsv = (report) => toCsv([
    ['Fichero', 'Parcela', 'Identificador', 'Fila', 'Cambio', 'Exportada'],
    ...rows(report, ['cambio'], (file, n, at) => [file.name, ...at, n.message, n.parcel.excluded ? 'No' : 'Sí']),
  ]);

  function supplierMessage(file) {
    const name = oneLine(clip(file.name, 200));
    const lines = ['Hola:', '', `Hemos revisado el formato y la geometría del fichero de parcelas «${name}».`];
    if (file.error) lines.push('', `No hemos podido revisarlo: ${oneLine(file.error)}`);
    else {
      lines.push(`Parcelas leídas: ${file.read}. Exportables: ${file.exportable}. Excluidas: ${file.excluded}.`);
    }
    let room = MESSAGE_LINES;
    for (const [level, title] of [['error', 'Errores que hay que corregir'], ['aviso', 'Avisos que conviene revisar'], ['cambio', 'Cambios que hemos hecho en los datos']]) {
      const notes = file.notes.filter((n) => n.level === level && !(file.error && n.message === file.error));
      if (!notes.length) continue;
      const shown = notes.slice(0, room);
      room -= shown.length;
      lines.push('', `${title} (${notes.length}):`, ...shown.map((n) => `- ${where(n)}: ${oneLine(n.message)}`));
      if (notes.length > shown.length) lines.push(`- … y ${notes.length - shown.length} más que no caben en este mensaje (pídanos el informe completo).`);
    }
    if (file.error || file.counts.error) lines.push('', 'Le agradeceremos que corrija los errores y nos envíe de nuevo el fichero.');
    else if (file.notes.some((n) => n.level === 'aviso' && !n.parcel)) {
      lines.push('', 'No hemos detectado errores en lo revisado, pero puede haber contenido sin revisar o sin exportar: vea los avisos del fichero.');
    } else lines.push('', 'No hemos detectado errores en las comprobaciones de formato y geometría realizadas.');
    lines.push('', 'Gracias.');
    return lines.join('\n');
  }

  const api = { csvCell, where, issuesCsv, changesCsv, supplierMessage, LEVELS };
  root.Parcela = Object.assign(root.Parcela || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
