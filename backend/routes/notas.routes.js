const express = require('express');
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');
const { authMiddleware, requireCiaAccess, ensureCiaIdParam, getCiaId } = require('../middleware/auth');
const { extractQrFromSignedXml, buildQrCatalogUrl } = require('../utils/dian-qr');
const { generateAndSaveNotaPdf } = require('../services/nota-pdf');
const { sendNotaEmail } = require('../services/email-service');
const {
  actualizarTotalNotasCredito,
  obtenerFacturaReferencia,
  obtenerConsecutivoNota,
  validarMontosNota,
  sumNotasCreditoFactura,
  calcularSaldoDisponible,
  confirmarConsecutivoNota,
  calcularValoresAnulacion,
  calcularValoresNotaDesdeFactura,
  facturaTieneIva,
  tasaIvaEfectivaFactura,
  normalizarMontosNota,
  obtenerResolucionDianNota,
} = require('../utils/notaCredito');
const { CONCEPTOS_POR_TIPO } = require('../utils/notaConceptos');

const router = express.Router({ mergeParams: true });
router.use(authMiddleware);
router.use(ensureCiaIdParam);
router.use(requireCiaAccess);

async function loadNotaPdfContext(ciaId, notaId) {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  if (ciaRes.rows.length === 0) return null;
  const cia = ciaRes.rows[0];

  const notaRes = await pool.query('SELECT * FROM notas_dbcr WHERE id = $1 AND cia_id = $2', [notaId, ciaId]);
  if (notaRes.rows.length === 0) return null;
  const nota = notaRes.rows[0];

  let facturaRef = null;
  if (nota.factura_ref_id) {
    const facRes = await pool.query(
      'SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2',
      [nota.factura_ref_id, ciaId]
    );
    if (facRes.rows.length) facturaRef = facRes.rows[0];
  }

  let sede = null;
  if (nota.sede_id) {
    const sedeRes = await pool.query('SELECT * FROM sedes WHERE id = $1', [nota.sede_id]);
    if (sedeRes.rows.length) sede = sedeRes.rows[0];
  }

  let resolucion = null;
  if (nota.resolucion_id) {
    const resolRes = await pool.query('SELECT * FROM resoluciones WHERE id = $1', [nota.resolucion_id]);
    if (resolRes.rows.length) resolucion = resolRes.rows[0];
  }

  let qrUrl = null;
  if (nota.cude) {
    qrUrl = buildQrCatalogUrl(nota.cude, cia.ambiente_dian);
  }

  return { cia, nota, sede, resolucion, facturaRef, qrUrl };
}

function notaAprobadaDian(nota) {
  return nota?.estado === 'aprobada';
}

router.get('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  try {
    const result = await pool.query(
      'SELECT * FROM notas_dbcr WHERE cia_id = $1 ORDER BY created_at DESC',
      [ciaId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/conceptos', (req, res) => {
  const tipo = req.query.tipo || '91';
  res.json(CONCEPTOS_POR_TIPO[tipo] || CONCEPTOS_POR_TIPO['91']);
});

router.get('/factura-referencia/:facturaId', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const { facturaId } = req.params;
  const tipo = req.query.tipo || '91';
  const rawExcluir = req.query.excluir_nota_id;
  const excluirNotaId = rawExcluir != null && rawExcluir !== ''
    ? Number(rawExcluir)
    : null;
  const editando = Number.isFinite(excluirNotaId);

  try {
    const factura = await obtenerFacturaReferencia(pool, ciaId, facturaId, editando ? excluirNotaId : null);
    if (!factura) return res.status(404).json({ error: 'Factura de referencia no encontrada' });

    if (!['aprobada', 'enviada'].includes(factura.estado)) {
      return res.status(400).json({ error: 'Solo se pueden referenciar facturas aprobadas o enviadas' });
    }

    if (tipo === '91' && factura.saldo_disponible <= 0 && !editando) {
      return res.status(400).json({ error: 'La factura no tiene saldo disponible para notas crédito' });
    }

    let consecutivo = null;
    try {
      consecutivo = editando
        ? null
        : await obtenerConsecutivoNota(pool, ciaId, factura.sede_id, tipo);
    } catch (err) {
      if (err.status) {
        return res.status(err.status).json({ error: err.message });
      }
      throw err;
    }

    res.json({
      factura: {
        ...factura,
        tiene_iva: facturaTieneIva(factura),
        tasa_iva_efectiva: tasaIvaEfectivaFactura(factura),
      },
      consecutivo,
      valores_anulacion: tipo === '91'
        ? calcularValoresAnulacion(factura, factura.saldo_disponible)
        : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id/pdf', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const notaId = req.params.id;
  try {
    const ctx = await loadNotaPdfContext(ciaId, notaId);
    if (!ctx) return res.status(404).json({ error: 'Nota no encontrada' });
    if (!notaAprobadaDian(ctx.nota)) {
      return res.status(400).json({ error: 'Solo se puede imprimir una nota aprobada por la DIAN' });
    }

    const { buffer, filePath } = await generateAndSaveNotaPdf(ctx);

    await pool.query(
      'UPDATE notas_dbcr SET pdf_path = $1, updated_at = NOW() WHERE id = $2',
      [filePath, notaId]
    );

    const filename = `${ctx.nota.numero_completo || `nota-${notaId}`}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    console.error('[NOTA] Error generando PDF:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/enviar-email', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const notaId = req.params.id;
  try {
    const ctx = await loadNotaPdfContext(ciaId, notaId);
    if (!ctx) return res.status(404).json({ error: 'Nota no encontrada' });

    const { nota, cia, facturaRef } = ctx;
    if (!notaAprobadaDian(nota)) {
      return res.status(400).json({ error: 'Solo se puede enviar correo de una nota aprobada por la DIAN' });
    }

    let pdfPath = nota.pdf_path;
    let pdfBuffer = null;
    if (!pdfPath || !fs.existsSync(pdfPath)) {
      const pdfResult = await generateAndSaveNotaPdf(ctx);
      pdfPath = pdfResult.filePath;
      pdfBuffer = pdfResult.buffer;
      await pool.query('UPDATE notas_dbcr SET pdf_path = $1 WHERE id = $2', [pdfPath, notaId]);
    }

    const notaFull = await pool.query('SELECT * FROM notas_dbcr WHERE id = $1', [notaId]);
    const emailResult = await sendNotaEmail({
      ciaId,
      cia,
      nota: notaFull.rows[0],
      facturaRef,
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
    console.error('[NOTA] Error enviando correo:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT n.*, f.cliente_email
       FROM notas_dbcr n
       LEFT JOIN factura_encabezado f ON f.id = n.factura_ref_id
       WHERE n.id = $1 AND n.cia_id = $2`,
      [req.params.id, getCiaId(req)]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Nota no encontrada' });

    const nota = result.rows[0];
    const logRes = await pool.query(
      `SELECT status_code, status_message, is_valid, errores, cufe_cude
       FROM dian_log WHERE nota_id = $1
       ORDER BY fecha_envio DESC NULLS LAST, id DESC LIMIT 1`,
      [nota.id]
    );
    const log = logRes.rows[0];
    if (log) {
      nota.dian_status_code = nota.dian_status_code || log.status_code;
      nota.dian_status_message = nota.dian_status_message || log.status_message;
      if (nota.dian_is_valid == null) nota.dian_is_valid = log.is_valid;
      nota.dian_errores = nota.dian_errores || log.errores;
      nota.cude = nota.cude || log.cufe_cude;
    }

    res.json(nota);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const {
    sede_id, factura_ref_id, tipo,
    concepto_correccion, descripcion_motivo,
    fecha_emision, hora_emision, moneda,
    subtotal, total_iva, total_nota, observaciones,
  } = req.body;

  if (!tipo || !factura_ref_id) {
    return res.status(400).json({ error: 'Tipo y factura de referencia son requeridos' });
  }

  if (!['91', '92'].includes(tipo)) {
    return res.status(400).json({ error: 'Tipo debe ser 91 (nota crédito) o 92 (nota débito)' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const factura = await obtenerFacturaReferencia(client, ciaId, factura_ref_id);
    if (!factura) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Factura de referencia no encontrada' });
    }

    if (!['aprobada', 'enviada'].includes(factura.estado)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Solo se pueden crear notas sobre facturas aprobadas o enviadas' });
    }

    const saldoDisponible = calcularSaldoDisponible(factura, await sumNotasCreditoFactura(client, factura_ref_id));
    if (tipo === '91' && saldoDisponible <= 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'La factura no tiene saldo disponible para notas crédito' });
    }

    const montos = normalizarMontosNota({
      tipo,
      concepto_correccion,
      subtotal,
      total_iva,
      total_nota,
      factura,
      saldoDisponible,
    });

    try {
      validarMontosNota({
        tipo,
        concepto_correccion,
        ...montos,
        factura,
        saldoDisponible,
      });
    } catch (err) {
      await client.query('ROLLBACK');
      return res.status(err.status || 400).json({ error: err.message });
    }

    const sedeNota = sede_id || factura.sede_id;
    const consecutivo = await obtenerConsecutivoNota(client, ciaId, sedeNota, tipo);
    const { prefijo, numero, numero_completo } = consecutivo;

    const result = await client.query(
      `INSERT INTO notas_dbcr (
        cia_id, sede_id, resolucion_id, factura_ref_id, tipo, prefijo, numero, numero_completo,
        cliente_nit, cliente_razon_social,
        factura_ref_numero, factura_ref_cufe, factura_ref_fecha,
        concepto_correccion, descripcion_motivo,
        fecha_emision, hora_emision, moneda,
        subtotal, total_iva, total_nota, observaciones
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
      RETURNING *`,
      [
        ciaId, sedeNota, null, factura_ref_id, tipo, prefijo, numero, numero_completo,
        factura.cliente_nit, factura.cliente_razon_social,
        factura.numero_completo, factura.cufe, factura.fecha_emision,
        concepto_correccion, descripcion_motivo,
        fecha_emision || new Date().toISOString().split('T')[0],
        hora_emision || new Date().toTimeString().split(' ')[0],
        moneda || factura.moneda || 'COP',
        montos.subtotal, montos.total_iva, montos.total_nota, observaciones,
      ]
    );

    await confirmarConsecutivoNota(client, ciaId, sedeNota, tipo, numero);

    if (tipo === '91') {
      await actualizarTotalNotasCredito(client, factura_ref_id);
    }

    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[NOTAS] Error creando:', err.message);
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === '23505') {
      return res.status(409).json({ error: 'El consecutivo ya fue asignado. Intente nuevamente.' });
    }
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.put('/:id', async (req, res) => {
  const ciaId = getCiaId(req);
  const {
    concepto_correccion, descripcion_motivo,
    subtotal, total_iva, total_nota, observaciones,
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const current = await client.query(
      'SELECT * FROM notas_dbcr WHERE id = $1 AND cia_id = $2 FOR UPDATE',
      [req.params.id, ciaId]
    );
    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Nota no encontrada' });
    }
    if (current.rows[0].estado !== 'borrador') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Solo se pueden editar notas en estado borrador' });
    }

    const nota = current.rows[0];
    const factura = await obtenerFacturaReferencia(client, ciaId, nota.factura_ref_id);
    const saldoDisponible = calcularSaldoDisponible(
      factura,
      await sumNotasCreditoFactura(client, nota.factura_ref_id, nota.id)
    );

    const concepto = concepto_correccion ?? nota.concepto_correccion;
    const montos = normalizarMontosNota({
      tipo: nota.tipo,
      concepto_correccion: concepto,
      subtotal,
      total_iva,
      total_nota,
      factura,
      saldoDisponible,
    });

    try {
      validarMontosNota({
        tipo: nota.tipo,
        concepto_correccion: concepto,
        ...montos,
        factura,
        saldoDisponible,
      });
    } catch (err) {
      await client.query('ROLLBACK');
      return res.status(err.status || 400).json({ error: err.message });
    }

    const result = await client.query(
      `UPDATE notas_dbcr SET
        concepto_correccion=$1, descripcion_motivo=$2,
        subtotal=$3, total_iva=$4, total_nota=$5, observaciones=$6,
        updated_at=NOW()
       WHERE id=$7 AND cia_id=$8 RETURNING *`,
      [concepto, descripcion_motivo, montos.subtotal, montos.total_iva, montos.total_nota, observaciones,
        req.params.id, ciaId]
    );

    if (nota.tipo === '91') {
      await actualizarTotalNotasCredito(client, nota.factura_ref_id);
    }

    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.delete('/:id', async (req, res) => {
  const ciaId = getCiaId(req);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const current = await client.query(
      'SELECT * FROM notas_dbcr WHERE id = $1 AND cia_id = $2',
      [req.params.id, ciaId]
    );
    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Nota no encontrada' });
    }
    if (current.rows[0].estado !== 'borrador') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Solo se pueden eliminar notas en estado borrador' });
    }

    const facturaRefId = current.rows[0].factura_ref_id;
    const esCredito = current.rows[0].tipo === '91';
    await client.query('DELETE FROM notas_dbcr WHERE id = $1', [req.params.id]);
    if (esCredito && facturaRefId) {
      await actualizarTotalNotasCredito(client, facturaRefId);
    }

    await client.query('COMMIT');
    res.json({ message: 'Nota eliminada', id: parseInt(req.params.id, 10) });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.post('/:id/enviar', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const notaId = req.params.id;
  const { buildNotaXml } = require('../services/xml-builder');
  const { signXML } = require('../services/signer');
  const { createZipFromXml } = require('../services/packager');
  const { sendToDian } = require('../services/dian-client');

  try {
    const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
    if (ciaRes.rows.length === 0) return res.status(404).json({ error: 'CIA no encontrada' });
    const cia = ciaRes.rows[0];

    const notaRes = await pool.query('SELECT * FROM notas_dbcr WHERE id = $1 AND cia_id = $2', [notaId, ciaId]);
    if (notaRes.rows.length === 0) return res.status(404).json({ error: 'Nota no encontrada' });
    const nota = notaRes.rows[0];

    if (nota.estado === 'aprobada') {
      const simulada = String(nota.dian_status_message || '').includes('MODO DE PRUEBA');
      if (!simulada) {
        return res.status(400).json({ error: 'La nota ya fue aprobada por la DIAN' });
      }
      console.log(`[NOTA] Reenvío: nota ${nota.numero_completo} tenía aprobación simulada`);
    }

    const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2', [nota.factura_ref_id, ciaId]);
    if (facRes.rows.length === 0) {
      return res.status(400).json({ error: 'Factura de referencia no encontrada' });
    }
    const facturaRef = facRes.rows[0];

    const { getBogotaDateTime } = require('../services/signer');
    const { fecha: fechaBogota, hora: horaBogota } = getBogotaDateTime();

    let notaEnvio = {
      ...nota,
      fecha_emision: fechaBogota,
      hora_emision: horaBogota,
      factura_ref_numero: facturaRef.numero_completo || nota.factura_ref_numero,
      factura_ref_cufe: facturaRef.cufe || nota.factura_ref_cufe,
      factura_ref_fecha: facturaRef.fecha_emision || nota.factura_ref_fecha,
    };

    if (
      notaEnvio.tipo === '91'
      && facturaTieneIva(facturaRef)
    ) {
      const esperado = calcularValoresNotaDesdeFactura(facturaRef, notaEnvio.total_nota);
      const ivaActual = Number(notaEnvio.total_iva || 0);
      const incoherente = ivaActual <= 0
        || Math.abs(Number(notaEnvio.subtotal || 0) - esperado.subtotal) > 0.01
        || Math.abs(ivaActual - esperado.total_iva) > 0.01;
      if (incoherente) {
        notaEnvio = { ...notaEnvio, ...esperado };
        console.log('[NOTA] IVA recalculado desde factura referencia:', esperado);
      }
    }

    if (!notaEnvio.factura_ref_cufe) {
      return res.status(400).json({
        error: 'La factura de referencia no tiene CUFE. Solo se puede anular una factura aprobada por la DIAN.',
      });
    }

    if (facturaRef.estado !== 'aprobada') {
      return res.status(400).json({
        error: 'La factura de referencia debe estar aprobada por la DIAN antes de enviar la nota.',
      });
    }

    await pool.query(
      `UPDATE notas_dbcr SET
        fecha_emision=$1, hora_emision=$2,
        factura_ref_numero=$3, factura_ref_cufe=$4, factura_ref_fecha=$5,
        subtotal=$6, total_iva=$7, total_nota=$8, updated_at=NOW()
       WHERE id=$9`,
      [
        notaEnvio.fecha_emision, notaEnvio.hora_emision,
        notaEnvio.factura_ref_numero, notaEnvio.factura_ref_cufe, notaEnvio.factura_ref_fecha,
        notaEnvio.subtotal, notaEnvio.total_iva, notaEnvio.total_nota,
        notaId,
      ]
    );

    const resolucionDian = await obtenerResolucionDianNota(
      pool, ciaId, nota.sede_id, nota.tipo, nota.resolucion_id, nota.factura_ref_id
    );
    if (!resolucionDian?.clave_tecnica) {
      return res.status(400).json({
        error: 'No hay resolución DIAN con clave técnica en la sede. Configure la resolución de facturación (la de la factura referencia sirve). El consecutivo de la nota es independiente.',
      });
    }

    let sede = null;
    if (nota.sede_id) {
      const sedeRes = await pool.query('SELECT * FROM sedes WHERE id = $1', [nota.sede_id]);
      if (sedeRes.rows.length > 0) sede = sedeRes.rows[0];
    }

    console.log(`[NOTA] Generando XML para nota ${nota.numero_completo} (consecutivo propio)`);
    const xmlInput = buildNotaXml({ cia, sede, resolucion: resolucionDian, nota: notaEnvio, facturaRef });

    const timestamp = Date.now();
    const logsDir = cia.ruta_xml_recibidos || path.join(__dirname, '..', 'logs');
    if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
    const inputPath = path.join(logsDir, `${timestamp}_nota_input.xml`);
    fs.writeFileSync(inputPath, xmlInput, 'utf8');

    console.log('[NOTA] Firmando XML...');
    const ciaForSign = {
      ...cia,
      clave_tecnica: resolucionDian.clave_tecnica,
      pin_software: cia.clave_tecnica,
    };
    const signedXml = await signXML(xmlInput, ciaForSign);

    const firmadosDir = cia.ruta_xml_firmados || path.join(__dirname, '..', 'firmados');
    if (!fs.existsSync(firmadosDir)) fs.mkdirSync(firmadosDir, { recursive: true });
    const signedPath = path.join(firmadosDir, `${timestamp}_nota_signed.xml`);
    fs.writeFileSync(signedPath, signedXml, 'utf8');

    console.log('[NOTA] Creando ZIP...');
    const zipBuffer = await createZipFromXml(signedXml, timestamp);

    console.log('[NOTA] Enviando a DIAN...');
    const dianResponse = await sendToDian(zipBuffer, cia);

    const responsePath = path.join(logsDir, `${timestamp}_nota_response.xml`);
    const rawStr = typeof dianResponse.rawResponse === 'string'
      ? dianResponse.rawResponse
      : JSON.stringify(dianResponse.rawResponse, null, 2);
    fs.writeFileSync(responsePath, rawStr, 'utf8');

    const isApproved = dianResponse.statusCode === '00';
    const newEstado = isApproved ? 'aprobada' : (dianResponse.statusCode === '999' ? 'rechazada' : 'enviada');
    const cude = signedXml.match(/<cbc:UUID[^>]*>([^<]+)<\/cbc:UUID>/)?.[1]?.trim()
      || signedXml.match(/cbc:UUID[^>]*>([^<]+)/)?.[1]?.trim()
      || null;
    const { qrText, qrUrl } = extractQrFromSignedXml(signedXml);
    const envioEnd = Date.now();

    const erroresJson = dianResponse.errorMessages ? JSON.stringify(dianResponse.errorMessages) : null;

    try {
      await pool.query(
        `UPDATE notas_dbcr SET
          estado=$1, cude=$2, dian_status_code=$3, dian_status_message=$4,
          dian_zip_key=$5, resolucion_id=$6, dian_is_valid=$7, dian_errores=$8,
          xml_input_path=$9, xml_signed_path=$10, xml_response_path=$11,
          updated_at=NOW()
         WHERE id=$12`,
        [
          newEstado, cude || qrText,
          dianResponse.statusCode, dianResponse.statusMessage,
          dianResponse.zipKey || null, resolucionDian.id,
          dianResponse.isValid || false, erroresJson,
          inputPath, signedPath, responsePath,
          notaId,
        ]
      );
    } catch (updErr) {
      if (!String(updErr.message).includes('dian_errores') && !String(updErr.message).includes('dian_is_valid')) {
        throw updErr;
      }
      await pool.query(
        `UPDATE notas_dbcr SET
          estado=$1, cude=$2, dian_status_code=$3, dian_status_message=$4,
          dian_zip_key=$5, resolucion_id=$6,
          xml_input_path=$7, xml_signed_path=$8, xml_response_path=$9,
          updated_at=NOW()
         WHERE id=$10`,
        [
          newEstado, cude || qrText,
          dianResponse.statusCode, dianResponse.statusMessage,
          dianResponse.zipKey || null, resolucionDian.id,
          inputPath, signedPath, responsePath,
          notaId,
        ]
      );
    }

    if (nota.tipo === '91' && nota.factura_ref_id) {
      await actualizarTotalNotasCredito(pool, nota.factura_ref_id);
    }

    let pdfPath = null;
    let pdfBuffer = null;
    let emailResult = null;
    if (isApproved) {
      try {
        const pdfCtx = await loadNotaPdfContext(ciaId, notaId);
        if (pdfCtx) {
          pdfCtx.qrUrl = qrUrl || pdfCtx.qrUrl;
          pdfCtx.nota = { ...pdfCtx.nota, cude: cude || qrText, estado: newEstado, xml_signed_path: signedPath };
          const pdfResult = await generateAndSaveNotaPdf(pdfCtx);
          pdfPath = pdfResult.filePath;
          pdfBuffer = pdfResult.buffer;
          await pool.query('UPDATE notas_dbcr SET pdf_path = $1 WHERE id = $2', [pdfPath, notaId]);
          console.log(`[NOTA] PDF generado: ${pdfPath}`);
        }
      } catch (pdfErr) {
        console.warn('[NOTA] PDF no generado:', pdfErr.message);
      }
    }

    if (isApproved) {
      try {
        const notaUpdated = await pool.query('SELECT * FROM notas_dbcr WHERE id = $1', [notaId]);
        const facRef = facturaRef;
        emailResult = await sendNotaEmail({
          ciaId,
          cia,
          nota: { ...notaUpdated.rows[0], xml_signed_path: signedPath },
          facturaRef: facRef,
          pdfPath,
          pdfBuffer,
        });
        if (emailResult.sent) {
          console.log(`[NOTA] Correo enviado a ${emailResult.destinatario}`);
        } else if (emailResult.skipped) {
          console.log(`[NOTA] Correo omitido: ${emailResult.reason}`);
        } else {
          console.warn(`[NOTA] Correo falló: ${emailResult.error}`);
        }
      } catch (emailErr) {
        console.warn('[NOTA] Error en envío de correo:', emailErr.message);
        emailResult = { sent: false, error: emailErr.message };
      }
    }

    await pool.query(
      `INSERT INTO dian_log (cia_id, nota_id, tipo_documento, numero_completo,
        estado, status_code, status_message, cufe_cude, zip_key, is_valid, errores,
        xml_input_path, xml_signed_path, xml_response_path, duracion_ms)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        ciaId, notaId, nota.tipo, nota.numero_completo,
        newEstado, dianResponse.statusCode, dianResponse.statusMessage,
        cude, dianResponse.zipKey || null, dianResponse.isValid || false,
        dianResponse.errorMessages ? JSON.stringify(dianResponse.errorMessages) : null,
        inputPath, signedPath, responsePath, envioEnd - timestamp,
      ]
    );

    const updated = await pool.query('SELECT * FROM notas_dbcr WHERE id = $1', [notaId]);

    res.json({
      aprobada: isApproved,
      codigo: dianResponse.statusCode,
      mensaje: dianResponse.statusMessage,
      nota: updated.rows[0],
      errores: dianResponse.errorMessages || null,
      pdf_generado: !!pdfPath,
      email_enviado: emailResult?.sent || false,
      email_destinatario: emailResult?.destinatario || null,
      email_error: emailResult?.error || emailResult?.reason || null,
    });
  } catch (err) {
    console.error('[NOTA] Error en envío:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
