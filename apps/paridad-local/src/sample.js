// Datos de ejemplo inventados y deterministas. No describen a ninguna empresa ni persona.
(function (root) {
  'use strict';

  const HEADER = 'id;sexo;grupo;valor;horas;salario_base;pagas_extra;complemento:Antigüedad;complemento:Variable;extrasalarial:Transporte';
  // grupo, igual valor, base, personas, proporción de mujeres
  const GROUPS = [
    ['Administración', 'Nivel 3', 17500, 26, 0.75],
    ['Almacén', 'Nivel 3', 18200, 30, 0.2],
    ['Comercial', 'Nivel 2', 21000, 28, 0.45],
    ['Técnico', 'Nivel 2', 24500, 30, 0.35],
    ['Dirección', 'Nivel 1', 38000, 10, 0.3],
  ];

  function sampleCsv() {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const money = (n) => n.toFixed(2).replace('.', ',');
    const lines = [HEADER];
    let id = 0;
    for (const [group, value, base, size, share] of GROUPS) {
      for (let i = 0; i < size; i++) {
        const woman = i < Math.round(size * share);
        const partTime = random() < (woman ? 0.25 : 0.1) ? 0.6 : 1;
        const salary = base * (0.95 + random() * 0.15) * (woman ? 0.97 : 1) * partTime;
        lines.push([
          `E${String(++id).padStart(4, '0')}`, woman ? 'mujer' : 'hombre', group, value, Math.round(1760 * partTime),
          money(salary), money(salary / 6),
          random() < 0.5 ? money(300 + random() * 1500) : '',
          random() < (woman ? 0.35 : 0.55) ? money((500 + random() * 3000) * (woman ? 0.85 : 1)) : '',
          random() < 0.4 ? money(480) : '',
        ].join(';'));
      }
    }
    return lines.join('\r\n') + '\r\n';
  }

  const templateCsv = () => [
    HEADER,
    'E0001;mujer;Administración;Nivel 3;1760;18000,00;3000,00;600,00;;',
    'E0002;hombre;Almacén;Nivel 3;1760;18500,00;3083,33;;900,00;480,00',
  ].join('\r\n') + '\r\n';

  const api = { sampleCsv, templateCsv };
  root.Paridad = Object.assign(root.Paridad || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
