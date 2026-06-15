/**
 * URL del catálogo DIAN para el código QR de representación gráfica.
 * @param {string} cufe
 * @param {'habilitacion'|'produccion'} ambiente
 */
function buildQrCatalogUrl(cufe, ambiente = 'habilitacion') {
  if (!cufe) return null;
  const base = ambiente === 'produccion'
    ? 'https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey='
    : 'https://catalogo-vpfe-hab.dian.gov.co/document/searchqr?documentkey=';
  return `${base}${cufe}`;
}

/** Extrae texto QR y URL del XML firmado. */
function extractQrFromSignedXml(signedXml) {
  if (!signedXml) return { qrText: null, qrUrl: null };
  const match = signedXml.match(/<sts:QRCode>([^<]+)<\/sts:QRCode>/);
  if (!match) return { qrText: null, qrUrl: null };
  const qrText = match[1].trim();
  const urlMatch = qrText.match(/QRCode=(https?:\/\/[^\s,]+)/);
  return { qrText, qrUrl: urlMatch ? urlMatch[1] : null };
}

module.exports = { buildQrCatalogUrl, extractQrFromSignedXml };
