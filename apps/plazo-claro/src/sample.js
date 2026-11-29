// Ejemplo con datos inventados, fechado en las semanas anteriores a «today» (AAAA-MM-DD).
(function (root) {
  'use strict';
  function sample(today) {
    const midnight = Date.parse(`${today}T00:00:00Z`) / 1000;
    // Hace «days» días, a las «hour» horas, más «seconds».
    const at = (days, hour, seconds = 0) => new Date((midnight - days * 86400 + hour * 3600 + seconds) * 1000).toISOString().slice(0, 19).replace('T', ' ');

    const calls = ['id;inicio;atencion_efectiva;solicitud_agente;agente_conectado;fin;cortada_por;cola'];
    for (let i = 0; i < 400; i++) {
      const t = (s) => at(1 + (i % 50), 9 + (i % 9), ((i * 137) % 3600) + s);
      const mark = (s) => (s === null ? '' : t(s));
      const answered = 4 + (i % 9);
      const requested = answered + 20;
      let connected = requested + 30 + ((i * 17) % 120);
      if (i % 13 === 0) connected = requested + 230 + (i % 90);
      let row = [answered, requested, connected, connected + 240, 'cliente'];
      if (i % 40 === 7) row = [answered, requested, null, requested + 90, 'cliente']; // abandono breve
      if (i % 97 === 11) row = [answered, requested, null, requested + 420, 'empresa']; // corte tras espera
      calls.push([`EJ-LL-${1000 + i}`, t(0), ...row.slice(0, 4).map(mark), row[4], 'General'].join(';'));
    }

    const cases = ['clave;presentado;tipo;respondido;resuelto',
      ['EJ-C-001', at(45, 10), 'general', at(44, 10), at(41, 12)],
      ['EJ-C-002', at(42, 11), 'general', at(40, 9), ''], // vencido
      ['EJ-C-003', at(40, 9), 'general', at(39, 9), at(4, 9)], // fuera de plazo
      ['EJ-C-004', at(30, 12), 'facturacion', at(28, 12), at(25, 12)],
      ['EJ-C-005', at(24, 13), 'facturacion', at(15, 13), at(14, 13)], // respuesta tardía
      ['EJ-C-006', at(12, 8), 'continuidad', at(12, 9), at(11, 9)],
      ['EJ-C-007', at(10, 8), 'continuidad', at(10, 14), at(9, 9)], // respuesta tardía
      ['', at(8, 16), 'general', '', ''], // sin clave
      ['EJ-C-008', at(6, 10), 'general', '', ''],
      ['EJ-C-008', at(5, 10), 'general', '', ''], // clave repetida
      ['EJ-C-009', at(2, 10), 'facturacion', '', ''],
      ['EJ-C-ERROR', at(3, 10), 'general', at(4, 10), ''], // respondido antes de presentado: se rechaza
    ];
    return { calls: `${calls.join('\n')}\n`, cases: `${cases.map((r) => (Array.isArray(r) ? r.join(';') : r)).join('\n')}\n` };
  }

  const api = { sample };
  root.Plazo = Object.assign(root.Plazo || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
