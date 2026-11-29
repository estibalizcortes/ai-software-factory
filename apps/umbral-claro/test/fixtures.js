// CSV inventados para las pruebas (unitarias y de navegador).
'use strict';

const HEADER = ['importador', 'fecha_despacho', 'codigo_nc', 'pais_origen', 'masa_neta_kg', 'referencia'];
const DEFAULTS = { importador: 'PRUEBA-1', fecha_despacho: '2026-03-02', codigo_nc: '72085120', pais_origen: 'TR', masa_neta_kg: '1000', referencia: '' };
// Cada fila: un objeto con lo que cambia respecto de DEFAULTS.
const csv = (rows) => [HEADER, ...rows.map((row) => HEADER.map((name) => ({ ...DEFAULTS, ...row })[name]))]
  .map((cells) => cells.join(';')).join('\n') + '\n';
const times = (n, row) => Array.from({ length: n }, () => ({ ...row }));

module.exports = { HEADER, csv, times };
