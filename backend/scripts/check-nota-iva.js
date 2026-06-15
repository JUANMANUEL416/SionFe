require('dotenv').config();
const pool = require('../db/pool');

(async () => {
  const n = await pool.query(
    `SELECT id, numero_completo, subtotal, total_iva, total_nota, factura_ref_numero, factura_ref_cufe, fecha_emision, hora_emision, estado, concepto_correccion
     FROM notas_dbcr WHERE numero_completo = $1 ORDER BY id DESC LIMIT 1`,
    ['01C000001']
  );
  const f = await pool.query(
    `SELECT numero_completo, subtotal, total_iva, total_factura, cufe, estado, dian_is_valid
     FROM factura_encabezado WHERE numero_completo = $1 LIMIT 1`,
    ['SETP990000202']
  );
  console.log('NOTA:', n.rows[0]);
  console.log('FACTURA:', f.rows[0]);
  await pool.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
