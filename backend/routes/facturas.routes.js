const express = require('express');
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');
const { authMiddleware, requireCiaAccess, ROLES, ensureCiaIdParam, getCiaId } = require('../middleware/auth');
const { calcularSiguienteConsecutivo } = require('../utils/consecutivo');
const {
  normalizarDetalleUsuario,
  insertFacturaConDetalle,
  crearFacturasEnLote,
} = require('../utils/facturaCreacion');
const { extractQrFromSignedXml, buildQrCatalogUrl } = require('../utils/dian-qr');
const { generateAndSaveInvoicePdf } = require('../services/invoice-pdf');
const { sendInvoiceEmail } = require('../services/email-service');
const { evaluarHabilitacionFactura } = require('../utils/facturaHabilitacion');
const {
  sincronizarEstadoFacturaDian,
  asegurarFacturaAprobadaDian,
} = require('../utils/facturaDianStatus');

const router = express.Router({ mergeParams: true });
router.use(authMiddleware);
router.use(ensureCiaIdParam);
router.use(requireCiaAccess);

async function loadFacturaPdfContext(ciaId, facturaId) {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  if (ciaRes.rows.length === 0) return null;
  const cia = ciaRes.rows[0];

  const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2', [facturaId, ciaId]);
  if (facRes.rows.length === 0) return null;
  const factura = facRes.rows[0];

  const detRes = await pool.query('SELECT * FROM factura_detalle WHERE factura_id = $1 ORDER BY linea', [facturaId]);
  let sede = null;
  if (factura.sede_id) {
    const sedeRes = await pool.query('SELECT * FROM sedes WHERE id = $1', [factura.sede_id]);
    if (sedeRes.rows.length) sede = sedeRes.rows[0];
  }
  let resolucion = null;
  if (factura.resolucion_id) {
    const resolRes = await pool.query('SELECT * FROM resoluciones WHERE id = $1', [factura.resolucion_id]);
    if (resolRes.rows.length) resolucion = resolRes.rows[0];
  }

  let qrUrl = null;
  if (factura.qr_code) {
    const urlMatch = factura.qr_code.match(/QRCode=(https?:\/\/[^\s,]+)/);
    qrUrl = urlMatch ? urlMatch[1] : buildQrCatalogUrl(factura.cufe, cia.ambiente_dian);
  } else if (factura.cufe) {
    qrUrl = buildQrCatalogUrl(factura.cufe, cia.ambiente_dian);
  }

  return { cia, factura, detalle: detRes.rows, sede, resolucion, qrUrl };
}

router.get('/habilitacion', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const tipoDocumento = req.query.tipo_documento || '01';
  try {
    const resultado = await evaluarHabilitacionFactura(pool, ciaId, tipoDocumento);
    res.json(resultado);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  try {
    const result = await pool.query(
      'SELECT * FROM factura_encabezado WHERE cia_id = $1 ORDER BY created_at DESC',
      [ciaId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id/pdf', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const facturaId = req.params.id;
  try {
    await asegurarFacturaAprobadaDian(pool, ciaId, facturaId);

    const ctx = await loadFacturaPdfContext(ciaId, facturaId);
    if (!ctx) return res.status(404).json({ error: 'Factura no encontrada' });

    const { buffer, filePath } = await generateAndSaveInvoicePdf(ctx);

    await pool.query(
      'UPDATE factura_encabezado SET pdf_path = $1, updated_at = NOW() WHERE id = $2',
      [filePath, facturaId]
    );

    const filename = `${ctx.factura.numero_completo || `factura-${facturaId}`}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    console.error('[FACTURA] Error generando PDF:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/enviar-email', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const facturaId = req.params.id;
  try {
    await asegurarFacturaAprobadaDian(pool, ciaId, facturaId);

    const ctx = await loadFacturaPdfContext(ciaId, facturaId);
    if (!ctx) return res.status(404).json({ error: 'Factura no encontrada' });

    const { factura, cia } = ctx;

    let pdfPath = factura.pdf_path;
    let pdfBuffer = null;
    if (!pdfPath || !fs.existsSync(pdfPath)) {
      const pdfResult = await generateAndSaveInvoicePdf(ctx);
      pdfPath = pdfResult.filePath;
      pdfBuffer = pdfResult.buffer;
      await pool.query('UPDATE factura_encabezado SET pdf_path = $1 WHERE id = $2', [pdfPath, facturaId]);
    }

    const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1', [facturaId]);
    const facturaActual = facRes.rows[0];

    const emailResult = await sendInvoiceEmail({
      ciaId,
      cia,
      factura: facturaActual,
      pdfPath,
      pdfBuffer,
    });

    if (emailResult.sent) {
      return res.json({ enviado: true, destinatario: emailResult.destinatario });
    }
    if (emailResult.skipped) {
      return res.status(400).json({ enviado: false, motivo: emailResult.reason });
    }
    return res.status(500).json({ enviado: false, error: emailResult.error, destinatario: emailResult.destinatario });
  } catch (err) {
    console.error('[FACTURA] Error enviando correo:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/consultar-dian', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const facturaId = req.params.id;
  try {
    const sync = await sincronizarEstadoFacturaDian(pool, ciaId, facturaId);
    res.json({
      consultado: sync.consultado,
      aprobada: sync.aprobada,
      factura: sync.factura,
      codigo: sync.dianResponse?.statusCode || sync.factura.dian_status_code,
      mensaje: sync.dianResponse?.statusMessage || sync.factura.dian_status_message,
      motivo: sync.motivo || null,
      errores: sync.dianResponse?.errorMessages || null,
    });
  } catch (err) {
    const status = err.status || 500;
    console.error('[FACTURA] Error consultando DIAN:', err.message);
    res.status(status).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const ciaId = getCiaId(req);
    const facturaId = req.params.id;

    const enc = await pool.query(
      'SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2',
      [facturaId, ciaId]
    );
    if (enc.rows.length === 0) return res.status(404).json({ error: 'Factura no encontrada' });

    let factura = enc.rows[0];
    if (factura.estado === 'enviada' && factura.dian_zip_key) {
      try {
        const sync = await sincronizarEstadoFacturaDian(pool, ciaId, facturaId);
        factura = sync.factura;
      } catch (syncErr) {
        console.warn('[FACTURA] No se pudo sincronizar estado DIAN en detalle:', syncErr.message);
      }
    }

    const det = await pool.query(
      'SELECT * FROM factura_detalle WHERE factura_id = $1 ORDER BY linea',
      [facturaId]
    );

    res.json({ ...factura, detalle: det.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const { encabezado, detalle } = req.body;

  if (!encabezado || !detalle || !Array.isArray(detalle) || detalle.length === 0) {
    return res.status(400).json({ error: 'Se requiere encabezado y al menos un item en detalle' });
  }
  if (!encabezado.sede_id) {
    return res.status(400).json({ error: 'La sede es requerida para asignar la resolución y el consecutivo' });
  }

  const tipoDoc = encabezado.tipo_documento || '01';
  const habilitacion = await evaluarHabilitacionFactura(pool, ciaId, tipoDoc);
  if (!habilitacion.habilitado) {
    return res.status(403).json({ error: habilitacion.motivo });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let lineasDetalle = detalle;
    if (req.user.rol === ROLES.USUARIO) {
      try {
        lineasDetalle = await normalizarDetalleUsuario(client, ciaId, detalle);
      } catch (err) {
        await client.query('ROLLBACK');
        return res.status(err.status || 400).json({ error: err.message });
      }
    }

    const sedeCheck = await client.query(
      'SELECT id FROM sedes WHERE id = $1 AND cia_id = $2 AND activo = true',
      [encabezado.sede_id, ciaId]
    );
    if (sedeCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        error: 'No está habilitado para generar facturas: la sede seleccionada no está activa.',
      });
    }

    const resolucion = await client.query(
      `SELECT r.* FROM resoluciones r
       WHERE r.sede_id = $1 AND r.cia_id = $2 AND r.tipo_documento = $3
         AND r.activo = true AND r.vencida = false
       FOR UPDATE OF r`,
      [encabezado.sede_id, ciaId, tipoDoc]
    );
    if (resolucion.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        error: 'No está habilitado para generar facturas: no hay resolución DIAN activa para la sede y tipo de documento seleccionados.',
      });
    }
    if (resolucion.rows.length > 1) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Hay más de una resolución activa para esta sede. Revise la configuración.' });
    }

    const resol = resolucion.rows[0];

    const usedRes = await client.query(
      'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1',
      [resol.id]
    );
    const ultimoRes = await client.query(
      'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1 ORDER BY id DESC LIMIT 1',
      [resol.id]
    );
    const used = usedRes.rows.map((r) => r.n);
    const ultimo = ultimoRes.rows[0]?.n ?? null;
    const { numero, agotado } = calcularSiguienteConsecutivo(resol, used, ultimo);

    if (agotado || numero == null) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        error: 'No está habilitado para generar facturas: la resolución seleccionada no tiene consecutivos disponibles.',
      });
    }

    const factura = await insertFacturaConDetalle(client, ciaId, resol, encabezado, lineasDetalle, numero);

    await client.query(
      'UPDATE resoluciones SET nro_actual = $1, updated_at = NOW() WHERE id = $2',
      [numero + 1, resol.id]
    );

    await client.query('COMMIT');

    const det = await pool.query(
      'SELECT * FROM factura_detalle WHERE factura_id = $1 ORDER BY linea',
      [factura.id]
    );

    res.status(201).json({ ...factura, detalle: det.rows });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[FACTURA] Error creando:', err.message);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'El consecutivo ya fue asignado. Intente crear la factura nuevamente.' });
    }
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.post('/import', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });

  const { encabezado_base, facturas } = req.body;
  if (!encabezado_base?.sede_id) {
    return res.status(400).json({ error: 'La sede es requerida para importar facturas' });
  }
  if (!Array.isArray(facturas) || facturas.length === 0) {
    return res.status(400).json({ error: 'Se requiere al menos una factura en la importación' });
  }

  const tipoDoc = encabezado_base.tipo_documento || '01';
  const habilitacion = await evaluarHabilitacionFactura(pool, ciaId, tipoDoc);
  if (!habilitacion.habilitado) {
    return res.status(403).json({ error: habilitacion.motivo });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const creadas = await crearFacturasEnLote(
      client,
      ciaId,
      encabezado_base,
      facturas.map((f) => ({
        numero: f.numero,
        encabezado: f.encabezado,
        detalle: f.detalle,
      })),
      {
        normalizarDetalle: req.user.rol === ROLES.USUARIO
          ? normalizarDetalleUsuario
          : async (_client, _ciaId, detalle) => detalle,
      }
    );

    await client.query('COMMIT');
    res.status(201).json({ creadas: creadas.length, facturas: creadas });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[FACTURA] Error importando:', err.message);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Uno de los consecutivos ya fue asignado.' });
    }
    res.status(err.status || 500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.put('/:id', async (req, res) => {
  const { encabezado } = req.body;
  if (!encabezado) return res.status(400).json({ error: 'Se requiere encabezado' });

  try {
    const current = await pool.query(
      'SELECT estado FROM factura_encabezado WHERE id = $1 AND cia_id = $2',
      [req.params.id, getCiaId(req)]
    );
    if (current.rows.length === 0) return res.status(404).json({ error: 'Factura no encontrada' });
    if (current.rows[0].estado !== 'borrador') {
      return res.status(400).json({ error: 'Solo se pueden editar facturas en estado borrador' });
    }

    const result = await pool.query(
      `UPDATE factura_encabezado SET
        cliente_nit=$1, cliente_dv=$2, cliente_razon_social=$3, cliente_direccion=$4,
        cliente_ciudad=$5, cliente_departamento=$6, cliente_ciudad_codigo=$7, cliente_departamento_codigo=$8,
        cliente_telefono=$9, cliente_email=$10,
        cliente_tipo_persona=$11, cliente_regimen=$12, cliente_tipo_doc=$13,
        fecha_vencimiento=$14, forma_pago=$15, medio_pago=$16, observaciones=$17,
        updated_at=NOW()
       WHERE id=$18 AND cia_id=$19 RETURNING *`,
      [
        encabezado.cliente_nit, encabezado.cliente_dv, encabezado.cliente_razon_social,
        encabezado.cliente_direccion, encabezado.cliente_ciudad, encabezado.cliente_departamento,
        encabezado.cliente_ciudad_codigo || null, encabezado.cliente_departamento_codigo || null,
        encabezado.cliente_telefono, encabezado.cliente_email,
        encabezado.cliente_tipo_persona, encabezado.cliente_regimen, encabezado.cliente_tipo_doc,
        encabezado.fecha_vencimiento, encabezado.forma_pago, encabezado.medio_pago,
        encabezado.observaciones,
        req.params.id, getCiaId(req)
      ]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const current = await pool.query(
      'SELECT estado FROM factura_encabezado WHERE id = $1 AND cia_id = $2',
      [req.params.id, getCiaId(req)]
    );
    if (current.rows.length === 0) return res.status(404).json({ error: 'Factura no encontrada' });
    if (current.rows[0].estado !== 'borrador') {
      return res.status(400).json({ error: 'Solo se pueden eliminar facturas en estado borrador' });
    }

    await pool.query('DELETE FROM factura_encabezado WHERE id = $1', [req.params.id]);
    res.json({ message: 'Factura eliminada', id: parseInt(req.params.id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/cias/:ciaId/facturas/:id/enviar - Generar XML, firmar y enviar a DIAN
router.post('/:id/enviar', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const facturaId = req.params.id;
  const { buildInvoiceXml } = require('../services/xml-builder');
  const { signXML } = require('../services/signer');
  const { createZipFromXml } = require('../services/packager');
  const { sendToDian } = require('../services/dian-client');

  try {
    const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });
    const cia = ciaRes.rows[0];

    const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2', [facturaId, ciaId]);
    if (facRes.rows.length === 0) return res.status(404).json({ error: 'Factura no encontrada' });
    const factura = facRes.rows[0];

    if (factura.estado === 'aprobada') {
      const simulada = String(factura.dian_status_message || '').includes('MODO DE PRUEBA');
      if (!simulada) {
        return res.status(400).json({ error: 'La factura ya fue aprobada por la DIAN' });
      }
      console.log(`[FACTURA] Reenvío: factura ${factura.numero_completo} tenía aprobación simulada`);
    }

    const detRes = await pool.query('SELECT * FROM factura_detalle WHERE factura_id = $1 ORDER BY linea', [facturaId]);
    const detalle = detRes.rows;

    const resolRes = await pool.query('SELECT * FROM resoluciones WHERE id = $1', [factura.resolucion_id]);
    const resolucion = resolRes.rows[0];
    if (!resolucion?.clave_tecnica) {
      return res.status(400).json({ error: 'La resolución no tiene clave técnica configurada. Edítela en Resoluciones.' });
    }

    let sede = null;
    if (factura.sede_id) {
      const sedeRes = await pool.query('SELECT * FROM sedes WHERE id = $1', [factura.sede_id]);
      if (sedeRes.rows.length > 0) sede = sedeRes.rows[0];
    }

    console.log(`[FACTURA] Generando XML para factura ${factura.numero_completo}`);
    const xmlInput = buildInvoiceXml({ cia, sede, resolucion, factura, detalle });

    const timestamp = Date.now();
    const logsDir = cia.ruta_xml_recibidos || path.join(__dirname, '..', 'logs');
    if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
    const inputPath = path.join(logsDir, `${timestamp}_input.xml`);
    fs.writeFileSync(inputPath, xmlInput, 'utf8');

    console.log(`[FACTURA] Firmando XML...`);
    const ciaForSign = {
      ...cia,
      clave_tecnica: resolucion.clave_tecnica,
      pin_software: cia.clave_tecnica,
    };
    const signedXml = await signXML(xmlInput, ciaForSign);

    const firmadosDir = cia.ruta_xml_firmados || path.join(__dirname, '..', 'firmados');
    if (!fs.existsSync(firmadosDir)) fs.mkdirSync(firmadosDir, { recursive: true });
    const signedPath = path.join(firmadosDir, `${timestamp}_signed.xml`);
    fs.writeFileSync(signedPath, signedXml, 'utf8');

    console.log(`[FACTURA] Creando ZIP...`);
    const zipBuffer = await createZipFromXml(signedXml, timestamp);

    console.log(`[FACTURA] Enviando a DIAN...`);
    const dianResponse = await sendToDian(zipBuffer, cia);

    const responsePath = path.join(logsDir, `${timestamp}_response.xml`);
    const rawStr = typeof dianResponse.rawResponse === 'string'
      ? dianResponse.rawResponse
      : JSON.stringify(dianResponse.rawResponse, null, 2);
    fs.writeFileSync(responsePath, rawStr, 'utf8');

    const isApproved = dianResponse.statusCode === '00';
    const newEstado = isApproved ? 'aprobada' : (dianResponse.statusCode === '999' ? 'rechazada' : 'enviada');
    const cufe = signedXml.match(/<cbc:UUID[^>]*>([^<]+)<\/cbc:UUID>/)?.[1]?.trim()
      || signedXml.match(/cbc:UUID[^>]*>([^<]+)/)?.[1]?.trim()
      || null;
    const { qrText, qrUrl } = extractQrFromSignedXml(signedXml);
    const envioEnd = Date.now();

    await pool.query(
      `UPDATE factura_encabezado SET
        estado=$1, cufe=$2, qr_code=$3, dian_status_code=$4, dian_status_message=$5,
        dian_zip_key=$6, dian_is_valid=$7, dian_errores=$8,
        xml_input_path=$9, xml_signed_path=$10, xml_response_path=$11,
        updated_at=NOW()
       WHERE id=$12`,
      [
        newEstado, cufe, qrText,
        dianResponse.statusCode, dianResponse.statusMessage,
        dianResponse.zipKey || null, dianResponse.isValid || false,
        dianResponse.errorMessages ? JSON.stringify(dianResponse.errorMessages) : null,
        inputPath, signedPath, responsePath,
        facturaId
      ]
    );

    // Generar PDF representación gráfica con QR (solo si aprobada)
    let pdfPath = null;
    let pdfBuffer = null;
    let emailResult = null;
    if (isApproved) {
      try {
        const pdfCtx = await loadFacturaPdfContext(ciaId, facturaId);
        if (pdfCtx) {
          pdfCtx.qrUrl = qrUrl || pdfCtx.qrUrl;
          pdfCtx.factura = { ...pdfCtx.factura, cufe, qr_code: qrText, estado: newEstado };
          const pdfResult = await generateAndSaveInvoicePdf(pdfCtx);
          pdfPath = pdfResult.filePath;
          pdfBuffer = pdfResult.buffer;
          await pool.query(
            'UPDATE factura_encabezado SET pdf_path = $1 WHERE id = $2',
            [pdfPath, facturaId]
          );
          console.log(`[FACTURA] PDF generado: ${pdfPath}`);
        }
      } catch (pdfErr) {
        console.warn('[FACTURA] PDF no generado:', pdfErr.message);
      }
    }

    if (isApproved) {
      try {
        const facUpdated = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1', [facturaId]);
        emailResult = await sendInvoiceEmail({
          ciaId,
          cia,
          factura: facUpdated.rows[0],
          pdfPath,
          pdfBuffer,
        });
        if (emailResult.sent) {
          console.log(`[FACTURA] Correo enviado a ${emailResult.destinatario}`);
        } else if (emailResult.skipped) {
          console.log(`[FACTURA] Correo omitido: ${emailResult.reason}`);
        } else {
          console.warn(`[FACTURA] Correo falló: ${emailResult.error}`);
        }
      } catch (emailErr) {
        console.warn('[FACTURA] Error en envío de correo:', emailErr.message);
        emailResult = { sent: false, error: emailErr.message };
      }
    }

    await pool.query(
      `INSERT INTO dian_log (cia_id, factura_id, tipo_documento, numero_completo,
        estado, status_code, status_message, cufe_cude, zip_key, is_valid, errores,
        xml_input_path, xml_signed_path, xml_response_path, duracion_ms)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        ciaId, facturaId, factura.tipo_documento, factura.numero_completo,
        newEstado, dianResponse.statusCode, dianResponse.statusMessage,
        cufe, dianResponse.zipKey || null, dianResponse.isValid || false,
        dianResponse.errorMessages ? JSON.stringify(dianResponse.errorMessages) : null,
        inputPath, signedPath, responsePath, envioEnd - timestamp
      ]
    );

    const updated = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1', [facturaId]);

    res.json({
      aprobada: isApproved,
      codigo: dianResponse.statusCode,
      mensaje: dianResponse.statusMessage,
      factura: updated.rows[0],
      errores: dianResponse.errorMessages || null,
      pdf_generado: !!pdfPath,
      email_enviado: emailResult?.sent || false,
      email_destinatario: emailResult?.destinatario || null,
      email_error: emailResult?.error || emailResult?.reason || null,
    });
  } catch (err) {
    console.error('[FACTURA] Error en envío:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
