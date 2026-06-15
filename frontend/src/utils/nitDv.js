/**
 * Calcula el dígito de verificación (algoritmo módulo 11 DIAN).
 * Aplica a NIT y cédula de ciudadanía.
 * @param {string|number} documento
 * @returns {string} DV de un dígito, o '' si no es válido
 */
export function calcularDvNit(documento) {
  const docStr = String(documento || '').replace(/\D/g, '');
  if (!docStr || docStr.length < 1) return '';

  const weights = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  let sum = 0;
  for (let i = 0; i < docStr.length; i++) {
    sum += parseInt(docStr[docStr.length - 1 - i], 10) * weights[i];
  }
  const remainder = sum % 11;
  if (remainder === 0 || remainder === 1) return String(remainder);
  return String(11 - remainder);
}

/** NIT (31) y cédula de ciudadanía (13) llevan DV calculado. */
const TIPOS_CON_DV = new Set(['31', '13']);

export function requiereDv(tipoDocumento) {
  return TIPOS_CON_DV.has(String(tipoDocumento));
}

/** @deprecated Usar requiereDv */
export function esNit(tipoDocumento) {
  return String(tipoDocumento) === '31';
}
