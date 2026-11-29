// Ejemplo con datos inventados (coma decimal). Fechas fijas ya pasadas el 29/11/2026.
(function (root) {
  'use strict';
  function sample() {
    const two = (n) => String(n).padStart(2, '0');
    const day = (i) => `2026-${two(1 + (i % 10))}-${two(1 + ((i * 7) % 28))}`;
    const goods = ['72085120', '73181595', '76061130', '72142000', '73089098', '31021010', '25232900', '76041010'];
    const origins = ['TR', 'CN', 'IN', 'EG', 'GB'];
    const rows = [['importador', 'fecha_despacho', 'codigo_nc', 'pais_origen', 'masa_neta_kg', 'referencia']];
    const add = (importer, date, code, country, mass) => rows.push([importer, date, code, country, mass, `DOC-EJ-${1000 + rows.length}/1`]);
    const many = (importer, n, mass) => {
      for (let i = 0; i < n; i++) add(importer, day(i), goods[i % goods.length], origins[i % origins.length], mass);
    };

    many('FICTICIO-A', 100, '520,5'); // 52 050 kg: supera
    many('FICTICIO-B', 20, '2200,250'); // 44 005 kg: por encima del 80 %
    add('FICTICIO-B', '2026-03-10', '72085120', 'CH', '12000'); // origen del anexo III
    add('FICTICIO-B', '2026-04-02', '72044990', 'GB', '8000'); // chatarra: fuera
    add('FICTICIO-B', '2026-05-18', '31056000', 'EG', '500'); // fuera
    add('FICTICIO-B', '2026-06-01', '28041000', 'CN', '300'); // hidrógeno: aparte
    add('FICTICIO-B', '2025-12-15', '76061130', 'TR', '9000'); // anterior a 2026
    many('FICTICIO-C', 10, '3000'); // 30 000 kg seguros
    add('FICTICIO-C', '2026-07-07', '25070080', 'TR', '15000'); // código dudoso
    add('FICTICIO-C', '2026-08-12', '72085120', 'DE', '10000'); // origen UE: dudoso
    // Ninguna masa del ejemplo tiene la forma ambigua «45,000».
    add('FICTICIO-C', '2026-09-03', '76061130', 'XC', '250,25'); // código de origen sin verificar
    rows.push(rows[rows.length - 1]); // fila repetida: se avisa y suma dos veces
    return `${rows.map((r) => r.join(';')).join('\r\n')}\r\n`;
  }

  const api = { sample };
  root.Umbral = Object.assign(root.Umbral || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
