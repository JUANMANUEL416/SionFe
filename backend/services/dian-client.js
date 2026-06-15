// services/dian-client.js - Cliente SOAP DIAN multi-tenant
require('dotenv').config();
const soap = require('soap');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const { createDianSecurityFromP12 } = require('./ws-security');

const DIAN_SOAP_URL_HAB = process.env.DIAN_SOAP_URL_HAB || 'https://vpfe-hab.dian.gov.co/WcfDianCustomerServices.svc?wsdl';
const DIAN_SOAP_URL_PROD = process.env.DIAN_SOAP_URL_PROD || 'https://vpfe.dian.gov.co/WcfDianCustomerServices.svc?wsdl';
const DIAN_ENDPOINT_HAB = 'https://vpfe-hab.dian.gov.co/WcfDianCustomerServices.svc';
const DIAN_ENDPOINT_PROD = 'https://vpfe.dian.gov.co/WcfDianCustomerServices.svc';

const REQUEST_TIMEOUT_MS = parseInt(process.env.DIAN_REQUEST_TIMEOUT_MS || '120000', 10);

const clientCache = new Map();

function getDianUrls(ambiente) {
  const isProd = ambiente === 'produccion';
  return {
    wsdlUrl: isProd ? DIAN_SOAP_URL_PROD : DIAN_SOAP_URL_HAB,
    endpoint: isProd ? DIAN_ENDPOINT_PROD : DIAN_ENDPOINT_HAB,
  };
}

/**
 * @param {object} ciaConfig
 * @param {string} ciaConfig.ambiente_dian
 * @param {string} ciaConfig.cert_carpeta
 * @param {string} ciaConfig.cert_archivo
 * @param {string} ciaConfig.cert_password
 * @param {string} ciaConfig.nit - para cache key
 */
async function getOrCreateClient(ciaConfig) {
  const { wsdlUrl, endpoint } = getDianUrls(ciaConfig.ambiente_dian);
  const cacheKey = `${ciaConfig.nit}|${ciaConfig.ambiente_dian}`;

  if (clientCache.has(cacheKey)) {
    console.log(`[DIAN] Reutilizando cliente SOAP cacheado para ${ciaConfig.nit}`);
    return { client: clientCache.get(cacheKey), endpoint };
  }

  console.log(`[DIAN] Descargando WSDL para ${ciaConfig.nit} (puede tardar 10-30s)...`);
  const wsdlStart = Date.now();
  const client = await soap.createClientAsync(wsdlUrl, {
    forceSoap12Headers: true,
    namespaceArrayElements: false,
    wsdl_options: { timeout: REQUEST_TIMEOUT_MS },
  });
  console.log(`[DIAN] WSDL cargado en ${Date.now() - wsdlStart}ms`);

  client.setEndpoint(endpoint);

  const certPath = path.join(ciaConfig.cert_carpeta || '', ciaConfig.cert_archivo || 'cert.p12');
  const security = createDianSecurityFromP12(certPath, ciaConfig.cert_password);
  client.setSecurity(security);

  clientCache.set(cacheKey, client);
  console.log(`[DIAN] Cliente SOAP creado y cacheado para ${ciaConfig.nit}`);
  return { client, endpoint };
}

function addWsaHeaders(client, operationName, endpoint) {
  const action = `http://wcf.dian.colombia/IWcfDianCustomerServices/${operationName}`;
  client.clearSoapHeaders();
  client.addSoapHeader(
    {
      Action: action,
      To: endpoint,
      MessageID: `urn:uuid:${crypto.randomUUID()}`,
      ReplyTo: { Address: 'http://www.w3.org/2005/08/addressing/anonymous' },
    },
    '', 'wsa', 'http://www.w3.org/2005/08/addressing'
  );
}

async function callWithTimeout(promise) {
  const timeout = new Promise((_resolve, reject) => {
    setTimeout(() => reject(new Error(`Timeout: la DIAN no respondio en ${REQUEST_TIMEOUT_MS}ms`)), REQUEST_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]);
}

/**
 * @param {Buffer} zipBuffer
 * @param {object} ciaConfig - Configuración de la CIA desde BD
 */
async function sendToDian(zipBuffer, ciaConfig = {}) {
  if (ciaConfig.test_mode || !ciaConfig.send_to_dian) {
    const esDemo = !ciaConfig.send_to_dian && !ciaConfig.test_mode;
    const mensaje = ciaConfig.test_mode
      ? 'MODO DE PRUEBA - Simulando respuesta de DIAN'
      : esDemo
        ? 'MODO DEMOSTRACIÓN - Documento autorizado localmente (sin envío a DIAN)'
        : 'SEND_TO_DIAN=false - Simulando respuesta de DIAN (certificado usado para firma)';
    console.log(`[DIAN] ${mensaje}`);
    return {
      rawResponse: {
        SimulatedResponse: {
          IsValid: 'true',
          StatusCode: '00',
          StatusDescription: 'Procesado Correctamente.',
          StatusMessage: mensaje,
          DemoMode: esDemo,
        },
      },
      statusCode: '00',
      statusMessage: mensaje,
      isValid: true,
      simulated: true,
    };
  }

  const ambiente = ciaConfig.ambiente_dian || 'habilitacion';
  console.log(`[DIAN] Enviando a DIAN (${ambiente}) para NIT ${ciaConfig.nit}`);

  // En habilitación los documentos deben ir al set de pruebas del portal DIAN.
  const useTestSet = ambiente === 'habilitacion';
  if (useTestSet && !ciaConfig.test_set_id) {
    throw new Error(
      'En ambiente de habilitación debe configurar el TestSetId de la empresa (Config. Cliente → DIAN). '
      + 'Los envíos deben registrarse en el set de pruebas del portal DIAN.'
    );
  }

  const { client, endpoint } = await getOrCreateClient(ciaConfig);

  const encodedZip = zipBuffer.toString('base64');
  const useSync = !useTestSet && process.env.DIAN_SEND_MODE !== 'async';
  const operationName = useTestSet ? 'SendTestSetAsync' : (useSync ? 'SendBillSync' : 'SendBillAsync');
  addWsaHeaders(client, operationName, endpoint);

  const soapArgs = {
    fileName: `invoice_${Date.now()}.zip`,
    contentFile: encodedZip,
  };
  if (useTestSet) {
    soapArgs.testSetId = ciaConfig.test_set_id;
    console.log(`[DIAN] Habilitación → set de pruebas (SendTestSetAsync) TestSetId ${ciaConfig.test_set_id}`);
  } else {
    console.log(`[DIAN] Producción → modo individual (${operationName})`);
  }

  try {
    console.log(`[DIAN] Enviando peticion SOAP (${operationName})...`);
    const startTime = Date.now();

    const operationFn = useTestSet
      ? 'SendTestSetAsyncAsync'
      : (useSync ? 'SendBillSyncAsync' : 'SendBillAsyncAsync');
    const result = await callWithTimeout(client[operationFn](soapArgs));

    const duration = Date.now() - startTime;
    console.log(`[DIAN] Respuesta recibida en ${duration}ms`);

    const rawResponse = result[0];
    console.log('[DIAN] Respuesta:', JSON.stringify(rawResponse, null, 2).substring(0, 1500));

    const syncResult = rawResponse?.SendBillSyncResult;
    const asyncResult = rawResponse?.SendBillAsyncResult || rawResponse?.SendTestSetAsyncResult;
    const dianResult = syncResult || asyncResult;

    if (!dianResult) {
      return { rawResponse, statusCode: '999', statusMessage: 'Respuesta vacia de la DIAN', isValid: false };
    }

    if (asyncResult?.ZipKey && !asyncResult?.StatusCode) {
      const zipKey = asyncResult.ZipKey;
      console.log(`[DIAN] Procesamiento asincrono. ZipKey: ${zipKey}`);
      await new Promise(r => setTimeout(r, 5000));
      const statusResult = await getStatusZip(zipKey, ciaConfig);
      return statusResult;
    }

    const statusCode = dianResult.StatusCode || '999';
    const statusMessage = dianResult.StatusDescription || dianResult.StatusMessage || 'Sin descripcion';
    const isValid = dianResult.IsValid === 'true' || dianResult.IsValid === true;
    const errorMessages = dianResult.ErrorMessage || null;

    if (errorMessages) {
      console.log('[DIAN] Errores de validacion:', JSON.stringify(errorMessages, null, 2));
    }

    return { rawResponse, statusCode, statusMessage, isValid, errorMessages };
  } catch (err) {
    clientCache.delete(`${ciaConfig.nit}|${ciaConfig.ambiente_dian}`);
    throw formatDianError(err, ambiente);
  }
}

async function getStatusZip(zipKey, ciaConfig = {}) {
  const { client, endpoint } = await getOrCreateClient(ciaConfig);
  addWsaHeaders(client, 'GetStatusZip', endpoint);

  try {
    console.log(`[DIAN] GetStatusZip(${zipKey})...`);
    const result = await callWithTimeout(
      client.GetStatusZipAsync({ trackId: zipKey })
    );

    const rawResponse = result[0];
    console.log('[DIAN] GetStatusZip respuesta:', JSON.stringify(rawResponse, null, 2).substring(0, 1500));

    const dianResponse = rawResponse?.GetStatusZipResult?.DianResponse;

    if (dianResponse) {
      const statusCode = dianResponse.StatusCode || '999';
      const statusMessage = dianResponse.StatusDescription || '';
      const isValid = dianResponse.IsValid === 'true' || dianResponse.IsValid === true;
      const errorMessages = dianResponse.ErrorMessage;

      return { rawResponse, statusCode, statusMessage, isValid, errorMessages: errorMessages || null, zipKey };
    }

    return { rawResponse, statusCode: '999', statusMessage: 'No se pudo interpretar la respuesta de GetStatusZip', isValid: false, zipKey };
  } catch (err) {
    console.error('[DIAN] Error en GetStatusZip:', err.message);
    return { rawResponse: err.message, statusCode: '999', statusMessage: `Error consultando estado: ${err.message}`, isValid: false, zipKey };
  }
}

function formatDianError(err, ambiente) {
  console.error('[DIAN] Error SOAP:', err.message);
  let errorType = 'Error desconocido';
  let errorMsg = err.message || 'Error desconocido';
  let errorDetail = '';

  if (err.response) {
    const sc = err.response.status || err.response.statusCode;
    if (sc === 504 || sc === 503) { errorType = 'Timeout o Servicio No Disponible'; errorDetail = `La DIAN (${ambiente}) no respondio.`; }
    else if (sc === 500) { errorType = 'Error Interno del Servidor'; errorDetail = 'La DIAN retorno error 500.'; }
    else if (sc === 401 || sc === 403) { errorType = 'Error de Autenticacion'; errorDetail = 'Credenciales WS-Security rechazadas.'; }
    else errorDetail = `HTTP ${sc}`;
  } else if (err.code === 'ETIMEDOUT' || err.code === 'ESOCKETTIMEDOUT') {
    errorType = 'Timeout de Conexion';
  } else if (err.code === 'ECONNREFUSED') {
    errorType = 'Conexion Rechazada';
  } else if (err.root?.Envelope?.Body?.Fault) {
    const fault = err.root.Envelope.Body.Fault;
    errorType = `SOAP Fault: ${fault?.Code?.Subcode?.Value || ''}`;
    errorDetail = fault?.Reason?.Text?.['_'] || fault?.Reason?.Text || '';
  }

  return new Error(`${errorType}: ${errorMsg}${errorDetail ? '\n' + errorDetail : ''}`);
}

module.exports = { sendToDian, getStatusZip };
