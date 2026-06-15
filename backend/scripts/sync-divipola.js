require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');
const { syncDivipolaFromDane } = require('../services/divipola-sync');

async function main() {
  console.log('\n🌎 Sincronizando DIVIPOLA (DANE)...\n');
  const result = await syncDivipolaFromDane();
  console.log(`\n✅ Sincronización completada:`);
  console.log(`   Fuente:        ${result.totalFuente} registros`);
  console.log(`   Departamentos: ${result.departamentos}`);
  console.log(`   Municipios:    ${result.municipios}\n`);
  await pool.end();
}

main().catch(async (err) => {
  console.error('\n❌ Error:', err.message);
  await pool.end();
  process.exit(1);
});
