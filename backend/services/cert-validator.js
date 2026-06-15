const fs = require('fs');
const path = require('path');
const forge = require('node-forge');

function openPfx(certPath, password) {
  const p12Der = fs.readFileSync(certPath);
  const p12Asn1 = forge.asn1.fromDer(p12Der.toString('binary'));
  const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, password);

  let certificate = null;
  let privateKey = null;
  for (const sc of p12.safeContents) {
    for (const bag of sc.safeBags) {
      if (bag.type === forge.pki.oids.certBag) certificate = bag.cert;
      if (bag.type === forge.pki.oids.pkcs8ShroudedKeyBag) privateKey = bag.key;
    }
  }
  if (!certificate || !privateKey) {
    throw new Error('El archivo no contiene certificado y clave privada');
  }
  return { certificate, privateKey };
}

function testCertificate(cia, password) {
  const certPath = path.join(cia.cert_carpeta || '', cia.cert_archivo || 'cert.p12');
  if (!fs.existsSync(certPath)) {
    return { ok: false, error: `Certificado no encontrado: ${certPath}` };
  }
  if (!password) {
    return { ok: false, error: 'Contraseña del certificado requerida' };
  }
  try {
    const { certificate } = openPfx(certPath, password);
    const subject = certificate.subject.attributes
      .map((a) => `${a.shortName}=${a.value}`)
      .join(', ');
    const notAfter = certificate.validity.notAfter;
    return {
      ok: true,
      archivo: cia.cert_archivo,
      subject,
      vence: notAfter.toISOString().split('T')[0],
    };
  } catch (err) {
    const msg = String(err.message || err);
    if (msg.includes('MAC') || msg.toLowerCase().includes('password')) {
      return { ok: false, error: 'Contraseña incorrecta para el archivo .pfx' };
    }
    return { ok: false, error: msg };
  }
}

module.exports = { testCertificate, openPfx };
