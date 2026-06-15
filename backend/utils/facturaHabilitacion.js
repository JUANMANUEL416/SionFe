const { calcularSiguienteConsecutivo } = require('./consecutivo');

const MSG_BASE = 'No está habilitado para generar facturas';

async function evaluarHabilitacionFactura(pool, ciaId, tipoDocumento = '01') {
  const sedesRes = await pool.query(
    'SELECT id, codigo, nombre FROM sedes WHERE cia_id = $1 AND activo = true ORDER BY nombre',
    [ciaId]
  );

  if (sedesRes.rows.length === 0) {
    return {
      habilitado: false,
      motivo: `${MSG_BASE}: no hay sedes activas configuradas. Contacte al administrador.`,
      sedes_activas: 0,
      resoluciones_disponibles: 0,
    };
  }

  const sedeIds = sedesRes.rows.map((s) => s.id);
  const resRes = await pool.query(
    `SELECT r.*
     FROM resoluciones r
     WHERE r.cia_id = $1
       AND r.activo = true
       AND r.vencida = false
       AND r.tipo_documento = $2
       AND r.sede_id = ANY($3::int[])`,
    [ciaId, tipoDocumento, sedeIds]
  );

  if (resRes.rows.length === 0) {
    return {
      habilitado: false,
      motivo: `${MSG_BASE}: no hay resolución DIAN activa asociada a una sede. Contacte al administrador.`,
      sedes_activas: sedesRes.rows.length,
      resoluciones_disponibles: 0,
    };
  }

  const ids = resRes.rows.map((r) => r.id);
  const usedRes = await pool.query(
    'SELECT resolucion_id, numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = ANY($1)',
    [ids]
  );
  const ultimoRes = await pool.query(
    `SELECT DISTINCT ON (resolucion_id) resolucion_id, numero::bigint AS ultimo
     FROM factura_encabezado WHERE resolucion_id = ANY($1)
     ORDER BY resolucion_id, id DESC`,
    [ids]
  );

  const usedMap = new Map();
  for (const row of usedRes.rows) {
    if (!usedMap.has(row.resolucion_id)) usedMap.set(row.resolucion_id, []);
    usedMap.get(row.resolucion_id).push(row.n);
  }
  const ultimoMap = new Map(ultimoRes.rows.map((r) => [r.resolucion_id, r.ultimo]));

  let resolucionesDisponibles = 0;
  for (const r of resRes.rows) {
    const { agotado } = calcularSiguienteConsecutivo(
      r,
      usedMap.get(r.id) || [],
      ultimoMap.get(r.id) ?? null
    );
    if (!agotado) resolucionesDisponibles += 1;
  }

  if (resolucionesDisponibles === 0) {
    return {
      habilitado: false,
      motivo: `${MSG_BASE}: las resoluciones activas no tienen consecutivos disponibles. Contacte al administrador.`,
      sedes_activas: sedesRes.rows.length,
      resoluciones_disponibles: 0,
    };
  }

  return {
    habilitado: true,
    motivo: null,
    sedes_activas: sedesRes.rows.length,
    resoluciones_disponibles: resolucionesDisponibles,
  };
}

module.exports = { evaluarHabilitacionFactura, MSG_BASE };
