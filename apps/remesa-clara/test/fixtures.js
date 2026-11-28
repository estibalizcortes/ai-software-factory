// Ficheros ficticios para las pruebas. IBAN y creditor ID calculados a mano (ver core.test.js).
'use strict';

const IBAN = [
  'ES4999990000000000000001', 'ES2299990000000000000002', 'ES9299990000000000000003', 'ES6599990000000000000004',
];
const CREDITOR = 'ES81000B00000000';
const TODAY = '2026-11-28';

const el = (name, value) => (value === null ? '' : `<${name}>${value}</${name}>`);

function transfer(o = {}) {
  const t = { e2e: 'R-1', amount: '10.00', ccy: 'EUR', name: 'Beneficiario Ficticio', iban: IBAN[1], extra: '', ...o };
  return `<CdtTrfTxInf>
${t.e2e === null ? '' : `<PmtId>${el('EndToEndId', t.e2e)}</PmtId>`}
${t.amount === null ? '' : `<Amt><InstdAmt${t.ccy === null ? '' : ` Ccy="${t.ccy}"`}>${t.amount}</InstdAmt></Amt>`}
<Cdtr>${el('Nm', t.name)}</Cdtr>
${t.iban === null ? '' : `<CdtrAcct><Id><IBAN>${t.iban}</IBAN></Id></CdtrAcct>`}
${t.extra}</CdtTrfTxInf>`;
}

function debit(o = {}) {
  const t = { e2e: 'R-1', amount: '10.00', name: 'Deudor Ficticio', iban: IBAN[1], mandate: 'M-1', signed: '2025-01-15', creditor: null, ...o };
  return `<DrctDbtTxInf>
<PmtId>${el('EndToEndId', t.e2e)}</PmtId>
<InstdAmt Ccy="EUR">${t.amount}</InstdAmt>
<DrctDbtTx><MndtRltdInf>${el('MndtId', t.mandate)}${el('DtOfSgntr', t.signed)}</MndtRltdInf>${t.creditor === null ? '' : scheme(t.creditor)}</DrctDbtTx>
<Dbtr>${el('Nm', t.name)}</Dbtr>
${t.iban === null ? '' : `<DbtrAcct><Id><IBAN>${t.iban}</IBAN></Id></DbtrAcct>`}
</DrctDbtTxInf>`;
}

const scheme = (id) => `<CdtrSchmeId><Id><PrvtId><Othr><Id>${id}</Id></Othr></PrvtId></Id></CdtrSchmeId>`;

// Documento completo. Los totales se declaran a mano en cada prueba (nb, sum).
function message(o = {}) {
  const m = {
    version: 'pain.001.001.03', msgId: 'MSG-1', created: '2026-11-28T10:00:00', nb: '1', sum: '10.00',
    batchNb: o.nb ?? '1', batchSum: o.sum === undefined ? '10.00' : o.sum, name: 'Ordenante Ficticio', iban: IBAN[0],
    date: '2026-12-01', creditor: CREDITOR, txs: null, ...o,
  };
  const dd = m.version.startsWith('pain.008');
  const own = dd ? 'Cdtr' : 'Dbtr';
  const dateName = dd ? 'ReqdColltnDt' : 'ReqdExctnDt';
  const date = m.version === 'pain.001.001.09' ? `<Dt>${m.date}</Dt>` : m.date;
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:${m.version}">
<${dd ? 'CstmrDrctDbtInitn' : 'CstmrCdtTrfInitn'}>
<GrpHdr>${el('MsgId', m.msgId)}${el('CreDtTm', m.created)}${el('NbOfTxs', m.nb)}${el('CtrlSum', m.sum)}</GrpHdr>
<PmtInf>
<PmtInfId>L-1</PmtInfId>${el('NbOfTxs', m.batchNb)}${el('CtrlSum', m.batchSum)}
${m.date === null ? '' : el(dateName, date)}
<${own}>${el('Nm', m.name)}</${own}>
${m.iban === null ? '' : `<${own}Acct><Id><IBAN>${m.iban}</IBAN></Id></${own}Acct>`}
${dd && m.creditor !== null ? scheme(m.creditor) : ''}
${(m.txs ?? [dd ? debit() : transfer()]).join('\n')}
</PmtInf>
</${dd ? 'CstmrDrctDbtInitn' : 'CstmrCdtTrfInitn'}>
</Document>`;
}

// n transferencias de 0,01 €: la suma exacta son n céntimos.
function bulk(n) {
  const sum = `${Math.floor(n / 100)}.${String(n % 100).padStart(2, '0')}`;
  return message({ nb: String(n), sum, txs: Array.from({ length: n }, (_, i) => transfer({ e2e: `R-${i + 1}`, amount: '0.01' })) });
}

module.exports = { IBAN, CREDITOR, TODAY, transfer, debit, message, bulk };
