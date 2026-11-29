// Revisión de mensajes SEPA pain.001 y pain.008 ya leídos por xml.js. Las reglas están en docs/SPEC.md.
(function (root) {
  'use strict';

  const TYPES = {
    '001': {
      label: 'Transferencias SEPA (pain.001)', initiation: 'CstmrCdtTrfInitn', tx: 'CdtTrfTxInf',
      date: 'ReqdExctnDt', dateName: 'de ejecución', amount: 'Amt/InstdAmt',
      own: 'Dbtr', ownName: 'ordenante', ownTitle: 'Ordenante',
      other: 'Cdtr', otherName: 'beneficiario (acreedor)', otherTitle: 'Beneficiario',
    },
    '008': {
      label: 'Adeudos directos SEPA (pain.008)', initiation: 'CstmrDrctDbtInitn', tx: 'DrctDbtTxInf',
      date: 'ReqdColltnDt', dateName: 'de cobro', amount: 'InstdAmt',
      own: 'Cdtr', ownName: 'acreedor', ownTitle: 'Acreedor',
      other: 'Dbtr', otherName: 'deudor', otherTitle: 'Deudor',
    },
  };
  const NAMESPACE = /^urn:iso:std:iso:20022:tech:xsd:(pain\.(001)\.001\.(?:03|09)|pain\.(008)\.001\.(?:02|08))$/;

  const BATCH_COMMON = ['PmtInfId', 'PmtMtd', 'BtchBookg', 'NbOfTxs', 'CtrlSum', 'PmtTpInf', 'ChrgBr', 'ChrgsAcct', 'ChrgsAcctAgt'];
  const BATCH_CHILDREN = {
    '001': new Set([...BATCH_COMMON, 'ReqdAdvcTp', 'ReqdExctnDt', 'PoolgAdjstmntDt', 'Dbtr', 'DbtrAcct', 'DbtrAgt', 'DbtrAgtAcct', 'InstrForDbtrAgt', 'UltmtDbtr']),
    '008': new Set([...BATCH_COMMON, 'ReqdColltnDt', 'Cdtr', 'CdtrAcct', 'CdtrAgt', 'CdtrAgtAcct', 'UltmtCdtr', 'CdtrSchmeId']),
  };
  const STRUCTURAL = new Set(['GrpHdr', 'PmtInf', 'CdtTrfTxInf', 'DrctDbtTxInf']);

  // shortcut: solo países SEPA; fuera de la tabla se avisa. Contrastar con el IBAN Registry al actualizar.
  const IBAN_LENGTHS = {
    AD: 24, AL: 28, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27,
    GB: 22, GI: 23, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24,
    ME: 22, MK: 19, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, RS: 22, SE: 24, SI: 19, SK: 24, SM: 27, VA: 22,
  };

  // Resto de la división entre 97 de una cadena alfanumérica (A = 10 … Z = 35).
  function mod97(text) {
    let rest = 0;
    for (const char of text.toUpperCase()) {
      const value = parseInt(char, 36);
      rest = (rest * (value > 9 ? 100 : 10) + value) % 97;
    }
    return rest;
  }

  // Devuelve { level, message } o null si no hay nada que señalar.
  function checkIban(iban) {
    const error = (message) => ({ level: 'error', message });
    if (!/^[A-Z]{2}[0-9]{2}[A-Za-z0-9]{11,30}$/.test(iban)) return error('formato no válido (sin espacios; país, dos dígitos de control y cuenta)');
    const country = iban.slice(0, 2);
    const length = Object.hasOwn(IBAN_LENGTHS, country) ? IBAN_LENGTHS[country] : null;
    if (length && iban.length !== length) return error(`longitud ${iban.length}; en ${country} son ${length}`);
    if (['00', '01', '99'].includes(iban.slice(2, 4)) || mod97(iban.slice(4) + iban.slice(0, 4)) !== 1) {
      return error('los dígitos de control no cuadran (mod 97)');
    }
    return length ? null : { level: 'aviso', message: `país «${country}» fuera de la tabla: no se ha comprobado la longitud` };
  }

  const isBic = (bic) => /^[A-Z0-9]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic);

  // Se considera español aunque lleve signos delante: así no se escapa como extranjero.
  const SPANISH_ID = /^[^A-Za-z0-9]*ES/i;

  // AT-02 (EPC130-08, 1.5.2): no distingue mayúsculas ni espacios; el dígito de control se calcula
  // sin las posiciones 5 a 7 (sufijo) y sin los signos de la parte nacional (posición 8 en adelante).
  function checkCreditorId(raw) {
    const id = raw.replace(/ /g, '');
    const warnings = id === raw ? [] : ['lleva espacios, que se han quitado para validarlo'];
    const error = (message) => ({ level: 'error', message });
    if (!SPANISH_ID.test(id)) warnings.push('no es español: no se ha comprobado su dígito de control');
    else {
      if (!/^ES[0-9]{2}[A-Z0-9]{3}/i.test(id)) return error('formato no válido: «ES», dos dígitos de control y sufijo de tres letras o cifras');
      const national = id.slice(7).replace(/[^A-Za-z0-9]/g, '');
      const expected = national && String(98 - mod97(`${national}ES00`)).padStart(2, '0');
      if (!national || id.slice(2, 4) !== expected) return error('dígito de control incorrecto o identificador incompleto');
      const length = 7 + national.length;
      if (length !== 16) warnings.push(`longitud ${length}; la habitual en España es 16`);
    }
    if (/[^A-Za-z0-9]/.test(id)) warnings.push('lleva caracteres que no son letras ni cifras: revísalo en el programa de origen');
    return warnings.length ? { level: 'aviso', message: warnings.join('; ') } : null;
  }

  // Los importes se guardan como BigInt en unidades de 10^-17, el máximo de decimales de ISO 20022.
  const SCALE = 17;
  const UNIT = 10n ** BigInt(SCALE);
  const MAX_AMOUNT = (99999999999n * UNIT) / 100n; // 999999999,99

  function parseDecimal(raw) {
    const text = raw.trim();
    if (text.length > 40) return null;
    const match = /^([+-]?)([0-9]*)(?:\.([0-9]*))?$/.exec(text);
    if (!match) return null;
    const [, sign, integer, fraction = ''] = match;
    if (!(integer + fraction) || fraction.length > SCALE) return null;
    const value = BigInt(integer || '0') * UNIT + BigInt(fraction.padEnd(SCALE, '0'));
    return { value: sign === '-' ? -value : value, decimals: fraction.length };
  }

  function formatAmount(value, grouped = true) {
    const abs = value < 0n ? -value : value;
    const integer = String(abs / UNIT);
    const fraction = String(abs % UNIT).padStart(SCALE, '0').replace(/0+$/, '').padEnd(2, '0');
    return `${value < 0n ? '-' : ''}${grouped ? integer.replace(/\B(?=([0-9]{3})+$)/g, '.') : integer},${fraction}`;
  }

  function isoDate(text) {
    const match = /^([0-9]{4}-[0-9]{2}-[0-9]{2})(Z|[+-][0-9]{2}:[0-9]{2})?$/.exec(text.trim());
    if (!match) return null;
    const date = new Date(`${match[1]}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(match[1]) ? match[1] : null;
  }

  function isoDateTime(text) {
    const [date, time, extra] = text.trim().split('T');
    const valid = extra === undefined && /^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})?$/.test(time || '');
    return valid && date.length === 10 ? isoDate(date) : null;
  }

  const clip = (s, max = 60) => (s.length > max ? `${s.slice(0, max)}…` : s);
  const showDate = (iso) => iso.split('-').reverse().join('/');
  const NON_SEPA = /[^a-zA-Z0-9/\-?:().,'+ ]/gu;
  const VALUE_ONLY = new Set(['IBAN', 'BIC', 'BICFI', 'BICOrBEI', 'AnyBIC']);
  const MAX_LENGTH = { MsgId: 35, EndToEndId: 35, MndtId: 35 };
  const SLASH_FIELDS = new Set(['MsgId', 'PmtInfId', 'InstrId', 'EndToEndId', 'MndtId', 'OrgnlMndtId']);
  const BAD_SLASH = /^\/|\/\/|\/$/;
  const PARTIES = new Set(['InitgPty', 'Dbtr', 'Cdtr', 'UltmtDbtr', 'UltmtCdtr']);
  // shortcut: se listan como mucho 50 000 hallazgos de cada gravedad; el recuento sigue siendo exacto.
  const MAX_FINDINGS = 50000;

  class Rejected extends Error {}

  function analyze(document, today) {
    const match = NAMESPACE.exec(document.uri);
    if (document.name !== 'Document' || !match) {
      throw new Rejected(`No es un pain.001 (001.03 o 001.09) ni un pain.008 (001.02 o 001.08). Raíz encontrada: «${clip(document.name, 40)}», espacio de nombres «${clip(document.uri || 'ninguno', 80)}».`);
    }
    const ns = document.uri;
    // Las guías del EPC cotejadas son las de .09 y .08: en .03 y .02 sus reglas solo avisan.
    const guided = /0[89]$/.test(match[1]);
    const guideLevel = guided ? 'error' : 'aviso';
    const kind = match[2] || match[3];
    const type = TYPES[kind];
    const main = document.children.filter((c) => c.name === type.initiation && c.uri === ns);
    if (main.length !== 1) throw new Rejected(`El mensaje declara ${match[1]} pero no contiene un único bloque «${type.initiation}».`);

    const findings = [];
    const counts = { error: 0, aviso: 0 };
    function report(level, at, field, message) {
      if (++counts[level] <= MAX_FINDINGS) findings.push({ level, ...at, field: clip(field, 120), message });
    }
    const location = (lote = null, op = null, e2e = '') => ({
      lote, op, e2e: clip(e2e, 140), // recortado: un valor enorme no debe repetirse en miles de hallazgos
      where: lote === null ? 'Cabecera o fichero'
        : `Lote ${lote}${op === null ? '' : `, operación ${op}`}${e2e ? ` (EndToEndId: ${clip(e2e)})` : ''}`,
    });

    const repeated = new Set();
    // Sigue una ruta «A/B/C». Un elemento repetido es un error: el segundo no se revisaría.
    function find(node, path, at) {
      for (const step of path.split('/')) {
        if (!node) return undefined;
        const found = node.children.filter((c) => c.name === step && c.uri === ns);
        if (found.length > 1 && !repeated.has(found[1])) {
          repeated.add(found[1]);
          report('error', at, path, `Elemento «${step}» repetido: solo se ha revisado el primero.`);
        }
        node = found[0];
      }
      return node;
    }
    const valueOf = (node) => (node && !node.children.length && node.text.trim() ? node.text : null);
    const optional = (node, path, at) => valueOf(find(node, path, at));
    // Como optional, pero un elemento presente sin un valor legible es un error y no cuenta como ausente.
    function readable(node, path, at) {
      const found = find(node, path, at);
      const value = valueOf(found);
      if (found && value === null) report('error', at, path, `«${found.name}» está presente pero es ilegible (vacío o con elementos dentro).`);
      return found ? value : undefined;
    }
    function required(node, path, at, what) {
      const value = optional(node, path, at);
      if (value === null) report('error', at, path, `Falta ${what}.`);
      return value;
    }

    // Ningún contenedor de estos mensajes admite texto; solo el espacio en blanco de XML.
    function noStrayText(node, at, field) {
      if (/[^ \t\r\n]/.test(node.text)) report('error', at, field, `Texto suelto entre elementos («${clip(node.text.trim(), 40) || 'espacio no admitido en XML'}»): no se ha revisado.`);
    }

    // Comprobaciones que valen para cualquier elemento, esté donde esté.
    function walk(node, at, path, parentName) {
      const here = path ? `${path}/${clip(node.name, 40)}` : clip(node.name, 40);
      if (node.uri !== ns) return report('error', at, here, 'Elemento de otro espacio de nombres: no se ha revisado.');
      // Su contenido es libre (puede usar otros espacios de nombres): se declara sin revisar.
      if (node.name === 'SplmtryData') return report('aviso', at, here, 'Datos suplementarios: no se han revisado.');
      if (STRUCTURAL.has(node.name)) return report('error', at, here, `«${node.name}» en un lugar inesperado: no se ha revisado como lote u operación.`);
      if (node.name === 'PstlAdr') {
        const free = node.children.filter((c) => c.name === 'AdrLine');
        if (free.length) {
          if (!(optional(node, 'TwnNm', at) && optional(node, 'Ctry', at))) {
            report('aviso', at, here, 'Dirección solo en líneas libres (AdrLine), sin población (TwnNm) y país (Ctry). El EPC decidió en septiembre de 2026 aplazar la exigencia de dirección estructurada o híbrida y la nueva fecha está por fijar (EPC153-22 v2.2).');
          } else if ((parentName === 'Dbtr' || parentName === 'Cdtr') && (free.length > 2 || free.some((c) => [...c.text].length > 70))) {
            report('aviso', at, here, 'Dirección híbrida: el EPC admite como mucho dos líneas libres (AdrLine) de 70 caracteres.');
          }
        }
      }
      if (VALUE_ONLY.has(node.name) && node.children.length) {
        return report('error', at, here, `${node.name} contiene elementos en lugar de un valor: no se puede validar.`);
      }
      if (node.children.length) {
        noStrayText(node, at, here);
        for (const child of node.children) walk(child, at, here, node.name);
        return undefined;
      }
      const value = node.text;
      if (value.trim()) {
        const strange = new Set();
        NON_SEPA.lastIndex = 0;
        for (let m; strange.size < 5 && (m = NON_SEPA.exec(value));) strange.add(m[0]);
        if (strange.size) {
          const list = [...strange].map((c) => (c.trim() ? c : `U+${c.codePointAt(0).toString(16).padStart(4, '0')}`));
          report('aviso', at, here, `Caracteres fuera del juego latino básico SEPA (${list.join(' ')}) en «${clip(value)}».`);
        }
      }
      if (SLASH_FIELDS.has(node.name) && BAD_SLASH.test(value)) {
        report(guideLevel, at, here, `«${clip(value)}» no puede empezar ni acabar en «/» ni contener «//».`);
      }
      if (node.name === 'IBAN') {
        const problem = checkIban(value);
        if (problem) report(problem.level, at, here, `IBAN «${clip(value, 40)}»: ${problem.message}.`);
      }
      if (node.name !== 'IBAN' && VALUE_ONLY.has(node.name) && !isBic(value)) {
        report('error', at, here, `BIC «${clip(value, 20)}» con formato no válido.`);
      }
      const max = Object.hasOwn(MAX_LENGTH, node.name) ? MAX_LENGTH[node.name]
        : node.name === 'Nm' && PARTIES.has(parentName) ? 70 : null;
      if (max && [...value].length > max) report('aviso', at, here, `Longitud ${[...value].length}: el máximo es ${max}.`);
      return undefined;
    }

    function checkTotals(node, at, count, sum, isHeader) {
      const scope = isHeader ? 'del fichero' : 'del lote';
      const declared = readable(node, 'NbOfTxs', at);
      if (declared === undefined) {
        report(isHeader ? 'error' : guideLevel, at, 'NbOfTxs', `Falta el número de operaciones ${scope}: no se ha podido contrastar.`);
      } else if (declared !== null && (!/^[0-9]{1,15}$/.test(declared.trim()) || Number(declared) !== count)) {
        report('error', at, 'NbOfTxs', `NbOfTxs ${scope} declara «${clip(declared, 20)}» y hay ${count}.`);
      }
      const control = readable(node, 'CtrlSum', at);
      if (control === undefined) report(guideLevel, at, 'CtrlSum', `Falta la suma de control ${scope}: no se ha podido contrastar el importe.`);
      if (typeof control !== 'string') return;
      const parsed = parseDecimal(control);
      if (!parsed) report('error', at, 'CtrlSum', `CtrlSum ${scope} «${clip(control, 20)}» no es un número válido.`);
      else if (sum === null) report('error', at, 'CtrlSum', `No se puede comprobar CtrlSum ${scope}: hay importes ausentes o ilegibles.`);
      else if (parsed.value !== sum) {
        report('error', at, 'CtrlSum', `CtrlSum ${scope} declara ${formatAmount(parsed.value)} y los importes suman ${formatAmount(sum)}.`);
      }
    }

    const header = location();
    noStrayText(document, header, 'Document');
    noStrayText(main[0], header, type.initiation);
    for (const extra of document.children) {
      if (extra !== main[0]) report('error', header, clip(extra.name), 'Elemento inesperado en Document: no se ha revisado.');
    }
    const batches = [];
    for (const child of main[0].children) {
      if (child.uri === ns && child.name === 'PmtInf') batches.push(child);
      else if (child.uri === ns && child.name === 'SplmtryData') walk(child, header, '', '');
      else if (child.uri !== ns || child.name !== 'GrpHdr') report('error', header, clip(child.name), 'Elemento inesperado junto a los lotes: no se ha revisado.');
    }

    const groupHeader = find(main[0], 'GrpHdr', header);
    let msgId = null;
    if (!groupHeader) report('error', header, 'GrpHdr', 'Falta la cabecera del mensaje (GrpHdr).');
    else {
      noStrayText(groupHeader, header, 'GrpHdr');
      for (const child of groupHeader.children) walk(child, header, 'GrpHdr', 'GrpHdr');
      msgId = required(groupHeader, 'MsgId', header, 'el identificador del mensaje (MsgId)');
      const created = required(groupHeader, 'CreDtTm', header, 'la fecha de creación (CreDtTm)');
      if (created !== null && !isoDateTime(created)) report('error', header, 'CreDtTm', `CreDtTm «${clip(created, 40)}» no es una fecha y hora válida.`);
    }
    if (!batches.length) report('error', header, 'PmtInf', 'El fichero no contiene ningún lote (PmtInf).');

    const operations = [];
    const parties = new Set();
    const references = new Map();
    let total = 0n;
    let currencyOk = true;

    batches.forEach((batch, batchIndex) => {
      const lote = batchIndex + 1;
      const at = location(lote);
      noStrayText(batch, at, 'PmtInf');
      const txs = [];
      for (const child of batch.children) {
        if (child.uri === ns && child.name === type.tx) { txs.push(child); continue; }
        if (child.uri === ns && !STRUCTURAL.has(child.name) && !BATCH_CHILDREN[kind].has(child.name)) {
          report('aviso', at, clip(child.name), 'Elemento no reconocido en el lote: su significado no se ha revisado.');
        }
        walk(child, at, '', 'PmtInf');
      }
      const party = required(batch, `${type.own}/Nm`, at, `el nombre del ${type.ownName}`);
      if (party !== null) parties.add(party);
      required(batch, `${type.own}Acct/Id/IBAN`, at, `el IBAN de la cuenta del ${type.ownName}`);

      const dateNode = find(batch, type.date, at);
      let date = null;
      let shape = '';
      if (match[1] === 'pain.008.001.08') {
        shape = ' Debe ser una fecha AAAA-MM-DD, sin hora ni elementos dentro.';
        const text = valueOf(dateNode);
        if (text !== null) date = isoDate(text);
      } else if (match[1] === 'pain.001.001.09') {
        shape = ' Debe llevar un único elemento: Dt (fecha) o DtTm (fecha y hora).';
        const child = dateNode?.children.length === 1 && dateNode.children[0].uri === ns ? dateNode.children[0] : null;
        const parse = { Dt: isoDate, DtTm: isoDateTime };
        if (child && Object.hasOwn(parse, child.name) && valueOf(child) !== null) date = parse[child.name](child.text);
      } else {
        const text = valueOf(dateNode) ?? (dateNode ? optional(dateNode, 'Dt', at) ?? optional(dateNode, 'DtTm', at) : null);
        if (text !== null) date = isoDate(text) ?? isoDateTime(text);
      }
      if (!date) report(guideLevel, at, type.date, `Fecha ${type.dateName} ausente o ilegible: no se ha podido revisar.${shape}`);
      else if (date < today) report('aviso', at, type.date, `La fecha ${type.dateName} (${showDate(date)}) ya ha pasado.`);

      // undefined: no está; null: está pero es ilegible (ya señalado).
      const batchCreditor = kind === '008' ? readable(batch, 'CdtrSchmeId/Id/PrvtId/Othr/Id', at) : undefined;
      const checkCreditor = (id, where, path) => {
        const note = (level, message) => report(level, where, path, `Identificador de acreedor «${clip(id, 40)}»: ${message}.`);
        const problem = checkCreditorId(id);
        // En .02, «E S…» solo avisa: antes de quitar los espacios no se trataba como español ni daba error.
        if (problem) note(guided || SPANISH_ID.test(id) ? problem.level : 'aviso', problem.message);
        const compact = id.replace(/ /g, '');
        if ([...compact].length > 35) note(guideLevel, 'supera el máximo de 35 caracteres');
        // Solo aviso: EPC230-15 marca la regla de las barras en una posición (2.140) y la niega en otra (2.78).
        if (BAD_SLASH.test(compact)) note('aviso', 'empieza o acaba en «/» o contiene «//»');
      };
      if (typeof batchCreditor === 'string') checkCreditor(batchCreditor, at, 'CdtrSchmeId');
      if (!txs.length) report('error', at, type.tx, 'El lote no contiene operaciones.');

      let sum = 0n;
      const withoutCreditor = [];
      txs.forEach((tx, txIndex) => {
        const op = txIndex + 1;
        const e2e = optional(tx, 'PmtId/EndToEndId', location(lote, op));
        const here = location(lote, op, e2e || '');
        noStrayText(tx, here, type.tx);
        for (const child of tx.children) walk(child, here, '', type.tx);

        if (e2e === null) report('error', here, 'PmtId/EndToEndId', 'Falta la referencia EndToEndId.');
        else {
          const first = references.get(e2e);
          if (!first) references.set(e2e, here);
          else {
            report(e2e === 'NOTPROVIDED' ? 'aviso' : 'error', here, 'PmtId/EndToEndId',
              `EndToEndId repetido (ya aparece en el lote ${first.lote}, operación ${first.op}).`);
          }
        }

        const amountNode = find(tx, type.amount, here);
        const amountText = valueOf(amountNode);
        const amount = amountText === null ? null : parseDecimal(amountText);
        const currency = amountNode ? amountNode.attrs.Ccy || '' : '';
        if (amountText === null) report('error', here, type.amount, 'Falta el importe en euros (InstdAmt).');
        else if (!amount) report('error', here, type.amount, `Importe «${clip(amountText, 20)}» ilegible: usa punto decimal y solo cifras.`);
        else {
          if (amount.value <= 0n) report('error', here, type.amount, `El importe ${formatAmount(amount.value)} no es positivo.`);
          if (amount.decimals > 2) report('error', here, type.amount, `El importe «${clip(amountText.trim(), 20)}» tiene más de 2 decimales.`);
          if (amount.value > MAX_AMOUNT) report(guideLevel, here, type.amount, `El importe ${formatAmount(amount.value)} supera el máximo de 999.999.999,99.`);
        }
        if (amountNode && currency !== 'EUR') report('error', here, type.amount, `Moneda «${currency ? clip(currency, 10) : 'sin indicar'}»: solo se admite EUR.`);
        if (!amount) sum = null;
        else if (sum !== null) sum += amount.value;
        if (currency !== 'EUR') currencyOk = false;

        const name = required(tx, `${type.other}/Nm`, here, `el nombre del ${type.otherName}`);
        const iban = required(tx, `${type.other}Acct/Id/IBAN`, here, `el IBAN de la cuenta del ${type.otherName}`);
        let mandate = null;
        if (kind === '008') {
          mandate = required(tx, 'DrctDbtTx/MndtRltdInf/MndtId', here, 'la referencia del mandato (MndtId)');
          const signed = required(tx, 'DrctDbtTx/MndtRltdInf/DtOfSgntr', here, 'la fecha de firma del mandato (DtOfSgntr)');
          if (signed !== null && !isoDate(signed)) report('error', here, 'DtOfSgntr', `Fecha de firma «${clip(signed, 20)}» no válida.`);
          const own = readable(tx, 'DrctDbtTx/CdtrSchmeId/Id/PrvtId/Othr/Id', here);
          if (typeof own === 'string') checkCreditor(own, here, 'DrctDbtTx/CdtrSchmeId');
          else if (own === undefined && batchCreditor === undefined) withoutCreditor.push(here);
        }
        operations.push({
          lote, op, e2e: e2e || '', name: name || '', iban: iban || '', date: date || '', mandate: mandate || '',
          amount: amount ? amount.value : null, currency,
        });
      });

      if (kind === '008' && batchCreditor === undefined) {
        // Si no lo trae ni el lote ni ninguna operación, un solo hallazgo en el lote.
        for (const where of withoutCreditor.length === txs.length ? [at] : withoutCreditor) {
          report('error', where, 'CdtrSchmeId', 'Falta el identificador de acreedor (CdtrSchmeId/Id/PrvtId/Othr/Id).');
        }
      }
      checkTotals(batch, at, txs.length, sum, false);
      if (sum === null) total = null;
      else if (total !== null) total += sum;
    });

    if (groupHeader) checkTotals(groupHeader, header, operations.length, total, true);

    // Errores primero; dentro de cada gravedad, en el orden en que se han encontrado.
    findings.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
    return {
      version: match[1], kind, label: type.label, partyTitle: type.ownTitle, otherTitle: type.otherTitle,
      parties: [...parties], msgId: msgId || '', batches: batches.length, operations,
      total: currencyOk && operations.length ? total : null, findings, counts,
    };
  }

  function verdict({ error, aviso }) {
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const warnings = plural(aviso, 'aviso', 'avisos');
    if (error) return `Revisa antes de enviar: ${plural(error, 'error', 'errores')} y ${warnings}.`;
    return aviso ? `Sin errores en lo comprobado, pero hay ${warnings} que conviene revisar.`
      : 'Sin errores ni avisos en las comprobaciones realizadas.';
  }

  const api = { analyze, verdict, Rejected, mod97, checkIban, isBic, checkCreditorId, parseDecimal, formatAmount, isoDate, isoDateTime, showDate };
  root.Remesa = Object.assign(root.Remesa || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
