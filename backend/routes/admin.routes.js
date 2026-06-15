const express = require('express');
const crypto = require('crypto');
const pool = require('../db/pool');
const { authMiddleware, requireRole, ROLES } = require('../middleware/auth');
const { hashApiKey } = require('../middleware/apiKey');
const {
  createClientDirectories,
  verifyClientDirectories,
  listCertificates,
  listFormatos,
  getClientDir,
} = require('../services/directory-manager');

const router = express.Router();
router.use(authMiddleware);
router.use(requireRole(ROLES.SUPERADMIN));

// ============================================================
// DASHBOARD ADMIN: estadísticas globales
// ============================================================
router.get('/stats', async (req, res) => {
  try {
    const [cias, facturas, licencias, dianLog] = await Promise.all([
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE estado = 'activo') as activas,
        COUNT(*) FILTER (WHERE estado = 'inactivo') as inactivas
        FROM cia`),
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE estado = 'aprobada') as aprobadas,
        COUNT(*) FILTER (WHERE estado = 'rechazada') as rechazadas,
        COUNT(*) FILTER (WHERE estado = 'borrador') as borradores,
        COUNT(*) FILTER (WHERE estado = 'enviada') as enviadas
        FROM factura_encabezado`),
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE estado = 'activa') as activas,
        COUNT(*) FILTER (WHERE estado = 'vencida') as vencidas
        FROM licencias`),
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE estado = 'aprobada') as aprobadas,
        COUNT(*) FILTER (WHERE estado = 'rechazada') as rechazadas,
        COUNT(*) FILTER (WHERE fecha_envio >= CURRENT_DATE) as hoy
        FROM dian_log`),
    ]);

    res.json({
      cias: cias.rows[0],
      facturas: facturas.rows[0],
      licencias: licencias.rows[0],
      dian: dianLog.rows[0],
    });
  } catch (err) {
    console.error('[ADMIN] Error stats:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// DASHBOARD ADMIN: estadísticas por empresa seleccionada
// ============================================================
router.get('/cias/:ciaId/stats', async (req, res) => {
  const ciaId = req.params.ciaId;
  try {
    const ciaRes = await pool.query('SELECT id, razon_social, nit, estado FROM cia WHERE id = $1', [ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const [sedes, facturas, licencias, dianLog] = await Promise.all([
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE activo = true) as activas,
        COUNT(*) FILTER (WHERE activo = false) as inactivas
        FROM sedes WHERE cia_id = $1`, [ciaId]),
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE estado = 'aprobada') as aprobadas,
        COUNT(*) FILTER (WHERE estado = 'rechazada') as rechazadas,
        COUNT(*) FILTER (WHERE estado = 'borrador') as borradores,
        COUNT(*) FILTER (WHERE estado = 'enviada') as enviadas
        FROM factura_encabezado WHERE cia_id = $1`, [ciaId]),
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE estado = 'activa') as activas,
        COUNT(*) FILTER (WHERE estado = 'vencida') as vencidas
        FROM licencias WHERE cia_id = $1`, [ciaId]),
      pool.query(`SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE estado = 'aprobada') as aprobadas,
        COUNT(*) FILTER (WHERE estado = 'rechazada') as rechazadas,
        COUNT(*) FILTER (WHERE fecha_envio >= CURRENT_DATE) as hoy
        FROM dian_log WHERE cia_id = $1`, [ciaId]),
    ]);

    res.json({
      cia: ciaRes.rows[0],
      sedes: sedes.rows[0],
      facturas: facturas.rows[0],
      licencias: licencias.rows[0],
      dian: dianLog.rows[0],
    });
  } catch (err) {
    console.error('[ADMIN] Error stats CIA:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// DIRECTORIOS: gestión de carpetas por cliente
// ============================================================
router.post('/cias/:ciaId/directorios', async (req, res) => {
  try {
    const ciaRes = await pool.query('SELECT nit FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const nit = ciaRes.rows[0].nit;
    const dirs = createClientDirectories(nit);

    await pool.query(
      `UPDATE cia SET
        directorio_base = $1,
        cert_carpeta = $2,
        ruta_xml_recibidos = $3,
        ruta_xml_firmados = $4,
        updated_at = NOW()
       WHERE id = $5`,
      [dirs.base, dirs.cert, dirs.xmlRecibidos, dirs.xmlEnviados, req.params.ciaId]
    );

    res.json({ message: 'Directorios creados', directorios: dirs });
  } catch (err) {
    console.error('[ADMIN] Error creando directorios:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/cias/:ciaId/directorios', async (req, res) => {
  try {
    const ciaRes = await pool.query('SELECT nit FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const nit = ciaRes.rows[0].nit;
    const status = verifyClientDirectories(nit);
    const certificados = listCertificates(nit);

    res.json({ nit, ...status, certificados });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// CERTIFICADOS: listar y subir
// ============================================================
router.get('/cias/:ciaId/certificados', async (req, res) => {
  try {
    const ciaRes = await pool.query('SELECT nit FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const certificados = listCertificates(ciaRes.rows[0].nit);
    res.json(certificados);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/cias/:ciaId/certificados/upload', async (req, res) => {
  const fs = require('fs');
  const path = require('path');

  try {
    const ciaRes = await pool.query('SELECT nit FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const nit = ciaRes.rows[0].nit;
    const certDir = path.join(getClientDir(nit), 'cert');

    if (!fs.existsSync(certDir)) {
      createClientDirectories(nit);
    }

    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('application/octet-stream') && !contentType.includes('application/x-pkcs12')) {
      return res.status(400).json({ error: 'Content-Type debe ser application/octet-stream o application/x-pkcs12' });
    }

    const filename = req.headers['x-filename'] || 'cert.p12';
    const filePath = path.join(certDir, filename);

    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', async () => {
      const buffer = Buffer.concat(chunks);
      if (buffer.length === 0) {
        return res.status(400).json({ error: 'Archivo vacío' });
      }
      fs.writeFileSync(filePath, buffer);

      await pool.query(
        'UPDATE cia SET cert_carpeta = $1, cert_archivo = $2, updated_at = NOW() WHERE id = $3',
        [certDir, filename, req.params.ciaId]
      );

      res.json({
        message: 'Certificado subido correctamente',
        archivo: filename,
        tamano: buffer.length,
      });
    });
  } catch (err) {
    console.error('[ADMIN] Error subiendo certificado:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/cias/:ciaId/certificados/test', async (req, res) => {
  try {
    const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const cia = ciaRes.rows[0];
    const password = req.body?.cert_password || cia.cert_password;
    const { testCertificate } = require('../services/cert-validator');
    const result = testCertificate(cia, password);

    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/cias/:ciaId/dian-config', async (req, res) => {
  const {
    software_id, clave_tecnica, test_set_id, cert_password,
    ambiente_dian, test_mode, send_to_dian,
  } = req.body;

  try {
    const ciaRes = await pool.query('SELECT id FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const sets = [];
    const values = [];
    let idx = 1;
    const add = (col, val) => {
      sets.push(`${col} = $${idx++}`);
      values.push(val);
    };

    if (software_id !== undefined) add('software_id', software_id);
    if (clave_tecnica !== undefined) add('clave_tecnica', clave_tecnica);
    if (test_set_id !== undefined) add('test_set_id', test_set_id);
    if (ambiente_dian !== undefined) add('ambiente_dian', ambiente_dian);
    if (test_mode !== undefined) add('test_mode', !!test_mode);
    if (send_to_dian !== undefined) add('send_to_dian', !!send_to_dian);

    let certPasswordUpdated = false;
    const newPassword = typeof cert_password === 'string' ? cert_password.trim() : '';
    if (newPassword) {
      add('cert_password', newPassword);
      certPasswordUpdated = true;
    }

    if (!sets.length) {
      return res.status(400).json({ error: 'No hay cambios para guardar' });
    }

    values.push(req.params.ciaId);
    const result = await pool.query(
      `UPDATE cia SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${idx}
       RETURNING id, nit, software_id, clave_tecnica, test_set_id, cert_archivo, cert_carpeta,
                 ambiente_dian, test_mode, send_to_dian`,
      values
    );

    res.json({
      ...result.rows[0],
      cert_password_updated: certPasswordUpdated,
    });
  } catch (err) {
    console.error('[ADMIN] Error guardando config DIAN:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// APARIENCIA: logo y formatos de impresión
// ============================================================
router.put('/cias/:ciaId/apariencia', async (req, res) => {
  const { formato_factura, formato_nota_credito } = req.body;

  try {
    const result = await pool.query(
      `UPDATE cia SET
        formato_factura = COALESCE($1, formato_factura),
        formato_nota_credito = COALESCE($2, formato_nota_credito),
        updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [formato_factura, formato_nota_credito, req.params.ciaId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('[ADMIN] Error apariencia:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/cias/:ciaId/logo', async (req, res) => {
  const fs = require('fs');

  try {
    const ciaRes = await pool.query('SELECT logo_path FROM cia WHERE id = $1', [req.params.ciaId]);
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

router.post('/cias/:ciaId/logo/upload', async (req, res) => {
  const fs = require('fs');
  const path = require('path');

  try {
    const ciaRes = await pool.query('SELECT nit FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const nit = ciaRes.rows[0].nit;
    const logoDir = path.join(getClientDir(nit), 'config', 'logos');
    if (!fs.existsSync(logoDir)) createClientDirectories(nit);

    const filename = req.headers['x-filename'] || 'logo.png';
    const ext = path.extname(filename).toLowerCase();
    const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'];
    if (!allowed.includes(ext)) {
      return res.status(400).json({ error: 'Formato de imagen no permitido. Use PNG, JPG, WEBP o SVG' });
    }

    const filePath = path.join(logoDir, `logo${ext}`);
    const chunks = [];

    req.on('data', chunk => chunks.push(chunk));
    req.on('end', async () => {
      const buffer = Buffer.concat(chunks);
      if (buffer.length === 0) return res.status(400).json({ error: 'Archivo vacío' });

      fs.writeFileSync(filePath, buffer);
      await pool.query(
        'UPDATE cia SET logo_path = $1, updated_at = NOW() WHERE id = $2',
        [filePath, req.params.ciaId]
      );

      res.json({ message: 'Logo subido correctamente', path: filePath, tamano: buffer.length });
    });
  } catch (err) {
    console.error('[ADMIN] Error subiendo logo:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/cias/:ciaId/formatos', async (req, res) => {
  try {
    const ciaRes = await pool.query(
      'SELECT nit, formato_factura, formato_factura_path, formato_nota_credito, formato_nota_credito_path FROM cia WHERE id = $1',
      [req.params.ciaId]
    );
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const archivos = listFormatos(ciaRes.rows[0].nit);
    res.json({ ...ciaRes.rows[0], archivos });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/cias/:ciaId/formatos/upload', async (req, res) => {
  const fs = require('fs');
  const path = require('path');

  const tipo = req.headers['x-format-type'];
  if (!['factura', 'nota_credito'].includes(tipo)) {
    return res.status(400).json({ error: 'Header X-Format-Type debe ser factura o nota_credito' });
  }

  try {
    const ciaRes = await pool.query('SELECT nit FROM cia WHERE id = $1', [req.params.ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });

    const nit = ciaRes.rows[0].nit;
    const formatosDir = path.join(getClientDir(nit), 'config', 'formatos');
    if (!fs.existsSync(formatosDir)) createClientDirectories(nit);

    const filename = req.headers['x-filename'] || `${tipo}.html`;
    const ext = path.extname(filename).toLowerCase();
    if (!['.html', '.htm', '.pdf'].includes(ext)) {
      return res.status(400).json({ error: 'Formato no permitido. Use HTML o PDF' });
    }

    const safeName = `${tipo}${ext}`;
    const filePath = path.join(formatosDir, safeName);
    const chunks = [];

    req.on('data', chunk => chunks.push(chunk));
    req.on('end', async () => {
      const buffer = Buffer.concat(chunks);
      if (buffer.length === 0) return res.status(400).json({ error: 'Archivo vacío' });

      fs.writeFileSync(filePath, buffer);

      if (tipo === 'factura') {
        await pool.query(
          `UPDATE cia SET formato_factura = 'personalizado', formato_factura_path = $1, updated_at = NOW() WHERE id = $2`,
          [filePath, req.params.ciaId]
        );
      } else {
        await pool.query(
          `UPDATE cia SET formato_nota_credito = 'personalizado', formato_nota_credito_path = $1, updated_at = NOW() WHERE id = $2`,
          [filePath, req.params.ciaId]
        );
      }

      res.json({ message: 'Formato subido correctamente', tipo, archivo: safeName, path: filePath });
    });
  } catch (err) {
    console.error('[ADMIN] Error subiendo formato:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// LICENCIAS: CRUD
// ============================================================
router.get('/cias/:ciaId/licencias', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM licencias WHERE cia_id = $1 ORDER BY created_at DESC',
      [req.params.ciaId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/cias/:ciaId/licencias', async (req, res) => {
  const { tipo_plan, fecha_inicio, fecha_fin, max_facturas_mes, notas } = req.body;

  if (!fecha_fin) {
    return res.status(400).json({ error: 'fecha_fin es requerida' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO licencias (cia_id, tipo_plan, fecha_inicio, fecha_fin, max_facturas_mes, estado, notas)
       VALUES ($1, $2, $3, $4, $5, 'activa', $6) RETURNING *`,
      [req.params.ciaId, tipo_plan || 'basico', fecha_inicio || new Date().toISOString().split('T')[0],
       fecha_fin, max_facturas_mes || 100, notas]
    );

    await pool.query('UPDATE cia SET licencia_activa = true, updated_at = NOW() WHERE id = $1', [req.params.ciaId]);

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('[ADMIN] Error creando licencia:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.put('/cias/:ciaId/licencias/:id', async (req, res) => {
  const { tipo_plan, fecha_inicio, fecha_fin, max_facturas_mes, estado, notas } = req.body;

  try {
    const result = await pool.query(
      `UPDATE licencias SET
        tipo_plan = $1, fecha_inicio = $2, fecha_fin = $3,
        max_facturas_mes = $4, estado = $5, notas = $6, updated_at = NOW()
       WHERE id = $7 AND cia_id = $8 RETURNING *`,
      [tipo_plan, fecha_inicio, fecha_fin, max_facturas_mes, estado, notas,
       req.params.id, req.params.ciaId]
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Licencia no encontrada' });

    const activeLic = await pool.query(
      "SELECT COUNT(*) as count FROM licencias WHERE cia_id = $1 AND estado = 'activa'",
      [req.params.ciaId]
    );
    await pool.query('UPDATE cia SET licencia_activa = $1, updated_at = NOW() WHERE id = $2',
      [parseInt(activeLic.rows[0].count) > 0, req.params.ciaId]);

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/cias/:ciaId/licencias/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM licencias WHERE id = $1 AND cia_id = $2 RETURNING id',
      [req.params.id, req.params.ciaId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Licencia no encontrada' });

    const activeLic = await pool.query(
      "SELECT COUNT(*) as count FROM licencias WHERE cia_id = $1 AND estado = 'activa'",
      [req.params.ciaId]
    );
    await pool.query('UPDATE cia SET licencia_activa = $1, updated_at = NOW() WHERE id = $2',
      [parseInt(activeLic.rows[0].count) > 0, req.params.ciaId]);

    res.json({ message: 'Licencia eliminada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// DIAN LOG: historial de envíos
// ============================================================
router.get('/dian-log', async (req, res) => {
  const { cia_id, estado, desde, hasta, limit = 50, offset = 0 } = req.query;

  let sql = `SELECT dl.*, c.razon_social as cia_nombre, c.nit as cia_nit
             FROM dian_log dl
             JOIN cia c ON c.id = dl.cia_id
             WHERE 1=1`;
  const params = [];

  if (cia_id) {
    params.push(cia_id);
    sql += ` AND dl.cia_id = $${params.length}`;
  }
  if (estado) {
    params.push(estado);
    sql += ` AND dl.estado = $${params.length}`;
  }
  if (desde) {
    params.push(desde);
    sql += ` AND dl.fecha_envio >= $${params.length}`;
  }
  if (hasta) {
    params.push(hasta);
    sql += ` AND dl.fecha_envio <= $${params.length}`;
  }

  sql += ' ORDER BY dl.fecha_envio DESC';
  params.push(parseInt(limit));
  sql += ` LIMIT $${params.length}`;
  params.push(parseInt(offset));
  sql += ` OFFSET $${params.length}`;

  try {
    const result = await pool.query(sql, params);

    let countSql = `SELECT COUNT(*) as total FROM dian_log dl JOIN cia c ON c.id = dl.cia_id WHERE 1=1`;
    const countParams = [];
    if (cia_id) { countParams.push(cia_id); countSql += ` AND dl.cia_id = $${countParams.length}`; }
    if (estado) { countParams.push(estado); countSql += ` AND dl.estado = $${countParams.length}`; }
    if (desde) { countParams.push(desde); countSql += ` AND dl.fecha_envio >= $${countParams.length}`; }
    if (hasta) { countParams.push(hasta); countSql += ` AND dl.fecha_envio <= $${countParams.length}`; }
    const countResult = await pool.query(countSql, countParams);

    res.json({
      data: result.rows,
      total: parseInt(countResult.rows[0]?.total || 0),
      limit: parseInt(limit),
      offset: parseInt(offset),
    });
  } catch (err) {
    console.error('[ADMIN] Error dian-log:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/cias/:ciaId/dian-log', async (req, res) => {
  const { limit = 50, offset = 0 } = req.query;

  try {
    const result = await pool.query(
      `SELECT * FROM dian_log WHERE cia_id = $1 ORDER BY fecha_envio DESC LIMIT $2 OFFSET $3`,
      [req.params.ciaId, parseInt(limit), parseInt(offset)]
    );

    const countResult = await pool.query(
      'SELECT COUNT(*) as total FROM dian_log WHERE cia_id = $1',
      [req.params.ciaId]
    );

    res.json({
      data: result.rows,
      total: parseInt(countResult.rows[0].total),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// EMAIL CONFIG: configuración SMTP por empresa
// ============================================================
router.get('/cias/:ciaId/email-config', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM email_config WHERE cia_id = $1', [req.params.ciaId]);
    if (result.rows.length === 0) return res.json(null);
    const config = result.rows[0];
    config.smtp_password = '***';
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/cias/:ciaId/email-config', async (req, res) => {
  const { smtp_host, smtp_port, smtp_secure, smtp_user, smtp_password, from_email, from_name, activo } = req.body;

  if (!smtp_host || !smtp_user || !from_email) {
    return res.status(400).json({ error: 'smtp_host, smtp_user y from_email son requeridos' });
  }

  try {
    const existing = await pool.query('SELECT * FROM email_config WHERE cia_id = $1', [req.params.ciaId]);

    let password = smtp_password;
    if (!password && existing.rows.length > 0) {
      password = existing.rows[0].smtp_password;
    }
    if (!password) {
      return res.status(400).json({ error: 'smtp_password es requerido en la primera configuración' });
    }

    let result;
    if (existing.rows.length > 0) {
      result = await pool.query(
        `UPDATE email_config SET
          smtp_host=$1, smtp_port=$2, smtp_secure=$3, smtp_user=$4, smtp_password=$5,
          from_email=$6, from_name=$7, activo=$8, updated_at=NOW()
         WHERE cia_id=$9 RETURNING *`,
        [smtp_host, smtp_port || 587, smtp_secure || false, smtp_user, password,
         from_email, from_name, activo !== false, req.params.ciaId]
      );
    } else {
      result = await pool.query(
        `INSERT INTO email_config (cia_id, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_password, from_email, from_name, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [req.params.ciaId, smtp_host, smtp_port || 587, smtp_secure || false,
         smtp_user, password, from_email, from_name, activo !== false]
      );
    }

    const row = result.rows[0];
    row.smtp_password = '***';
    res.json(row);
  } catch (err) {
    console.error('[ADMIN] Error email config:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/cias/:ciaId/email-config/test', async (req, res) => {
  const { to_email } = req.body;
  try {
    const { sendTestEmail } = require('../services/email-service');
    const result = await sendTestEmail(req.params.ciaId, to_email);
    res.json(result);
  } catch (err) {
    console.error('[ADMIN] Error prueba email:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// INTEGRACIÓN EXTERNA (API Key por empresa)
// ============================================================
router.get('/cias/:ciaId/integracion', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, codigo, razon_social, api_integracion_activa,
              (api_key_hash IS NOT NULL) AS tiene_api_key
       FROM cia WHERE id = $1`,
      [req.params.ciaId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Empresa no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/cias/:ciaId/integracion/api-key', async (req, res) => {
  try {
    const ciaId = req.params.ciaId;
    const check = await pool.query('SELECT id FROM cia WHERE id = $1', [ciaId]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Empresa no encontrada' });

    const apiKey = `sion_${crypto.randomBytes(24).toString('hex')}`;
    await pool.query(
      `UPDATE cia SET api_key_hash = $1, api_integracion_activa = true, updated_at = NOW() WHERE id = $2`,
      [hashApiKey(apiKey), ciaId]
    );

    res.json({
      message: 'Guarde esta clave; no se volverá a mostrar.',
      api_key: apiKey,
      cia_id: Number(ciaId),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/cias/:ciaId/integracion/api-key', async (req, res) => {
  try {
    await pool.query(
      `UPDATE cia SET api_key_hash = NULL, api_integracion_activa = false, updated_at = NOW() WHERE id = $1`,
      [req.params.ciaId]
    );
    res.json({ message: 'Integración desactivada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// PROVISIÓN COMPLETA: crear cliente con todo
// ============================================================
router.post('/provision', async (req, res) => {
  const { codigo, nit, digito_verificacion, razon_social, licencia, email_admin } = req.body;

  if (!codigo || !nit || !razon_social) {
    return res.status(400).json({ error: 'codigo, nit y razon_social son requeridos' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const ciaResult = await client.query(
      `INSERT INTO cia (codigo, nit, digito_verificacion, razon_social, estado, test_mode, send_to_dian)
       VALUES ($1, $2, $3, $4, 'activo', true, false) RETURNING *`,
      [codigo, nit, digito_verificacion, razon_social]
    );
    const cia = ciaResult.rows[0];

    const dirs = createClientDirectories(nit);

    await client.query(
      `UPDATE cia SET
        directorio_base = $1, cert_carpeta = $2,
        ruta_xml_recibidos = $3, ruta_xml_firmados = $4
       WHERE id = $5`,
      [dirs.base, dirs.cert, dirs.xmlRecibidos, dirs.xmlEnviados, cia.id]
    );

    let licenciaCreada = null;
    if (licencia) {
      const licResult = await client.query(
        `INSERT INTO licencias (cia_id, tipo_plan, fecha_inicio, fecha_fin, max_facturas_mes, estado)
         VALUES ($1, $2, $3, $4, $5, 'activa') RETURNING *`,
        [cia.id, licencia.tipo_plan || 'basico',
         licencia.fecha_inicio || new Date().toISOString().split('T')[0],
         licencia.fecha_fin, licencia.max_facturas_mes || 100]
      );
      licenciaCreada = licResult.rows[0];
      await client.query('UPDATE cia SET licencia_activa = true WHERE id = $1', [cia.id]);
    }

    await client.query('COMMIT');

    const updatedCia = await pool.query('SELECT * FROM cia WHERE id = $1', [cia.id]);

    res.status(201).json({
      message: 'Cliente provisionado correctamente',
      cia: updatedCia.rows[0],
      directorios: dirs,
      licencia: licenciaCreada,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[ADMIN] Error en provisión:', err.message);
    if (err.code === '23505') return res.status(409).json({ error: 'El código o NIT ya existe' });
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ============================================================
// CATÁLOGO GEOGRÁFICO DIVIPOLA (DANE / DIAN §13.4.2 y §13.4.3)
// ============================================================
router.get('/geo/stats', async (req, res) => {
  try {
    const [deptos, mpios] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total FROM departamentos WHERE activo = true'),
      pool.query('SELECT COUNT(*)::int AS total FROM municipios WHERE activo = true'),
    ]);
    res.json({
      departamentos: deptos.rows[0].total,
      municipios: mpios.rows[0].total,
      fuente: 'DANE DIVIPOLA (datos.gov.co)',
      anexoDian: '§13.4.2 Departamentos, §13.4.3 Municipios',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/geo/sync-divipola', async (req, res) => {
  try {
    const { syncDivipolaFromDane } = require('../services/divipola-sync');
    const result = await syncDivipolaFromDane();
    res.json({ message: 'Catálogo DIVIPOLA sincronizado', ...result });
  } catch (err) {
    console.error('[ADMIN] Error sync DIVIPOLA:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/geo/departamentos', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT codigo, nombre, activo, updated_at FROM departamentos ORDER BY nombre'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/geo/municipios', async (req, res) => {
  const { departamento, q } = req.query;
  try {
    const params = [];
    let sql = `SELECT m.codigo, m.nombre, m.tipo, m.activo, m.departamento_codigo, d.nombre AS departamento_nombre
               FROM municipios m JOIN departamentos d ON d.codigo = m.departamento_codigo WHERE 1=1`;
    if (departamento) {
      params.push(String(departamento).padStart(2, '0'));
      sql += ` AND m.departamento_codigo = $${params.length}`;
    }
    if (q) {
      params.push(`%${q}%`);
      sql += ` AND (m.nombre ILIKE $${params.length} OR m.codigo ILIKE $${params.length})`;
    }
    sql += ' ORDER BY m.nombre LIMIT 200';
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/geo/departamentos/:codigo', async (req, res) => {
  const { nombre, activo } = req.body;
  try {
    const result = await pool.query(
      `UPDATE departamentos SET nombre = COALESCE($1, nombre), activo = COALESCE($2, activo), updated_at = NOW()
       WHERE codigo = $3 RETURNING *`,
      [nombre, activo, req.params.codigo]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Departamento no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/geo/municipios/:codigo', async (req, res) => {
  const { nombre, activo } = req.body;
  try {
    const result = await pool.query(
      `UPDATE municipios SET nombre = COALESCE($1, nombre), activo = COALESCE($2, activo), updated_at = NOW()
       WHERE codigo = $3 RETURNING *`,
      [nombre, activo, req.params.codigo]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Municipio no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
