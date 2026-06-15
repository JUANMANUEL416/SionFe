/**
 * Verifica CUDE de nota con PIN (correcto) vs clave técnica (incorrecto para notas).
 * Uso: node scripts/verify-cude-nota.js [ruta_xml_input]
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DOMParser } = require('@xmldom/xmldom');

const xmlPath = process.argv[2]
  || path.join(__dirname, '..', 'data', 'clientes', '900345765', 'xml', 'recibidos', '1781554811154_nota_input.xml');

const CLAVE_TECNICA = process.argv[3] || 'fc8eac422eba16e22ffd8c6f94b3f40a6e38162c2';
const PIN_SOFTWARE = process.argv[4] || process.env.PIN_SOFTWARE || '';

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

function buildString(doc, secretKey) {
  const invoiceNumber = doc.getElementsByTagName('cbc:ID')[0]?.textContent?.trim() || '';
  const issueDate = doc.getElementsByTagName('cbc:IssueDate')[0]?.textContent?.trim() || '';
  const issueTime = doc.getElementsByTagName('cbc:IssueTime')[0]?.textContent?.trim() || '';
  const lineExtension = doc.getElementsByTagName('cbc:LineExtensionAmount')[0]?.textContent?.trim() || '0.00';
  const valImp1 = extractTaxAmount(doc, '01');
  const valImp2 = extractTaxAmount(doc, '04');
  const valImp3 = extractTaxAmount(doc, '03');
  const payable = doc.getElementsByTagName('cbc:PayableAmount')[0]?.textContent?.trim() || '0.00';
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

const xml = fs.readFileSync(xmlPath, 'utf8');
const doc = new DOMParser().parseFromString(xml, 'text/xml');

const conClave = buildString(doc, CLAVE_TECNICA);
console.log('Con clave técnica (incorrecto para nota):');
console.log('  Cadena:', conClave);
console.log('  CUDE:', hash(conClave));

if (PIN_SOFTWARE) {
  const conPin = buildString(doc, PIN_SOFTWARE);
  console.log('\nCon PIN software (correcto para nota):');
  console.log('  Cadena:', conPin);
  console.log('  CUDE:', hash(conPin));
} else {
  console.log('\nPase el PIN como 4to argumento o variable PIN_SOFTWARE para comparar.');
}
