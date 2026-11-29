// CSV inventados para las pruebas (unitarias y de navegador).
'use strict';

const BASE = Date.UTC(2027, 0, 4, 10, 0, 0) / 1000; // lunes 04/01/2027 10:00:00
const stamp = (t) => new Date(t * 1000).toISOString().slice(0, 19).replace('T', ' ');

const csv = (header, rows) => [header, ...rows].map((r) => r.join(';')).join('\n') + '\n';

const CALL_COLUMNS = ['id', 'inicio', 'atencion_efectiva', 'solicitud_agente', 'agente_conectado', 'fin', 'cortada_por'];
// Cada llamada: segundos desde su inicio para cada marca (o null) y quién corta.
function calls(list, columns = CALL_COLUMNS) {
  return csv(columns, list.map((c, i) => {
    const start = c.start ?? BASE + i;
    const mark = (s) => (s === null || s === undefined ? '' : stamp(start + s));
    const all = {
      id: c.id ?? `LL-${i + 1}`,
      inicio: stamp(start),
      atencion_efectiva: mark(c.att),
      solicitud_agente: mark(c.req),
      agente_conectado: mark(c.con),
      fin: mark(c.end),
      cortada_por: c.cut ?? '',
    };
    return columns.map((name) => all[name]);
  }));
}
const times = (n, call) => Array.from({ length: n }, () => ({ ...call }));

const cases = (rows, columns = ['clave', 'presentado', 'tipo', 'respondido', 'resuelto']) => csv(columns, rows);

module.exports = { BASE, stamp, csv, calls, times, cases };
