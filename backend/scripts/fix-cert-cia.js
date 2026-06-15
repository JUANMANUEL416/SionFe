/**
 * Sincroniza certificado y contraseña desde empresa referencia.
 * Uso: node scripts/fix-cert-cia.js [ciaId] [refCiaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const forge = require('node-forge');
const pool = require('../db/pool');

const ciaId = process.argv[2] || '1';
const refCiaId = process.argv[3] || '2';

function testPfx(filePath, password) {
  try {
    const p12Der = fs.readFileSync(filePath);
    const p12Asn1 = forge.asn1.fromDer(p12Der.toString('binary'));
    forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, password || '');
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  const refRes = await pool.query('SELECT * FROM cia WHERE id = $1', [refCiaId]);
  if (!ciaRes.rows.length) throw new Error(`CIA ${ciaId} no encontrada`);
  if (!refRes.rows.length) throw new Error(`CIA referencia ${refCiaId} no encontrada`);

  const cia = ciaRes.rows[0];
  const ref = refRes.rows[0];

  const certDir = path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'cert');
  const refCertDir = ref.cert_carpeta || path.join(__dirname, '..', 'data', 'clientes', ref.nit, 'cert');
  const certFile = ref.cert_archivo || 'cerfact2026.pfx';

  if (!fs.existsSync(certDir)) fs.mkdirSync(certDir, { recursive: true });

  const src = path.join(refCertDir, certFile);
  const dest = path.join(certDir, certFile);
  if (!fs.existsSync(src)) throw new Error(`Certificado referencia no encontrado: ${src}`);
  if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);

  const candidates = [
    ref.cert_password,
    cia.cert_password,
    process.env.DIAN_CERT_PASSWORD,
    '123456',
    '12345678',
  ].filter((v, i, a) => v && a.indexOf(v) === i);

  let goodPass = null;
  for (const pass of candidates) {
    if (testPfx(dest, pass)) {
      goodPass = pass;
      break;
    }
  }

  if (!goodPass) {
    throw new Error(
      'No se pudo abrir el certificado con ninguna contraseña conocida. '
      + 'Configure la contraseña correcta en Admin → Config. Cliente → DIAN.'
    );
  }

  const xmlRecibidos = path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'xml', 'recibidos');
  const xmlFirmados = path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'xml', 'enviados');

  await pool.query(
    `UPDATE cia SET
      cert_carpeta = $1,
      cert_archivo = $2,
      cert_password = $3,
      ruta_xml_recibidos = $4,
      ruta_xml_firmados = $5,
      updated_at = NOW()
     WHERE id = $6`,
    [certDir, certFile, goodPass, xmlRecibidos, xmlFirmados, ciaId]
  );

  console.log(`CIA ${ciaId} (${cia.nit}): certificado OK`);
  console.log(`  Archivo: ${dest}`);
  console.log(`  Contraseña: sincronizada desde referencia`);
  await pool.end();
}

main().catch(async (e) => {
  console.error('Error:', e.message);
  await pool.end();
  process.exit(1);
});
