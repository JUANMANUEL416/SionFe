const express = require('express');
const pool = require('../db/pool');
const { authMiddleware, requireCiaAccess, requireRole, ROLES, ensureCiaIdParam, getCiaId } = require('../middleware/auth');

const router = express.Router({ mergeParams: true });
router.use(authMiddleware);
router.use(ensureCiaIdParam);
router.use(requireCiaAccess);

router.get('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  try {
    const result = await pool.query(
      'SELECT * FROM sedes WHERE cia_id = $1 ORDER BY nombre',
      [ciaId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sedes WHERE id = $1 AND cia_id = $2',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Sede no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const { codigo, nombre, direccion, ciudad, departamento, ciudad_codigo, departamento_codigo, pais, telefono, email } = req.body;

  if (!codigo || !nombre) {
    return res.status(400).json({ error: 'Código y nombre son requeridos' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO sedes (cia_id, codigo, nombre, direccion, ciudad, departamento, ciudad_codigo, departamento_codigo, pais, telefono, email)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [ciaId, codigo, nombre, direccion, ciudad, departamento, ciudad_codigo, departamento_codigo, pais || 'CO', telefono, email]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'El código de sede ya existe para esta CIA' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  const { codigo, nombre, direccion, ciudad, departamento, ciudad_codigo, departamento_codigo, pais, telefono, email, activo } = req.body;

  try {
    const result = await pool.query(
      `UPDATE sedes SET
        codigo=$1, nombre=$2, direccion=$3, ciudad=$4, departamento=$5,
        ciudad_codigo=$6, departamento_codigo=$7, pais=$8, telefono=$9, email=$10, activo=$11, updated_at=NOW()
       WHERE id=$12 AND cia_id=$13 RETURNING *`,
      [codigo, nombre, direccion, ciudad, departamento, ciudad_codigo, departamento_codigo, pais, telefono, email, activo, req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Sede no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM sedes WHERE id = $1 AND cia_id = $2 RETURNING id',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Sede no encontrada' });
    res.json({ message: 'Sede eliminada', id: result.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
