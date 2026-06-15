const { Pool } = require('pg');

const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'postgres',
  user: 'postgres',
  password: 'JUANMANUEL',
});

async function run() {
  try {
    await pool.query('CREATE DATABASE "SION"');
    console.log('Base de datos SION creada exitosamente.');
  } catch (err) {
    if (err.code === '42P04') {
      console.log('La base de datos SION ya existe.');
    } else {
      console.error('Error:', err.message);
      process.exit(1);
    }
  } finally {
    await pool.end();
  }
}

run();
