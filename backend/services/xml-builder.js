// services/xml-builder.js - Genera XML UBL 2.1 para factura electrónica DIAN Colombia

const DIAN_PROVIDER_ID = '800197268';
const PROFILE_ID = 'DIAN 2.1: Factura Electrónica de Venta';

const TAX_SCHEMES = {
  '01': 'IVA',
  '03': 'ICA',
  '04': 'INC',
};

function formatAmount(val) {
  return parseFloat(val || 0).toFixed(2);
}

/** Fecha ISO yyyy-MM-dd para campos date del XML (evita "Sat Jan 19 2019..."). */
function formatXmlDate(d) {
  if (!d) return '';
  if (d instanceof Date && !Number.isNaN(d.getTime())) {
    return d.toISOString().split('T')[0];
  }
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.split('T')[0];
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
  return s.split('T')[0];
}

function escapeXml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function aggregateTaxes(detalle) {
  const groups = new Map();

  const addTax = (schemeId, percent, taxable, taxAmount) => {
    const pct = parseFloat(percent || 0).toFixed(2);
    const key = `${schemeId}|${pct}`;
    const current = groups.get(key) || {
      schemeId,
      name: TAX_SCHEMES[schemeId] || 'IVA',
      percent: pct,
      taxable: 0,
      taxAmount: 0,
    };
    current.taxable += parseFloat(taxable || 0);
    current.taxAmount += parseFloat(taxAmount || 0);
    groups.set(key, current);
  };

  for (const item of detalle) {
    const subtotal = parseFloat(item.subtotal || 0);
    addTax('01', item.iva_porcentaje, subtotal, item.iva_valor);
    if (parseFloat(item.ico_valor || 0) > 0 || parseFloat(item.ico_porcentaje || 0) > 0) {
      addTax('04', item.ico_porcentaje, subtotal, item.ico_valor);
    }
  }

  return [...groups.values()]
    .filter((g) => g.taxable > 0 || g.taxAmount > 0 || g.schemeId === '01')
    .map((g) => ({
      ...g,
      taxable: formatAmount(g.taxable),
      taxAmount: formatAmount(g.taxAmount),
    }));
}

function buildTaxTotalBlock(moneda, { schemeId, name, percent, taxable, taxAmount }) {
  return `
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${moneda}">${taxAmount}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${moneda}">${taxable}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${moneda}">${taxAmount}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:Percent>${percent}</cbc:Percent>
        <cac:TaxScheme>
          <cbc:ID>${schemeId}</cbc:ID>
          <cbc:Name>${name}</cbc:Name>
        </cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>`;
}

function buildLineTaxTotalBlock(moneda, { schemeId, name, percent, taxable, taxAmount }) {
  return `
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="${moneda}">${taxAmount}</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:TaxableAmount currencyID="${moneda}">${taxable}</cbc:TaxableAmount>
        <cbc:TaxAmount currencyID="${moneda}">${taxAmount}</cbc:TaxAmount>
        <cac:TaxCategory>
          <cbc:Percent>${percent}</cbc:Percent>
          <cac:TaxScheme>
            <cbc:ID>${schemeId}</cbc:ID>
            <cbc:Name>${name}</cbc:Name>
          </cac:TaxScheme>
        </cac:TaxCategory>
      </cac:TaxSubtotal>
    </cac:TaxTotal>`;
}

function buildSupplierPartyBlock(cia, sede, { prefijoCorporativo, taxLevelCode } = {}) {
  const nit = cia.nit;
  const dv = cia.digito_verificacion || '';
  const sedeDir = sede?.direccion || '';
  const sedeCiudad = sede?.ciudad || '';
  const sedeDpto = sede?.departamento || '';
  const sedeMpioCod = sede?.ciudad_codigo || '11001';
  const sedeDptoCod = sede?.departamento_codigo || '11';
  const sedeTel = sede?.telefono || '';
  const taxLevel = taxLevelCode || cia.responsabilidad_fiscal || 'R-99-PN';
  const prefijo = prefijoCorporativo || '';

  let xml = `
  <cac:AccountingSupplierParty>
    <cbc:AdditionalAccountID>1</cbc:AdditionalAccountID>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)" schemeID="${escapeXml(dv)}" schemeName="31">${escapeXml(nit)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>${escapeXml(cia.razon_social)}</cbc:Name>
      </cac:PartyName>`;

  if (sede) {
    xml += `
      <cac:PhysicalLocation>
        <cac:Address>
          <cbc:ID>${escapeXml(sedeMpioCod)}</cbc:ID>
          <cbc:CityName>${escapeXml(sedeCiudad)}</cbc:CityName>
          <cbc:CountrySubentity>${escapeXml(sedeDpto)}</cbc:CountrySubentity>
          <cbc:CountrySubentityCode>${escapeXml(sedeDptoCod)}</cbc:CountrySubentityCode>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(sedeDir)}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode>CO</cbc:IdentificationCode>
            <cbc:Name languageID="es">Colombia</cbc:Name>
          </cac:Country>
        </cac:Address>
      </cac:PhysicalLocation>`;
  }

  xml += `
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${escapeXml(cia.razon_social)}</cbc:RegistrationName>
        <cbc:CompanyID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)" schemeID="${escapeXml(dv)}" schemeName="31">${escapeXml(nit)}</cbc:CompanyID>
        <cbc:TaxLevelCode listName="48">${escapeXml(taxLevel)}</cbc:TaxLevelCode>
        <cac:RegistrationAddress>
          <cbc:ID>${escapeXml(sedeMpioCod)}</cbc:ID>
          <cbc:CityName>${escapeXml(sedeCiudad)}</cbc:CityName>
          <cbc:CountrySubentity>${escapeXml(sedeDpto)}</cbc:CountrySubentity>
          <cbc:CountrySubentityCode>${escapeXml(sedeDptoCod)}</cbc:CountrySubentityCode>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(sedeDir)}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode>CO</cbc:IdentificationCode>
            <cbc:Name languageID="es">Colombia</cbc:Name>
          </cac:Country>
        </cac:RegistrationAddress>
        <cac:TaxScheme>
          <cbc:ID>01</cbc:ID>
          <cbc:Name>IVA</cbc:Name>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(cia.razon_social)}</cbc:RegistrationName>
        <cbc:CompanyID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)" schemeID="${escapeXml(dv)}" schemeName="31">${escapeXml(nit)}</cbc:CompanyID>
        <cac:CorporateRegistrationScheme>
          <cbc:ID>${escapeXml(prefijo)}</cbc:ID>
        </cac:CorporateRegistrationScheme>
      </cac:PartyLegalEntity>
      <cac:Contact>
        <cbc:Telephone>${escapeXml(sedeTel)}</cbc:Telephone>
        <cbc:ElectronicMail>${escapeXml(sede?.email || '')}</cbc:ElectronicMail>
      </cac:Contact>
    </cac:Party>
  </cac:AccountingSupplierParty>`;

  return xml;
}

function buildPaymentMeansBlock({ formaPago, medioPago, fechaVencimiento, issueDate }) {
  const id = formaPago || '2';
  const code = medioPago || '10';
  const dueDate = formatXmlDate(fechaVencimiento || issueDate);
  let block = `
  <cac:PaymentMeans>
    <cbc:ID>${escapeXml(id)}</cbc:ID>
    <cbc:PaymentMeansCode>${escapeXml(code)}</cbc:PaymentMeansCode>`;
  if (String(id) === '2') {
    block += `
    <cbc:PaymentDueDate>${dueDate}</cbc:PaymentDueDate>`;
  }
  block += `
  </cac:PaymentMeans>`;
  return block;
}

const DIAN_SCHEME = 'schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)"';

// Anexo DIAN 13.2.4 / 13.2.5 — texto oficial para DiscrepancyResponse/Description (regla CBF04/DBF04)
const DISCREPANCY_DESCRIPTIONS = {
  91: {
    1: 'Devolución parcial de los bienes y/o no aceptación parcial del servicio',
    2: 'Anulación de factura electrónica',
    3: 'Rebaja o descuento parcial o total',
    4: 'Ajuste de precio',
    5: 'Descuento comercial por pronto pago',
    6: 'Descuento comercial por volumen de ventas',
  },
  92: {
    1: 'Intereses',
    2: 'Gastos por cobrar',
    3: 'Cambio del valor',
    4: 'Otros',
  },
};

function getDiscrepancyDescription(tipoNota, concepto) {
  const code = String(concepto || '1');
  return DISCREPANCY_DESCRIPTIONS[tipoNota]?.[code]
    || DISCREPANCY_DESCRIPTIONS[91][code]
    || 'Otros';
}

function isClientePersonaNatural(factura) {
  if (factura.cliente_tipo_persona === '2') return true;
  if (factura.cliente_tipo_persona === '1') return false;
  const tipoDoc = String(factura.cliente_tipo_doc || '31');
  return ['13', '12', '22'].includes(tipoDoc);
}

function buildCompanyIdAttrs(dv, tipoDoc) {
  const tipo = escapeXml(tipoDoc || '31');
  const dvStr = String(dv || '').trim();
  const esNit = tipo === '31';
  const schemeIdAttr = esNit && dvStr ? ` schemeID="${escapeXml(dvStr)}"` : '';
  return `${DIAN_SCHEME}${schemeIdAttr} schemeName="${tipo}"`;
}

function buildCustomerPartyBlock(factura, clienteMpioCod, clienteDptoCod) {
  const esNatural = isClientePersonaNatural(factura);
  const additionalAccountId = esNatural ? '2' : '1';
  const tipoDoc = factura.cliente_tipo_doc || '31';
  const docNum = factura.cliente_nit || '';
  const dv = factura.cliente_dv || '';
  const companyIdAttrs = buildCompanyIdAttrs(dv, tipoDoc);
  const taxLevel = factura.cliente_responsabilidad_fiscal || 'R-99-PN';

  let xml = `
  <cac:AccountingCustomerParty>
    <cbc:AdditionalAccountID>${additionalAccountId}</cbc:AdditionalAccountID>
    <cac:Party>`;

  // PartyIdentification requerido para CUDE/CUFE (xpath NitOFE/NumAdq) y FAK61 en persona natural
  xml += `
      <cac:PartyIdentification>
        <cbc:ID ${companyIdAttrs}>${escapeXml(docNum)}</cbc:ID>
      </cac:PartyIdentification>`;

  xml += `
      <cac:PartyName>
        <cbc:Name>${escapeXml(factura.cliente_razon_social)}</cbc:Name>
      </cac:PartyName>
      <cac:PhysicalLocation>
        <cac:Address>
          <cbc:ID>${escapeXml(clienteMpioCod)}</cbc:ID>
          <cbc:CityName>${escapeXml(factura.cliente_ciudad || '')}</cbc:CityName>
          <cbc:CountrySubentity>${escapeXml(factura.cliente_departamento || '')}</cbc:CountrySubentity>
          <cbc:CountrySubentityCode>${escapeXml(clienteDptoCod)}</cbc:CountrySubentityCode>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(factura.cliente_direccion || '')}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode>CO</cbc:IdentificationCode>
            <cbc:Name languageID="es">Colombia</cbc:Name>
          </cac:Country>
        </cac:Address>
      </cac:PhysicalLocation>
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${escapeXml(factura.cliente_razon_social)}</cbc:RegistrationName>
        <cbc:CompanyID ${companyIdAttrs}>${escapeXml(docNum)}</cbc:CompanyID>
        <cbc:TaxLevelCode listName="48">${escapeXml(taxLevel)}</cbc:TaxLevelCode>
        <cac:RegistrationAddress>
          <cbc:ID>${escapeXml(clienteMpioCod)}</cbc:ID>
          <cbc:CityName>${escapeXml(factura.cliente_ciudad || '')}</cbc:CityName>
          <cbc:CountrySubentity>${escapeXml(factura.cliente_departamento || '')}</cbc:CountrySubentity>
          <cbc:CountrySubentityCode>${escapeXml(clienteDptoCod)}</cbc:CountrySubentityCode>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(factura.cliente_direccion || '')}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode>CO</cbc:IdentificationCode>
            <cbc:Name languageID="es">Colombia</cbc:Name>
          </cac:Country>
        </cac:RegistrationAddress>
        <cac:TaxScheme>
          <cbc:ID>01</cbc:ID>
          <cbc:Name>IVA</cbc:Name>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>`;

  if (!esNatural) {
    xml += `
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(factura.cliente_razon_social)}</cbc:RegistrationName>
        <cbc:CompanyID ${companyIdAttrs}>${escapeXml(docNum)}</cbc:CompanyID>
      </cac:PartyLegalEntity>`;
  }

  xml += `
      <cac:Contact>
        <cbc:Telephone>${escapeXml(factura.cliente_telefono || '')}</cbc:Telephone>
        <cbc:ElectronicMail>${escapeXml(factura.cliente_email || '')}</cbc:ElectronicMail>
      </cac:Contact>
    </cac:Party>
  </cac:AccountingCustomerParty>`;

  return xml;
}

function buildInvoiceXml({ cia, sede, resolucion, factura, detalle }) {
  const nit = cia.nit;
  const dv = cia.digito_verificacion || '';
  const softwareId = cia.software_id || '';
  const prefijo = resolucion.prefijo;
  const numeroCompleto = factura.numero_completo;
  const moneda = factura.moneda || 'COP';
  const taxGroups = aggregateTaxes(detalle);

  const issueDate = formatXmlDate(factura.fecha_emision);
  const issueTime = factura.hora_emision
    ? `${String(factura.hora_emision).substring(0, 8)}-05:00`
    : '00:00:00-05:00';

  const profileExecutionID = cia.ambiente_dian === 'produccion' ? '1' : '2';
  const lineCount = detalle.length;

  const subtotal = formatAmount(factura.subtotal);
  const totalDescuento = formatAmount(factura.total_descuento);
  const totalFactura = formatAmount(factura.total_factura);
  const baseGravable = formatAmount(factura.base_gravable || factura.subtotal);

  const sedeDir = sede ? sede.direccion || '' : '';
  const sedeCiudad = sede ? sede.ciudad || '' : '';
  const sedeDpto = sede ? sede.departamento || '' : '';
  const sedeMpioCod = sede?.ciudad_codigo || '11001';
  const sedeDptoCod = sede?.departamento_codigo || '11';
  const sedeTel = sede ? sede.telefono || '' : '';
  const clienteMpioCod = factura.cliente_ciudad_codigo || '11001';
  const clienteDptoCod = factura.cliente_departamento_codigo || '11';

  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
  xmlns:ds="http://www.w3.org/2000/09/xmldsig#"
  xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"
  xmlns:sts="dian:gov:co:facturaelectronica:Structures-2-1"
  xmlns:xades="http://uri.etsi.org/01903/v1.3.2#"
  xmlns:xades141="http://uri.etsi.org/01903/v1.4.1#"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2 http://docs.oasis-open.org/ubl/os-UBL-2.1/xsd/maindoc/UBL-Invoice-2.1.xsd">
  <ext:UBLExtensions>
    <ext:UBLExtension>
      <ext:ExtensionContent>
        <sts:DianExtensions>
          <sts:InvoiceControl>
            <sts:InvoiceAuthorization>${escapeXml(resolucion.nro_resolucion)}</sts:InvoiceAuthorization>
            <sts:AuthorizationPeriod>
              <cbc:StartDate>${formatXmlDate(resolucion.fecha_expedicion)}</cbc:StartDate>
              <cbc:EndDate>${formatXmlDate(resolucion.fecha_vencimiento)}</cbc:EndDate>
            </sts:AuthorizationPeriod>
            <sts:AuthorizedInvoices>
              <sts:Prefix>${escapeXml(prefijo)}</sts:Prefix>
              <sts:From>${resolucion.nro_inicial}</sts:From>
              <sts:To>${resolucion.nro_final}</sts:To>
            </sts:AuthorizedInvoices>
          </sts:InvoiceControl>
          <sts:InvoiceSource>
            <cbc:IdentificationCode listAgencyID="6" listAgencyName="United Nations Economic Commission for Europe" listSchemeURI="urn:oasis:names:specification:ubl:codelist:gc:CountryIdentificationCode-2.1">CO</cbc:IdentificationCode>
          </sts:InvoiceSource>
          <sts:SoftwareProvider>
            <sts:ProviderID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)" schemeID="${escapeXml(dv)}" schemeName="31">${escapeXml(nit)}</sts:ProviderID>
            <sts:SoftwareID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)">${escapeXml(softwareId)}</sts:SoftwareID>
          </sts:SoftwareProvider>
          <sts:SoftwareSecurityCode schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)"></sts:SoftwareSecurityCode>
          <sts:AuthorizationProvider>
            <sts:AuthorizationProviderID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)" schemeID="4" schemeName="31">${DIAN_PROVIDER_ID}</sts:AuthorizationProviderID>
          </sts:AuthorizationProvider>
          <sts:QRCode></sts:QRCode>
        </sts:DianExtensions>
      </ext:ExtensionContent>
    </ext:UBLExtension>
    <ext:UBLExtension>
      <ext:ExtensionContent></ext:ExtensionContent>
    </ext:UBLExtension>
  </ext:UBLExtensions>
  <cbc:UBLVersionID>UBL 2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>${factura.tipo_documento === '02' ? '32' : '10'}</cbc:CustomizationID>
  <cbc:ProfileID>${PROFILE_ID}</cbc:ProfileID>
  <cbc:ProfileExecutionID>${profileExecutionID}</cbc:ProfileExecutionID>
  <cbc:ID>${escapeXml(numeroCompleto)}</cbc:ID>
  <cbc:UUID schemeID="${profileExecutionID}" schemeName="CUFE-SHA384"></cbc:UUID>
  <cbc:IssueDate>${issueDate}</cbc:IssueDate>
  <cbc:IssueTime>${issueTime}</cbc:IssueTime>
  <cbc:InvoiceTypeCode>${escapeXml(factura.tipo_documento || '01')}</cbc:InvoiceTypeCode>
  <cbc:Note></cbc:Note>
  <cbc:DocumentCurrencyCode listAgencyID="6" listAgencyName="United Nations Economic Commission for Europe" listID="ISO 4217 Alpha">${escapeXml(moneda)}</cbc:DocumentCurrencyCode>
  <cbc:LineCountNumeric>${lineCount}</cbc:LineCountNumeric>`;

  xml += buildSupplierPartyBlock(cia, sede, { prefijoCorporativo: prefijo });
  xml += buildCustomerPartyBlock(factura, clienteMpioCod, clienteDptoCod);
  xml += buildPaymentMeansBlock({
    formaPago: factura.forma_pago,
    medioPago: factura.medio_pago,
    fechaVencimiento: factura.fecha_vencimiento,
    issueDate,
  });

  for (const group of taxGroups) {
    xml += buildTaxTotalBlock(moneda, group);
  }

  xml += `
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${moneda}">${subtotal}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${moneda}">${baseGravable}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${moneda}">${totalFactura}</cbc:TaxInclusiveAmount>
    <cbc:AllowanceTotalAmount currencyID="${moneda}">${totalDescuento}</cbc:AllowanceTotalAmount>
    <cbc:PayableAmount currencyID="${moneda}">${totalFactura}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>`;

  for (const item of detalle) {
    const itemSubtotal = formatAmount(item.subtotal);
    const itemIva = formatAmount(item.iva_valor);
    const itemIvaPct = parseFloat(item.iva_porcentaje || 0).toFixed(2);
    const itemPrecio = formatAmount(item.precio_unitario);
    const itemCantidad = parseFloat(item.cantidad).toFixed(2);
    const itemCode = escapeXml(item.codigo || String(item.linea));

    xml += `
  <cac:InvoiceLine>
    <cbc:ID>${item.linea}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${escapeXml(item.unidad_medida || 'NIU')}">${itemCantidad}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${moneda}">${itemSubtotal}</cbc:LineExtensionAmount>
    <cbc:FreeOfChargeIndicator>false</cbc:FreeOfChargeIndicator>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="${moneda}">${itemIva}</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:TaxableAmount currencyID="${moneda}">${itemSubtotal}</cbc:TaxableAmount>
        <cbc:TaxAmount currencyID="${moneda}">${itemIva}</cbc:TaxAmount>
        <cac:TaxCategory>
          <cbc:Percent>${itemIvaPct}</cbc:Percent>
          <cac:TaxScheme>
            <cbc:ID>01</cbc:ID>
            <cbc:Name>IVA</cbc:Name>
          </cac:TaxScheme>
        </cac:TaxCategory>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
    <cac:Item>
      <cbc:Description>${escapeXml(item.descripcion)}</cbc:Description>
      <cac:SellersItemIdentification>
        <cbc:ID>${itemCode}</cbc:ID>
      </cac:SellersItemIdentification>
      <cac:StandardItemIdentification>
        <cbc:ID schemeID="999" schemeName="Estándar de adopción del contribuyente">${itemCode}</cbc:ID>
      </cac:StandardItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="${moneda}">${itemPrecio}</cbc:PriceAmount>
      <cbc:BaseQuantity unitCode="${escapeXml(item.unidad_medida || 'NIU')}">${itemCantidad}</cbc:BaseQuantity>
    </cac:Price>
  </cac:InvoiceLine>`;
  }

  xml += `
</Invoice>`;

  return xml;
}

function buildNotaXml({ cia, sede, resolucion, nota, facturaRef }) {
  // resolucion: autorización DIAN (clave técnica, nro resolución). nota: numeración propia (prefijo + consecutivo).
  const esDebito = nota.tipo === '92';
  const rootTag = esDebito ? 'DebitNote' : 'CreditNote';
  const nsDoc = esDebito ? 'DebitNote-2' : 'CreditNote-2';
  const profileId = esDebito
    ? 'DIAN 2.1: Nota Débito de Factura Electrónica de Venta'
    : 'DIAN 2.1: Nota Crédito de Factura Electrónica de Venta';

  const nit = cia.nit;
  const dv = cia.digito_verificacion || '';
  const softwareId = cia.software_id || '';
  // Numeración propia de notas (ej. 01C000001), independiente del rango de facturas DIAN.
  const prefijoNota = nota.prefijo || '';
  const nroInicialNota = 1;
  const nroFinalNota = 999999;
  const numeroCompleto = nota.numero_completo;
  const moneda = nota.moneda || 'COP';
  const subtotal = formatAmount(nota.subtotal);
  const totalIva = formatAmount(nota.total_iva);
  const totalNota = formatAmount(nota.total_nota);
  const ivaPct = nota.subtotal > 0
    ? formatAmount((Number(nota.total_iva) / Number(nota.subtotal)) * 100)
    : '0.00';

  const issueDate = formatXmlDate(nota.fecha_emision);
  const issueTime = nota.hora_emision
    ? `${String(nota.hora_emision).substring(0, 8)}-05:00`
    : '00:00:00-05:00';
  const profileExecutionID = cia.ambiente_dian === 'produccion' ? '1' : '2';

  const clienteMpioCod = facturaRef?.cliente_ciudad_codigo || '11001';
  const clienteDptoCod = facturaRef?.cliente_departamento_codigo || '11';

  const facturaRefDate = formatXmlDate(nota.factura_ref_fecha || facturaRef?.fecha_emision || issueDate);
  const concepto = String(nota.concepto_correccion || '1');
  const discrepancyDescription = getDiscrepancyDescription(nota.tipo, concepto);
  const lineDescription = nota.descripcion_motivo || discrepancyDescription;
  const lineCode = `NC${concepto}`;

  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<${rootTag} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${nsDoc}"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
  xmlns:ds="http://www.w3.org/2000/09/xmldsig#"
  xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"
  xmlns:sts="dian:gov:co:facturaelectronica:Structures-2-1"
  xmlns:xades="http://uri.etsi.org/01903/v1.3.2#"
  xmlns:xades141="http://uri.etsi.org/01903/v1.4.1#"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <ext:UBLExtensions>
    <ext:UBLExtension>
      <ext:ExtensionContent>
        <sts:DianExtensions>
          <sts:InvoiceControl>
            <sts:InvoiceAuthorization>${escapeXml(resolucion.nro_resolucion)}</sts:InvoiceAuthorization>
            <sts:AuthorizationPeriod>
              <cbc:StartDate>${formatXmlDate(resolucion.fecha_expedicion)}</cbc:StartDate>
              <cbc:EndDate>${formatXmlDate(resolucion.fecha_vencimiento)}</cbc:EndDate>
            </sts:AuthorizationPeriod>
            <sts:AuthorizedInvoices>
              <sts:Prefix>${escapeXml(prefijoNota)}</sts:Prefix>
              <sts:From>${nroInicialNota}</sts:From>
              <sts:To>${nroFinalNota}</sts:To>
            </sts:AuthorizedInvoices>
          </sts:InvoiceControl>
          <sts:InvoiceSource>
            <cbc:IdentificationCode listAgencyID="6" listAgencyName="United Nations Economic Commission for Europe" listSchemeURI="urn:oasis:names:specification:ubl:codelist:gc:CountryIdentificationCode-2.1">CO</cbc:IdentificationCode>
          </sts:InvoiceSource>
          <sts:SoftwareProvider>
            <sts:ProviderID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)" schemeID="${escapeXml(dv)}" schemeName="31">${escapeXml(nit)}</sts:ProviderID>
            <sts:SoftwareID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)">${escapeXml(softwareId)}</sts:SoftwareID>
          </sts:SoftwareProvider>
          <sts:SoftwareSecurityCode schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)"></sts:SoftwareSecurityCode>
          <sts:AuthorizationProvider>
            <sts:AuthorizationProviderID schemeAgencyID="195" schemeAgencyName="CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)" schemeID="4" schemeName="31">${DIAN_PROVIDER_ID}</sts:AuthorizationProviderID>
          </sts:AuthorizationProvider>
          <sts:QRCode></sts:QRCode>
        </sts:DianExtensions>
      </ext:ExtensionContent>
    </ext:UBLExtension>
    <ext:UBLExtension><ext:ExtensionContent></ext:ExtensionContent></ext:UBLExtension>
  </ext:UBLExtensions>
  <cbc:UBLVersionID>UBL 2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>20</cbc:CustomizationID>
  <cbc:ProfileID>${profileId}</cbc:ProfileID>
  <cbc:ProfileExecutionID>${profileExecutionID}</cbc:ProfileExecutionID>
  <cbc:ID>${escapeXml(numeroCompleto)}</cbc:ID>
  <cbc:UUID schemeID="${profileExecutionID}" schemeName="CUDE-SHA384"></cbc:UUID>
  <cbc:IssueDate>${issueDate}</cbc:IssueDate>
  <cbc:IssueTime>${issueTime}</cbc:IssueTime>
  <cbc:${esDebito ? 'DebitNoteTypeCode' : 'CreditNoteTypeCode'}>${nota.tipo}</cbc:${esDebito ? 'DebitNoteTypeCode' : 'CreditNoteTypeCode'}>
  <cbc:DocumentCurrencyCode listAgencyID="6" listAgencyName="United Nations Economic Commission for Europe" listID="ISO 4217 Alpha">${escapeXml(moneda)}</cbc:DocumentCurrencyCode>
  <cbc:LineCountNumeric>1</cbc:LineCountNumeric>
  <cac:DiscrepancyResponse>
    <cbc:ReferenceID>${escapeXml(concepto)}</cbc:ReferenceID>
    <cbc:ResponseCode>${escapeXml(concepto)}</cbc:ResponseCode>
    <cbc:Description>${escapeXml(discrepancyDescription)}</cbc:Description>
  </cac:DiscrepancyResponse>
  <cac:BillingReference>
    <cac:InvoiceDocumentReference>
      <cbc:ID>${escapeXml(nota.factura_ref_numero || facturaRef?.numero_completo || '')}</cbc:ID>
      <cbc:UUID schemeID="${profileExecutionID}" schemeName="CUFE-SHA384">${escapeXml(nota.factura_ref_cufe || facturaRef?.cufe || '')}</cbc:UUID>
      <cbc:IssueDate>${facturaRefDate}</cbc:IssueDate>
    </cac:InvoiceDocumentReference>
  </cac:BillingReference>`;

  xml += buildSupplierPartyBlock(cia, sede, { prefijoCorporativo: prefijoNota });

  xml += buildCustomerPartyBlock(facturaRef || {
    cliente_razon_social: nota.cliente_razon_social,
    cliente_nit: nota.cliente_nit,
    cliente_dv: '',
    cliente_tipo_doc: '31',
    cliente_tipo_persona: '1',
    cliente_direccion: '',
    cliente_ciudad: '',
    cliente_departamento: '',
    cliente_telefono: '',
    cliente_email: '',
    cliente_responsabilidad_fiscal: 'R-99-PN',
  }, clienteMpioCod, clienteDptoCod);

  xml += buildPaymentMeansBlock({
    formaPago: facturaRef?.forma_pago,
    medioPago: facturaRef?.medio_pago,
    fechaVencimiento: facturaRef?.fecha_vencimiento,
    issueDate,
  });

  xml += buildTaxTotalBlock(moneda, {
    schemeId: '01', name: 'IVA', percent: ivaPct,
    taxable: subtotal, taxAmount: totalIva,
  });

  const qtyTag = esDebito ? 'DebitedQuantity' : 'CreditedQuantity';
  const lineTag = esDebito ? 'DebitNoteLine' : 'CreditNoteLine';

  xml += `
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${moneda}">${subtotal}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${moneda}">${subtotal}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${moneda}">${totalNota}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${moneda}">${totalNota}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:${lineTag}>
    <cbc:ID>1</cbc:ID>
    <cbc:${qtyTag} unitCode="NIU">1.00</cbc:${qtyTag}>
    <cbc:LineExtensionAmount currencyID="${moneda}">${subtotal}</cbc:LineExtensionAmount>`;

  xml += buildLineTaxTotalBlock(moneda, {
    schemeId: '01', name: 'IVA', percent: ivaPct,
    taxable: subtotal, taxAmount: totalIva,
  });

  xml += `
    <cac:Item>
      <cbc:Description>${escapeXml(lineDescription)}</cbc:Description>
      <cac:SellersItemIdentification>
        <cbc:ID>${escapeXml(lineCode)}</cbc:ID>
      </cac:SellersItemIdentification>
      <cac:StandardItemIdentification>
        <cbc:ID schemeID="999" schemeName="Estándar de adopción del contribuyente">${escapeXml(lineCode)}</cbc:ID>
      </cac:StandardItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="${moneda}">${subtotal}</cbc:PriceAmount>
      <cbc:BaseQuantity unitCode="NIU">1.00</cbc:BaseQuantity>
    </cac:Price>
  </cac:${lineTag}>
</${rootTag}>`;

  return xml;
}

module.exports = {
  buildInvoiceXml,
  buildNotaXml,
  aggregateTaxes,
  isClientePersonaNatural,
  buildCustomerPartyBlock,
  buildSupplierPartyBlock,
  formatXmlDate,
};
