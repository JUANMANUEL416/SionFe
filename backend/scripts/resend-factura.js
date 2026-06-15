/**
 * Reenvía una factura existente a la DIAN (habilitación real).
 * Uso: node scripts/resend-factura.js [ciaId] [facturaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');
const { buildInvoiceXml } = require('../services/xml-builder');
const { signXML } = require('../services/signer');
const { createZipFromXml } = require('../services/packager');
const { sendToDian } = require('../services/dian-client');

const ciaId = process.argv[2] || '2';
const facturaId = process.argv[3] || '1';

async function main() {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  if (!ciaRes.rows.length) throw new Error('CIA no encontrada');
  const cia = ciaRes.rows[0];

  const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1 AND cia_id = $2', [facturaId, ciaId]);
  if (!facRes.rows.length) throw new Error('Factura no encontrada');
  const factura = facRes.rows[0];

  console.log(`\n📄 Factura: ${factura.numero_completo} (estado: ${factura.estado})`);
  console.log(`🏢 Empresa: ${cia.razon_social} (NIT ${cia.nit})`);
  console.log(`⚙️  test_mode=${cia.test_mode}, send_to_dian=${cia.send_to_dian}, ambiente=${cia.ambiente_dian}`);

  const detRes = await pool.query('SELECT * FROM factura_detalle WHERE factura_id = $1 ORDER BY linea', [facturaId]);
  const resolRes = await pool.query('SELECT * FROM resoluciones WHERE id = $1', [factura.resolucion_id]);
  const resolucion = resolRes.rows[0];
  if (!resolucion?.clave_tecnica) {
    throw new Error('La resolución no tiene clave técnica configurada. Edítela en Resoluciones.');
  }

  let sede = null;
  if (factura.sede_id) {
    const sedeRes = await pool.query('SELECT * FROM sedes WHERE id = $1', [factura.sede_id]);
    if (sedeRes.rows.length) sede = sedeRes.rows[0];
  }

  const timestamp = Date.now();
  const logsDir = cia.ruta_xml_recibidos || path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'xml', 'recibidos');
  const firmadosDir = cia.ruta_xml_firmados || path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'xml', 'enviados');
  [logsDir, firmadosDir].forEach((d) => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

  console.log('\n1️⃣  Generando XML...');
  const xmlInput = buildInvoiceXml({ cia, sede, resolucion, factura, detalle: detRes.rows });
  const inputPath = path.join(logsDir, `${timestamp}_input.xml`);
  fs.writeFileSync(inputPath, xmlInput, 'utf8');

  console.log('2️⃣  Firmando XML...');
  const ciaForSign = {
    ...cia,
    clave_tecnica: resolucion.clave_tecnica,
    pin_software: cia.clave_tecnica,
  };
  const signedXml = await signXML(xmlInput, ciaForSign);
  const signedPath = path.join(firmadosDir, `${timestamp}_signed.xml`);
  fs.writeFileSync(signedPath, signedXml, 'utf8');

  console.log('3️⃣  Creando ZIP...');
  const zipBuffer = await createZipFromXml(signedXml, timestamp);

  console.log('4️⃣  Enviando a DIAN habilitación...');
  const dianResponse = await sendToDian(zipBuffer, cia);

  const responsePath = path.join(logsDir, `${timestamp}_response.xml`);
  const rawStr = typeof dianResponse.rawResponse === 'string'
    ? dianResponse.rawResponse
    : JSON.stringify(dianResponse.rawResponse, null, 2);
  fs.writeFileSync(responsePath, rawStr, 'utf8');

  const isApproved = dianResponse.statusCode === '00';
  const newEstado = isApproved ? 'aprobada' : (dianResponse.statusCode === '999' ? 'rechazada' : 'enviada');
  const cufe = signedXml.match(/<cbc:UUID[^>]*>([^<]+)<\/cbc:UUID>/)?.[1]?.trim() || null;

  await pool.query(
    `UPDATE factura_encabezado SET
      estado=$1, cufe=$2, dian_status_code=$3, dian_status_message=$4,
      dian_zip_key=$5, dian_is_valid=$6, dian_errores=$7,
      xml_input_path=$8, xml_signed_path=$9, xml_response_path=$10, updated_at=NOW()
     WHERE id=$11`,
    [
      newEstado, cufe,
      dianResponse.statusCode, dianResponse.statusMessage,
      dianResponse.zipKey || null, dianResponse.isValid || false,
      dianResponse.errorMessages ? JSON.stringify(dianResponse.errorMessages) : null,
      inputPath, signedPath, responsePath, facturaId,
    ]
  );

  await pool.query(
    `INSERT INTO dian_log (cia_id, factura_id, tipo_documento, numero_completo,
      estado, status_code, status_message, cufe_cude, zip_key, is_valid, errores,
      xml_input_path, xml_signed_path, xml_response_path, duracion_ms)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      ciaId, facturaId, factura.tipo_documento, factura.numero_completo,
      newEstado, dianResponse.statusCode, dianResponse.statusMessage,
      cufe, dianResponse.zipKey || null, dianResponse.isValid || false,
      dianResponse.errorMessages ? JSON.stringify(dianResponse.errorMessages) : null,
      inputPath, signedPath, responsePath, Date.now() - timestamp,
    ]
  );

  console.log('\n✅ RESULTADO:');
  console.log(`   Estado: ${newEstado}`);
  console.log(`   Código DIAN: ${dianResponse.statusCode}`);
  console.log(`   Mensaje: ${dianResponse.statusMessage}`);
  if (cufe) console.log(`   CUFE: ${cufe}`);
  if (dianResponse.errorMessages) console.log(`   Errores: ${JSON.stringify(dianResponse.errorMessages)}`);
  console.log(`   Respuesta guardada: ${responsePath}\n`);

  await pool.end();
}

main().catch(async (err) => {
  console.error('\n❌ Error:', err.message);
  await pool.end();
  process.exit(1);
});
