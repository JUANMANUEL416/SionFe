const express = require('express');
const pool = require('../db/pool');
const { authMiddleware, requireCiaAccess, requireRole, ROLES, ensureCiaIdParam, getCiaId } = require('../middleware/auth');
const { calcularSiguienteConsecutivo, enriquecerResolucion } = require('../utils/consecutivo');

const router = express.Router({ mergeParams: true });
router.use(authMiddleware);
router.use(ensureCiaIdParam);
router.use(requireCiaAccess);

router.get('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const { sede_id, tipo_documento } = req.query;
  try {
    let sql = `
      SELECT r.*, s.codigo AS sede_codigo, s.nombre AS sede_nombre
      FROM resoluciones r
      LEFT JOIN sedes s ON s.id = r.sede_id
      WHERE r.cia_id = $1`;
    const params = [ciaId];
    if (sede_id) {
      params.push(sede_id);
      sql += ` AND r.sede_id = $${params.length}`;
    }
    if (tipo_documento) {
      params.push(tipo_documento);
      sql += ` AND r.tipo_documento = $${params.length}`;
    }
    sql += ' ORDER BY r.created_at DESC';

    const result = await pool.query(sql, params);
    const ids = result.rows.map((r) => r.id);
    const usedMap = new Map();
    const ultimoMap = new Map();
    if (ids.length) {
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
      for (const row of usedRes.rows) {
        if (!usedMap.has(row.resolucion_id)) usedMap.set(row.resolucion_id, []);
        usedMap.get(row.resolucion_id).push(row.n);
      }
      for (const row of ultimoRes.rows) {
        ultimoMap.set(row.resolucion_id, row.ultimo);
      }
    }
    const rows = result.rows.map((r) =>
      enriquecerResolucion(r, usedMap.get(r.id) || [], ultimoMap.get(r.id) ?? null)
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM resoluciones WHERE id = $1 AND cia_id = $2',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Resolución no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const {
    sede_id, nro_resolucion, prefijo, fecha_expedicion, fecha_vencimiento,
    nro_inicial, nro_final, nro_actual, clave_tecnica, tipo_documento
  } = req.body;

  if (!sede_id || !nro_resolucion || !prefijo || !fecha_expedicion || !fecha_vencimiento || !nro_inicial || !nro_final) {
    return res.status(400).json({ error: 'Sede, número, prefijo, fechas y rango son requeridos' });
  }

  try {
    const sede = await pool.query('SELECT id FROM sedes WHERE id = $1 AND cia_id = $2', [sede_id, ciaId]);
    if (sede.rows.length === 0) {
      return res.status(400).json({ error: 'La sede no pertenece a esta empresa' });
    }

    const vencida = new Date(fecha_vencimiento) < new Date();
    const result = await pool.query(
      `INSERT INTO resoluciones (cia_id, sede_id, nro_resolucion, prefijo, fecha_expedicion, fecha_vencimiento,
        nro_inicial, nro_final, nro_actual, clave_tecnica, tipo_documento, vencida)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [ciaId, sede_id, nro_resolucion, prefijo, fecha_expedicion, fecha_vencimiento,
       nro_inicial, nro_final, nro_actual || nro_inicial, clave_tecnica, tipo_documento || '01', vencida]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe una resolución activa para esta sede y tipo de documento' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  const {
    sede_id, nro_resolucion, prefijo, fecha_expedicion, fecha_vencimiento,
    nro_inicial, nro_final, nro_actual, clave_tecnica, tipo_documento, activo
  } = req.body;

  try {
    if (sede_id) {
      const sede = await pool.query('SELECT id FROM sedes WHERE id = $1 AND cia_id = $2', [sede_id, getCiaId(req)]);
      if (sede.rows.length === 0) {
        return res.status(400).json({ error: 'La sede no pertenece a esta empresa' });
      }
    }

    const vencida = new Date(fecha_vencimiento) < new Date();
    const result = await pool.query(
      `UPDATE resoluciones SET
        sede_id=$1, nro_resolucion=$2, prefijo=$3, fecha_expedicion=$4, fecha_vencimiento=$5,
        nro_inicial=$6, nro_final=$7, nro_actual=$8, clave_tecnica=$9,
        tipo_documento=$10, vencida=$11, activo=$12, updated_at=NOW()
       WHERE id=$13 AND cia_id=$14 RETURNING *`,
      [sede_id, nro_resolucion, prefijo, fecha_expedicion, fecha_vencimiento,
       nro_inicial, nro_final, nro_actual, clave_tecnica,
       tipo_documento, vencida, activo, req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Resolución no encontrada' });

    const usedRes = await pool.query(
      'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1',
      [result.rows[0].id]
    );
    const ultimoRes = await pool.query(
      'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1 ORDER BY id DESC LIMIT 1',
      [result.rows[0].id]
    );
    const used = usedRes.rows.map((r) => r.n);
    const ultimo = ultimoRes.rows[0]?.n ?? null;
    const { numero } = calcularSiguienteConsecutivo(result.rows[0], used, ultimo);
    if (numero != null) {
      await pool.query('UPDATE resoluciones SET nro_actual = $1, updated_at = NOW() WHERE id = $2', [
        numero, result.rows[0].id,
      ]);
      result.rows[0].nro_actual = String(numero);
    }
    res.json(enriquecerResolucion(result.rows[0], used, ultimo));
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe una resolución activa para esta sede y tipo de documento' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM resoluciones WHERE id = $1 AND cia_id = $2 RETURNING id',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Resolución no encontrada' });
    res.json({ message: 'Resolución eliminada', id: result.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
