const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { getPdfDir } = require('./invoice-pdf');
const { buildQrCatalogUrl } = require('../utils/dian-qr');
const { CONCEPTO_LABELS } = require('../utils/notaConceptos');

function formatMoney(val) {
  const n = parseFloat(val || 0);
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

function formatDate(d) {
  if (!d) return '';
  const s = d instanceof Date ? d.toISOString().split('T')[0] : String(d).split('T')[0];
  const [y, m, day] = s.split('-');
  return `${day}/${m}/${y}`;
}

function resolveLogoPath(logoPath) {
  if (!logoPath) return null;
  const candidates = [
    logoPath,
    path.isAbsolute(logoPath) ? logoPath : path.join(process.cwd(), logoPath),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function conceptoLabel(nota) {
  if (nota.tipo === '92' && nota.concepto_correccion === '2') return '—';
  return CONCEPTO_LABELS[nota.concepto_correccion] || nota.concepto_correccion || '—';
}

/**
 * Genera el PDF de representación gráfica de nota crédito/débito.
 * @returns {Promise<{ buffer: Buffer, filePath: null }>}
 */
async function generateNotaPdf({ cia, sede, resolucion, nota, facturaRef, qrUrl }) {
  const esDebito = nota.tipo === '92';
  const titulo = esDebito
    ? 'NOTA DÉBITO ELECTRÓNICA DE FACTURA DE VENTA'
    : 'NOTA CRÉDITO ELECTRÓNICA DE FACTURA DE VENTA';
  const catalogUrl = qrUrl || buildQrCatalogUrl(nota.cude, cia.ambiente_dian || 'habilitacion');

  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'LETTER', margin: 40 });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), filePath: null }));
      doc.on('error', reject);

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      let y = doc.page.margins.top;

      const logo = resolveLogoPath(cia.logo_path);
      if (logo) {
        try {
          doc.image(logo, doc.page.margins.left, y, { width: 70, height: 70, fit: [70, 70] });
        } catch { /* ignore bad image */ }
      }

      const headerX = logo ? doc.page.margins.left + 80 : doc.page.margins.left;
      doc.font('Helvetica-Bold').fontSize(11).text(cia.razon_social || '', headerX, y, { width: pageWidth - 80 });
      y = doc.y + 2;
      doc.font('Helvetica').fontSize(9)
        .text(`NIT ${cia.nit}${cia.digito_verificacion ? `-${cia.digito_verificacion}` : ''}`, headerX, y);
      y = doc.y + 2;
      if (sede?.direccion) {
        doc.text(sede.direccion, headerX, y, { width: pageWidth - 80 });
        y = doc.y + 2;
      }
      if (sede?.ciudad || sede?.telefono) {
        const loc = [sede?.ciudad, sede?.departamento].filter(Boolean).join(', ');
        doc.text([loc, sede?.telefono ? `Tel: ${sede.telefono}` : ''].filter(Boolean).join(' · '), headerX, y);
        y = doc.y + 2;
      }
      if (sede?.email) doc.text(sede.email, headerX, y);

      y = Math.max(y + 12, doc.page.margins.top + 78);

      doc.font('Helvetica-Bold').fontSize(13)
        .text(titulo, doc.page.margins.left, y, { align: 'center', width: pageWidth });
      y = doc.y + 8;

      if (cia.ambiente_dian !== 'produccion') {
        doc.font('Helvetica-Oblique').fontSize(8).fillColor('#b45309')
          .text('Documento generado en ambiente de habilitación — sin validez fiscal', doc.page.margins.left, y, { align: 'center', width: pageWidth });
        doc.fillColor('#000000');
        y = doc.y + 6;
      }
      if (cia.send_to_dian === false) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#92400e')
          .text('MODO DEMOSTRACIÓN — No enviado a la DIAN', doc.page.margins.left, y, { align: 'center', width: pageWidth });
        doc.fillColor('#000000');
        y = doc.y + 6;
      }

      const boxH = 52;
      doc.rect(doc.page.margins.left, y, pageWidth, boxH).stroke('#cccccc');
      doc.font('Helvetica-Bold').fontSize(10)
        .text(`No. ${nota.numero_completo}`, doc.page.margins.left + 10, y + 8);
      doc.font('Helvetica').fontSize(9)
        .text(`Fecha emisión: ${formatDate(nota.fecha_emision)} ${String(nota.hora_emision || '').substring(0, 5)}`, doc.page.margins.left + 10, y + 24);
      if (resolucion) {
        doc.text(
          `Resolución DIAN ${resolucion.nro_resolucion} · Prefijo ${resolucion.prefijo} del ${resolucion.nro_inicial} al ${resolucion.nro_final}`,
          doc.page.margins.left + 10, y + 36, { width: pageWidth - 20 }
        );
      }
      y += boxH + 14;

      doc.font('Helvetica-Bold').fontSize(10).text('ADQUIRIENTE', doc.page.margins.left, y);
      y = doc.y + 4;
      doc.font('Helvetica').fontSize(9)
        .text(nota.cliente_razon_social || facturaRef?.cliente_razon_social || '', doc.page.margins.left, y)
        .text(`NIT ${nota.cliente_nit || facturaRef?.cliente_nit || ''}`, doc.page.margins.left, doc.y + 2);
      const clienteEmail = facturaRef?.cliente_email;
      if (clienteEmail) doc.text(clienteEmail, doc.page.margins.left, doc.y + 2);
      if (facturaRef?.cliente_direccion) doc.text(facturaRef.cliente_direccion, doc.page.margins.left, doc.y + 2);
      y = doc.y + 14;

      const refBoxH = 44;
      doc.rect(doc.page.margins.left, y, pageWidth, refBoxH).stroke('#cccccc');
      doc.font('Helvetica-Bold').fontSize(9).text('FACTURA DE REFERENCIA', doc.page.margins.left + 10, y + 8);
      doc.font('Helvetica').fontSize(9)
        .text(`No. ${nota.factura_ref_numero || facturaRef?.numero_completo || '—'}`, doc.page.margins.left + 10, y + 22)
        .text(`Fecha: ${formatDate(nota.factura_ref_fecha || facturaRef?.fecha_emision)}`, doc.page.margins.left + 10, y + 34);
      y += refBoxH + 14;

      doc.font('Helvetica-Bold').fontSize(10).text('CONCEPTO DE CORRECCIÓN', doc.page.margins.left, y);
      y = doc.y + 4;
      doc.font('Helvetica').fontSize(9).text(conceptoLabel(nota), doc.page.margins.left, y);
      if (nota.descripcion_motivo) {
        y = doc.y + 4;
        doc.text(nota.descripcion_motivo, doc.page.margins.left, y, { width: pageWidth });
      }
      y = doc.y + 16;

      const totalsX = doc.page.margins.left + pageWidth - 220;
      doc.font('Helvetica').fontSize(9);
      doc.text('Subtotal:', totalsX, y, { width: 100, align: 'right' });
      doc.text(formatMoney(nota.subtotal), totalsX + 105, y, { width: 110, align: 'right' });
      y += 14;
      doc.text('IVA:', totalsX, y, { width: 100, align: 'right' });
      doc.text(formatMoney(nota.total_iva), totalsX + 105, y, { width: 110, align: 'right' });
      y += 16;
      doc.font('Helvetica-Bold').fontSize(11);
      doc.text('TOTAL NOTA:', totalsX, y, { width: 100, align: 'right' });
      doc.text(formatMoney(nota.total_nota), totalsX + 105, y, { width: 110, align: 'right' });
      y += 28;

      if (y > doc.page.height - 160) {
        doc.addPage();
        y = doc.page.margins.top;
      }

      doc.font('Helvetica-Bold').fontSize(9).text('CUDE:', doc.page.margins.left, y);
      y = doc.y + 2;
      if (nota.cude) {
        doc.font('Helvetica').fontSize(7)
          .text(nota.cude, doc.page.margins.left, y, { width: pageWidth - 120 });
      } else {
        doc.font('Helvetica-Oblique').fontSize(8).text('Pendiente — envíe la nota a la DIAN', doc.page.margins.left, y);
      }

      if (catalogUrl) {
        try {
          const qrBuffer = await QRCode.toBuffer(catalogUrl, { width: 110, margin: 1, errorCorrectionLevel: 'M' });
          const qrX = doc.page.margins.left + pageWidth - 110;
          const qrY = y - 4;
          doc.image(qrBuffer, qrX, qrY, { width: 100, height: 100 });
          doc.font('Helvetica').fontSize(7)
            .text('Consulte en el catálogo DIAN', qrX, qrY + 102, { width: 100, align: 'center' });
        } catch (err) {
          console.warn('[PDF-NOTA] No se pudo generar QR:', err.message);
        }
      }

      y = Math.max(doc.y + 20, y + 110);
      doc.font('Helvetica').fontSize(7).fillColor('#666666')
        .text(
          'Representación gráfica de nota electrónica. Escanee el código QR para verificar el documento en el catálogo de la DIAN.',
          doc.page.margins.left, y, { width: pageWidth, align: 'center' }
        );

      if (nota.observaciones) {
        y = doc.y + 10;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8).text('Observaciones:', doc.page.margins.left, y);
        doc.font('Helvetica').text(nota.observaciones, doc.page.margins.left, doc.y + 2, { width: pageWidth });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function generateAndSaveNotaPdf(ctx) {
  const { cia, nota } = ctx;
  const { buffer } = await generateNotaPdf(ctx);
  const pdfDir = getPdfDir(cia.nit);
  const safeName = `${(nota.numero_completo || nota.id).replace(/[^\w.-]/g, '_')}.pdf`;
  const filePath = path.join(pdfDir, safeName);
  fs.writeFileSync(filePath, buffer);
  return { buffer, filePath };
}

module.exports = { generateNotaPdf, generateAndSaveNotaPdf };
