/**
 * Avanza el consecutivo de notas crédito/débito por sede.
 * Uso: node scripts/avanzar-consecutivo-nota.js [ciaId] [sedeId] [tipo C|D] [--hasta N | incremento]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');
const { formatearNumeroNota, letraATipo } = require('../utils/notaConceptos');

const ciaId = process.argv[2] || '2';
const sedeId = process.argv[3] || '1';
const tipoNota = (process.argv[4] || 'C').toUpperCase();
const arg5 = process.argv[5];
const arg6 = process.argv[6];

async function main() {
  if (!['C', 'D'].includes(tipoNota)) {
    throw new Error('tipo debe ser C (crédito) o D (débito)');
  }

  const sedeRes = await pool.query(
    'SELECT id, codigo FROM sedes WHERE id = $1 AND cia_id = $2',
    [sedeId, ciaId]
  );
  if (!sedeRes.rows.length) throw new Error('Sede no encontrada');

  await pool.query(
    `INSERT INTO notas_consecutivo (cia_id, sede_id, tipo_nota, ultimo_numero)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (cia_id, sede_id, tipo_nota) DO NOTHING`,
    [ciaId, sedeId, tipoNota]
  );

  const antes = await pool.query(
    `SELECT ultimo_numero FROM notas_consecutivo
     WHERE cia_id = $1 AND sede_id = $2 AND tipo_nota = $3`,
    [ciaId, sedeId, tipoNota]
  );

  const ultimoAnterior = Number(antes.rows[0].ultimo_numero);
  let nuevoUltimo;
  if (arg5 === '--hasta') {
    nuevoUltimo = parseInt(arg6, 10);
    if (Number.isNaN(nuevoUltimo)) throw new Error('Indique el número con --hasta N');
  } else {
    const incremento = parseInt(arg5 || '10', 10);
    nuevoUltimo = ultimoAnterior + incremento;
  }
  const tipo = letraATipo(tipoNota);
  const siguiente = formatearNumeroNota(sedeRes.rows[0].codigo, tipo, nuevoUltimo + 1);

  const upd = await pool.query(
    `UPDATE notas_consecutivo
     SET ultimo_numero = $1, updated_at = NOW()
     WHERE cia_id = $2 AND sede_id = $3 AND tipo_nota = $4
     RETURNING ultimo_numero`,
    [nuevoUltimo, ciaId, sedeId, tipoNota]
  );

  console.log(`Sede ${sedeRes.rows[0].codigo} — notas ${tipoNota === 'C' ? 'crédito' : 'débito'}`);
  console.log('Antes ultimo_numero:', ultimoAnterior);
  console.log('Ahora ultimo_numero:', upd.rows[0].ultimo_numero);
  console.log('Próxima nota:', siguiente.numero_completo);
  await pool.end();
}

main().catch(async (e) => {
  console.error('Error:', e.message);
  await pool.end();
  process.exit(1);
});
