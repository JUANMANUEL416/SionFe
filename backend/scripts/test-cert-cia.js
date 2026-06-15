/**
 * Prueba apertura del certificado .pfx con la contraseña guardada en BD.
 * Uso: node scripts/test-cert-cia.js [ciaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const forge = require('node-forge');
const pool = require('../db/pool');

const ciaId = process.argv[2] || '2';

async function main() {
  const res = await pool.query('SELECT nit, cert_carpeta, cert_archivo, cert_password FROM cia WHERE id = $1', [ciaId]);
  if (!res.rows.length) throw new Error('CIA no encontrada');
  const cia = res.rows[0];
  const certPath = path.join(cia.cert_carpeta || '', cia.cert_archivo || 'cert.p12');

  console.log(`NIT: ${cia.nit}`);
  console.log(`Archivo: ${certPath}`);
  console.log(`Existe: ${fs.existsSync(certPath)}`);
  console.log(`Contraseña en BD: ${cia.cert_password ? `(${cia.cert_password.length} caracteres)` : '(vacía)'}`);

  if (!fs.existsSync(certPath)) {
    throw new Error('Archivo de certificado no encontrado');
  }
  if (!cia.cert_password) {
    throw new Error('No hay contraseña configurada en la empresa');
  }

  try {
    const p12Der = fs.readFileSync(certPath);
    const p12Asn1 = forge.asn1.fromDer(p12Der.toString('binary'));
    const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, cia.cert_password);

    let hasCert = false;
    let hasKey = false;
    for (const sc of p12.safeContents) {
      for (const bag of sc.safeBags) {
        if (bag.type === forge.pki.oids.certBag) hasCert = true;
        if (bag.type === forge.pki.oids.pkcs8ShroudedKeyBag) hasKey = true;
      }
    }

    if (!hasCert || !hasKey) throw new Error('El archivo no contiene certificado y clave privada');
    console.log('\n✅ Certificado OK: contraseña correcta, certificado y clave privada presentes.');
  } catch (err) {
    if (String(err.message).includes('MAC') || String(err.message).includes('password')) {
      console.error('\n❌ Contraseña incorrecta para el archivo .pfx');
      console.error('   Actualice la contraseña en Config. Cliente → Contraseña del certificado.');
    } else {
      console.error('\n❌', err.message);
    }
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main().catch(async (e) => {
  console.error(e.message);
  await pool.end();
  process.exit(1);
});
