const express = require('express');
const pool = require('../db/pool');
const { authMiddleware, requireCiaAccess, requireRole, ROLES, ensureCiaIdParam, getCiaId } = require('../middleware/auth');
const { resolverDvTercero } = require('../utils/nit-dv');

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
    let sql = 'SELECT * FROM terceros WHERE cia_id = $1';
    if (tipo) {
      params.push(tipo);
      sql += ` AND (tipo = $${params.length} OR tipo = 'ambos')`;
    }
    if (q) {
      params.push(`%${q}%`);
      sql += ` AND (razon_social ILIKE $${params.length} OR numero_documento ILIKE $${params.length})`;
    }
    sql += ' ORDER BY razon_social';
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM terceros WHERE id = $1 AND cia_id = $2',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Tercero no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireRole(...CAN_WRITE), async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const {
    tipo, tipo_documento, numero_documento, dv, razon_social, nombre_comercial,
    tipo_persona, regimen, responsabilidad_fiscal, direccion, ciudad, ciudad_codigo,
    departamento, departamento_codigo, pais, telefono, email,
  } = req.body;

  if (!numero_documento || !razon_social) {
    return res.status(400).json({ error: 'Número de documento y razón social son requeridos' });
  }

  const dvFinal = resolverDvTercero(tipo_documento, numero_documento, dv);

  try {
    const result = await pool.query(
      `INSERT INTO terceros (
        cia_id, tipo, tipo_documento, numero_documento, dv, razon_social, nombre_comercial,
        tipo_persona, regimen, responsabilidad_fiscal, direccion, ciudad, ciudad_codigo,
        departamento, departamento_codigo, pais, telefono, email
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
      [
        ciaId, tipo || 'cliente', tipo_documento || '31', numero_documento, dvFinal, razon_social,
        nombre_comercial, tipo_persona || '1', regimen, responsabilidad_fiscal, direccion, ciudad,
        ciudad_codigo, departamento, departamento_codigo, pais || 'CO', telefono, email,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un tercero con ese documento' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireRole(...CAN_WRITE), async (req, res) => {
  const {
    tipo, tipo_documento, numero_documento, dv, razon_social, nombre_comercial,
    tipo_persona, regimen, responsabilidad_fiscal, direccion, ciudad, ciudad_codigo,
    departamento, departamento_codigo, pais, telefono, email, activo,
  } = req.body;

  const dvFinal = resolverDvTercero(tipo_documento, numero_documento, dv);

  try {
    const result = await pool.query(
      `UPDATE terceros SET
        tipo=$1, tipo_documento=$2, numero_documento=$3, dv=$4, razon_social=$5, nombre_comercial=$6,
        tipo_persona=$7, regimen=$8, responsabilidad_fiscal=$9, direccion=$10, ciudad=$11, ciudad_codigo=$12,
        departamento=$13, departamento_codigo=$14, pais=$15, telefono=$16, email=$17, activo=$18, updated_at=NOW()
       WHERE id=$19 AND cia_id=$20 RETURNING *`,
      [
        tipo, tipo_documento, numero_documento, dvFinal, razon_social, nombre_comercial,
        tipo_persona, regimen, responsabilidad_fiscal, direccion, ciudad, ciudad_codigo,
        departamento, departamento_codigo, pais, telefono, email, activo,
        req.params.id, getCiaId(req),
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Tercero no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un tercero con ese documento' });
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireRole(...CAN_WRITE), async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM terceros WHERE id = $1 AND cia_id = $2 RETURNING id',
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Tercero no encontrado' });
    res.json({ message: 'Tercero eliminado', id: result.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
