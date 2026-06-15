/**
 * Avanza el consecutivo de una resolución.
 * Uso: node scripts/avanzar-consecutivo.js [ciaId] [incremento]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');

const ciaId = process.argv[2] || '2';
const incremento = parseInt(process.argv[3] || '200', 10);

async function main() {
  const antes = await pool.query(
    'SELECT id, prefijo, nro_actual, nro_final FROM resoluciones WHERE cia_id = $1 AND activo = true ORDER BY id LIMIT 1',
    [ciaId]
  );
  if (!antes.rows.length) throw new Error('No hay resolución activa');

  const r = antes.rows[0];
  const nuevo = Number(r.nro_actual) + incremento;
  const final = Number(r.nro_final);

  if (nuevo > final) {
    throw new Error(`El nuevo consecutivo ${nuevo} supera el máximo ${final}`);
  }

  const upd = await pool.query(
    `UPDATE resoluciones SET nro_actual = $1, updated_at = NOW()
     WHERE id = $2 RETURNING prefijo, nro_actual, nro_final`,
    [nuevo, r.id]
  );

  const res = upd.rows[0];
  console.log('Resolución:', res.prefijo);
  console.log('Antes:', r.nro_actual);
  console.log('Ahora nro_actual:', res.nro_actual);
  console.log('Próxima factura:', `${res.prefijo}${res.nro_actual}`);
  await pool.end();
}

main().catch(async (e) => {
  console.error('Error:', e.message);
  await pool.end();
  process.exit(1);
});
