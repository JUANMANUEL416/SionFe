/**
 * Genera API Key de integración para una empresa.
 * Uso: node scripts/generar-api-key.js <cia_id>
 */
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { hashApiKey } = require('../middleware/apiKey');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'SION',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
});

async function run() {
  const ciaId = process.argv[2];
  if (!ciaId) {
    console.error('Uso: node scripts/generar-api-key.js <cia_id>');
    process.exit(1);
  }

  const check = await pool.query('SELECT id, codigo, razon_social FROM cia WHERE id = $1', [ciaId]);
  if (check.rows.length === 0) {
    console.error('Empresa no encontrada');
    process.exit(1);
  }

  const apiKey = `sion_${crypto.randomBytes(24).toString('hex')}`;
  await pool.query(
    `UPDATE cia SET api_key_hash = $1, api_integracion_activa = true, updated_at = NOW() WHERE id = $2`,
    [hashApiKey(apiKey), ciaId]
  );

  const cia = check.rows[0];
  console.log(`Empresa: ${cia.codigo} - ${cia.razon_social}`);
  console.log(`API Key (guárdela, no se repite):\n${apiKey}`);
  console.log(`\nEndpoint: POST http://localhost:${process.env.PORT || 3010}/api/integracion/facturas`);
  console.log('Header: X-API-Key: <clave>');

  await pool.end();
}

run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
