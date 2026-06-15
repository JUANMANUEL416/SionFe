const express = require('express');
const pool = require('../db/pool');
const { apiKeyMiddleware } = require('../middleware/apiKey');
const { evaluarHabilitacionFactura } = require('../utils/facturaHabilitacion');
const { normalizarPayloadIntegracion } = require('../utils/integracionPayload');
const {
  crearFacturasEnLote,
  normalizarDetallePorCodigo,
  resolverTerceroEncabezado,
} = require('../utils/facturaCreacion');

const router = express.Router();

router.use(apiKeyMiddleware);

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    cia_id: req.ciaId,
    empresa: req.cia.razon_social,
    timestamp: new Date().toISOString(),
  });
});

/**
 * POST /api/integracion/facturas
 * Recibe facturas en JSON desde un servicio externo.
 *
 * Header: X-API-Key: <clave de integración>
 *
 * Body (una factura):
 * {
 *   "sede_id": 1,
 *   "tipo_documento": "01",
 *   "forma_pago": "1",
 *   "medio_pago": "10",
 *   "cliente": { "nit": "900123456", "tipo_doc": "31" },
 *   "detalle": [{ "codigo": "SERV-001", "cantidad": 2 }]
 * }
 *
 * Body (varias facturas con n_factura):
 * {
 *   "sede_id": 1,
 *   "facturas": [
 *     {
 *       "n_factura": 100,
 *       "cliente": { "nit": "900123456" },
 *       "detalle": [{ "codigo": "SERV-001", "cantidad": 1 }]
 *     }
 *   ]
 * }
 */
router.post('/facturas', async (req, res) => {
  const ciaId = req.ciaId;

  let payload;
  try {
    payload = normalizarPayloadIntegracion(req.body);
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }

  const { encabezadoBase, facturas } = payload;

  const client = await pool.connect();
  try {
    if (encabezadoBase.sede_codigo && !encabezadoBase.sede_id) {
      const sedeRes = await client.query(
        'SELECT id FROM sedes WHERE cia_id = $1 AND codigo = $2 AND activo = true',
        [ciaId, String(encabezadoBase.sede_codigo).trim()]
      );
      if (sedeRes.rows.length === 0) {
        return res.status(400).json({ error: `Sede código "${encabezadoBase.sede_codigo}" no encontrada` });
      }
      encabezadoBase.sede_id = sedeRes.rows[0].id;
    }

    if (!encabezadoBase.sede_id) {
      return res.status(400).json({ error: 'sede_id o sede_codigo es requerido' });
    }

    const tipoDoc = encabezadoBase.tipo_documento || '01';
    const habilitacion = await evaluarHabilitacionFactura(pool, ciaId, tipoDoc);
    if (!habilitacion.habilitado) {
      return res.status(403).json({ error: habilitacion.motivo });
    }

    await client.query('BEGIN');

    const facturasItems = [];
    for (const f of facturas) {
      const encabezadoCliente = await resolverTerceroEncabezado(client, ciaId, f.cliente);
      facturasItems.push({
        numero: f.numero,
        encabezado: encabezadoCliente,
        detalle: f.detalle,
      });
    }

    const creadas = await crearFacturasEnLote(
      client,
      ciaId,
      encabezadoBase,
      facturasItems,
      { normalizarDetalle: normalizarDetallePorCodigo }
    );

    await client.query('COMMIT');

    res.status(201).json({
      ok: true,
      creadas: creadas.length,
      facturas: creadas.map((f) => ({
        id: f.id,
        numero: f.numero,
        numero_completo: f.numero_completo,
        total_factura: f.total_factura,
        estado: f.estado,
        cliente_nit: f.cliente_nit,
        cliente_razon_social: f.cliente_razon_social,
      })),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[INTEGRACION] Error creando facturas:', err.message);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Uno de los consecutivos ya fue asignado.' });
    }
    return res.status(err.status || 500).json({ error: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;
