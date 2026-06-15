// services/signer.js - Firma XAdES-EPES para DIAN Colombia (multi-tenant)
const forge = require('node-forge');
const fs = require('fs');
const path = require('path');
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
const crypto = require('crypto');

const DIAN_POLICY_URL = 'https://facturaelectronica.dian.gov.co/politicadefirma/v2/politicadefirmav2.pdf';
const DIAN_POLICY_HASH = 'dMoMvtcG5aIzgYo0tIsSQeVJBDnUnfSOfBpxXrmor0Y=';

const XMLDSIG_NS = 'http://www.w3.org/2000/09/xmldsig#';
const XADES_NS = 'http://uri.etsi.org/01903/v1.3.2#';
const EXT_NS = 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2';
const INC_C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
const DIGEST_SHA256 = 'http://www.w3.org/2001/04/xmlenc#sha256';
const SIG_RSA_SHA256 = 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256';
const KEY_INFO_ID = 'KeyInfo';

const OID_TO_SHORT = {
  '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST',
  '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.12': 'T', '2.5.4.42': 'GN',
  '2.5.4.4': 'SN', '2.5.4.5': 'SERIALNUMBER', '2.5.4.9': 'STREET',
  '1.2.840.113549.1.9.1': 'E', '0.9.2342.19200300.100.1.25': 'DC',
};

function hexSerialToDecimal(hexStr) {
  let hex = hexStr.replace(/:/g, '').toLowerCase();
  if (hex.length % 2 !== 0) hex = '0' + hex;
  let decimal = '0';
  for (let i = 0; i < hex.length; i++) {
    const digit = parseInt(hex[i], 16);
    let carry = digit;
    const r = [];
    for (let j = decimal.length - 1; j >= 0; j--) {
      const val = parseInt(decimal[j], 10) * 16 + carry;
      r.unshift(val % 10);
      carry = Math.floor(val / 10);
    }
    while (carry > 0) {
      r.unshift(carry % 10);
      carry = Math.floor(carry / 10);
    }
    decimal = r.join('') || '0';
  }
  return decimal;
}

function formatIssuerRfc2253(issuerAttributes) {
  const parts = [];
  for (let i = issuerAttributes.length - 1; i >= 0; i--) {
    const attr = issuerAttributes[i];
    const shortName = OID_TO_SHORT[attr.type] || forge.pki.oids[attr.type] || attr.type;
    parts.push(`${shortName}=${attr.value}`);
  }
  return parts.join(', ');
}

function extractTaxAmount(doc, taxSchemeId) {
  const taxTotals = doc.getElementsByTagName('cac:TaxTotal');
  for (let i = 0; i < taxTotals.length; i++) {
    const subtotals = taxTotals[i].getElementsByTagName('cac:TaxSubtotal');
    for (let j = 0; j < subtotals.length; j++) {
      const scheme = subtotals[j].getElementsByTagName('cac:TaxScheme')[0];
      if (!scheme) continue;
      const schemeId = scheme.getElementsByTagName('cbc:ID')[0]?.textContent?.trim();
      if (schemeId === taxSchemeId) {
        return subtotals[j].getElementsByTagName('cbc:TaxAmount')[0]?.textContent?.trim() || '0.00';
      }
    }
  }
  return '0.00';
}

function getDocumentRootName(doc) {
  const root = doc.documentElement;
  if (!root) return 'Invoice';
  const localName = (root.localName || root.nodeName || '').replace(/^.*:/, '');
  if (localName === 'CreditNote') return 'CreditNote';
  if (localName === 'DebitNote') return 'DebitNote';
  return 'Invoice';
}

function getPartyIdentification(partyNode) {
  if (!partyNode) return { id: '', schemeId: '' };
  const partyId = partyNode.getElementsByTagName('cac:PartyIdentification')[0];
  const idEl = partyId?.getElementsByTagName('cbc:ID')[0];
  if (!idEl) {
    const companyId = partyNode.getElementsByTagName('cbc:CompanyID')[0];
    return {
      id: companyId?.textContent?.trim() || '',
      schemeId: companyId?.getAttribute('schemeName') || '',
    };
  }
  return {
    id: idEl.textContent?.trim() || '',
    schemeId: idEl.getAttribute('schemeName') || idEl.getAttribute('schemeID') || '',
  };
}

function buildQrCodeText(doc, hash, ambiente) {
  const rootName = getDocumentRootName(doc);
  const esNota = rootName === 'CreditNote' || rootName === 'DebitNote';
  const numero = doc.getElementsByTagName('cbc:ID')[0]?.textContent?.trim() || '';
  const fecha = doc.getElementsByTagName('cbc:IssueDate')[0]?.textContent?.trim() || '';
  const total = doc.getElementsByTagName('cbc:PayableAmount')[0]?.textContent?.trim() || '0.00';
  const supplierParty = doc.getElementsByTagName('cac:AccountingSupplierParty')[0]
    ?.getElementsByTagName('cac:Party')[0];
  const customerParty = doc.getElementsByTagName('cac:AccountingCustomerParty')[0]
    ?.getElementsByTagName('cac:Party')[0];
  const supplier = getPartyIdentification(supplierParty).id;
  const customer = getPartyIdentification(customerParty).id;
  const catalogBase = ambiente === 'produccion'
    ? 'https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey='
    : 'https://catalogo-vpfe-hab.dian.gov.co/document/searchqr?documentkey=';
  const hashLabel = esNota ? 'CUDE' : 'CUFE';
  const numeroLabel = esNota ? 'NroDocumento' : 'NroFactura';
  const fechaLabel = esNota ? 'FechaDocumento' : 'FechaFactura';
  const totalLabel = esNota ? 'ValorTotalDocumento' : 'ValorTotalFactura';
  return `${numeroLabel}=${numero}, NitFacturador=${supplier}, NitAdquiriente=${customer}, ${fechaLabel}=${fecha}, ${totalLabel}=${total}, ${hashLabel}=${hash}, QRCode=${catalogBase}${hash}`;
}

function calculateSoftwareSecurityCode(softwareId, pinSoftware, documentNumber) {
  const sscString = `${softwareId}${pinSoftware}${documentNumber}`;
  return crypto.createHash('sha384').update(sscString, 'utf8').digest('hex');
}

function truncateAmount(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return '0.00';
  const truncated = Math.trunc(n * 100) / 100;
  return truncated.toFixed(2);
}

function buildDocumentHashString(doc, secretKey) {
  const invoiceNumber = doc.getElementsByTagName('cbc:ID')[0]?.textContent?.trim() || '';
  const issueDate = doc.getElementsByTagName('cbc:IssueDate')[0]?.textContent?.trim() || '';
  const issueTime = doc.getElementsByTagName('cbc:IssueTime')[0]?.textContent?.trim() || '';
  const lineExtension = truncateAmount(
    doc.getElementsByTagName('cbc:LineExtensionAmount')[0]?.textContent || '0.00'
  );

  const valImp1 = truncateAmount(extractTaxAmount(doc, '01'));
  const valImp2 = truncateAmount(extractTaxAmount(doc, '04'));
  const valImp3 = truncateAmount(extractTaxAmount(doc, '03'));
  const payable = truncateAmount(
    doc.getElementsByTagName('cbc:PayableAmount')[0]?.textContent || '0.00'
  );

  const supplierParty = doc.getElementsByTagName('cac:AccountingSupplierParty')[0]
    ?.getElementsByTagName('cac:Party')[0];
  const customerParty = doc.getElementsByTagName('cac:AccountingCustomerParty')[0]
    ?.getElementsByTagName('cac:Party')[0];
  const supplierID = getPartyIdentification(supplierParty).id;
  const customerID = getPartyIdentification(customerParty).id;
  const profileExecutionID = doc.getElementsByTagName('cbc:ProfileExecutionID')[0]?.textContent?.trim() || '2';

  return `${invoiceNumber}${issueDate}${issueTime}${lineExtension}01${valImp1}04${valImp2}03${valImp3}${payable}${supplierID}${customerID}${secretKey}${profileExecutionID}`;
}

function calculateDocumentHash(doc, claveTecnica, pinSoftware) {
  const rootName = getDocumentRootName(doc);
  const esNota = rootName === 'CreditNote' || rootName === 'DebitNote';
  const secretKey = esNota ? (pinSoftware || '') : (claveTecnica || '');
  const label = esNota ? 'CUDE' : 'CUFE';

  if (!secretKey) {
    const msg = esNota
      ? 'PIN del software no configurado (cia.clave_tecnica en Config. Cliente)'
      : 'Clave técnica de resolución no configurada';
    console.warn(`[${label}] ${msg}`);
    if (esNota) {
      throw new Error(`[${label}] ${msg}. El CUDE de notas crédito/débito exige el PIN DIAN, no la clave técnica de la resolución.`);
    }
  } else {
    console.log(`[${label}] Usando ${esNota ? 'PIN del software' : 'clave técnica'} (${secretKey.length} caracteres)`);
  }

  const hashString = buildDocumentHashString(doc, secretKey);
  const hash = crypto.createHash('sha384').update(hashString, 'utf8').digest('hex');

  console.log(`[${label}] Cadena:`, hashString);
  console.log(`[${label}] SHA-384:`, hash);
  return hash;
}

function removeExistingSignatures(doc) {
  const extContents = doc.getElementsByTagNameNS(EXT_NS, 'ExtensionContent');
  if (extContents && extContents.length >= 2) {
    const target = extContents[1];
    const sigs = target.getElementsByTagNameNS(XMLDSIG_NS, 'Signature');
    for (let i = sigs.length - 1; i >= 0; i--) {
      sigs[i].parentNode.removeChild(sigs[i]);
    }
  }
}

const { C14nCanonicalization } = require('xml-crypto');

/**
 * Recolecta los namespaces declarados en los ancestros de un nodo (igual que
 * xml-crypto findAncestorNs/collectAncestorNamespaces) para canonicalizar el
 * nodo "en contexto" con C14N inclusivo, tal como lo hace la DIAN al validar.
 */
function getAncestorNamespaces(node) {
  const nsArray = [];
  let parent = node.parentNode;
  while (parent && parent.nodeType === 1) {
    if (parent.attributes) {
      for (let i = 0; i < parent.attributes.length; i++) {
        const attr = parent.attributes[i];
        if (attr && attr.nodeName && /^xmlns(:|$)/.test(attr.nodeName)) {
          nsArray.push({ prefix: attr.nodeName.replace(/^xmlns:?/, ''), namespaceURI: attr.nodeValue || '' });
        }
      }
    }
    parent = parent.parentNode;
  }
  const seen = new Set();
  const deduped = [];
  for (const ns of nsArray) {
    if (!seen.has(ns.prefix)) { seen.add(ns.prefix); deduped.push(ns); }
  }
  const ownPrefix = node.prefix || '';
  return deduped.filter((ns) => ns.prefix !== ownPrefix);
}

function c14nInContext(node) {
  const c14n = new C14nCanonicalization();
  return c14n.process(node, { ancestorNamespaces: getAncestorNamespaces(node) }).toString();
}

function digestNodeInContext(node) {
  return crypto.createHash('sha256').update(c14nInContext(node), 'utf8').digest('base64');
}

function getBogotaDateTime() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value || '00';
  return {
    fecha: `${get('year')}-${get('month')}-${get('day')}`,
    hora: `${get('hour')}:${get('minute')}:${get('second')}`,
  };
}

function getSigningTimeBogota() {
  const { fecha, hora } = getBogotaDateTime();
  const ms = String(new Date().getMilliseconds()).padStart(3, '0');
  return `${fecha}T${hora}.${ms}-05:00`;
}

/**
 * Firma un XML UBL con XAdES-EPES.
 * @param {string} xmlString - XML a firmar
 * @param {object} ciaConfig - Configuración de la CIA desde BD
 * @param {string} ciaConfig.cert_carpeta - Ruta de la carpeta del certificado
 * @param {string} ciaConfig.cert_archivo - Nombre del archivo .p12/.pfx
 * @param {string} ciaConfig.cert_password - Contraseña del certificado
 * @param {string} ciaConfig.software_id - ID del software registrado en DIAN
 * @param {string} ciaConfig.clave_tecnica - Clave técnica de la resolución DIAN (solo CUFE)
 * @param {string} ciaConfig.pin_software - PIN del software registrado en DIAN (huella SSC)
 * @param {boolean} ciaConfig.test_mode - Si es true, no firma
 */
async function signXML(xmlString, ciaConfig = {}) {
  if (ciaConfig.test_mode) {
    console.log('[SIGNER] MODO DE PRUEBA - XML no sera firmado');
    return `<!-- MODO DE PRUEBA: XML NO FIRMADO -->\n${xmlString}`;
  }

  const certPath = path.join(ciaConfig.cert_carpeta || '', ciaConfig.cert_archivo || 'cert.p12');
  const certPass = ciaConfig.cert_password || '';
  const softwareId = ciaConfig.software_id || '';
  const claveTecnica = ciaConfig.clave_tecnica || '';
  const pinSoftware = ciaConfig.pin_software || '';

  if (!fs.existsSync(certPath)) {
    throw new Error(`Certificado no encontrado en: ${certPath}`);
  }

  try {
    const p12Der = fs.readFileSync(certPath);
    const p12Asn1 = forge.asn1.fromDer(p12Der.toString('binary'));
    const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, certPass);

    let certificate, privateKey;
    for (const sc of p12.safeContents) {
      for (const bag of sc.safeBags) {
        if (bag.type === forge.pki.oids.certBag) certificate = bag.cert;
        if (bag.type === forge.pki.oids.pkcs8ShroudedKeyBag) privateKey = bag.key;
      }
    }
    if (!certificate || !privateKey) throw new Error('Certificado o clave privada no encontrados en el P12');

    const privateKeyPem = forge.pki.privateKeyToPem(privateKey);
    const serializer = new XMLSerializer();
    const doc = new DOMParser().parseFromString(xmlString, 'text/xml');

    removeExistingSignatures(doc);

    const cufe = calculateDocumentHash(doc, claveTecnica, pinSoftware);
    const uuidEl = doc.getElementsByTagName('cbc:UUID')[0];
    if (uuidEl) {
      uuidEl.textContent = cufe;
      console.log(`[SIGNER] ${getDocumentRootName(doc) === 'Invoice' ? 'CUFE' : 'CUDE'} asignado`);
    }

    const invoiceNumber = doc.getElementsByTagName('cbc:ID')[0]?.textContent?.trim() || '';
    const ssc = calculateSoftwareSecurityCode(softwareId, pinSoftware, invoiceNumber);
    const sscEls = doc.getElementsByTagNameNS('*', 'SoftwareSecurityCode');
    if (sscEls && sscEls.length > 0) sscEls[0].textContent = ssc;

    const qrText = buildQrCodeText(doc, cufe, ciaConfig.ambiente_dian || 'habilitacion');
    const qrEls = doc.getElementsByTagNameNS('*', 'QRCode');
    if (qrEls && qrEls.length > 0) qrEls[0].textContent = qrText;

    const certDer = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes();
    const certDigest = crypto.createHash('sha256').update(certDer, 'binary').digest('base64');
    const certSerialDec = hexSerialToDecimal(certificate.serialNumber);
    const certIssuer = formatIssuerRfc2253(certificate.issuer.attributes);
    const certBase64 = forge.util.encode64(certDer);

    const signingTime = getSigningTimeBogota();
    const signatureId = `xmldsig-${crypto.randomUUID()}`;
    const signedPropertiesId = `xmldsig-${crypto.randomUUID()}-signedprops`;
    const signatureValueId = `xmldsig-${crypto.randomUUID()}-sigvalue`;
    const objectId = `xmldsig-${crypto.randomUUID()}-object`;
    const refDocId = `xmldsig-${crypto.randomUUID()}-ref0`;
    const refKeyInfoId = `xmldsig-${crypto.randomUUID()}-ref1`;
    const refPropsId = `xmldsig-${crypto.randomUUID()}-ref2`;

    // El digest del documento se calcula sobre el XML SIN firma (transform enveloped):
    // canonicalizacion C14N inclusiva del elemento raiz tal cual la hara la DIAN.
    const xmlNoSig = serializer.serializeToString(doc);
    const docNoSig = new DOMParser().parseFromString(xmlNoSig, 'text/xml');
    const documentDigest = digestNodeInContext(docNoSig.documentElement);

    const extContents = doc.getElementsByTagNameNS(EXT_NS, 'ExtensionContent');
    if (!extContents || extContents.length < 2) {
      throw new Error('Se necesitan al menos 2 ExtensionContent en UBLExtensions');
    }

    // Se construye la firma completa con digests placeholder y se inserta en el
    // arbol del documento. Luego se canonicalizan los nodos EN CONTEXTO (heredando
    // los namespaces ancestros: default, cac, cbc, ext, sts, xades141, xsi...),
    // que es exactamente lo que valida la DIAN con C14N inclusivo. Esto evita ZE02.
    const fullSignature =
      `<ds:Signature xmlns:ds="${XMLDSIG_NS}" xmlns:xades="${XADES_NS}" Id="${signatureId}">` +
      `<ds:SignedInfo>` +
      `<ds:CanonicalizationMethod Algorithm="${INC_C14N}"/>` +
      `<ds:SignatureMethod Algorithm="${SIG_RSA_SHA256}"/>` +
      `<ds:Reference Id="${refDocId}" URI="">` +
      `<ds:Transforms>` +
      `<ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>` +
      `</ds:Transforms>` +
      `<ds:DigestMethod Algorithm="${DIGEST_SHA256}"/>` +
      `<ds:DigestValue>${documentDigest}</ds:DigestValue>` +
      `</ds:Reference>` +
      `<ds:Reference Id="${refKeyInfoId}" URI="#${KEY_INFO_ID}">` +
      `<ds:DigestMethod Algorithm="${DIGEST_SHA256}"/>` +
      `<ds:DigestValue>__KEYINFO__</ds:DigestValue>` +
      `</ds:Reference>` +
      `<ds:Reference Id="${refPropsId}" Type="http://uri.etsi.org/01903#SignedProperties" URI="#${signedPropertiesId}">` +
      `<ds:DigestMethod Algorithm="${DIGEST_SHA256}"/>` +
      `<ds:DigestValue>__SIGNEDPROPS__</ds:DigestValue>` +
      `</ds:Reference>` +
      `</ds:SignedInfo>` +
      `<ds:SignatureValue Id="${signatureValueId}">__SIGVALUE__</ds:SignatureValue>` +
      `<ds:KeyInfo Id="${KEY_INFO_ID}">` +
      `<ds:X509Data><ds:X509Certificate>${certBase64}</ds:X509Certificate></ds:X509Data>` +
      `</ds:KeyInfo>` +
      `<ds:Object Id="${objectId}">` +
      `<xades:QualifyingProperties Target="#${signatureId}">` +
      `<xades:SignedProperties Id="${signedPropertiesId}">` +
      `<xades:SignedSignatureProperties>` +
      `<xades:SigningTime>${signingTime}</xades:SigningTime>` +
      `<xades:SigningCertificate><xades:Cert>` +
      `<xades:CertDigest><ds:DigestMethod Algorithm="${DIGEST_SHA256}"/><ds:DigestValue>${certDigest}</ds:DigestValue></xades:CertDigest>` +
      `<xades:IssuerSerial><ds:X509IssuerName>${certIssuer}</ds:X509IssuerName><ds:X509SerialNumber>${certSerialDec}</ds:X509SerialNumber></xades:IssuerSerial>` +
      `</xades:Cert></xades:SigningCertificate>` +
      `<xades:SignaturePolicyIdentifier><xades:SignaturePolicyId>` +
      `<xades:SigPolicyId><xades:Identifier>${DIAN_POLICY_URL}</xades:Identifier></xades:SigPolicyId>` +
      `<xades:SigPolicyHash><ds:DigestMethod Algorithm="${DIGEST_SHA256}"/><ds:DigestValue>${DIAN_POLICY_HASH}</ds:DigestValue></xades:SigPolicyHash>` +
      `</xades:SignaturePolicyId></xades:SignaturePolicyIdentifier>` +
      `<xades:SignerRole><xades:ClaimedRoles><xades:ClaimedRole>supplier</xades:ClaimedRole></xades:ClaimedRoles></xades:SignerRole>` +
      `</xades:SignedSignatureProperties></xades:SignedProperties>` +
      `</xades:QualifyingProperties>` +
      `</ds:Object>` +
      `</ds:Signature>`;

    const sigDoc = new DOMParser().parseFromString(fullSignature, 'text/xml');
    const sigNode = doc.importNode(sigDoc.documentElement, true);
    extContents[1].appendChild(sigNode);

    const keyInfoNode = sigNode.getElementsByTagNameNS(XMLDSIG_NS, 'KeyInfo')[0];
    const signedPropsNode = sigNode.getElementsByTagNameNS(XADES_NS, 'SignedProperties')[0];
    const signedInfoNode = sigNode.getElementsByTagNameNS(XMLDSIG_NS, 'SignedInfo')[0];
    const sigValueNode = sigNode.getElementsByTagNameNS(XMLDSIG_NS, 'SignatureValue')[0];
    const refNodes = signedInfoNode.getElementsByTagNameNS(XMLDSIG_NS, 'Reference');

    const setRefDigest = (refNode, value) => {
      refNode.getElementsByTagNameNS(XMLDSIG_NS, 'DigestValue')[0].textContent = value;
    };
    setRefDigest(refNodes[1], digestNodeInContext(keyInfoNode));
    setRefDigest(refNodes[2], digestNodeInContext(signedPropsNode));

    const signedInfoC14n = c14nInContext(signedInfoNode);
    const signatureValue = crypto.createSign('RSA-SHA256').update(signedInfoC14n).sign(privateKeyPem, 'base64');
    sigValueNode.textContent = signatureValue;

    const signedXml = serializer.serializeToString(doc);
    const hashLabel = getDocumentRootName(doc) === 'Invoice' ? 'CUFE' : 'CUDE';
    console.log(`[SIGNER] XML firmado con XAdES-EPES (C14N inclusivo en contexto, RSA-SHA256, 3 refs)`);
    console.log(`[SIGNER] ${hashLabel}:`, cufe);
    return signedXml;

  } catch (error) {
    console.error('[SIGNER] Error al firmar:', error);
    throw new Error(`Error al generar firma digital: ${error.message}`);
  }
}

module.exports = { signXML, getBogotaDateTime };
