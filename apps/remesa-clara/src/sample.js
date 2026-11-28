// Remesa de ejemplo inventada (pain.001.001.09). Ninguna persona, cuenta ni entidad es real.
(function (root) {
  'use strict';

  // Errores a propósito: IBAN con dos cifras cambiadas (operación 1.2), CtrlSum del lote 2 y una referencia repetida.
  // Avisos a propósito: una «ñ» y una dirección solo en líneas libres.
  const BATCHES = [
    { control: '3330.75', txs: [
      ['NOMINA-001', '1250.00', 'Persona Ficticia Uno', 'ES2299990000000000000002'],
      ['NOMINA-002', '980.50', 'Persona Ficticia Dos', 'ES9299990000000000000030'],
      ['NOMINA-003', '1100.25', 'Persona Ficticia Tres', 'ES6599990000000000000004'],
    ] },
    { control: '354.20', txs: [ // suman 345.20
      ['FACTURA-001', '300.20', 'Suministros Inventados Peña SL', 'ES3899990000000000000005'],
      ['FACTURA-001', '45.00', 'Proveedor Imaginario SL', 'ES1199990000000000000006', 'Calle Inventada 1, 00000 Villaficticia'],
    ] },
  ];

  function sampleXml(today) {
    const execution = new Date(`${today}T00:00:00Z`);
    execution.setUTCDate(execution.getUTCDate() + 5);
    const date = execution.toISOString().slice(0, 10);
    const tx = ([reference, amount, name, iban, address]) => `      <CdtTrfTxInf>
        <PmtId><EndToEndId>${reference}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="EUR">${amount}</InstdAmt></Amt>
        <Cdtr><Nm>${name}</Nm>${address ? `<PstlAdr><AdrLine>${address}</AdrLine></PstlAdr>` : ''}</Cdtr>
        <CdtrAcct><Id><IBAN>${iban}</IBAN></Id></CdtrAcct>
      </CdtTrfTxInf>`;
    const batch = ({ control, txs }, i) => `    <PmtInf>
      <PmtInfId>LOTE-${i + 1}</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <NbOfTxs>${txs.length}</NbOfTxs>
      <CtrlSum>${control}</CtrlSum>
      <ReqdExctnDt><Dt>${date}</Dt></ReqdExctnDt>
      <Dbtr><Nm>Asociacion Ejemplo Ficticio</Nm></Dbtr>
      <DbtrAcct><Id><IBAN>ES4999990000000000000001</IBAN></Id></DbtrAcct>
      <DbtrAgt><FinInstnId><BICFI>ZZZZESZZXXX</BICFI></FinInstnId></DbtrAgt>
${txs.map(tx).join('\n')}
    </PmtInf>`;
    return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Fichero ficticio de Remesa Clara: no lo envíes a ningún banco. -->
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.09">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>EJEMPLO-FICTICIO-001</MsgId>
      <CreDtTm>${today}T09:00:00</CreDtTm>
      <NbOfTxs>5</NbOfTxs>
      <CtrlSum>3675.95</CtrlSum>
      <InitgPty><Nm>Asociacion Ejemplo Ficticio</Nm></InitgPty>
    </GrpHdr>
${BATCHES.map(batch).join('\n')}
  </CstmrCdtTrfInitn>
</Document>
`;
  }

  const api = { sampleXml };
  root.Remesa = Object.assign(root.Remesa || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
