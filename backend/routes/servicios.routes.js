const express = require('express');
const pool = require('../db/pool');
const { authMiddleware, requireCiaAccess, requireRole, ROLES, ensureCiaIdParam, getCiaId } = require('../middleware/auth');

const router = express.Router({ mergeParams: true });
router.use(authMiddleware);
router.use(ensureCiaIdParam);
router.use(requireCiaAccess);

const CAN_WRITE = [ROLES.SUPERADMIN, ROLES.ADMIN];

router.get('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const { tipo, q } = req.query;
  try {
    const params = [ciaId];
    let sql = 'SELECT * FROM servicios WHERE cia_id = $1';
    if (tipo) {
      params.push(tipo);
      sql += ` AND tipo = $${params.length}`;
    }
    if (q) {
      params.push(`%${q}%`);
      sql += ` AND (descripcion ILIKE $${params.length} OR codigo ILIKE $${params.length})`;
    }
    sql += ' ORDER BY descripcion';
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM servicios WHERE id = $1 AND cia_id = $2',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Servicio no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireRole(...CAN_WRITE), async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const {
    codigo, descripcion, tipo, unidad_medida, precio_unitario,
    iva_porcentaje, ico_porcentaje, codigo_estandar, tipo_codigo_estandar,
  } = req.body;

  if (!codigo || !descripcion) {
    return res.status(400).json({ error: 'Código y descripción son requeridos' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO servicios (
        cia_id, codigo, descripcion, tipo, unidad_medida, precio_unitario,
        iva_porcentaje, ico_porcentaje, codigo_estandar, tipo_codigo_estandar
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        ciaId, codigo, descripcion, tipo || 'servicio', unidad_medida || 'EA',
        precio_unitario || 0, iva_porcentaje || 0, ico_porcentaje || 0,
        codigo_estandar, tipo_codigo_estandar || '999',
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un servicio con ese código' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireRole(...CAN_WRITE), async (req, res) => {
  const {
    codigo, descripcion, tipo, unidad_medida, precio_unitario,
    iva_porcentaje, ico_porcentaje, codigo_estandar, tipo_codigo_estandar, activo,
  } = req.body;

  try {
    const result = await pool.query(
      `UPDATE servicios SET
        codigo=$1, descripcion=$2, tipo=$3, unidad_medida=$4, precio_unitario=$5,
        iva_porcentaje=$6, ico_porcentaje=$7, codigo_estandar=$8, tipo_codigo_estandar=$9,
        activo=$10, updated_at=NOW()
       WHERE id=$11 AND cia_id=$12 RETURNING *`,
      [
        codigo, descripcion, tipo, unidad_medida, precio_unitario,
        iva_porcentaje, ico_porcentaje, codigo_estandar, tipo_codigo_estandar, activo,
        req.params.id, getCiaId(req),
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Servicio no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un servicio con ese código' });
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireRole(...CAN_WRITE), async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM servicios WHERE id = $1 AND cia_id = $2 RETURNING id',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Servicio no encontrado' });
    res.json({ message: 'Servicio eliminado', id: result.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
