const fs = require('fs');
const path = require('path');
const dns = require('dns');
const nodemailer = require('nodemailer');
const pool = require('../db/pool');

if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatMoney(val) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(parseFloat(val || 0));
}

function formatDate(d) {
  if (!d) return '';
  const s = d instanceof Date ? d.toISOString().split('T')[0] : String(d).split('T')[0];
  const [y, m, day] = s.split('-');
  return `${day}/${m}/${y}`;
}

async function loadEmailConfig(ciaId) {
  const res = await pool.query(
    'SELECT * FROM email_config WHERE cia_id = $1 AND activo = true',
    [ciaId]
  );
  return res.rows[0] || null;
}

function createTransporter(config) {
  const port = parseInt(config.smtp_port || 587, 10);
  // 465 = SSL directo; 587 = STARTTLS (secure debe ser false)
  const secure = port === 465 ? true : port === 587 ? false : !!config.smtp_secure;

  return nodemailer.createTransport({
    host: config.smtp_host,
    port,
    secure,
    auth: {
      user: config.smtp_user,
      pass: config.smtp_password,
    },
    tls: { rejectUnauthorized: false },
    lookup: (hostname, _opts, callback) => {
      dns.lookup(hostname, { family: 4 }, callback);
    },
  });
}

function buildInvoiceEmailHtml({ cia, factura }) {
  const ambienteNote = cia.ambiente_dian !== 'produccion'
    ? '<p style="color:#b45309;font-size:12px"><em>Documento emitido en ambiente de habilitación DIAN.</em></p>'
    : '';

  return `
    <div style="font-family:Arial,sans-serif;color:#333;max-width:600px">
      <p>Estimado(a) <strong>${factura.cliente_razon_social || 'cliente'}</strong>,</p>
      <p>Adjuntamos la factura electrónica de venta emitida por <strong>${cia.razon_social}</strong>.</p>
      <table style="border-collapse:collapse;margin:16px 0;font-size:14px">
        <tr><td style="padding:4px 12px 4px 0"><strong>Número:</strong></td><td>${factura.numero_completo}</td></tr>
        <tr><td style="padding:4px 12px 4px 0"><strong>Fecha:</strong></td><td>${formatDate(factura.fecha_emision)}</td></tr>
        <tr><td style="padding:4px 12px 4px 0"><strong>Total:</strong></td><td>${formatMoney(factura.total_factura)}</td></tr>
        ${factura.cufe ? `<tr><td style="padding:4px 12px 4px 0;vertical-align:top"><strong>CUFE:</strong></td><td style="word-break:break-all;font-size:11px">${factura.cufe}</td></tr>` : ''}
      </table>
      <p>En el archivo adjunto encontrará la representación gráfica con código QR para consulta en el catálogo de la DIAN.</p>
      ${ambienteNote}
      <p style="font-size:12px;color:#666">Este correo fue generado automáticamente. Por favor no responda a este mensaje.</p>
    </div>
  `;
}

function buildAttachments({ factura, pdfPath, pdfBuffer }) {
  const attachments = [];
  const pdfFilename = `${factura.numero_completo || 'factura'}.pdf`;

  if (pdfBuffer) {
    attachments.push({ filename: pdfFilename, content: pdfBuffer, contentType: 'application/pdf' });
  } else if (pdfPath && fs.existsSync(pdfPath)) {
    attachments.push({ filename: pdfFilename, path: pdfPath, contentType: 'application/pdf' });
  }

  if (factura.xml_signed_path && fs.existsSync(factura.xml_signed_path)) {
    attachments.push({
      filename: `${factura.numero_completo || 'factura'}.xml`,
      path: factura.xml_signed_path,
      contentType: 'application/xml',
    });
  }

  return attachments;
}

async function logEmail({ ciaId, facturaId, notaId, destinatario, asunto, estado, error }) {
  await pool.query(
    `INSERT INTO email_log (cia_id, factura_id, nota_id, destinatario, asunto, estado, error)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [ciaId, facturaId || null, notaId || null, destinatario, asunto, estado, error || null]
  );
}

async function updateFacturaEmailStatus(facturaId, { sent, error }) {
  if (sent) {
    await pool.query(
      'UPDATE factura_encabezado SET email_enviado_at = NOW(), email_error = NULL, updated_at = NOW() WHERE id = $1',
      [facturaId]
    );
  } else if (error) {
    await pool.query(
      'UPDATE factura_encabezado SET email_error = $1, updated_at = NOW() WHERE id = $2',
      [error.substring(0, 500), facturaId]
    );
  }
}

/**
 * Envía la factura por correo al cliente.
 * @returns {Promise<{ sent: boolean, skipped?: boolean, reason?: string, destinatario?: string, error?: string }>}
 */
async function sendInvoiceEmail({ ciaId, cia, factura, pdfPath, pdfBuffer }) {
  const destinatario = (factura.cliente_email || '').trim().toLowerCase();
  if (!destinatario) {
    return { sent: false, skipped: true, reason: 'El cliente no tiene email registrado' };
  }
  if (!EMAIL_RE.test(destinatario)) {
    return { sent: false, skipped: true, reason: 'Email del cliente no es válido' };
  }

  const config = await loadEmailConfig(ciaId);
  if (!config) {
    return { sent: false, skipped: true, reason: 'No hay configuración SMTP activa para la empresa' };
  }

  const attachments = buildAttachments({ factura, pdfPath, pdfBuffer });
  if (!attachments.some((a) => a.contentType === 'application/pdf')) {
    return { sent: false, skipped: true, reason: 'No hay PDF disponible para adjuntar' };
  }

  const asunto = `Factura electrónica ${factura.numero_completo} — ${cia.razon_social}`;
  const fromName = config.from_name || cia.razon_social || 'Facturación';
  const mailOptions = {
    from: `"${fromName}" <${config.from_email}>`,
    to: destinatario,
    subject: asunto,
    html: buildInvoiceEmailHtml({ cia, factura }),
    attachments,
  };

  try {
    const transporter = createTransporter(config);
    await transporter.sendMail(mailOptions);
    await logEmail({ ciaId, facturaId: factura.id, destinatario, asunto, estado: 'enviado' });
    await updateFacturaEmailStatus(factura.id, { sent: true });
    console.log(`[EMAIL] Factura ${factura.numero_completo} enviada a ${destinatario}`);
    return { sent: true, destinatario };
  } catch (err) {
    const msg = err.message || 'Error desconocido';
    console.error(`[EMAIL] Error enviando factura ${factura.numero_completo}:`, msg);
    await logEmail({ ciaId, facturaId: factura.id, destinatario, asunto, estado: 'error', error: msg });
    await updateFacturaEmailStatus(factura.id, { error: msg });
    return { sent: false, destinatario, error: msg };
  }
}

/** Envía correo de prueba (configuración SMTP). */
async function sendTestEmail(ciaId, toEmail) {
  const config = await loadEmailConfig(ciaId);
  if (!config) throw new Error('No hay configuración SMTP activa');

  const destinatario = (toEmail || config.from_email).trim();
  if (!EMAIL_RE.test(destinatario)) throw new Error('Email de destino no válido');

  const transporter = createTransporter(config);
  const fromName = config.from_name || 'SION Facturación';
  await transporter.sendMail({
    from: `"${fromName}" <${config.from_email}>`,
    to: destinatario,
    subject: 'Prueba de correo — SION Facturación',
    html: '<p>Configuración SMTP correcta. Este es un mensaje de prueba.</p>',
  });

  await logEmail({
    ciaId,
    facturaId: null,
    destinatario,
    asunto: 'Prueba de correo — SION Facturación',
    estado: 'enviado',
  });

  return { sent: true, destinatario };
}

function buildNotaEmailHtml({ cia, nota, facturaRef }) {
  const tipoNombre = nota.tipo === '92' ? 'nota débito' : 'nota crédito';
  const ambienteNote = cia.ambiente_dian !== 'produccion'
    ? '<p style="color:#b45309;font-size:12px"><em>Documento emitido en ambiente de habilitación DIAN.</em></p>'
    : '';

  return `
    <div style="font-family:Arial,sans-serif;color:#333;max-width:600px">
      <p>Estimado(a) <strong>${nota.cliente_razon_social || facturaRef?.cliente_razon_social || 'cliente'}</strong>,</p>
      <p>Adjuntamos la ${tipoNombre} electrónica emitida por <strong>${cia.razon_social}</strong>.</p>
      <table style="border-collapse:collapse;margin:16px 0;font-size:14px">
        <tr><td style="padding:4px 12px 4px 0"><strong>Número:</strong></td><td>${nota.numero_completo}</td></tr>
        <tr><td style="padding:4px 12px 4px 0"><strong>Fecha:</strong></td><td>${formatDate(nota.fecha_emision)}</td></tr>
        <tr><td style="padding:4px 12px 4px 0"><strong>Factura ref.:</strong></td><td>${nota.factura_ref_numero || facturaRef?.numero_completo || '—'}</td></tr>
        <tr><td style="padding:4px 12px 4px 0"><strong>Total:</strong></td><td>${formatMoney(nota.total_nota)}</td></tr>
        ${nota.cude ? `<tr><td style="padding:4px 12px 4px 0;vertical-align:top"><strong>CUDE:</strong></td><td style="word-break:break-all;font-size:11px">${nota.cude}</td></tr>` : ''}
      </table>
      <p>En el archivo adjunto encontrará la representación gráfica con código QR para consulta en el catálogo de la DIAN.</p>
      ${ambienteNote}
      <p style="font-size:12px;color:#666">Este correo fue generado automáticamente. Por favor no responda a este mensaje.</p>
    </div>
  `;
}

function buildNotaAttachments({ nota, pdfPath, pdfBuffer }) {
  const attachments = [];
  const pdfFilename = `${nota.numero_completo || 'nota'}.pdf`;

  if (pdfBuffer) {
    attachments.push({ filename: pdfFilename, content: pdfBuffer, contentType: 'application/pdf' });
  } else if (pdfPath && fs.existsSync(pdfPath)) {
    attachments.push({ filename: pdfFilename, path: pdfPath, contentType: 'application/pdf' });
  }

  if (nota.xml_signed_path && fs.existsSync(nota.xml_signed_path)) {
    attachments.push({
      filename: `${nota.numero_completo || 'nota'}.xml`,
      path: nota.xml_signed_path,
      contentType: 'application/xml',
    });
  }

  return attachments;
}

async function updateNotaEmailStatus(notaId, { sent, error }) {
  if (sent) {
    await pool.query(
      'UPDATE notas_dbcr SET email_enviado_at = NOW(), email_error = NULL, updated_at = NOW() WHERE id = $1',
      [notaId]
    );
  } else if (error) {
    await pool.query(
      'UPDATE notas_dbcr SET email_error = $1, updated_at = NOW() WHERE id = $2',
      [error.substring(0, 500), notaId]
    );
  }
}

/**
 * Envía la nota crédito/débito por correo al cliente (email de la factura de referencia).
 */
async function sendNotaEmail({ ciaId, cia, nota, facturaRef, pdfPath, pdfBuffer }) {
  const destinatario = (facturaRef?.cliente_email || '').trim().toLowerCase();
  if (!destinatario) {
    return { sent: false, skipped: true, reason: 'El cliente no tiene email registrado en la factura de referencia' };
  }
  if (!EMAIL_RE.test(destinatario)) {
    return { sent: false, skipped: true, reason: 'Email del cliente no es válido' };
  }

  const config = await loadEmailConfig(ciaId);
  if (!config) {
    return { sent: false, skipped: true, reason: 'No hay configuración SMTP activa para la empresa' };
  }

  const attachments = buildNotaAttachments({ nota, pdfPath, pdfBuffer });
  if (!attachments.some((a) => a.contentType === 'application/pdf')) {
    return { sent: false, skipped: true, reason: 'No hay PDF disponible para adjuntar' };
  }

  const tipoNombre = nota.tipo === '92' ? 'Nota débito' : 'Nota crédito';
  const asunto = `${tipoNombre} electrónica ${nota.numero_completo} — ${cia.razon_social}`;
  const fromName = config.from_name || cia.razon_social || 'Facturación';
  const mailOptions = {
    from: `"${fromName}" <${config.from_email}>`,
    to: destinatario,
    subject: asunto,
    html: buildNotaEmailHtml({ cia, nota, facturaRef }),
    attachments,
  };

  try {
    const transporter = createTransporter(config);
    await transporter.sendMail(mailOptions);
    await logEmail({ ciaId, notaId: nota.id, destinatario, asunto, estado: 'enviado' });
    await updateNotaEmailStatus(nota.id, { sent: true });
    console.log(`[EMAIL] Nota ${nota.numero_completo} enviada a ${destinatario}`);
    return { sent: true, destinatario };
  } catch (err) {
    const msg = err.message || 'Error desconocido';
    console.error(`[EMAIL] Error enviando nota ${nota.numero_completo}:`, msg);
    await logEmail({ ciaId, notaId: nota.id, destinatario, asunto, estado: 'error', error: msg });
    await updateNotaEmailStatus(nota.id, { error: msg });
    return { sent: false, destinatario, error: msg };
  }
}

module.exports = {
  loadEmailConfig,
  sendInvoiceEmail,
  sendNotaEmail,
  sendTestEmail,
  createTransporter,
};
