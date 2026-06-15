const { Pool } = require('pg');

const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'SION',
  user: 'postgres',
  password: 'JUANMANUEL',
});

async function run() {
  try {
    const res = await pool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
    );
    console.log('Tablas en SION:');
    res.rows.forEach(r => console.log('  -', r.table_name));
    console.log(`\nTotal: ${res.rows.length} tablas`);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await pool.end();
  }
}

run();
