const express = require('express');
const pool = require('../db/pool');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

/** Lista departamentos activos (catálogo DIVIPOLA / DIAN §13.4.2) */
router.get('/departamentos', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT codigo, nombre FROM departamentos WHERE activo = true ORDER BY nombre'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Municipios de un departamento (DIAN §13.4.3). Query: ?departamento=05 */
router.get('/municipios', async (req, res) => {
  const { departamento, q } = req.query;
  try {
    const params = [];
    let sql = `SELECT m.codigo, m.nombre, m.departamento_codigo, d.nombre AS departamento_nombre
               FROM municipios m
               JOIN departamentos d ON d.codigo = m.departamento_codigo
               WHERE m.activo = true AND d.activo = true`;

    if (departamento) {
      params.push(String(departamento).padStart(2, '0'));
      sql += ` AND m.departamento_codigo = $${params.length}`;
    }
    if (q) {
      params.push(`%${q}%`);
      sql += ` AND (m.nombre ILIKE $${params.length} OR m.codigo ILIKE $${params.length})`;
    }
    sql += ' ORDER BY m.nombre LIMIT 500';
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Buscar municipio por código */
router.get('/municipios/:codigo', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT m.codigo, m.nombre, m.departamento_codigo, d.nombre AS departamento_nombre
       FROM municipios m
       JOIN departamentos d ON d.codigo = m.departamento_codigo
       WHERE m.codigo = $1 AND m.activo = true`,
      [req.params.codigo]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Municipio no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
