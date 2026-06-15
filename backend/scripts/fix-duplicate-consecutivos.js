/**
 * Corrige facturas con número duplicado (deja la más antigua, renumerar las demás).
 * Uso: node scripts/fix-duplicate-consecutivos.js [ciaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');

const ciaId = process.argv[2] || '2';

async function main() {
  const dupes = await pool.query(
    `SELECT resolucion_id, numero_completo, array_agg(id ORDER BY id) AS ids
     FROM factura_encabezado WHERE cia_id = $1
     GROUP BY resolucion_id, numero_completo HAVING COUNT(*) > 1`,
    [ciaId]
  );

  if (!dupes.rows.length) {
    console.log('No hay duplicados.');
    await pool.end();
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const d of dupes.rows) {
      const ids = d.ids.slice(1);
      const res = await client.query('SELECT * FROM resoluciones WHERE id = $1 FOR UPDATE', [d.resolucion_id]);
      const resol = res.rows[0];
      for (const facturaId of ids) {
        const maxRes = await client.query(
          `SELECT COALESCE(MAX(numero::bigint), $2::bigint - 1) AS max_num
           FROM factura_encabezado WHERE resolucion_id = $1`,
          [resol.id, resol.nro_inicial]
        );
        const numero = Number(maxRes.rows[0].max_num) + 1;
        const numero_completo = `${resol.prefijo}${numero}`;
        await client.query(
          `UPDATE factura_encabezado SET numero=$1, numero_completo=$2, updated_at=NOW() WHERE id=$3`,
          [numero, numero_completo, facturaId]
        );
        console.log(`Factura ${facturaId} → ${numero_completo}`);
      }
      const sync = await client.query(
        `SELECT COALESCE(MAX(numero::bigint), $2::bigint - 1) + 1 AS next_num
         FROM factura_encabezado WHERE resolucion_id = $1`,
        [resol.id, resol.nro_inicial]
      );
      await client.query(
        'UPDATE resoluciones SET nro_actual = $1, updated_at = NOW() WHERE id = $2',
        [sync.rows[0].next_num, resol.id]
      );
    }
    await client.query('COMMIT');
    console.log('Duplicados corregidos.');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
