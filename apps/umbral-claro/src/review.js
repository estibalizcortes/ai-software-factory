// Estado de cada fila y suma por importador y año natural. Reglas: docs/SPEC.md, sección «Fuentes».
(function (root) {
  'use strict';
  const LIMIT = 50000000; // gramos (art. 2 bis.1 y anexo VII.1): superar es pasar de aquí
  const NEAR = 40000000; // 80 %: aviso propio, no legal
  const FIRST_YEAR = 2026;
  const RULES_DATE = '29/11/2026';

  const codes = (text) => text.split(' ').filter(Boolean);
  // Anexo I, por prefijo: computa «yes», es dudoso «doubt» y no computa «no».
  const SECTORS = [
    { name: 'Cemento', yes: '25231000 25232100 25232900 25233000 25239000', doubt: '25070080', no: '' },
    {
      name: 'Hierro y acero',
      yes: '72 26011200 7301 7302 7303 7304 7305 7306 7307 7308 730900 7310 731100 7318 7326',
      doubt: '',
      no: '72022 720230 720250 720270 720280 720291 720292 720293 720299 7204',
    },
    { name: 'Fertilizantes', yes: '28080000 2814 28342100 3102 3105', doubt: '', no: '310560' },
    { name: 'Aluminio', yes: '7601 7603 7604 7605 7606 7607 7608 76090000 7610 76110000 7612 76130000 7614 7616', doubt: '', no: '' },
  ].map((s) => ({ name: s.name, yes: codes(s.yes), doubt: codes(s.doubt), no: codes(s.no) }));
  // No cuentan para el umbral (art. 2 bis.4).
  const APART = { 27160000: 'Electricidad', 28041000: 'Hidrógeno' };
  const ANNEX_III = new Set(['IS', 'LI', 'NO', 'CH']);
  // «EL» no entra: no es un código admitido en la lectura (Grecia es GR).
  const MEMBERS = new Set(codes('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE EU XI'));
  const SPANISH_CITIES = new Set(['XC', 'XL', 'EA']);

  const STATES = {
    COMPUTA: 'Computa',
    DUDOSA: 'Dudosa',
    FUERA_ANEXO_I: 'Fuera del anexo I',
    ORIGEN_ANEXO_III: 'Origen del anexo III',
    ELECTRICIDAD_HIDROGENO: 'Electricidad o hidrógeno',
    ANTERIOR_A_2026: 'Anterior a 2026',
  };
  const RESULTS = ['SUPERA', 'INDETERMINADO', 'NO SUPERA con estas filas']; // también el orden en pantalla

  const LIMITS = [
    'Solo suma las filas que aportas: no comprueba que estén todas las importaciones del año.',
    'Presupone que cada fila es un despacho a libre práctica por cuenta del importador indicado.',
    'No evalúa la figura del representante aduanero indirecto.',
    'No consulta TARIC ni autorizaciones, y no calcula emisiones, certificados ni sanciones.',
    `Reglas aplicadas: las leídas el ${RULES_DATE} en los Reglamentos (UE) 2023/956 y 2025/2083, mediante lectura automatizada por fragmentos, sin cotejo humano ni jurídico.`,
    'No se ha leído el consolidado oficial de EUR-Lex (se usó una copia de terceros) ni cambios de la Nomenclatura Combinada posteriores al 20/10/2025.',
    'El aviso desde el 80 % del umbral (40 000 kg de masa segura) es un criterio propio de esta herramienta, no legal.',
  ];
  const SOURCES = [
    ['Reglamento (UE) 2023/956: arts. 2 y 3, anexos I y III', 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32023R0956'],
    ['Reglamento (UE) 2025/2083: art. 2 bis, anexo VII y considerando 33', 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202502083'],
    ['Copia de terceros del consolidado de 20/10/2025', 'https://cdn.climatepolicyradar.org/navigator/EUR/2023/regulation-eu-2023-956-establishing-a-carbon-border-adjustment-mechanism-amended-by-regulation-eu-2025-2083-cbam_4cc762319b9a9fd0e05ea0a09973768c.pdf'],
  ];

  // Gramos a kilos con coma decimal; «thousands» separa millares solo en pantalla.
  const formatKg = (grams, thousands = '\u00a0') => `${String(Math.trunc(grams / 1000)).replace(/\B(?=(\d{3})+$)/g, thousands)},${String(grams % 1000).padStart(3, '0')}`;
  const formatDate = (date) => date.split('-').reverse().join('/');

  function sectorOf(code) {
    const has = (prefixes) => prefixes.some((p) => code.startsWith(p));
    const found = SECTORS.find((s) => (has(s.yes) || has(s.doubt)) && !has(s.no));
    return found ? { name: found.name, doubt: has(found.doubt) } : null;
  }

  function classify({ date, code, country }) {
    const found = sectorOf(code);
    const apart = APART[code.slice(0, 8)];
    const sector = found?.name || apart || 'Ninguno';
    const as = (state, reason) => ({ state, sector, reason });
    if (Number(date.slice(0, 4)) < FIRST_YEAR) return as('ANTERIOR_A_2026', 'Despacho anterior a 2026: esta herramienta no suma esos años.');
    if (!found && !apart) return as('FUERA_ANEXO_I', 'El código no computa según la tabla del anexo I aplicada.');
    if (ANNEX_III.has(country)) return as('ORIGEN_ANEXO_III', `Originaria de ${country}: el anexo III.1 excluye ese origen.`);
    if (apart) return as('ELECTRICIDAD_HIDROGENO', `${apart}: no cuenta para el umbral y el art. 2 bis no se le aplica (art. 2 bis.4).`);
    const doubts = [];
    if (found.doubt) doubts.push('El anexo I excluye las arcillas caolínicas sin calcinar y el código no las distingue.');
    if (MEMBERS.has(country)) doubts.push(`Origen ${country}: no consta como tercer país (art. 2.1).`);
    if (SPANISH_CITIES.has(country)) doubts.push(`Origen ${country}: posible Ceuta o Melilla (anexo III.1), código sin verificar.`);
    return doubts.length ? as('DUDOSA', doubts.join(' ')) : as('COMPUTA', 'Código del anexo I y origen no excluido: su masa suma.');
  }

  const groupKey = (row) => `${row.importer.toUpperCase()}\u0000${row.date.slice(0, 4)}`;

  function review(file) {
    const pairs = new Map(); // importador + referencia
    for (const row of file.valid) {
      if (!row.ref) continue;
      const key = `${row.importer.toUpperCase()}\u0000${row.ref}`;
      if (pairs.has(key)) pairs.get(key).push(row);
      else pairs.set(key, [row]);
    }
    const duplicates = [...pairs.values()].filter((same) => same.length > 1);
    const repeated = new Set(duplicates.flat());
    const rows = file.valid.map((row) => ({ ...row, ...classify(row), repeated: repeated.has(row) }));

    const counts = Object.fromEntries(Object.keys(STATES).map((state) => [state, 0]));
    const groups = new Map();
    for (const row of rows) {
      counts[row.state]++;
      if (row.state === 'ANTERIOR_A_2026') continue;
      const key = groupKey(row);
      let group = groups.get(key);
      if (!group) {
        group = {
          importer: row.importer, year: row.date.slice(0, 4), safe: 0, doubt: 0, sectors: {}, crossing: null,
          excluded: { FUERA_ANEXO_I: 0, ORIGEN_ANEXO_III: 0, ELECTRICIDAD_HIDROGENO: 0 }, apartGrams: 0,
        };
        groups.set(key, group);
      }
      if (row.state === 'COMPUTA' || row.state === 'DUDOSA') {
        const part = row.state === 'COMPUTA' ? 'safe' : 'doubt';
        const sector = (group.sectors[row.sector] ||= { rows: 0, safe: 0, doubt: 0 });
        sector.rows++;
        sector[part] += row.grams;
        group[part] += row.grams;
      } else {
        group.excluded[row.state]++;
        if (row.state === 'ELECTRICIDAD_HIDROGENO') group.apartGrams += row.grams;
      }
    }

    // Fila que hace pasar el acumulado seguro de 50 000 kg, por fecha y línea.
    const running = new Map();
    const ordered = rows.filter((r) => r.state === 'COMPUTA').sort((a, b) => a.date.localeCompare(b.date) || a.line - b.line);
    for (const row of ordered) {
      const key = groupKey(row);
      const sum = (running.get(key) || 0) + row.grams;
      running.set(key, sum);
      const group = groups.get(key);
      if (sum > LIMIT && !group.crossing) group.crossing = { date: row.date, line: row.line };
    }

    const rejected = file.rejected.length;
    for (const group of groups.values()) {
      const possible = group.safe + group.doubt > LIMIT;
      group.result = group.safe > LIMIT ? RESULTS[0] : !possible && !rejected && !file.multiline ? RESULTS[2] : RESULTS[1];
      group.reasons = group.result !== 'INDETERMINADO' ? [] : [
        possible && 'Sumando la masa dudosa se pasaría de 50 000 kg.',
        rejected && `Hay filas rechazadas en el fichero (${rejected}): podrían sumar masa.`,
        file.multiline && `Hay filas de varias líneas (${file.multiline}): pueden haber absorbido otras.`,
      ].filter(Boolean);
      group.near = group.result !== 'SUPERA' && group.safe >= NEAR;
    }
    const { compare } = new Intl.Collator('es', { numeric: true });
    const sorted = [...groups.values()].sort((a, b) => RESULTS.indexOf(a.result) - RESULTS.indexOf(b.result)
      || compare(a.importer, b.importer) || a.year - b.year);

    return {
      fileRows: file.rows, rows, groups: sorted, counts, rejected: file.rejected, multiline: file.multiline, notes: file.notes,
      duplicates: duplicates.map((same) => ({ importer: same[0].importer, ref: same[0].ref, lines: same.map((r) => r.line) })),
    };
  }

  // Avisos de todo el fichero, comunes a la pantalla y a los CSV.
  function warnings(result) {
    const { rejected, duplicates, counts, notes } = result;
    return [
      rejected.length && `Filas rechazadas: ${rejected.length}. No entran en las sumas y ningún resultado se da como «NO SUPERA».`,
      ...notes,
      duplicates.length && `Pares de importador y referencia repetidos: ${duplicates.length}. Las filas no se eliminan y todas cuentan: comprueba que no estén duplicadas.`,
      counts.ANTERIOR_A_2026 && `Filas anteriores a 2026: ${counts.ANTERIOR_A_2026}. No se suman ni dan resultado; comprueba que el año no sea una errata.`,
    ].filter(Boolean);
  }

  const api = { LIMIT, NEAR, RULES_DATE, SECTORS, APART, STATES, RESULTS, LIMITS, SOURCES, formatKg, formatDate, classify, review, warnings };
  root.Umbral = Object.assign(root.Umbral || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
