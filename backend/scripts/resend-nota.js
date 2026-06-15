/**
 * Reenvía una nota crédito/débito a la DIAN.
 * Uso: node scripts/resend-nota.js [ciaId] [notaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');
const { buildNotaXml } = require('../services/xml-builder');
const { signXML, getBogotaDateTime } = require('../services/signer');
const { createZipFromXml } = require('../services/packager');
const { sendToDian } = require('../services/dian-client');
const {
  obtenerResolucionDianNota,
  calcularValoresNotaDesdeFactura,
  facturaTieneIva,
} = require('../utils/notaCredito');

const ciaId = process.argv[2] || '2';
const notaId = process.argv[3] || '1';

async function main() {
  const ciaRes = await pool.query('SELECT * FROM cia WHERE id = $1', [ciaId]);
  if (!ciaRes.rows.length) throw new Error('CIA no encontrada');
  const cia = ciaRes.rows[0];

  const notaRes = await pool.query('SELECT * FROM notas_dbcr WHERE id = $1 AND cia_id = $2', [notaId, ciaId]);
  if (!notaRes.rows.length) throw new Error('Nota no encontrada');
  const nota = notaRes.rows[0];

  const facRes = await pool.query('SELECT * FROM factura_encabezado WHERE id = $1', [nota.factura_ref_id]);
  if (!facRes.rows.length) throw new Error('Factura referencia no encontrada');
  const facturaRef = facRes.rows[0];

  const { fecha, hora } = getBogotaDateTime();
  let notaEnvio = {
    ...nota,
    fecha_emision: fecha,
    hora_emision: hora,
    factura_ref_numero: facturaRef.numero_completo,
    factura_ref_cufe: facturaRef.cufe,
    factura_ref_fecha: facturaRef.fecha_emision,
  };

  if (notaEnvio.tipo === '91' && facturaTieneIva(facturaRef)) {
    const esperado = calcularValoresNotaDesdeFactura(facturaRef, notaEnvio.total_nota);
    const ivaActual = Number(notaEnvio.total_iva || 0);
    const incoherente = ivaActual <= 0
      || Math.abs(Number(notaEnvio.subtotal || 0) - esperado.subtotal) > 0.01
      || Math.abs(ivaActual - esperado.total_iva) > 0.01;
    if (incoherente) {
      Object.assign(notaEnvio, esperado);
      console.log('[NOTA] IVA recalculado:', esperado);
    }
  }

  const resolucionDian = await obtenerResolucionDianNota(
    pool, ciaId, nota.sede_id, nota.tipo, nota.resolucion_id, nota.factura_ref_id
  );
  if (!resolucionDian?.clave_tecnica) {
    throw new Error('No hay resolución DIAN con clave técnica');
  }
  if (!cia.clave_tecnica) {
    throw new Error('PIN del software no configurado en cia.clave_tecnica');
  }

  let sede = null;
  if (nota.sede_id) {
    const sedeRes = await pool.query('SELECT * FROM sedes WHERE id = $1', [nota.sede_id]);
    if (sedeRes.rows.length) sede = sedeRes.rows[0];
  }

  console.log(`\nNota: ${nota.numero_completo} (estado: ${nota.estado})`);
  console.log(`Factura ref: ${facturaRef.numero_completo} (${facturaRef.estado})`);
  console.log(`Fecha/hora envío: ${fecha} ${hora}`);

  const timestamp = Date.now();
  const logsDir = cia.ruta_xml_recibidos || path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'xml', 'recibidos');
  const firmadosDir = cia.ruta_xml_firmados || path.join(__dirname, '..', 'data', 'clientes', cia.nit, 'xml', 'enviados');
  [logsDir, firmadosDir].forEach((d) => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

  console.log('\n1. Generando XML...');
  const xmlInput = buildNotaXml({ cia, sede, resolucion: resolucionDian, nota: notaEnvio, facturaRef });
  const inputPath = path.join(logsDir, `${timestamp}_nota_input.xml`);
  fs.writeFileSync(inputPath, xmlInput, 'utf8');

  console.log('2. Firmando XML...');
  const ciaForSign = {
    ...cia,
    clave_tecnica: resolucionDian.clave_tecnica,
    pin_software: cia.clave_tecnica,
  };
  const signedXml = await signXML(xmlInput, ciaForSign);
  const signedPath = path.join(firmadosDir, `${timestamp}_nota_signed.xml`);
  fs.writeFileSync(signedPath, signedXml, 'utf8');

  const cude = signedXml.match(/<cbc:UUID[^>]*>([^<]+)<\/cbc:UUID>/)?.[1]?.trim();
  console.log('CUDE generado:', cude?.substring(0, 24) + '...');
  if (cude?.startsWith('af6fc204')) {
    console.warn('ADVERTENCIA: CUDE sigue usando clave técnica (incorrecto). Reinicie el backend.');
  }

  console.log('3. Creando ZIP...');
  const zipBuffer = await createZipFromXml(signedXml, timestamp);

  console.log('4. Enviando a DIAN...');
  const dianResponse = await sendToDian(zipBuffer, cia);

  const responsePath = path.join(logsDir, `${timestamp}_nota_response.xml`);
  const rawStr = typeof dianResponse.rawResponse === 'string'
    ? dianResponse.rawResponse
    : JSON.stringify(dianResponse.rawResponse, null, 2);
  fs.writeFileSync(responsePath, rawStr, 'utf8');

  const isApproved = dianResponse.statusCode === '00';
  const newEstado = isApproved ? 'aprobada' : (dianResponse.statusCode === '999' ? 'rechazada' : 'enviada');

  await pool.query(
    `UPDATE notas_dbcr SET estado=$1, cude=$2, fecha_emision=$3, hora_emision=$4,
      dian_status_code=$5, dian_status_message=$6, dian_is_valid=$7,
      xml_input_path=$8, xml_signed_path=$9, xml_response_path=$10, updated_at=NOW()
     WHERE id=$11`,
    [
      newEstado, cude, fecha, hora,
      dianResponse.statusCode, dianResponse.statusMessage, dianResponse.isValid || false,
      inputPath, signedPath, responsePath,
      notaId,
    ]
  );

  console.log('\nResultado DIAN:', dianResponse.statusCode, dianResponse.statusMessage);
  if (dianResponse.errorMessages) {
    const errs = Array.isArray(dianResponse.errorMessages?.string)
      ? dianResponse.errorMessages.string
      : [dianResponse.errorMessages?.string || dianResponse.errorMessages];
    errs.filter(Boolean).forEach((e) => console.log(' -', e));
  }

  await pool.end();
}

main().catch((e) => {
  console.error('Error:', e.message);
  pool.end();
  process.exit(1);
});
