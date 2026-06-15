/**
 * Verifica localmente la firma XAdES de un XML firmado.
 * Uso: node scripts/verify-signature.js <ruta-xml-firmado>
 */
const fs = require('fs');
const { DOMParser } = require('@xmldom/xmldom');
const { SignedXml } = require('xml-crypto');

const xmlPath = process.argv[2];
if (!xmlPath || !fs.existsSync(xmlPath)) {
  console.error('Uso: node scripts/verify-signature.js <ruta-xml-firmado>');
  process.exit(1);
}

const xml = fs.readFileSync(xmlPath, 'utf8');
const doc = new DOMParser().parseFromString(xml, 'text/xml');
const sigs = doc.getElementsByTagNameNS('http://www.w3.org/2000/09/xmldsig#', 'Signature');
if (!sigs.length) {
  console.error('No se encontró ds:Signature en el XML');
  process.exit(1);
}

const sigXml = sigs[0].toString ? sigs[0].toString() : new (require('@xmldom/xmldom').XMLSerializer)().serializeToString(sigs[0]);
const sig = new SignedXml();
sig.loadSignature(sigXml);

try {
  const ok = sig.checkSignature(xml);
  console.log(ok ? '✅ Firma válida localmente' : '❌ Firma inválida localmente');
  if (!ok) console.log('Referencias:', sig.validationErrors || sig.references);
  process.exit(ok ? 0 : 1);
} catch (err) {
  console.error('❌ Error verificando:', err.message);
  process.exit(1);
}
