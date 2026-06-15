const express = require('express');
const pool = require('../db/pool');
const { authMiddleware, requireRole, ROLES } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    if (req.user.rol === ROLES.SUPERADMIN) {
      const result = await pool.query('SELECT * FROM cia ORDER BY razon_social');
      return res.json(result.rows);
    }
    if (req.user.cia_id) {
      const result = await pool.query('SELECT * FROM cia WHERE id = $1', [req.user.cia_id]);
      return res.json(result.rows);
    }
    res.json([]);
  } catch (err) {
    console.error('[CIA] Error listando:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id/logo', async (req, res) => {
  const fs = require('fs');

  if (req.user.rol !== ROLES.SUPERADMIN && String(req.user.cia_id) !== String(req.params.id)) {
    return res.status(403).json({ error: 'No tiene acceso a esta empresa' });
  }

  try {
    const ciaRes = await pool.query('SELECT logo_path FROM cia WHERE id = $1', [req.params.id]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const logoPath = ciaRes.rows[0].logo_path;
    if (!logoPath || !fs.existsSync(logoPath)) {
      return res.status(404).json({ error: 'Logo no configurado' });
    }

    const ext = logoPath.split('.').pop().toLowerCase();
    const mime = {
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
      webp: 'image/webp', svg: 'image/svg+xml', gif: 'image/gif',
    }[ext] || 'application/octet-stream';

    res.setHeader('Content-Type', mime);
    fs.createReadStream(logoPath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM cia WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  const {
    codigo, nit, digito_verificacion, razon_social, estado,
    software_id, clave_tecnica, test_set_id, cert_password, cert_carpeta, cert_archivo,
    ruta_xml_recibidos, ruta_xml_firmados, ambiente_dian, test_mode, send_to_dian,
    logo_path, formato_factura, formato_factura_path, formato_nota_credito, formato_nota_credito_path
  } = req.body;

  if (!codigo || !nit || !razon_social) {
    return res.status(400).json({ error: 'Código, NIT y razón social son requeridos' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO cia (codigo, nit, digito_verificacion, razon_social, estado,
        software_id, clave_tecnica, test_set_id, cert_password, cert_carpeta, cert_archivo,
        ruta_xml_recibidos, ruta_xml_firmados, ambiente_dian, test_mode, send_to_dian,
        logo_path, formato_factura, formato_factura_path, formato_nota_credito, formato_nota_credito_path)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       RETURNING *`,
      [codigo, nit, digito_verificacion, razon_social, estado || 'activo',
       software_id, clave_tecnica, test_set_id, cert_password, cert_carpeta, cert_archivo,
       ruta_xml_recibidos, ruta_xml_firmados, ambiente_dian || 'habilitacion',
       test_mode || false, send_to_dian || false,
       logo_path || null, formato_factura || 'estandar', formato_factura_path || null,
       formato_nota_credito || 'estandar', formato_nota_credito_path || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('[CIA] Error creando:', err.message);
    if (err.code === '23505') return res.status(409).json({ error: 'El código ya existe' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  const {
    codigo, nit, digito_verificacion, razon_social, estado,
    software_id, clave_tecnica, test_set_id, cert_password, cert_carpeta, cert_archivo,
    ruta_xml_recibidos, ruta_xml_firmados, ambiente_dian, test_mode, send_to_dian,
    logo_path, formato_factura, formato_factura_path, formato_nota_credito, formato_nota_credito_path
  } = req.body;

  try {
    const current = await pool.query('SELECT cert_password FROM cia WHERE id = $1', [req.params.id]);
    if (current.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const pwdToSave = (typeof cert_password === 'string' && cert_password.trim())
      ? cert_password.trim()
      : current.rows[0].cert_password;

    const result = await pool.query(
      `UPDATE cia SET
        codigo=$1, nit=$2, digito_verificacion=$3, razon_social=$4, estado=$5,
        software_id=$6, clave_tecnica=$7, test_set_id=$8, cert_password=$9, cert_carpeta=$10, cert_archivo=$11,
        ruta_xml_recibidos=$12, ruta_xml_firmados=$13, ambiente_dian=$14, test_mode=$15, send_to_dian=$16,
        logo_path=$17, formato_factura=$18, formato_factura_path=$19,
        formato_nota_credito=$20, formato_nota_credito_path=$21,
        updated_at=NOW()
       WHERE id=$22 RETURNING *`,
      [codigo, nit, digito_verificacion, razon_social, estado,
       software_id, clave_tecnica, test_set_id, pwdToSave, cert_carpeta, cert_archivo,
       ruta_xml_recibidos, ruta_xml_firmados, ambiente_dian, test_mode, send_to_dian,
       logo_path || null, formato_factura || 'estandar', formato_factura_path || null,
       formato_nota_credito || 'estandar', formato_nota_credito_path || null,
       req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('[CIA] Error actualizando:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireRole(ROLES.SUPERADMIN), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM cia WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });
    res.json({ message: 'CIA eliminada', id: result.rows[0].id });
  } catch (err) {
    console.error('[CIA] Error eliminando:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
