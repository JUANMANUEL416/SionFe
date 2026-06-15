require('dotenv').config();
const pool = require('../db/pool');

pool.query(`
  SELECT f.id, f.numero_completo, f.estado, f.cliente_razon_social, f.cliente_nit,
         c.test_mode, c.send_to_dian, c.ambiente_dian,
         r.prefijo, r.nro_actual
  FROM factura_encabezado f
  JOIN cia c ON c.id = f.cia_id
  JOIN resoluciones r ON r.id = f.resolucion_id
  WHERE f.cia_id = 2
  ORDER BY f.id
`).then((r) => {
  console.log(JSON.stringify(r.rows, null, 2));
  return pool.end();
});
