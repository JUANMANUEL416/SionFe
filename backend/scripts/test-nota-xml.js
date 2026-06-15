const { buildNotaXml, formatXmlDate } = require('../services/xml-builder');

const resolucion = {
  nro_resolucion: '18760000001',
  fecha_expedicion: new Date('2019-01-19'),
  fecha_vencimiento: new Date('2030-01-19'),
  clave_tecnica: 'x',
};
const cia = {
  nit: '900345765',
  digito_verificacion: '1',
  razon_social: 'TEST',
  software_id: 'abc',
  ambiente_dian: 'habilitacion',
};
const sede = {
  direccion: 'CALLE 1',
  ciudad: 'CODAZZI',
  departamento: 'CESAR',
  ciudad_codigo: '11001',
  departamento_codigo: '11',
  telefono: '123',
  email: 'a@b.com',
};
const nota = {
  tipo: '91',
  prefijo: '01C',
  numero_completo: '01C000001',
  moneda: 'COP',
  subtotal: 120000,
  total_iva: 22800,
  total_nota: 142800,
  fecha_emision: '2026-06-15',
  hora_emision: '14:15:31',
  concepto_correccion: '2',
  descripcion_motivo: 'Anulacion',
  factura_ref_numero: 'SETP990000202',
  factura_ref_cufe: 'abc',
  factura_ref_fecha: '2026-06-15',
  cliente_nit: '11235943',
  cliente_razon_social: 'Cliente',
};
const facturaRef = {
  numero_completo: 'SETP990000202',
  cufe: 'abc',
  fecha_emision: '2026-06-15',
  forma_pago: '2',
  medio_pago: '10',
  fecha_vencimiento: '2026-06-15',
  cliente_nit: '11235943',
  cliente_dv: '1',
  cliente_tipo_doc: '13',
  cliente_tipo_persona: '2',
  cliente_razon_social: 'Cliente',
  cliente_direccion: 'calle',
  cliente_ciudad: 'BOGOTA',
  cliente_departamento: 'CUND',
  cliente_ciudad_codigo: '11001',
  cliente_departamento_codigo: '11',
  cliente_telefono: '300',
  cliente_email: 'c@d.com',
};

const xml = buildNotaXml({ cia, sede, resolucion, nota, facturaRef });

const checks = [
  ['StartDate ISO', xml.includes('<cbc:StartDate>2019-01-19</cbc:StartDate>')],
  ['No bad date', !xml.includes('Sat Jan')],
  ['Supplier TaxLevelCode', xml.includes('<cbc:TaxLevelCode listName="48">')],
  ['Colombia es x2+', (xml.match(/languageID="es">Colombia/g) || []).length >= 2],
  ['Header+line TaxableAmount', (xml.match(/TaxableAmount/g) || []).length >= 2],
  ['Line TaxScheme IVA', xml.includes('<cac:CreditNoteLine>')],
  ['PaymentMeans', xml.includes('<cac:PaymentMeans>')],
  ['Supplier PartyIdentification', xml.includes('<cac:AccountingSupplierParty>') && (xml.match(/<cac:PartyIdentification>/g) || []).length >= 2],
  ['DiscrepancyDescription DIAN', xml.includes('<cbc:Description>Anulación de factura electrónica</cbc:Description>')],
];

for (const [name, ok] of checks) {
  console.log(ok ? 'OK' : 'FAIL', name);
}
