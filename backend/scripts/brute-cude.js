/**
 * Prueba variantes de fórmula CUDE contra el UUID del último envío.
 * No imprime secretos; solo indica qué variante coincide.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DOMParser } = require('@xmldom/xmldom');
const pool = require('../db/pool');

const TARGET = 'af6fc204d4770c9ce80db0b8b4ee7b73c393ee6b572a95ed9a23fb0bd4cae86d1bd8d950a2e21a41ba29b901c60b1f8a';
const XML = fs.readFileSync(
  path.join(__dirname, '..', 'data', 'clientes', '900345765', 'xml', 'recibidos', '1781555459505_nota_input.xml'),
  'utf8'
);

function sha384(s) {
  return crypto.createHash('sha384').update(s, 'utf8').digest('hex');
}

function trunc(v) {
  const n = Number(v || 0);
  return (Math.trunc(n * 100) / 100).toFixed(2);
}

function extractTax(doc, code) {
  const taxTotals = doc.getElementsByTagName('cac:TaxTotal');
  for (let i = 0; i < taxTotals.length; i++) {
    const subs = taxTotals[i].getElementsByTagName('cac:TaxSubtotal');
    for (let j = 0; j < subs.length; j++) {
      const scheme = subs[j].getElementsByTagName('cac:TaxScheme')[0];
      const id = scheme?.getElementsByTagName('cbc:ID')[0]?.textContent?.trim();
      if (id === code) {
        return subs[j].getElementsByTagName('cbc:TaxAmount')[0]?.textContent?.trim() || '0.00';
      }
    }
  }
  return '0.00';
}

function partyId(doc, tag) {
  const party = doc.getElementsByTagName(tag)[0]?.getElementsByTagName('cac:Party')[0];
  const idEl = party?.getElementsByTagName('cac:PartyIdentification')[0]
    ?.getElementsByTagName('cbc:ID')[0];
  return {
    num: idEl?.textContent?.trim() || '',
    schemeId: idEl?.getAttribute('schemeID') || '',
    schemeName: idEl?.getAttribute('schemeName') || '',
  };
}

function stripDateTime(date, time) {
  const d = date.replace(/-/g, '');
  const t = time.replace(/-05:00$/, '').replace(/:/g, '');
  return d + t;
}

async function main() {
  const doc = new DOMParser().parseFromString(XML, 'text/xml');
  const num = doc.getElementsByTagName('cbc:ID')[0]?.textContent?.trim();
  const date = doc.getElementsByTagName('cbc:IssueDate')[0]?.textContent?.trim();
  const time = doc.getElementsByTagName('cbc:IssueTime')[0]?.textContent?.trim();
  const line = trunc(doc.getElementsByTagName('cbc:LineExtensionAmount')[0]?.textContent);
  const pay = trunc(doc.getElementsByTagName('cbc:PayableAmount')[0]?.textContent);
  const amb = doc.getElementsByTagName('cbc:ProfileExecutionID')[0]?.textContent?.trim() || '2';
  const iva = trunc(extractTax(doc, '01'));
  const inc = trunc(extractTax(doc, '04'));
  const ica = trunc(extractTax(doc, '03'));
  const sup = partyId(doc, 'cac:AccountingSupplierParty');
  const cus = partyId(doc, 'cac:AccountingCustomerParty');

  const cia = (await pool.query('SELECT clave_tecnica FROM cia WHERE nit=$1', ['900345765'])).rows[0];
  const res = (await pool.query(
    `SELECT clave_tecnica FROM resoluciones WHERE cia_id=(SELECT id FROM cia WHERE nit=$1) AND clave_tecnica IS NOT NULL LIMIT 1`,
    ['900345765']
  )).rows[0];
  const pin = cia?.clave_tecnica || '';
  const clave = res?.clave_tecnica || '';

  const taxSets = [
    ['01', '04', '03'],
    ['01', '02', '03'],
  ];

  const variants = [];
  for (const [c1, c2, c3] of taxSets) {
    const v1 = { iva, inc: trunc(extractTax(doc, c2)), ica: trunc(extractTax(doc, c3)) };
    for (const secret of [
      { name: 'PIN', value: pin },
      { name: 'CLAVE_RESOLUCION', value: clave },
    ]) {
      for (const dt of [
        { name: 'con_simbolos', date, time },
        { name: 'sin_simbolos', date: stripDateTime(date, time).slice(0, 8), time: stripDateTime(date, time).slice(8) },
        { name: 'sin_simbolos_join', date: '', time: stripDateTime(date, time) },
      ]) {
        const fec = dt.name === 'sin_simbolos_join' ? '' : dt.date;
        const hor = dt.name === 'sin_simbolos_join' ? dt.time : dt.time;
        const fecHor = dt.name === 'sin_simbolos_join' ? stripDateTime(date, time) : `${fec}${hor}`;

        variants.push({
          label: `${secret.name}|${dt.name}|tax ${c1}${c2}${c3}|sin TipAdq`,
          str: `${num}${fecHor}${line}${c1}${v1.iva}${c2}${v1.inc}${c3}${v1.ica}${pay}${sup.num}${cus.num}${secret.value}${amb}`,
        });
        variants.push({
          label: `${secret.name}|${dt.name}|tax ${c1}${c2}${c3}|TipAdq schemeID`,
          str: `${num}${fecHor}${line}${c1}${v1.iva}${c2}${v1.inc}${c3}${v1.ica}${pay}${sup.num}${cus.schemeId}${cus.num}${secret.value}${amb}`,
        });
        variants.push({
          label: `${secret.name}|${dt.name}|tax ${c1}${c2}${c3}|TipAdq schemeName`,
          str: `${num}${fecHor}${line}${c1}${v1.iva}${c2}${v1.inc}${c3}${v1.ica}${pay}${sup.num}${cus.schemeName}${cus.num}${secret.value}${amb}`,
        });
      }
    }
  }

  const matches = variants.filter((v) => sha384(v.str) === TARGET);
  console.log('UUID objetivo:', TARGET.substring(0, 16) + '...');
  console.log('Coincidencias:', matches.length);
  matches.forEach((m) => console.log('  MATCH:', m.label));

  if (!matches.length) {
    console.log('Ninguna variante coincide. Primeras 3 cadenas (secret redacted):');
    variants.slice(0, 3).forEach((v) => {
      console.log(' ', v.label, '->', v.str.replace(pin, '[PIN]').replace(clave, '[CLAVE]'));
    });
  }

  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
