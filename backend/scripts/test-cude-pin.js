/**
 * Verifica que el CUDE de nota use PIN (no clave técnica de resolución).
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DOMParser } = require('@xmldom/xmldom');
const pool = require('../db/pool');

const xmlPath = path.join(
  __dirname, '..', 'data', 'clientes', '900345765', 'xml', 'recibidos', '1781555459505_nota_input.xml'
);

function extractTaxAmount(doc, taxSchemeId) {
  const taxTotals = doc.getElementsByTagName('cac:TaxTotal');
  for (let i = 0; i < taxTotals.length; i++) {
    const subtotals = taxTotals[i].getElementsByTagName('cac:TaxSubtotal');
    for (let j = 0; j < subtotals.length; j++) {
      const scheme = subtotals[j].getElementsByTagName('cac:TaxScheme')[0];
      if (!scheme) continue;
      const schemeId = scheme.getElementsByTagName('cbc:ID')[0]?.textContent?.trim();
      if (schemeId === taxSchemeId) {
        return subtotals[j].getElementsByTagName('cbc:TaxAmount')[0]?.textContent?.trim() || '0.00';
      }
    }
  }
  return '0.00';
}

function truncateAmount(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return '0.00';
  return (Math.trunc(n * 100) / 100).toFixed(2);
}

function buildString(doc, secretKey) {
  const invoiceNumber = doc.getElementsByTagName('cbc:ID')[0]?.textContent?.trim() || '';
  const issueDate = doc.getElementsByTagName('cbc:IssueDate')[0]?.textContent?.trim() || '';
  const issueTime = doc.getElementsByTagName('cbc:IssueTime')[0]?.textContent?.trim() || '';
  const lineExtension = truncateAmount(
    doc.getElementsByTagName('cbc:LineExtensionAmount')[0]?.textContent || '0.00'
  );
  const valImp1 = truncateAmount(extractTaxAmount(doc, '01'));
  const valImp2 = truncateAmount(extractTaxAmount(doc, '04'));
  const valImp3 = truncateAmount(extractTaxAmount(doc, '03'));
  const payable = truncateAmount(doc.getElementsByTagName('cbc:PayableAmount')[0]?.textContent || '0.00');
  const supplierID = doc.getElementsByTagName('cac:AccountingSupplierParty')[0]
    ?.getElementsByTagName('cbc:ID')[0]?.textContent?.trim() || '';
  const customerID = doc.getElementsByTagName('cac:AccountingCustomerParty')[0]
    ?.getElementsByTagName('cbc:ID')[0]?.textContent?.trim() || '';
  const profileExecutionID = doc.getElementsByTagName('cbc:ProfileExecutionID')[0]?.textContent?.trim() || '2';
  return `${invoiceNumber}${issueDate}${issueTime}${lineExtension}01${valImp1}04${valImp2}03${valImp3}${payable}${supplierID}${customerID}${secretKey}${profileExecutionID}`;
}

function hash(str) {
  return crypto.createHash('sha384').update(str, 'utf8').digest('hex');
}

const WRONG_CUDE = 'af6fc204d4770c9ce80db0b8b4ee7b73c393ee6b572a95ed9a23fb0bd4cae86d1bd8d950a2e21a41ba29b901c60b1f8a';

(async () => {
  const xml = fs.readFileSync(xmlPath, 'utf8');
  const doc = new DOMParser().parseFromString(xml, 'text/xml');

  const cia = (await pool.query('SELECT clave_tecnica, LENGTH(clave_tecnica) AS pin_len FROM cia WHERE id=2')).rows[0];
  const res = (await pool.query('SELECT clave_tecnica FROM resoluciones WHERE cia_id=2 AND clave_tecnica IS NOT NULL LIMIT 1')).rows[0];

  const pin = cia?.clave_tecnica || '';
  const clave = res?.clave_tecnica || '';

  const cudePin = hash(buildString(doc, pin));
  const cudeClave = hash(buildString(doc, clave));

  console.log('PIN configurado:', pin ? `sí (${cia.pin_len} caracteres)` : 'NO — error crítico');
  console.log('CUDE con PIN:      ', cudePin.substring(0, 24) + '...');
  console.log('CUDE con clave res:', cudeClave.substring(0, 24) + '...');
  console.log('CUDE enviado (mal): ', WRONG_CUDE.substring(0, 24) + '...');
  console.log('');
  console.log('PIN coincide con enviado mal:', cudePin === WRONG_CUDE ? 'sí (problema)' : 'no (correcto)');
  console.log('Clave res = enviado mal:     ', cudeClave === WRONG_CUDE ? 'sí (causa CAD06)' : 'no');

  await pool.end();
  process.exit(cudeClave === WRONG_CUDE && cudePin !== WRONG_CUDE ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
