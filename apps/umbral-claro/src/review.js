// Estado de cada fila y suma por importador y año natural. Reglas: docs/SPEC.md, sección «Fuentes».
(function (root) {
  'use strict';
  const { clip } = typeof module !== 'undefined' ? require('./read.js') : root.Umbral;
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
  // Territorio aduanero de la Unión fuera de la lista de Estados (art. 4 del Reglamento 952/2013;
  // la geonomenclatura los engloba en FR o FI).
  const UNION_TERRITORY = {
    MC: 'Mónaco', RE: 'Reunión', GP: 'Guadalupe', MQ: 'Martinica', GF: 'Guayana Francesa', YT: 'Mayotte',
    MF: 'San Martín (parte francesa)', AX: 'Åland',
  };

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
    'No comprueba que el código NC exista: solo compara su comienzo con la tabla del anexo I aplicada.',
    'El Reglamento no se aplica a mercancías para actividades militares (art. 2.3): la herramienta no las distingue y las suma.',
    'El Reglamento alcanza también a productos transformados en perfeccionamiento activo (art. 2.1), y es importador también quien presenta la liquidación del régimen, «bill of discharge» (art. 3.15): un fichero con solo despachos a libre práctica puede omitirlos, y la herramienta con él.',
    'El origen que cuenta es el no preferencial (art. 2.5): la herramienta no comprueba el que lleve «pais_origen».',
    'Quien se acoge al umbral debe declarar esa exención en la declaración en aduana (art. 2 bis.1): esta herramienta no declara nada.',
    'La Comisión evalúa el umbral cada año y puede modificarlo por acto delegado, con efecto desde el 1 de enero siguiente (art. 2 bis.3). Aquí se aplican 50 toneladas a todos los años.',
    `Reglas aplicadas: las leídas el ${RULES_DATE} en los Reglamentos (UE) 2023/956 y 2025/2083, mediante lectura automatizada por fragmentos, sin cotejo humano ni jurídico.`,
    'No se ha leído el consolidado oficial de EUR-Lex (se usó una copia de terceros) ni cambios de la Nomenclatura Combinada posteriores al 20/10/2025.',
    'El aviso desde el 80 % del umbral (40 000 kg de masa segura) es un criterio propio de esta herramienta, no legal.',
  ];
  const SOURCES = [
    ['Reglamento (UE) 2023/956: arts. 2 y 3, anexos I y III', 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32023R0956'],
    ['Reglamento (UE) 2025/2083: art. 2 bis, anexo VII y considerando 33', 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202502083'],
    ['Copia de terceros del consolidado de 20/10/2025', 'https://cdn.climatepolicyradar.org/navigator/EUR/2023/regulation-eu-2023-956-establishing-a-carbon-border-adjustment-mechanism-amended-by-regulation-eu-2025-2083-cbam_4cc762319b9a9fd0e05ea0a09973768c.pdf'],
    ['Reglamento (UE) 952/2013, versión original: art. 4 (territorio aduanero)', 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=celex%3A32013R0952'],
    ['Eurostat, Geonomenclature, edición 2026 (códigos de país)', 'https://ec.europa.eu/eurostat/documents/3859598/23532096/KS-01-26-020-EN-N.pdf/db644144-6a01-6dc3-217f-b1e65c4ccf8e?download=true&version=1.0'],
  ];
  // Texto de la casilla que confirma que los valores como «45,000» son decimales.
  const confirmLabel = (decimal) => `En mi fichero ${decimal === ',' ? 'la coma' : 'el punto'} es decimal, no de miles`;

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
    if (UNION_TERRITORY[country]) doubts.push(`Origen ${country} (${UNION_TERRITORY[country]}): territorio aduanero de la Unión (art. 4 del Reglamento (UE) 952/2013), no consta como tercer país (art. 2.1).`);
    if (country === 'SJ') doubts.push('Origen SJ: la geonomenclatura de la UE lo engloba en NO y el anexo III.1 excluye Noruega; alcance dudoso.');
    return doubts.length ? as('DUDOSA', doubts.join(' ')) : as('COMPUTA', 'Código del anexo I y origen no excluido: su masa suma.');
  }

  // El lector ya entrega el importador en NFC, sin caracteres de formato y con los espacios colapsados.
  const importerKey = (importer) => importer.toUpperCase().normalize('NFC');
  const groupKey = (row) => `${importerKey(row.importer)}\u0000${row.date.slice(0, 4)}`;
  // Solo para avisar: sin espacios, signos, marcas, formas de compatibilidad ni caracteres ignorables.
  const lookalike = (importer) => importer.normalize('NFKD').toUpperCase().normalize('NFKD')
    .replace(/\p{Default_Ignorable_Code_Point}|[^\p{L}\p{N}]/gu, '');

  // «confirmed»: el usuario asegura que en «45,000» el separador es decimal.
  function review(file, { confirmed = false } = {}) {
    const pairs = new Map(); // importador + referencia
    for (const row of file.valid) {
      if (!row.ref) continue;
      const key = `${importerKey(row.importer)}\u0000${row.ref}`;
      if (pairs.has(key)) pairs.get(key).push(row);
      else pairs.set(key, [row]);
    }
    const duplicates = [...pairs.values()].filter((same) => same.length > 1);
    const repeated = new Set(duplicates.flat());
    const rows = file.valid.map((row) => ({ ...row, ...classify(row), repeated: repeated.has(row) }));

    const counts = Object.fromEntries(Object.keys(STATES).map((state) => [state, 0]));
    const groups = new Map();
    let ambiguous = 0;
    for (const row of rows) {
      counts[row.state]++;
      if (row.state === 'ANTERIOR_A_2026') continue;
      const key = groupKey(row);
      let group = groups.get(key);
      if (!group) {
        group = {
          importer: row.importer, line: row.line, year: row.date.slice(0, 4), safe: 0, doubt: 0, sectors: {}, crossing: null,
          excluded: { FUERA_ANEXO_I: 0, ORIGEN_ANEXO_III: 0, ELECTRICIDAD_HIDROGENO: 0 }, apartGrams: 0,
          extra: 0, ambiguous: 0, ambiguousLine: null, surplus: 0, similar: '',
        };
        groups.set(key, group);
      }
      if (row.state === 'COMPUTA' || row.state === 'DUDOSA') {
        const part = row.state === 'COMPUTA' ? 'safe' : 'doubt';
        const sector = (group.sectors[row.sector] ||= { rows: 0, safe: 0, doubt: 0 });
        sector.rows++;
        sector[part] += row.grams;
        group[part] += row.grams;
        if (row.ambiguous) {
          ambiguous++;
          group.ambiguous++;
          group.ambiguousLine ??= row.line;
          group.extra += row.grams * 999; // lo que sumaría de más si fueran miles
        }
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

    // Masa segura que sobra si cada par repetido contara una sola vez (la menor); sin referencia, cada fila idéntica.
    const once = new Map();
    for (const row of rows) {
      if (row.state !== 'COMPUTA' || (row.ref && !row.repeated)) continue;
      const same = row.ref ? `ref\u0000${row.ref}` : `fila\u0000${row.date} ${row.code} ${row.country} ${row.grams}`;
      const key = `${groupKey(row)}\u0000${same}`;
      const kept = once.get(key);
      if (kept !== undefined) groups.get(groupKey(row)).surplus += Math.max(kept, row.grams);
      once.set(key, Math.min(kept ?? row.grams, row.grams));
    }

    // Lo máximo que podría sumar el grupo: segura, dudosa y, sin confirmar, los ambiguos leídos como miles.
    const reach = (group) => group.safe + group.doubt + (confirmed ? 0 : group.extra);

    // Importadores parecidos (ver «lookalike»): pueden ser el mismo partido en dos.
    const alike = new Map();
    for (const group of groups.values()) {
      const key = `${lookalike(group.importer)}\u0000${group.year}`;
      if (alike.has(key)) alike.get(key).push(group);
      else alike.set(key, [group]);
    }
    for (const cluster of alike.values()) {
      if (cluster.length < 2 || cluster.reduce((sum, g) => sum + reach(g), 0) <= LIMIT) continue;
      // Cada nombre se recorta una vez: repetirlo por cada grupo no escala con nombres enormes.
      const first = cluster.slice(0, 4).map((g) => ({ of: g, label: `«${clip(g.importer)}», desde la línea ${g.line}` }));
      for (const group of cluster) {
        const others = first.filter((o) => o.of !== group).slice(0, 3);
        const more = cluster.length - 1 - others.length;
        group.similar = `Importadores casi iguales (${others.map((o) => o.label).join('; ')}${more ? ` y ${more} más` : ''}) que juntos podrían pasar de 50 000 kg: si son el mismo, unifica el código.`;
      }
    }

    const rejected = file.rejected.length;
    for (const group of groups.values()) {
      const possible = group.safe + group.doubt > LIMIT;
      const asThousands = reach(group) > LIMIT;
      group.result = group.safe > LIMIT ? RESULTS[0] : !asThousands && !rejected && !file.multiline && !group.similar ? RESULTS[2] : RESULTS[1];
      group.reasons = group.result !== 'INDETERMINADO' ? [] : [
        possible && 'Sumando la masa dudosa se pasaría de 50 000 kg.',
        !confirmed && group.extra && asThousands && `Valores ambiguos como «45${file.decimal}000» (filas: ${group.ambiguous}, la primera en la línea ${group.ambiguousLine}): leídos como miles, segura más dudosa serían ${formatKg(reach(group))} kg. Revisa el fichero y, solo si es así, marca «${confirmLabel(file.decimal)}».`,
        group.similar,
        rejected && `Hay filas rechazadas en el fichero (${rejected}): podrían sumar masa.`,
        file.multiline && `Hay filas de varias líneas (${file.multiline}): pueden haber absorbido otras.`,
      ].filter(Boolean);
      group.near = group.result !== 'SUPERA' && group.safe >= NEAR;
      group.byRepeats = group.result === 'SUPERA' && group.safe - group.surplus <= LIMIT;
    }
    const { compare } = new Intl.Collator('es', { numeric: true });
    const sorted = [...groups.values()].sort((a, b) => RESULTS.indexOf(a.result) - RESULTS.indexOf(b.result)
      || compare(a.importer, b.importer) || a.year - b.year);

    return {
      fileRows: file.rows, rows, groups: sorted, counts, rejected: file.rejected, multiline: file.multiline, notes: file.notes,
      decimal: file.decimal, ambiguous, confirmed,
      duplicates: duplicates.map((same) => ({ importer: same[0].importer, ref: same[0].ref, lines: same.map((r) => r.line) })),
    };
  }

  // Avisos de todo el fichero, comunes a la pantalla y a los CSV.
  function warnings(result) {
    const { rejected, duplicates, counts, notes, decimal, ambiguous, confirmed } = result;
    return [
      rejected.length && `Filas rechazadas: ${rejected.length}. No entran en las sumas y ningún resultado se da como «NO SUPERA».`,
      ambiguous && `Valores ambiguos como «45${decimal}000» en filas que suman o son dudosas: ${ambiguous}. Se leen como decimales; si fueran miles, pesarían mil veces más. ${confirmed ? `Has marcado «${confirmLabel(decimal)}».` : 'No has confirmado que sean decimales.'}`,
      ...notes,
      duplicates.length && `Pares de importador y referencia repetidos: ${duplicates.length}. Las filas no se eliminan y todas cuentan: comprueba que no estén duplicadas.`,
      counts.ANTERIOR_A_2026 && `Filas anteriores a 2026: ${counts.ANTERIOR_A_2026}. No se suman ni dan resultado; comprueba que el año no sea una errata.`,
    ].filter(Boolean);
  }

  const api = { LIMIT, NEAR, RULES_DATE, SECTORS, APART, STATES, RESULTS, LIMITS, SOURCES, confirmLabel, formatKg, formatDate, classify, review, warnings };
  root.Umbral = Object.assign(root.Umbral || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
