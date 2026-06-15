const { validarConceptoTipo, formatearNumeroNota, tipoALetra } = require('./notaConceptos');

/**
 * Numeración de documentos:
 * - Facturas: consecutivo de la resolución DIAN (tabla resoluciones + factura_encabezado).
 * - Notas crédito/débito: consecutivo propio por sede (tabla notas_consecutivo → 01C000001, 01D000001).
 * La resolución DIAN en notas solo aporta autorización (nro resolución, clave técnica, fechas) al enviar a la DIAN.
 */

/** Notas ya enviadas/aprobadas: reducen el saldo publicado en la factura. */
const ESTADOS_APLICADOS_SALDO = ['enviada', 'aprobada'];
/** Incluye borrador: valida que no se sobrepase el total al crear/editar. */
const ESTADOS_COMPROMETEN_SALDO = ['borrador', 'enviada', 'aprobada'];
const ESTADOS_CUENTAN_SALDO = ESTADOS_COMPROMETEN_SALDO;

async function sumNotasCreditoFactura(db, facturaId, excludeNotaId = null, estados = ESTADOS_COMPROMETEN_SALDO) {
  const params = [facturaId, estados];
  let sql = `
    SELECT COALESCE(SUM(total_nota), 0) AS total
    FROM notas_dbcr
    WHERE factura_ref_id = $1
      AND tipo = '91'
      AND estado = ANY($2::text[])`;
  if (excludeNotaId != null && Number.isFinite(Number(excludeNotaId))) {
    sql += ' AND id <> $3';
    params.push(Number(excludeNotaId));
  }
  const res = await db.query(sql, params);
  return Number(res.rows[0]?.total || 0);
}

async function actualizarTotalNotasCredito(db, facturaId) {
  const total = await sumNotasCreditoFactura(db, facturaId, null, ESTADOS_APLICADOS_SALDO);
  await db.query(
    `UPDATE factura_encabezado
     SET total_notas_credito = $1, updated_at = NOW()
     WHERE id = $2`,
    [total, facturaId]
  );
  return total;
}

function calcularSaldoDisponible(factura, totalNotasAplicadas) {
  const totalFactura = Number(factura.total_factura || 0);
  const aplicado = Number(totalNotasAplicadas ?? factura.total_notas_credito ?? 0);
  return Math.max(0, totalFactura - aplicado);
}

function facturaTieneIva(factura) {
  return Number(factura?.total_iva || 0) > 0;
}

function tasaIvaEfectivaFactura(factura) {
  const sub = Number(factura?.subtotal || 0);
  const iva = Number(factura?.total_iva || 0);
  if (sub <= 0 || iva <= 0) return 0;
  return Math.round((iva / sub) * 10000) / 100;
}

/** Reparte subtotal e IVA proporcionalmente según el total de la nota y la factura referencia. */
function calcularValoresNotaDesdeFactura(factura, montoTotal) {
  const totalFactura = Number(factura.total_factura || 0);
  const subtotalFac = Number(factura.subtotal || 0);
  const ivaFac = Number(factura.total_iva || 0);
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

function calcularValoresAnulacion(factura, saldoDisponible) {
  return calcularValoresNotaDesdeFactura(factura, saldoDisponible);
}

function normalizarMontosNota({
  tipo,
  concepto_correccion,
  subtotal,
  total_iva,
  total_nota,
  factura,
  saldoDisponible,
}) {
  if (tipo !== '91') {
    return {
      subtotal: Number(subtotal || 0),
      total_iva: Number(total_iva || 0),
      total_nota: Number(total_nota || 0),
    };
  }

  if (String(concepto_correccion) === '2') {
    return calcularValoresAnulacion(factura, saldoDisponible);
  }

  return calcularValoresNotaDesdeFactura(factura, total_nota);
}

async function obtenerFacturaReferencia(db, ciaId, facturaId, excludeNotaId = null) {
  const facRes = await db.query(
    `SELECT id, cia_id, sede_id, resolucion_id, numero_completo, prefijo, numero,
            cliente_nit, cliente_razon_social, cufe, fecha_emision,
            subtotal, total_iva, total_factura, total_notas_credito,
            estado, moneda
     FROM factura_encabezado
     WHERE id = $1 AND cia_id = $2`,
    [facturaId, ciaId]
  );
  if (facRes.rows.length === 0) return null;
  const factura = facRes.rows[0];
  const totalNotas = await sumNotasCreditoFactura(db, facturaId, excludeNotaId);
  factura.total_notas_credito = totalNotas;
  factura.saldo_disponible = calcularSaldoDisponible(factura, totalNotas);
  return factura;
}

async function obtenerConsecutivoNota(db, ciaId, sedeId, tipo) {
  if (!sedeId) return null;

  const sedeRes = await db.query(
    'SELECT id, codigo FROM sedes WHERE id = $1 AND cia_id = $2 AND activo = true',
    [sedeId, ciaId]
  );
  if (sedeRes.rows.length === 0) {
    throw Object.assign(new Error('La sede no existe o está inactiva'), { status: 400 });
  }

  const sedeCodigo = sedeRes.rows[0].codigo;
  const letra = tipoALetra(tipo);

  await db.query(
    `INSERT INTO notas_consecutivo (cia_id, sede_id, tipo_nota, ultimo_numero)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (cia_id, sede_id, tipo_nota) DO NOTHING`,
    [ciaId, sedeId, letra]
  );

  const lockRes = await db.query(
    `SELECT ultimo_numero FROM notas_consecutivo
     WHERE cia_id = $1 AND sede_id = $2 AND tipo_nota = $3
     FOR UPDATE`,
    [ciaId, sedeId, letra]
  );

  const siguiente = Number(lockRes.rows[0].ultimo_numero) + 1;
  const formateado = formatearNumeroNota(sedeCodigo, tipo, siguiente);

  return {
    ...formateado,
  };
}

async function confirmarConsecutivoNota(db, ciaId, sedeId, tipo, numero) {
  const letra = tipoALetra(tipo);
  await db.query(
    `UPDATE notas_consecutivo
     SET ultimo_numero = $1, updated_at = NOW()
     WHERE cia_id = $2 AND sede_id = $3 AND tipo_nota = $4 AND ultimo_numero < $1`,
    [numero, ciaId, sedeId, letra]
  );
}

/** Resolución DIAN para firmar/enviar nota. No asigna ni consume consecutivo de notas. */
async function obtenerResolucionDianNota(db, ciaId, sedeId, tipoNota, resolucionId = null, facturaRefId = null) {
  const tieneClave = (row) => row?.clave_tecnica && String(row.clave_tecnica).trim();

  if (resolucionId) {
    const res = await db.query(
      'SELECT * FROM resoluciones WHERE id = $1 AND cia_id = $2 AND activo = true',
      [resolucionId, ciaId]
    );
    if (tieneClave(res.rows[0])) return res.rows[0];
  }

  if (facturaRefId) {
    const facRes = await db.query(
      'SELECT resolucion_id FROM factura_encabezado WHERE id = $1 AND cia_id = $2',
      [facturaRefId, ciaId]
    );
    const facResolucionId = facRes.rows[0]?.resolucion_id;
    if (facResolucionId) {
      const resFac = await db.query(
        'SELECT * FROM resoluciones WHERE id = $1 AND cia_id = $2 AND activo = true',
        [facResolucionId, ciaId]
      );
      if (tieneClave(resFac.rows[0])) return resFac.rows[0];
    }
  }

  const resTipo = await db.query(
    `SELECT * FROM resoluciones
     WHERE cia_id = $1 AND sede_id = $2 AND tipo_documento = $3
       AND activo = true AND vencida = false
     ORDER BY created_at DESC LIMIT 1`,
    [ciaId, sedeId, tipoNota]
  );
  if (tieneClave(resTipo.rows[0])) return resTipo.rows[0];

  const resSede = await db.query(
    `SELECT * FROM resoluciones
     WHERE cia_id = $1 AND sede_id = $2 AND activo = true AND vencida = false
       AND clave_tecnica IS NOT NULL AND TRIM(clave_tecnica) <> ''
     ORDER BY CASE tipo_documento WHEN '01' THEN 0 WHEN $3 THEN 1 ELSE 2 END, created_at DESC
     LIMIT 1`,
    [ciaId, sedeId, tipoNota]
  );
  return resSede.rows[0] || null;
}

function validarMontosNota({ tipo, concepto_correccion, subtotal, total_iva, total_nota, factura, saldoDisponible }) {
  validarConceptoTipo(tipo, concepto_correccion);

  const total = Number(total_nota || 0);
  const sub = Number(subtotal || 0);
  const iva = Number(total_iva || 0);

  if (total <= 0) {
    throw Object.assign(new Error('El total de la nota debe ser mayor a cero'), { status: 400 });
  }

  if (tipo === '91') {
    if (total > saldoDisponible + 0.009) {
      throw Object.assign(
        new Error(`El total de la nota (${total}) supera el saldo disponible (${saldoDisponible})`),
        { status: 400 }
      );
    }

    const esperado = normalizarMontosNota({
      tipo,
      concepto_correccion,
      subtotal: sub,
      total_iva: iva,
      total_nota: total,
      factura,
      saldoDisponible,
    });

    if (
      Math.abs(sub - esperado.subtotal) > 0.01
      || Math.abs(iva - esperado.total_iva) > 0.01
      || Math.abs(total - esperado.total_nota) > 0.01
    ) {
      const msg = String(concepto_correccion) === '2'
        ? 'En anulación los valores deben coincidir con el saldo disponible de la factura'
        : 'Los valores de subtotal e IVA deben corresponder al total según la factura de referencia';
      throw Object.assign(new Error(msg), { status: 400 });
    }
  }
}

module.exports = {
  ESTADOS_CUENTAN_SALDO,
  ESTADOS_APLICADOS_SALDO,
  ESTADOS_COMPROMETEN_SALDO,
  sumNotasCreditoFactura,
  actualizarTotalNotasCredito,
  calcularSaldoDisponible,
  facturaTieneIva,
  tasaIvaEfectivaFactura,
  calcularValoresNotaDesdeFactura,
  calcularValoresAnulacion,
  normalizarMontosNota,
  obtenerFacturaReferencia,
  obtenerConsecutivoNota,
  confirmarConsecutivoNota,
  obtenerResolucionDianNota,
  validarMontosNota,
};
