require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');

const ciaId = process.argv[2] || '2';
const testSetId = process.argv[3] || '77c8f428-5ceb-415b-b181-d79177af4d78';

pool.query(
  'UPDATE cia SET test_set_id = $1 WHERE id = $2 RETURNING id, nit, software_id, clave_tecnica, test_set_id',
  [testSetId, ciaId]
).then((r) => {
  console.log(JSON.stringify(r.rows[0], null, 2));
  return pool.end();
}).catch((e) => {
  console.error(e.message);
  pool.end();
  process.exit(1);
});
