require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');

async function main() {
  const users = await pool.query(
    `SELECT u.id, u.email, u.nombre, u.cia_id, c.nit, c.digito_verificacion, c.razon_social,
            c.test_mode, c.send_to_dian, c.ambiente_dian
     FROM usuarios u
     LEFT JOIN cia c ON c.id = u.cia_id
     WHERE u.nombre ILIKE '%facturador%' OR u.email ILIKE '%facturador%'
     ORDER BY u.id`
  );
  console.log('Usuarios facturador:', JSON.stringify(users.rows, null, 2));

  const cias = await pool.query(
    `SELECT id, nit, digito_verificacion, razon_social, test_mode, send_to_dian, ambiente_dian
     FROM cia ORDER BY id`
  );
  console.log('Todas las empresas:', JSON.stringify(cias.rows, null, 2));
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
