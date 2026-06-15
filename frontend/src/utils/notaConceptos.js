export const CONCEPTOS_POR_TIPO = {
  91: [
    { label: '1 - Devolución parcial', value: '1' },
    { label: '2 - Anulación', value: '2' },
    { label: '3 - Rebaja o descuento', value: '3' },
    { label: '4 - Ajuste de precio', value: '4' },
    { label: '5 - Otros', value: '5' },
  ],
  92: [
    { label: '1 - Intereses', value: '1' },
    { label: '3 - Cambio del valor', value: '3' },
    { label: '4 - Otros', value: '4' },
    { label: '5 - Otros conceptos', value: '5' },
  ],
};

export const TIPO_NOTA_OPTS = [
  { label: '91 - Nota Crédito', value: '91' },
  { label: '92 - Nota Débito', value: '92' },
];

export const CONCEPTO_LABELS = {
  1: 'Devolución / Intereses',
  2: 'Anulación',
  3: 'Rebaja / Cambio valor',
  4: 'Ajuste / Otros',
  5: 'Otros',
};

export function conceptosPorTipo(tipo) {
  return CONCEPTOS_POR_TIPO[tipo] || CONCEPTOS_POR_TIPO['91'];
}

export function esNotaCredito(tipo) {
  return tipo === '91';
}

export function conceptoPermiteAnulacion(concepto) {
  return concepto === '2';
}

export function facturaTieneIva(factura) {
  return Number(factura?.total_iva || 0) > 0 || !!factura?.tiene_iva;
}

export function tasaIvaEfectivaFactura(factura) {
  if (factura?.tasa_iva_efectiva != null) return Number(factura.tasa_iva_efectiva);
  const sub = Number(factura?.subtotal || 0);
  const iva = Number(factura?.total_iva || 0);
  if (sub <= 0 || iva <= 0) return 0;
  return Math.round((iva / sub) * 10000) / 100;
}

/** Reparte subtotal e IVA proporcionalmente según el total de la nota y la factura referencia. */
export function calcularValoresNotaDesdeFactura(factura, montoTotal) {
  const totalFactura = Number(factura?.total_factura || 0);
  const subtotalFac = Number(factura?.subtotal || 0);
  const ivaFac = Number(factura?.total_iva || 0);
  const total = Number(montoTotal || 0);

  if (total <= 0) {
    return { subtotal: 0, total_iva: 0, total_nota: 0 };
  }

  if (ivaFac <= 0) {
    return { subtotal: total, total_iva: 0, total_nota: total };
  }

  if (Math.abs(total - totalFactura) < 0.01) {
    return { subtotal: subtotalFac, total_iva: ivaFac, total_nota: total };
  }

  const ratio = totalFactura > 0 ? total / totalFactura : 1;
  return {
    subtotal: Math.round(subtotalFac * ratio * 100) / 100,
    total_iva: Math.round(ivaFac * ratio * 100) / 100,
    total_nota: total,
  };
}
