/**
 * Carga terceros y servicios de prueba para facturación demo.
 * Uso: node scripts/seed-demo-catalogo.js [ciaId]
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../db/pool');

const ciaId = process.argv[2] || '1';

const TERCEROS = [
  { tipo_documento: '31', numero: '800199501', dv: '1', razon: 'EPS SALUD INTEGRAL SAS', ciudad: 'Bogotá', email: 'contacto@epsintegral.demo' },
  { tipo_documento: '31', numero: '900112233', dv: '4', razon: 'CLÍNICA NORTE DEMO SAS', ciudad: 'Barranquilla', email: 'facturacion@clinicanorte.demo' },
  { tipo_documento: '31', numero: '900223344', dv: '8', razon: 'LABORATORIO CLÍNICO DEL VALLE LTDA', ciudad: 'Cali', email: 'cartera@labvalle.demo' },
  { tipo_documento: '31', numero: '900334455', dv: '2', razon: 'FARMACIA BIENESTAR PLUS SAS', ciudad: 'Medellín', email: 'pedidos@bienestar.demo' },
  { tipo_documento: '31', numero: '900445566', dv: '6', razon: 'IPS CENTRO MÉDICO ORIENTE SAS', ciudad: 'Bucaramanga', email: 'ipsoriente@demo.com' },
  { tipo_documento: '31', numero: '900556677', dv: '0', razon: 'ODONTOLOGÍA SONRISA VIVA SAS', ciudad: 'Pereira', email: 'sonrisa@demo.com' },
  { tipo_documento: '31', numero: '900667788', dv: '3', razon: 'ÓPTICA VISIÓN CLARA LTDA', ciudad: 'Cartagena', email: 'optica@demo.com' },
  { tipo_documento: '31', numero: '900778899', dv: '7', razon: 'REHABILITACIÓN FISIOMOV SAS', ciudad: 'Manizales', email: 'fisiomov@demo.com' },
  { tipo_documento: '31', numero: '900889900', dv: '1', razon: 'DIAGNÓSTICO POR IMÁGENES SCAN SAS', ciudad: 'Ibagué', email: 'scan@demo.com' },
  { tipo_documento: '31', numero: '901001122', dv: '5', razon: 'EMPRESA TRANSPORTE SALUD SAS', ciudad: 'Cúcuta', email: 'transporte@demo.com' },
  { tipo_documento: '31', numero: '901112233', dv: '9', razon: 'SUMINISTROS MÉDICOS ANDES SAS', ciudad: 'Neiva', email: 'suministros@demo.com' },
  { tipo_documento: '31', numero: '901223344', dv: '2', razon: 'HOSPITALARIO SERVICIOS SA', ciudad: 'Santa Marta', email: 'hospitalario@demo.com' },
  { tipo_documento: '31', numero: '901334455', dv: '6', razon: 'NUTRICIÓN Y BIENESTAR LTDA', ciudad: 'Villavicencio', email: 'nutricion@demo.com' },
  { tipo_documento: '31', numero: '901445566', dv: '0', razon: 'PSICOLOGÍA INTEGRAL COLOMBIA SAS', ciudad: 'Pasto', email: 'psicologia@demo.com' },
  { tipo_documento: '31', numero: '901556677', dv: '4', razon: 'URGENCIAS MÓVILES 24H SAS', ciudad: 'Montería', email: 'urgencias@demo.com' },
  { tipo_documento: '13', numero: '52123456', dv: null, razon: 'MARÍA FERNANDA LÓPEZ GÓMEZ', ciudad: 'Bogotá', email: 'maria.lopez@demo.com', persona: '2' },
  { tipo_documento: '13', numero: '79456123', dv: null, razon: 'CARLOS ANDRÉS RIVERA MUÑOZ', ciudad: 'Medellín', email: 'carlos.rivera@demo.com', persona: '2' },
  { tipo_documento: '13', numero: '1034567890', dv: null, razon: 'ANA LUCÍA MARTÍNEZ TORRES', ciudad: 'Cali', email: 'ana.martinez@demo.com', persona: '2' },
  { tipo_documento: '13', numero: '43987654', dv: null, razon: 'JORGE ELIECER PINEDA RUIZ', ciudad: 'Barranquilla', email: 'jorge.pineda@demo.com', persona: '2' },
  { tipo_documento: '13', numero: '1012345678', dv: null, razon: 'DIANA PATRICIA SUÁREZ VEGA', ciudad: 'Bucaramanga', email: 'diana.suarez@demo.com', persona: '2' },
];

const SERVICIOS = [
  { codigo: 'SRV001', desc: 'Consulta medicina general', tipo: 'servicio', um: 'EA', precio: 85000, iva: 19 },
  { codigo: 'SRV002', desc: 'Procedimiento ambulatorio menor', tipo: 'servicio', um: 'EA', precio: 250000, iva: 19 },
  { codigo: 'SRV003', desc: 'Consulta especialista cardiología', tipo: 'servicio', um: 'EA', precio: 180000, iva: 19 },
  { codigo: 'SRV004', desc: 'Consulta especialista pediatría', tipo: 'servicio', um: 'EA', precio: 165000, iva: 19 },
  { codigo: 'SRV005', desc: 'Consulta especialista ginecología', tipo: 'servicio', um: 'EA', precio: 175000, iva: 19 },
  { codigo: 'SRV006', desc: 'Electrocardiograma (ECG)', tipo: 'servicio', um: 'EA', precio: 95000, iva: 19 },
  { codigo: 'SRV007', desc: 'Ecografía abdominal', tipo: 'servicio', um: 'EA', precio: 220000, iva: 19 },
  { codigo: 'SRV008', desc: 'Radiografía de tórax PA', tipo: 'servicio', um: 'EA', precio: 78000, iva: 19 },
  { codigo: 'SRV009', desc: 'Toma de muestra laboratorio', tipo: 'servicio', um: 'EA', precio: 35000, iva: 19 },
  { codigo: 'SRV010', desc: 'Hemograma completo', tipo: 'servicio', um: 'EA', precio: 42000, iva: 19 },
  { codigo: 'SRV011', desc: 'Perfil lipídico', tipo: 'servicio', um: 'EA', precio: 68000, iva: 19 },
  { codigo: 'SRV012', desc: 'Glicemia en ayunas', tipo: 'servicio', um: 'EA', precio: 28000, iva: 19 },
  { codigo: 'SRV013', desc: 'Sesión fisioterapia (45 min)', tipo: 'servicio', um: 'EA', precio: 72000, iva: 19 },
  { codigo: 'SRV014', desc: 'Sesión terapia respiratoria', tipo: 'servicio', um: 'EA', precio: 65000, iva: 19 },
  { codigo: 'SRV015', desc: 'Curación y vendaje', tipo: 'servicio', um: 'EA', precio: 45000, iva: 19 },
  { codigo: 'SRV016', desc: 'Vacunación influenza', tipo: 'servicio', um: 'EA', precio: 98000, iva: 19 },
  { codigo: 'SRV017', desc: 'Control prenatal', tipo: 'servicio', um: 'EA', precio: 120000, iva: 19 },
  { codigo: 'SRV018', desc: 'Citología cervicouterina', tipo: 'servicio', um: 'EA', precio: 89000, iva: 19 },
  { codigo: 'SRV019', desc: 'Consulta psicología clínica', tipo: 'servicio', um: 'EA', precio: 110000, iva: 19 },
  { codigo: 'SRV020', desc: 'Consulta nutrición', tipo: 'servicio', um: 'EA', precio: 95000, iva: 19 },
  { codigo: 'PRD001', desc: 'Kit curación estéril', tipo: 'producto', um: 'KIT', precio: 18500, iva: 19 },
  { codigo: 'PRD002', desc: 'Mascarilla quirúrgica caja x50', tipo: 'producto', um: 'CJ', precio: 32000, iva: 19 },
  { codigo: 'PRD003', desc: 'Guantes examen caja x100', tipo: 'producto', um: 'CJ', precio: 45000, iva: 19 },
  { codigo: 'PRD004', desc: 'Suero fisiológico 500 ml', tipo: 'producto', um: 'UND', precio: 8500, iva: 5 },
  { codigo: 'PRD005', desc: 'Jeringa 10 ml desechable', tipo: 'producto', um: 'UND', precio: 2200, iva: 19 },
  { codigo: 'PRD006', desc: 'Oxímetro de pulso portátil', tipo: 'producto', um: 'UND', precio: 185000, iva: 19 },
  { codigo: 'PRD007', desc: 'Tensiómetro digital brazo', tipo: 'producto', um: 'UND', precio: 145000, iva: 19 },
  { codigo: 'PRD008', desc: 'Alcohol antiséptico 1 litro', tipo: 'producto', um: 'UND', precio: 12800, iva: 19 },
  { codigo: 'PRD009', desc: 'Termómetro digital clínico', tipo: 'producto', um: 'UND', precio: 35000, iva: 19 },
  { codigo: 'PRD010', desc: 'Silla de ruedas estándar', tipo: 'producto', um: 'UND', precio: 520000, iva: 19 },
];

async function main() {
  const ciaRes = await pool.query('SELECT id, razon_social FROM cia WHERE id = $1', [ciaId]);
  if (!ciaRes.rows.length) throw new Error(`Empresa id=${ciaId} no encontrada`);

  let tercerosNuevos = 0;
  for (const t of TERCEROS) {
    const res = await pool.query(
      `INSERT INTO terceros (
        cia_id, tipo, tipo_documento, numero_documento, dv, razon_social,
        tipo_persona, regimen, responsabilidad_fiscal, direccion, ciudad, departamento,
        pais, telefono, email, activo
      ) VALUES ($1, 'cliente', $2, $3, $4, $5, $6, $7, 'R-99-PN', $8, $9, $10, 'CO', $11, $12, true)
      ON CONFLICT (cia_id, tipo_documento, numero_documento) DO NOTHING
      RETURNING id`,
      [
        ciaId,
        t.tipo_documento,
        t.numero,
        t.dv,
        t.razon,
        t.persona || '1',
        t.persona === '2' ? '49' : '48',
        `Carrera ${Math.floor(Math.random() * 80 + 1)} # ${Math.floor(Math.random() * 50 + 1)}-${Math.floor(Math.random() * 90 + 10)}`,
        t.ciudad,
        t.ciudad === 'Bogotá' ? 'Cundinamarca' : 'Demo',
        `60${Math.floor(Math.random() * 9000000 + 1000000)}`,
        t.email,
      ]
    );
    if (res.rows.length) tercerosNuevos += 1;
  }

  let serviciosNuevos = 0;
  for (const s of SERVICIOS) {
    const res = await pool.query(
      `INSERT INTO servicios (
        cia_id, codigo, descripcion, tipo, unidad_medida, precio_unitario,
        iva_porcentaje, ico_porcentaje, codigo_estandar, tipo_codigo_estandar, activo
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, '999', true)
      ON CONFLICT (cia_id, codigo) DO NOTHING
      RETURNING id`,
      [ciaId, s.codigo, s.desc, s.tipo, s.um, s.precio, s.iva, s.codigo]
    );
    if (res.rows.length) serviciosNuevos += 1;
  }

  const totales = await pool.query(
    `SELECT
      (SELECT COUNT(*)::int FROM terceros WHERE cia_id = $1) AS terceros,
      (SELECT COUNT(*)::int FROM servicios WHERE cia_id = $1) AS servicios`,
    [ciaId]
  );

  console.log(`Empresa: ${ciaRes.rows[0].razon_social} (id=${ciaId})`);
  console.log(`Terceros insertados: ${tercerosNuevos} (total: ${totales.rows[0].terceros})`);
  console.log(`Artículos insertados: ${serviciosNuevos} (total: ${totales.rows[0].servicios})`);
  await pool.end();
}

main().catch(async (e) => {
  console.error('Error:', e.message);
  await pool.end();
  process.exit(1);
});
