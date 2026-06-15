/**
 * Activa modo demostración/capacitación y deja operativa una empresa.
 * Uso: node scripts/activar-modo-demo.js [ciaId] [ciaReferenciaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');

const ciaId = process.argv[2] || '1';
const refCiaId = process.argv[3] || '2';
const backendRoot = path.join(__dirname, '..');

async function ensureDirs(...dirs) {
  dirs.forEach((d) => {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  });
}

async function copyCertIfNeeded(cia, refCia) {
  const certDir = path.join(backendRoot, 'data', 'clientes', cia.nit, 'cert');
  ensureDirs(certDir);

  const refCertDir = refCia.cert_carpeta
    || path.join(backendRoot, 'data', 'clientes', refCia.nit, 'cert');
  const refFile = refCia.cert_archivo || 'cerfact2026.pfx';
  const src = path.join(refCertDir, refFile);
  const destName = refFile;
  const dest = path.join(certDir, destName);

  if (!fs.existsSync(src)) {
    console.warn(`  Certificado referencia no encontrado: ${src}`);
    return cia.cert_archivo;
  }
  if (!fs.existsSync(dest)) {
    fs.copyFileSync(src, dest);
    console.log(`  Certificado copiado: ${destName}`);
  }

  return destName;
}

async function main() {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  if (!ciaRes.rows.length) throw new Error(`Empresa id=${ciaId} no encontrada`);
  const cia = ciaRes.rows[0];

  const refRes = await pool.query('SELECT nit, cert_carpeta, cert_archivo, cert_password, clave_tecnica FROM cia WHERE id = $1', [refCiaId]);
  const refCia = refRes.rows[0] || {};

  const baseDir = path.join(backendRoot, 'data', 'clientes', cia.nit);
  const xmlRecibidos = path.join(baseDir, 'xml', 'recibidos');
  const xmlFirmados = path.join(baseDir, 'xml', 'enviados');
  ensureDirs(xmlRecibidos, xmlFirmados, path.join(baseDir, 'pdf'), path.join(baseDir, 'cert'));

  const certArchivo = await copyCertIfNeeded(cia, refCia);
  const pinSoftware = (cia.clave_tecnica && String(cia.clave_tecnica).length <= 10)
    ? cia.clave_tecnica
    : (refCia.clave_tecnica || '12345');

  await pool.query(
    `UPDATE cia SET
      estado = 'activo',
      test_mode = false,
      send_to_dian = false,
      ambiente_dian = 'habilitacion',
      cert_carpeta = $1,
      cert_archivo = $2,
      cert_password = COALESCE(NULLIF(cert_password, ''), $3),
      clave_tecnica = $4,
      ruta_xml_recibidos = $5,
      ruta_xml_firmados = $6,
      updated_at = NOW()
     WHERE id = $7`,
    [
      path.join(baseDir, 'cert'),
      certArchivo || 'cert.p12',
      refCia.cert_password || null,
      pinSoftware,
      xmlRecibidos,
      xmlFirmados,
      ciaId,
    ]
  );
  console.log(`Empresa ${cia.razon_social} (${cia.nit}): modo demostración ON`);

  let sedeId;
  const sedeRes = await pool.query('SELECT id FROM sedes WHERE cia_id = $1 AND activo = true LIMIT 1', [ciaId]);
  if (sedeRes.rows.length) {
    sedeId = sedeRes.rows[0].id;
    console.log(`  Sede existente id=${sedeId}`);
  } else {
    const ins = await pool.query(
      `INSERT INTO sedes (cia_id, codigo, nombre, direccion, ciudad, departamento, telefono, email, activo)
       VALUES ($1, '01', 'Sede Principal Demo', 'Calle 100 # 10-20', 'Bogotá', 'Cundinamarca', '6010000000', 'demo@empresa.com', true)
       RETURNING id`,
      [ciaId]
    );
    sedeId = ins.rows[0].id;
    console.log(`  Sede creada id=${sedeId}`);
  }

  const resCount = await pool.query(
    `SELECT COUNT(*)::int AS n FROM resoluciones WHERE cia_id = $1 AND tipo_documento = '01' AND activo = true`,
    [ciaId]
  );
  if (resCount.rows[0].n === 0) {
    await pool.query(
      `INSERT INTO resoluciones (
        cia_id, sede_id, nro_resolucion, prefijo, fecha_expedicion, fecha_vencimiento,
        nro_inicial, nro_final, nro_actual, clave_tecnica, tipo_documento, activo, vencida
      ) VALUES ($1, $2, '18760000001', 'SETP', '2019-01-19', '2030-01-19',
        990000000, 995000000, 990000300, 'fc8eac422eba16e22ffd8c6f94b3f40a6e38162c', '01', true, false)`,
      [ciaId, sedeId]
    );
    console.log('  Resolución facturas SETP creada (desde 990000300)');
  } else {
    console.log('  Resolución facturas ya existe');
  }

  const resNc = await pool.query(
    `SELECT COUNT(*)::int AS n FROM resoluciones WHERE cia_id = $1 AND tipo_documento = '91' AND activo = true`,
    [ciaId]
  );
  if (resNc.rows[0].n === 0) {
    await pool.query(
      `INSERT INTO resoluciones (
        cia_id, sede_id, nro_resolucion, prefijo, fecha_expedicion, fecha_vencimiento,
        nro_inicial, nro_final, nro_actual, clave_tecnica, tipo_documento, activo, vencida
      ) VALUES ($1, $2, '18760000001', '01C', '2019-01-19', '2030-01-19',
        1, 999999, 200, 'fc8eac422eba16e22ffd8c6f94b3f40a6e38162c', '91', true, false)`,
      [ciaId, sedeId]
    );
    console.log('  Resolución notas crédito 01C creada');
  }

  await pool.query(
    `INSERT INTO notas_consecutivo (cia_id, sede_id, tipo_nota, ultimo_numero)
     VALUES ($1, $2, 'C', 200)
     ON CONFLICT (cia_id, sede_id, tipo_nota)
     DO UPDATE SET ultimo_numero = GREATEST(notas_consecutivo.ultimo_numero, 200), updated_at = NOW()`,
    [ciaId, sedeId]
  );
  console.log('  Consecutivo notas crédito → próxima 01C000201');

  const terceroCount = await pool.query('SELECT COUNT(*)::int AS n FROM terceros WHERE cia_id = $1', [ciaId]);
  if (terceroCount.rows[0].n === 0) {
    await pool.query(
      `INSERT INTO terceros (
        cia_id, tipo, tipo_documento, numero_documento, dv, razon_social,
        tipo_persona, regimen, email, activo
      ) VALUES ($1, 'cliente', '31', '800199501', '1', 'CLIENTE DEMO CAPACITACIÓN SAS',
        '1', '48', 'cliente.demo@correo.com', true)`,
      [ciaId]
    );
    console.log('  Tercero demo creado');
  }

  const servCount = await pool.query('SELECT COUNT(*)::int AS n FROM servicios WHERE cia_id = $1', [ciaId]);
  if (servCount.rows[0].n === 0) {
    await pool.query(
      `INSERT INTO servicios (
        cia_id, codigo, descripcion, tipo, unidad_medida, precio_unitario, iva_porcentaje, activo
      ) VALUES ($1, 'SRV001', 'Consulta médica general (demo)', 'servicio', 'EA', 120000, 19, true),
               ($1, 'SRV002', 'Procedimiento ambulatorio (demo)', 'servicio', 'EA', 250000, 19, true)`,
      [ciaId]
    );
    console.log('  Servicios demo creados');
  }

  const final = await pool.query(
    `SELECT c.id, c.nit, c.razon_social, c.test_mode, c.send_to_dian, c.ambiente_dian, c.estado,
            (SELECT COUNT(*) FROM sedes WHERE cia_id = c.id AND activo) AS sedes,
            (SELECT COUNT(*) FROM resoluciones WHERE cia_id = c.id AND activo) AS resoluciones,
            (SELECT COUNT(*) FROM terceros WHERE cia_id = c.id) AS terceros,
            (SELECT COUNT(*) FROM servicios WHERE cia_id = c.id) AS servicios
     FROM cia c WHERE c.id = $1`,
    [ciaId]
  );
  console.log('\nResumen:', final.rows[0]);
  await pool.end();
}

main().catch(async (e) => {
  console.error('Error:', e.message);
  await pool.end();
  process.exit(1);
});
