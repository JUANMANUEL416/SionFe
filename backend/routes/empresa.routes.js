const express = require('express');
const fs = require('fs');
const pool = require('../db/pool');
const { authMiddleware, empresaContext, getCiaId } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);
router.use(empresaContext);

router.get('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  try {
    const result = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Empresa no encontrada' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/logo', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  try {
    const ciaRes = await pool.query('SELECT logo_path FROM cia WHERE id = $1', [ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'Empresa no encontrada' });

    const logoPath = ciaRes.rows[0].logo_path;
    if (!logoPath || !fs.existsSync(logoPath)) {
      return res.status(404).json({ error: 'Logo no configurado' });
    }

    const ext = logoPath.split('.').pop().toLowerCase();
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
    res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
    fs.createReadStream(logoPath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
