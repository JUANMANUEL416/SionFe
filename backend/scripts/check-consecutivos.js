require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');

async function main() {
  const ciaId = process.argv[2] || 2;
  const r = await pool.query(
    `SELECT r.id, r.prefijo, r.nro_inicial, r.nro_final, r.nro_actual, s.codigo AS sede
     FROM resoluciones r LEFT JOIN sedes s ON s.id = r.sede_id
     WHERE r.cia_id = $1 ORDER BY r.id`,
    [ciaId]
  );
  console.log('RESOLUCIONES:', JSON.stringify(r.rows, null, 2));
  const f = await pool.query(
    `SELECT id, numero_completo, numero, resolucion_id FROM factura_encabezado
     WHERE cia_id = $1 ORDER BY id`,
    [ciaId]
  );
  console.log('FACTURAS:', JSON.stringify(f.rows, null, 2));
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
