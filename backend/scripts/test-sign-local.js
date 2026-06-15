/**
 * Firma un XML de prueba y verifica la firma localmente (sin enviar a DIAN).
 * Uso: node scripts/test-sign-local.js [ciaId] [facturaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');
const { buildInvoiceXml } = require('../services/xml-builder');
const { signXML } = require('../services/signer');
const { SignedXml } = require('xml-crypto');
const { DOMParser } = require('@xmldom/xmldom');

const ciaId = process.argv[2] || '2';
const facturaId = process.argv[3] || '3';

async function main() {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  const cia = ciaRes.rows[0];
  const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2', [facturaId, ciaId]);
  const factura = facRes.rows[0];
  const detRes = await pool.query('SELECT * FROM factura_detalle WHERE factura_id = $1 ORDER BY linea', [facturaId]);
  const resolRes = await pool.query('SELECT * FROM resoluciones WHERE id = $1', [factura.resolucion_id]);
  const resolucion = resolRes.rows[0];

  let sede = null;
  if (factura.sede_id) {
    const sedeRes = await pool.query('SELECT * FROM sedes WHERE id = $1', [factura.sede_id]);
    if (sedeRes.rows.length) sede = sedeRes.rows[0];
  }

  const xmlInput = buildInvoiceXml({ cia, sede, resolucion, factura, detalle: detRes.rows });
  const ciaForSign = { ...cia, clave_tecnica: resolucion.clave_tecnica, pin_software: cia.clave_tecnica };
  const signedXml = await signXML(xmlInput, ciaForSign);

  const outDir = path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'xml', 'enviados');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `${Date.now()}_test_signed.xml`);
  fs.writeFileSync(outPath, signedXml, 'utf8');

  const doc = new DOMParser().parseFromString(signedXml, 'text/xml');
  const NS = 'http://www.w3.org/2000/09/xmldsig#';
  const sigs = doc.getElementsByTagNameNS(NS, 'Signature');
  const certB64 = doc.getElementsByTagNameNS(NS, 'X509Certificate')[0].textContent.replace(/\s/g, '');
  const certPem = `-----BEGIN CERTIFICATE-----\n${certB64.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
  const sig = new SignedXml();
  sig.publicCert = certPem;
  sig.loadSignature(sigs[0]);
  const ok = sig.checkSignature(signedXml);

  console.log(`Factura: ${factura.numero_completo}`);
  console.log(`XML guardado: ${outPath}`);
  console.log(ok ? '✅ Verificación local OK' : '❌ Verificación local FALLÓ');
  if (!ok) console.log('Errores:', sig.validationErrors);

  const signingTime = signedXml.match(/<xades:SigningTime>([^<]+)<\/xades:SigningTime>/)?.[1];
  const c14n = signedXml.match(/CanonicalizationMethod Algorithm="([^"]+)"/)?.[1];
  const refs = (signedXml.match(/<ds:Reference /g) || []).length;
  console.log(`SigningTime: ${signingTime}`);
  console.log(`C14N: ${c14n}`);
  console.log(`Referencias: ${refs}`);

  await pool.end();
  process.exit(ok ? 0 : 1);
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
