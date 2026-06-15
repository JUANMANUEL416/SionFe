/**
 * Prueba envío de correo de factura.
 * Uso: node scripts/test-email-factura.js [ciaId] [facturaId]
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const pool = require('../db/pool');
const { sendInvoiceEmail } = require('../services/email-service');

async function main() {
  const ciaId = parseInt(process.argv[2] || '2', 10);
  const facturaId = parseInt(process.argv[3] || '4', 10);

  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1', [facturaId]);
  if (!facRes.rows.length) throw new Error('Factura no encontrada');

  const factura = facRes.rows[0];
  const cia = ciaRes.rows[0];
  console.log(`Enviando factura ${factura.numero_completo} a ${factura.cliente_email}...`);

  const result = await sendInvoiceEmail({
    ciaId,
    cia,
    factura,
    pdfPath: factura.pdf_path,
  });

  console.log(result);
  await pool.end();
}

main().catch((e) => { console.error(e.message); process.exit(1); });
