const TIPOS_CON_DV = new Set(['31', '13']);

function calcularDvNit(documento) {
  const docStr = String(documento || '').replace(/\D/g, '');
  if (!docStr) return '';

  const weights = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  let sum = 0;
  for (let i = 0; i < docStr.length; i++) {
    sum += parseInt(docStr[docStr.length - 1 - i], 10) * weights[i];
  }
  const remainder = sum % 11;
  if (remainder === 0 || remainder === 1) return String(remainder);
  return String(11 - remainder);
}

function requiereDv(tipoDocumento) {
  return TIPOS_CON_DV.has(String(tipoDocumento));
}

function resolverDvTercero(tipoDocumento, numeroDocumento, dv) {
  if (requiereDv(tipoDocumento) && numeroDocumento) {
    return calcularDvNit(numeroDocumento);
  }
  return dv || null;
}

module.exports = { calcularDvNit, requiereDv, resolverDvTercero };
