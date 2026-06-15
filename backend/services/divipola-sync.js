const pool = require('../db/pool');

const DIVIPOLA_URL = 'https://www.datos.gov.co/resource/gdxc-w37w.json';

async function fetchAllMunicipios() {
  const all = [];
  let offset = 0;
  const limit = 1000;

  while (true) {
    const url = `${DIVIPOLA_URL}?$limit=${limit}&$offset=${offset}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} al consultar DIVIPOLA (datos.gov.co)`);
    const batch = await res.json();
    if (!batch.length) break;
    all.push(...batch);
    if (batch.length < limit) break;
    offset += limit;
  }
  return all;
}

/**
 * Sincroniza catálogo DIVIPOLA desde DANE (datos.gov.co) a departamentos/municipios.
 * @returns {{ departamentos: number, municipios: number, totalFuente: number }}
 */
async function syncDivipolaFromDane() {
  const rows = await fetchAllMunicipios();
  const deptosMap = new Map();

  for (const row of rows) {
    const codDpto = String(row.cod_dpto || '').padStart(2, '0');
    const nomDpto = (row.dpto || '').trim().toUpperCase();
    if (codDpto && nomDpto && !deptosMap.has(codDpto)) {
      deptosMap.set(codDpto, nomDpto);
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let deptosUpserted = 0;
    for (const [codigo, nombre] of deptosMap) {
      await client.query(
        `INSERT INTO departamentos (codigo, nombre, activo, updated_at)
         VALUES ($1, $2, true, NOW())
         ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre, activo = true, updated_at = NOW()`,
        [codigo, nombre]
      );
      deptosUpserted++;
    }

    let mpiosUpserted = 0;
    for (const row of rows) {
      const codDpto = String(row.cod_dpto || '').padStart(2, '0');
      const codMpio = String(row.cod_mpio || '').padStart(5, '0');
      const nomMpio = (row.nom_mpio || '').trim().toUpperCase();
      const tipo = (row.tipo_municipio || 'Municipio').trim();
      if (!codDpto || !codMpio || !nomMpio) continue;

      await client.query(
        `INSERT INTO municipios (codigo, departamento_codigo, nombre, tipo, activo, updated_at)
         VALUES ($1, $2, $3, $4, true, NOW())
         ON CONFLICT (codigo) DO UPDATE SET
           departamento_codigo = EXCLUDED.departamento_codigo,
           nombre = EXCLUDED.nombre,
           tipo = EXCLUDED.tipo,
           activo = true,
           updated_at = NOW()`,
        [codMpio, codDpto, nomMpio, tipo]
      );
      mpiosUpserted++;
    }

    await client.query('COMMIT');
    return { departamentos: deptosUpserted, municipios: mpiosUpserted, totalFuente: rows.length };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { syncDivipolaFromDane };
