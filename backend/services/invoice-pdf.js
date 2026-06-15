const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { getClientDir } = require('./directory-manager');
const { buildQrCatalogUrl } = require('../utils/dian-qr');

const TIPO_DOC_LABELS = {
  '01': 'Factura de venta',
  '02': 'Factura de exportación',
  '13': 'Cédula de ciudadanía',
  '31': 'NIT',
  '22': 'Cédula de extranjería',
};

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

function getPdfDir(nit) {
  const dir = path.join(getClientDir(nit), 'pdf');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Genera el PDF de representación gráfica de la factura.
 * @returns {Promise<{ buffer: Buffer, filePath: string|null }>}
 */
async function generateInvoicePdf({ cia, sede, resolucion, factura, detalle, qrUrl }) {
  const catalogUrl = qrUrl || buildQrCatalogUrl(factura.cufe, cia.ambiente_dian || 'habilitacion');

  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'LETTER', margin: 40 });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), filePath: null }));
      doc.on('error', reject);

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      let y = doc.page.margins.top;

      // Logo + emisor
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

      // Título factura
      doc.font('Helvetica-Bold').fontSize(14)
        .text('FACTURA ELECTRÓNICA DE VENTA', doc.page.margins.left, y, { align: 'center', width: pageWidth });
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

      // Caja número / fecha
      const boxH = 52;
      doc.rect(doc.page.margins.left, y, pageWidth, boxH).stroke('#cccccc');
      doc.font('Helvetica-Bold').fontSize(10)
        .text(`No. ${factura.numero_completo}`, doc.page.margins.left + 10, y + 8);
      doc.font('Helvetica').fontSize(9)
        .text(`Fecha emisión: ${formatDate(factura.fecha_emision)} ${String(factura.hora_emision || '').substring(0, 5)}`, doc.page.margins.left + 10, y + 24);
      if (resolucion) {
        doc.text(
          `Resolución DIAN ${resolucion.nro_resolucion} · Prefijo ${resolucion.prefijo} del ${resolucion.nro_inicial} al ${resolucion.nro_final}`,
          doc.page.margins.left + 10, y + 36, { width: pageWidth - 20 }
        );
      }
      y += boxH + 14;

      // Cliente
      doc.font('Helvetica-Bold').fontSize(10).text('ADQUIRIENTE', doc.page.margins.left, y);
      y = doc.y + 4;
      const clienteDoc = `${TIPO_DOC_LABELS[factura.cliente_tipo_doc] || 'Doc.'} ${factura.cliente_nit}${factura.cliente_dv ? `-${factura.cliente_dv}` : ''}`;
      doc.font('Helvetica').fontSize(9)
        .text(factura.cliente_razon_social || '', doc.page.margins.left, y)
        .text(clienteDoc, doc.page.margins.left, doc.y + 2);
      if (factura.cliente_direccion) doc.text(factura.cliente_direccion, doc.page.margins.left, doc.y + 2);
      const cliLoc = [factura.cliente_ciudad, factura.cliente_departamento].filter(Boolean).join(', ');
      if (cliLoc) doc.text(cliLoc, doc.page.margins.left, doc.y + 2);
      if (factura.cliente_email) doc.text(factura.cliente_email, doc.page.margins.left, doc.y + 2);
      y = doc.y + 14;

      // Tabla detalle
      const cols = [
        { label: '#', w: 24, align: 'center' },
        { label: 'Código', w: 55 },
        { label: 'Descripción', w: pageWidth - 24 - 55 - 55 - 65 - 65 - 65 },
        { label: 'Cant.', w: 55, align: 'right' },
        { label: 'Precio', w: 65, align: 'right' },
        { label: 'IVA', w: 65, align: 'right' },
        { label: 'Total', w: 65, align: 'right' },
      ];

      const tableTop = y;
      let x = doc.page.margins.left;
      doc.font('Helvetica-Bold').fontSize(8);
      for (const col of cols) {
        doc.text(col.label, x + 2, tableTop, { width: col.w - 4, align: col.align || 'left' });
        x += col.w;
      }
      doc.moveTo(doc.page.margins.left, tableTop + 14)
        .lineTo(doc.page.margins.left + pageWidth, tableTop + 14).stroke('#333333');
      y = tableTop + 18;

      doc.font('Helvetica').fontSize(8);
      for (const item of detalle) {
        if (y > doc.page.height - 180) {
          doc.addPage();
          y = doc.page.margins.top;
        }
        x = doc.page.margins.left;
        const row = [
          String(item.linea),
          item.codigo || '',
          item.descripcion || '',
          String(parseFloat(item.cantidad || 0)),
          formatMoney(item.precio_unitario),
          formatMoney(item.iva_valor),
          formatMoney(item.total_linea),
        ];
        let rowH = 14;
        for (let i = 0; i < cols.length; i++) {
          const h = doc.heightOfString(row[i], { width: cols[i].w - 4 });
          rowH = Math.max(rowH, h + 4);
        }
        x = doc.page.margins.left;
        for (let i = 0; i < cols.length; i++) {
          doc.text(row[i], x + 2, y, { width: cols[i].w - 4, align: cols[i].align || 'left' });
          x += cols[i].w;
        }
        y += rowH;
      }

      y += 8;
      doc.moveTo(doc.page.margins.left, y).lineTo(doc.page.margins.left + pageWidth, y).stroke('#cccccc');
      y += 10;

      // Totales
      const totalsX = doc.page.margins.left + pageWidth - 220;
      doc.font('Helvetica').fontSize(9);
      const subtotal = formatMoney(factura.subtotal);
      const iva = formatMoney(factura.total_iva);
      const total = formatMoney(factura.total_factura);
      doc.text('Subtotal:', totalsX, y, { width: 100, align: 'right' });
      doc.text(subtotal, totalsX + 105, y, { width: 110, align: 'right' });
      y += 14;
      doc.text('IVA:', totalsX, y, { width: 100, align: 'right' });
      doc.text(iva, totalsX + 105, y, { width: 110, align: 'right' });
      y += 16;
      doc.font('Helvetica-Bold').fontSize(11);
      doc.text('TOTAL:', totalsX, y, { width: 100, align: 'right' });
      doc.text(total, totalsX + 105, y, { width: 110, align: 'right' });
      y += 28;

      // CUFE + QR
      if (y > doc.page.height - 160) {
        doc.addPage();
        y = doc.page.margins.top;
      }

      doc.font('Helvetica-Bold').fontSize(9).text('CUFE:', doc.page.margins.left, y);
      y = doc.y + 2;
      if (factura.cufe) {
        doc.font('Helvetica').fontSize(7)
          .text(factura.cufe, doc.page.margins.left, y, { width: pageWidth - 120 });
      } else {
        doc.font('Helvetica-Oblique').fontSize(8).text('Pendiente — envíe la factura a la DIAN', doc.page.margins.left, y);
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
          console.warn('[PDF] No se pudo generar QR:', err.message);
        }
      }

      y = Math.max(doc.y + 20, y + 110);
      doc.font('Helvetica').fontSize(7).fillColor('#666666')
        .text(
          'Representación gráfica de factura electrónica. Escanee el código QR para verificar el documento en el catálogo de la DIAN.',
          doc.page.margins.left, y, { width: pageWidth, align: 'center' }
        );

      if (factura.observaciones) {
        y = doc.y + 10;
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8).text('Observaciones:', doc.page.margins.left, y);
        doc.font('Helvetica').text(factura.observaciones, doc.page.margins.left, doc.y + 2, { width: pageWidth });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function generateAndSaveInvoicePdf(ctx) {
  const { cia, factura, qrUrl } = ctx;
  const { buffer } = await generateInvoicePdf({ ...ctx, qrUrl });
  const pdfDir = getPdfDir(cia.nit);
  const safeName = `${(factura.numero_completo || factura.id).replace(/[^\w.-]/g, '_')}.pdf`;
  const filePath = path.join(pdfDir, safeName);
  fs.writeFileSync(filePath, buffer);
  return { buffer, filePath };
}

module.exports = { generateInvoicePdf, generateAndSaveInvoicePdf, getPdfDir };
