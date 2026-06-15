/** Conceptos de corrección DIAN por tipo de nota (91=crédito, 92=débito). */
const CONCEPTOS_POR_TIPO = {
  '91': [
    { value: '1', label: '1 - Devolución parcial' },
    { value: '2', label: '2 - Anulación' },
    { value: '3', label: '3 - Rebaja o descuento' },
    { value: '4', label: '4 - Ajuste de precio' },
    { value: '5', label: '5 - Otros' },
  ],
  '92': [
    { value: '1', label: '1 - Intereses' },
    { value: '3', label: '3 - Cambio del valor' },
    { value: '4', label: '4 - Otros' },
    { value: '5', label: '5 - Otros conceptos' },
  ],
};

const CONCEPTO_LABELS = {
  1: 'Devolución parcial / Intereses',
  2: 'Anulación',
  3: 'Rebaja o descuento / Cambio del valor',
  4: 'Ajuste de precio / Otros',
  5: 'Otros',
};

function tipoALetra(tipo) {
  return tipo === '92' ? 'D' : 'C';
}

function letraATipo(letra) {
  return letra === 'D' ? '92' : '91';
}

function conceptosPermitidos(tipo) {
  return (CONCEPTOS_POR_TIPO[tipo] || CONCEPTOS_POR_TIPO['91']).map((c) => c.value);
}

function validarConceptoTipo(tipo, concepto) {
  const permitidos = conceptosPermitidos(tipo);
  if (!permitidos.includes(String(concepto))) {
    const nombre = tipo === '92' ? 'débito' : 'crédito';
    if (concepto === '2' && tipo === '92') {
      throw Object.assign(new Error('La anulación solo aplica a notas crédito'), { status: 400 });
    }
    throw Object.assign(new Error(`Concepto no válido para nota ${nombre}`), { status: 400 });
  }
}

function formatearNumeroNota(sedeCodigo, tipo, numero) {
  const letra = tipoALetra(tipo);
  const codigo = String(sedeCodigo || '').trim();
  const cns = String(numero).padStart(6, '0');
  const prefijo = `${codigo}${letra}`;
  return {
    prefijo,
    numero,
    numero_completo: `${prefijo}${cns}`,
    sede_codigo: codigo,
    tipo_letra: letra,
    cns_formateado: cns,
  };
}

module.exports = {
  CONCEPTOS_POR_TIPO,
  CONCEPTO_LABELS,
  tipoALetra,
  letraATipo,
  conceptosPermitidos,
  validarConceptoTipo,
  formatearNumeroNota,
};
