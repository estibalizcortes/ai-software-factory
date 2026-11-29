// Textos de salida: informes CSV (separador «;») y mensaje para el proveedor. Script clásico: file:// y require() en Node.
(function (root) {
  'use strict';
  const { t, translate } = typeof module !== 'undefined' ? require('./i18n.js') : root.Parcela;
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

  // Sin saltos de línea ni controles de dirección: un valor del fichero no puede reordenar el texto propio.
  const oneLine = (text) => text.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');

  function location({ parcel, line }) {
    if (!parcel) return t`Fichero`;
    const id = parcel.id ? t` («${oneLine(clip(parcel.id, 60))}»)` : '';
    return t`Parcela ${parcel.position}${id}${line ? t`, fila ${line}` : ''}`;
  }
  const where = (note, lang) => translate(location(note), lang);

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

  // «lang»: «es», «en» o «fr». Cada línea se traduce y se aplana: ningún valor del fichero añade líneas.
  function supplierMessage(file, lang = 'es') {
    const lines = [];
    const say = (...texts) => lines.push(...texts.map((text) => oneLine(translate(text, lang))));
    const gap = () => lines.push('');
    say(t`Hola:`);
    gap();
    say(t`Hemos revisado el formato y la geometría del fichero de parcelas «${clip(file.name, 200)}».`);
    if (file.error) {
      gap();
      say(t`No hemos podido revisarlo: ${translate(file.errorText, lang)}`);
    } else say(t`Parcelas leídas: ${file.read}. Exportables: ${file.exportable}. Excluidas: ${file.excluded}.`);
    let room = MESSAGE_LINES;
    for (const [level, title] of [['error', t`Errores que hay que corregir`], ['aviso', t`Avisos que conviene revisar`], ['cambio', t`Cambios que hemos hecho en los datos`]]) {
      const notes = file.notes.filter((n) => n.level === level && !(file.error && n.message === file.error));
      if (!notes.length) continue;
      const shown = notes.slice(0, room);
      room -= shown.length;
      gap();
      say(t`${title} (${notes.length}):`);
      // «n.text» se traduce aparte para que un texto sin marcar falle en lugar de salir en español.
      say(...shown.map((n) => t`- ${location(n)}: ${translate(n.text, lang)}`));
      if (notes.length > shown.length) say(t`- … y ${notes.length - shown.length} más que no caben en este mensaje (pídanos el informe completo).`);
    }
    gap();
    if (file.error || file.counts.error) say(t`Le agradeceremos que corrija los errores y nos envíe de nuevo el fichero.`);
    else if (file.notes.some((n) => n.unchecked)) {
      say(t`No hemos detectado errores en lo revisado, pero puede haber contenido sin revisar o sin exportar: vea los avisos del fichero.`);
    } else say(t`No hemos detectado errores en las comprobaciones de formato y geometría realizadas.`);
    gap();
    say(t`Gracias.`);
    return lines.join('\n');
  }

  const api = { csvCell, where, issuesCsv, changesCsv, supplierMessage, LEVELS };
  root.Parcela = Object.assign(root.Parcela || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
