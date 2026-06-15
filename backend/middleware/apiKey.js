const crypto = require('crypto');
const pool = require('../db/pool');

function hashApiKey(key) {
  return crypto.createHash('sha256').update(String(key)).digest('hex');
}

/**
 * Autentica servicios externos vía header X-API-Key.
 * Asigna req.ciaId y req.cia con la empresa asociada.
 */
async function apiKeyMiddleware(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) {
    return res.status(401).json({ error: 'Header X-API-Key requerido' });
  }

  const hash = hashApiKey(apiKey);

  try {
    const result = await pool.query(
      `SELECT id, codigo, razon_social, nit, estado, api_integracion_activa
       FROM cia
       WHERE api_key_hash = $1 AND api_integracion_activa = true AND estado = 'activo'`,
      [hash]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'API Key inválida o integración inactiva' });
    }

    const cia = result.rows[0];
    req.ciaId = String(cia.id);
    req.cia = cia;
    req.params = { ...req.params, ciaId: String(cia.id) };
    req.integracion = true;
    next();
  } catch (err) {
    console.error('[API-KEY] Error validando clave:', err.message);
    res.status(500).json({ error: 'Error validando credenciales de integración' });
  }
}

module.exports = { apiKeyMiddleware, hashApiKey };
