export function formatMoney(v, currency = 'COP', fractionDigits) {
  const digits = fractionDigits ?? (currency === 'COP' ? 0 : 2);
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(v || 0);
}

export function formatFechaHora(v) {
  if (!v) return '';
  return new Date(v).toLocaleString('es-CO');
}
