/**
 * Genera PDF de prueba para una factura existente.
 * Uso: node scripts/test-pdf.js [ciaId] [facturaId]
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const pool = require('../db/pool');
const { generateAndSaveInvoicePdf } = require('../services/invoice-pdf');
const { buildQrCatalogUrl } = require('../utils/dian-qr');

async function loadCtx(ciaId, facturaId) {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2', [facturaId, ciaId]);
  if (!facRes.rows.length) throw new Error('Factura no encontrada');
  const factura = facRes.rows[0];
  const detRes = await pool.query('SELECT * FROM factura_detalle WHERE factura_id = $1 ORDER BY linea', [facturaId]);
  let sede = null;
  if (factura.sede_id) {
    const r = await pool.query('SELECT * FROM sedes WHERE id = $1', [factura.sede_id]);
    if (r.rows.length) sede = r.rows[0];
  }
  let resolucion = null;
  if (factura.resolucion_id) {
    const r = await pool.query('SELECT * FROM resoluciones WHERE id = $1', [factura.resolucion_id]);
    if (r.rows.length) resolucion = r.rows[0];
  }
  const cia = ciaRes.rows[0];
  let qrUrl = null;
  if (factura.qr_code) {
    const m = factura.qr_code.match(/QRCode=(https?:\/\/[^\s,]+)/);
    qrUrl = m ? m[1] : buildQrCatalogUrl(factura.cufe, cia.ambiente_dian);
  } else if (factura.cufe) {
    qrUrl = buildQrCatalogUrl(factura.cufe, cia.ambiente_dian);
  }
  return { cia, factura, detalle: detRes.rows, sede, resolucion, qrUrl };
}

async function main() {
  const ciaId = parseInt(process.argv[2] || '2', 10);
  let facturaId = process.argv[3];

  if (!facturaId) {
    const r = await pool.query(
      `SELECT id, numero_completo, cufe, estado FROM factura_encabezado
       WHERE cia_id = $1 AND cufe IS NOT NULL ORDER BY id DESC LIMIT 1`,
      [ciaId]
    );
    if (!r.rows.length) throw new Error('No hay facturas con CUFE');
    facturaId = r.rows[0].id;
    console.log(`Usando factura ${r.rows[0].numero_completo} (${r.rows[0].estado}) id=${facturaId}`);
  }

  const ctx = await loadCtx(ciaId, facturaId);
  console.log('CUFE:', ctx.factura.cufe?.substring(0, 40) + '...');
  console.log('QR URL:', ctx.qrUrl);

  const { buffer, filePath } = await generateAndSaveInvoicePdf(ctx);
  console.log(`PDF OK: ${buffer.length} bytes`);
  console.log(`Guardado en: ${filePath}`);

  await pool.query('UPDATE factura_encabezado SET pdf_path = $1 WHERE id = $2', [filePath, facturaId]);
  await pool.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
