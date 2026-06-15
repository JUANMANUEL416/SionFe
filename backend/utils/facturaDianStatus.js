const { getStatusZip } = require('../services/dian-client');

function mapEstadoDian(statusCode) {
  if (statusCode === '00') return 'aprobada';
  if (statusCode === '999') return 'rechazada';
  return 'enviada';
}

function facturaAprobadaDian(factura) {
  return factura?.estado === 'aprobada';
}

/**
 * Si la factura está en estado enviada, consulta GetStatusZip en la DIAN y actualiza el registro.
 * @returns {Promise<{ factura: object, consultado: boolean, aprobada: boolean, dianResponse?: object, motivo?: string }>}
 */
async function sincronizarEstadoFacturaDian(pool, ciaId, facturaId) {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  if (ciaRes.rows.length === 0) {
    throw Object.assign(new Error('CIA no encontrada'), { status: 404 });
  }
  const cia = ciaRes.rows[0];

  const facRes = await pool.query(
    'SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2',
    [facturaId, ciaId]
  );
  if (facRes.rows.length === 0) {
    throw Object.assign(new Error('Factura no encontrada'), { status: 404 });
  }
  let factura = facRes.rows[0];

  if (facturaAprobadaDian(factura)) {
    return { factura, consultado: false, aprobada: true };
  }

  if (factura.estado !== 'enviada') {
    return { factura, consultado: false, aprobada: false };
  }

  if (!factura.dian_zip_key) {
    return {
      factura,
      consultado: false,
      aprobada: false,
      motivo: 'La factura no tiene ZipKey de DIAN para consultar el estado',
    };
  }

  console.log(`[FACTURA] Consultando estado DIAN (GetStatusZip) factura ${factura.numero_completo}`);
  const dianResponse = await getStatusZip(factura.dian_zip_key, cia);
  const newEstado = mapEstadoDian(dianResponse.statusCode);
  const erroresJson = dianResponse.errorMessages ? JSON.stringify(dianResponse.errorMessages) : null;

  await pool.query(
    `UPDATE factura_encabezado SET
      estado=$1, dian_status_code=$2, dian_status_message=$3,
      dian_is_valid=$4, dian_errores=$5, updated_at=NOW()
     WHERE id=$6`,
    [
      newEstado,
      dianResponse.statusCode,
      dianResponse.statusMessage,
      dianResponse.isValid || false,
      erroresJson,
      facturaId,
    ]
  );

  await pool.query(
    `INSERT INTO dian_log (cia_id, factura_id, tipo_documento, numero_completo,
      estado, status_code, status_message, cufe_cude, zip_key, is_valid, errores)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      ciaId,
      facturaId,
      factura.tipo_documento,
      factura.numero_completo,
      newEstado,
      dianResponse.statusCode,
      dianResponse.statusMessage,
      factura.cufe,
      factura.dian_zip_key,
      dianResponse.isValid || false,
      erroresJson,
    ]
  );

  const updated = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1', [facturaId]);
  factura = updated.rows[0];

  return {
    factura,
    consultado: true,
    aprobada: facturaAprobadaDian(factura),
    dianResponse,
  };
}

/**
 * Consulta DIAN si está enviada y exige estado aprobada para operaciones (PDF, correo).
 */
async function asegurarFacturaAprobadaDian(pool, ciaId, facturaId) {
  const sync = await sincronizarEstadoFacturaDian(pool, ciaId, facturaId);
  if (!sync.aprobada) {
    const detalle = sync.consultado && sync.dianResponse
      ? `DIAN [${sync.dianResponse.statusCode}]: ${sync.dianResponse.statusMessage}`
      : (sync.motivo || `Estado actual: ${sync.factura.estado}`);
    throw Object.assign(
      new Error(`Solo se puede continuar con una factura aprobada por la DIAN. ${detalle}`),
      { status: 400, sync }
    );
  }
  return sync;
}

module.exports = {
  facturaAprobadaDian,
  sincronizarEstadoFacturaDian,
  asegurarFacturaAprobadaDian,
};
