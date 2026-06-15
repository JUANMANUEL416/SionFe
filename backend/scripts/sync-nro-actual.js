require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');
const { calcularSiguienteConsecutivo } = require('../utils/consecutivo');

async function main() {
  const res = await pool.query('SELECT * FROM resoluciones');
  for (const r of res.rows) {
    const usedRes = await pool.query(
      'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1',
      [r.id]
    );
    const ultimoRes = await pool.query(
      'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1 ORDER BY id DESC LIMIT 1',
      [r.id]
    );
    const used = usedRes.rows.map((x) => x.n);
    const ultimo = ultimoRes.rows[0]?.n ?? null;
    const { numero } = calcularSiguienteConsecutivo(r, used, ultimo);
    if (numero != null) {
      await pool.query('UPDATE resoluciones SET nro_actual = $1, updated_at = NOW() WHERE id = $2', [numero, r.id]);
      console.log(`${r.prefijo}: nro_actual -> ${numero} (siguiente ${r.prefijo}${numero})`);
    }
  }
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
