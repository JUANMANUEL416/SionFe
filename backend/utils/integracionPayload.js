function celdaVacia(val) {
  return val === null || val === undefined || String(val).trim() === '';
}

function parseNumeroFactura(raw, prefijo = '') {
  if (celdaVacia(raw)) return null;
  const str = String(raw).trim();
  const pref = String(prefijo || '').trim();
  if (pref && str.toUpperCase().startsWith(pref.toUpperCase())) {
    const num = Number(str.slice(pref.length));
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Normaliza el body JSON externo al formato interno de creación en lote.
 */
function normalizarPayloadIntegracion(body) {
  if (!body || typeof body !== 'object') {
    throw Object.assign(new Error('Body JSON inválido'), { status: 400 });
  }

  const encabezadoBase = {
    sede_id: body.sede_id,
    sede_codigo: body.sede_codigo,
    tipo_documento: body.tipo_documento || '01',
    forma_pago: body.forma_pago || '1',
    medio_pago: body.medio_pago || '10',
    fecha_emision: body.fecha_emision,
    hora_emision: body.hora_emision,
    observaciones: body.observaciones,
    moneda: body.moneda || 'COP',
  };

  let facturasRaw = body.facturas;
  if (!Array.isArray(facturasRaw)) {
    if (body.cliente && body.detalle) {
      facturasRaw = [{
        n_factura: body.n_factura,
        cliente: body.cliente,
        detalle: body.detalle,
      }];
    } else {
      throw Object.assign(new Error('Se requiere "facturas" o el par cliente+detalle'), { status: 400 });
    }
  }

  if (!facturasRaw.length) {
    throw Object.assign(new Error('Se requiere al menos una factura'), { status: 400 });
  }

  const facturas = facturasRaw.map((f, idx) => {
    const label = f.n_factura ?? `#${idx + 1}`;
    if (!f.cliente) {
      throw Object.assign(new Error(`Factura ${label}: cliente es requerido`), { status: 400 });
    }
    if (!Array.isArray(f.detalle) || !f.detalle.length) {
      throw Object.assign(new Error(`Factura ${label}: detalle debe tener al menos una línea`), { status: 400 });
    }

    const numero = parseNumeroFactura(f.n_factura ?? f.numero);
    return {
      numero,
      cliente: f.cliente,
      detalle: f.detalle.map((d) => ({
        codigo: d.codigo,
        cantidad: d.cantidad,
      })),
    };
  });

  return { encabezadoBase, facturas };
}

module.exports = { normalizarPayloadIntegracion, parseNumeroFactura };
