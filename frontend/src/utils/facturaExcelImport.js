import * as XLSX from 'xlsx';

const HOJA_CLIENTE = 'Cliente';
const HOJA_DETALLE = 'Detalle';

const COL_ALIASES = {
  n_factura: ['n_factura', 'nfactura', 'numero', 'numero_factura', 'n factura', 'no_factura'],
  nit: ['nit', 'documento', 'numero_documento', 'cc', 'cedula', 'cédula'],
  tipo_doc: ['tipo_doc', 'tipo_documento', 'tipo doc', 'tipo documento'],
  codigo: ['codigo', 'código', 'code', 'sku', 'referencia'],
  cantidad: ['cantidad', 'qty', 'cant', 'unidades'],
};

function normHeader(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function findColIndex(headers, aliases) {
  const normalized = headers.map(normHeader);
  for (const alias of aliases) {
    const idx = normalized.indexOf(alias);
    if (idx >= 0) return idx;
  }
  return -1;
}

function sheetToMatrix(workbook, sheetName) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return null;
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
}

function celdaVacia(val) {
  return String(val ?? '').trim() === '';
}

export function parseNumeroFactura(raw, prefijo = '') {
  const str = String(raw ?? '').trim();
  if (!str) return null;

  const pref = String(prefijo || '').trim();
  if (pref && str.toUpperCase().startsWith(pref.toUpperCase())) {
    const num = Number(str.slice(pref.length));
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseClienteSheet(matrix) {
  if (!matrix?.length) {
    return { filas: [], vacio: true };
  }

  const headers = matrix[0].map((h) => String(h ?? '').trim());
  const nFacturaIdx = findColIndex(headers, COL_ALIASES.n_factura);
  const nitIdx = findColIndex(headers, COL_ALIASES.nit);
  const tipoIdx = findColIndex(headers, COL_ALIASES.tipo_doc);

  if (nitIdx < 0) {
    return { error: 'La hoja "Cliente" debe tener columna "nit" (o documento) en la fila 1' };
  }

  const filas = [];
  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const nit = String(row[nitIdx] ?? '').trim();
    const nFacturaRaw = nFacturaIdx >= 0 ? row[nFacturaIdx] : '';
    if (!nit && celdaVacia(nFacturaRaw)) continue;

    filas.push({
      fila: r + 1,
      n_factura_raw: nFacturaRaw,
      nit,
      tipo_doc: tipoIdx >= 0 ? String(row[tipoIdx] ?? '').trim() || '31' : '31',
    });
  }

  return { filas, vacio: filas.length === 0 };
}

function parseDetalleSheet(matrix) {
  if (!matrix?.length) {
    return { error: 'La hoja "Detalle" está vacía', filas: [] };
  }

  const headers = matrix[0].map((h) => String(h ?? '').trim());
  const nFacturaIdx = findColIndex(headers, COL_ALIASES.n_factura);
  const codigoIdx = findColIndex(headers, COL_ALIASES.codigo);
  const cantidadIdx = findColIndex(headers, COL_ALIASES.cantidad);

  if (codigoIdx < 0 || cantidadIdx < 0) {
    return {
      error: 'La hoja "Detalle" debe tener columnas "codigo" y "cantidad" en la fila 1',
      filas: [],
    };
  }

  const filas = [];
  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const codigo = String(row[codigoIdx] ?? '').trim();
    const cantidadRaw = row[cantidadIdx];
    const nFacturaRaw = nFacturaIdx >= 0 ? row[nFacturaIdx] : '';

    if (!codigo && celdaVacia(cantidadRaw) && celdaVacia(nFacturaRaw)) continue;

    filas.push({
      fila: r + 1,
      n_factura_raw: nFacturaRaw,
      codigo,
      cantidadRaw,
    });
  }

  return { filas };
}

function indexServicios(servicios) {
  const map = new Map();
  for (const s of servicios) {
    if (s.codigo) map.set(String(s.codigo).trim().toUpperCase(), s);
  }
  return map;
}

function indexTerceros(terceros) {
  const map = new Map();
  for (const t of terceros) {
    const key = `${String(t.tipo_documento || '31').trim()}|${String(t.numero_documento || '').trim()}`;
    map.set(key, t);
    if (!map.has(String(t.numero_documento || '').trim())) {
      map.set(String(t.numero_documento || '').trim(), t);
    }
  }
  return map;
}

function resolverTercero(tercerosMap, nit, tipoDoc) {
  return tercerosMap.get(`${tipoDoc}|${nit}`) || tercerosMap.get(nit);
}

function validarLineaDetalle(fila, serviciosMap, errores) {
  if (!fila.codigo) {
    errores.push(`Detalle fila ${fila.fila}: código requerido`);
    return null;
  }

  const cantidad = Number(fila.cantidadRaw);
  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    errores.push(`Detalle fila ${fila.fila}: cantidad inválida (${fila.cantidadRaw})`);
    return null;
  }

  const srv = serviciosMap.get(fila.codigo.toUpperCase());
  if (!srv) {
    errores.push(`Detalle fila ${fila.fila}: servicio "${fila.codigo}" no encontrado en el catálogo`);
    return null;
  }
  if (!srv.activo) {
    errores.push(`Detalle fila ${fila.fila}: servicio "${fila.codigo}" está inactivo`);
    return null;
  }

  return {
    fila: fila.fila,
    servicio: srv,
    cantidad,
    codigo: srv.codigo,
    descripcion: srv.descripcion,
    precio_unitario: Number(srv.precio_unitario) || 0,
    iva_porcentaje: Number(srv.iva_porcentaje) || 0,
  };
}

function detectarModo(clienteFilas, detalleFilas) {
  const clienteConNumero = clienteFilas.some((f) => !celdaVacia(f.n_factura_raw));
  const detalleConNumero = detalleFilas.some((f) => !celdaVacia(f.n_factura_raw));

  if (!clienteConNumero && !detalleConNumero) return 'auto';
  if (clienteConNumero && detalleConNumero) return 'consecutivo';

  return 'mixto';
}

function validarSecuenciaFrontend(numeros, resolucionContext) {
  if (!resolucionContext?.siguiente_numero) {
    return { ok: false, error: 'Seleccione sede y resolución activa antes de importar con n_factura' };
  }

  const esperadoInicio = Number(resolucionContext.siguiente_numero);
  const sorted = [...numeros].sort((a, b) => a - b);
  const unique = [...new Set(sorted)];

  if (unique.length !== numeros.length) {
    return { ok: false, error: 'Hay números de factura (n_factura) duplicados' };
  }

  for (let i = 0; i < unique.length; i++) {
    const esperado = esperadoInicio + i;
    if (unique[i] !== esperado) {
      return {
        ok: false,
        error: `Los consecutivos deben ser continuos desde ${esperadoInicio}. Se esperaba ${esperado} pero se encontró ${unique[i]}`,
      };
    }
  }

  return { ok: true, numeros: unique };
}

export function encabezadoDesdeTercero(t) {
  return {
    cliente_nit: t.numero_documento || '',
    cliente_dv: t.dv || '',
    cliente_razon_social: t.razon_social || '',
    cliente_direccion: t.direccion || '',
    cliente_ciudad: t.ciudad || '',
    cliente_departamento: t.departamento || '',
    cliente_ciudad_codigo: t.ciudad_codigo || null,
    cliente_departamento_codigo: t.departamento_codigo || null,
    cliente_telefono: t.telefono || '',
    cliente_email: t.email || '',
    cliente_tipo_persona: t.tipo_persona || '1',
    cliente_regimen: t.regimen || '',
    cliente_tipo_doc: t.tipo_documento || '31',
  };
}

export function detallePayloadDesdeLineas(lineas) {
  return lineas.map((ln) => ({
    servicio_id: ln.servicio.id,
    codigo: ln.codigo,
    descripcion: ln.descripcion,
    cantidad: ln.cantidad,
    unidad_medida: ln.servicio.unidad_medida || 'EA',
    precio_unitario: ln.precio_unitario,
    iva_porcentaje: ln.iva_porcentaje,
  }));
}

/**
 * Valida Excel de factura (hojas Cliente + Detalle).
 * modo auto: n_factura vacío → una factura con consecutivo automático.
 * modo consecutivo: n_factura obligatorio y en orden continuo.
 */
export function validarFacturaExcel(
  workbook,
  { servicios = [], terceros = [], resolucionContext = null } = {},
) {
  const errores = [];
  const advertencias = [];

  const clienteMatrix = sheetToMatrix(workbook, HOJA_CLIENTE);
  const detalleMatrix = sheetToMatrix(workbook, HOJA_DETALLE);

  if (!clienteMatrix) errores.push(`Falta la hoja "${HOJA_CLIENTE}"`);
  if (!detalleMatrix) errores.push(`Falta la hoja "${HOJA_DETALLE}"`);
  if (errores.length) return { ok: false, errores, advertencias, modo: null };

  const clienteParse = parseClienteSheet(clienteMatrix);
  if (clienteParse.error) errores.push(clienteParse.error);

  const detalleParse = parseDetalleSheet(detalleMatrix);
  if (detalleParse.error) errores.push(detalleParse.error);

  if (errores.length) return { ok: false, errores, advertencias, modo: null };

  const modo = detectarModo(clienteParse.filas, detalleParse.filas);
  if (modo === 'mixto') {
    errores.push('n_factura debe estar vacío en todas las filas o completado en Cliente y Detalle');
    return { ok: false, errores, advertencias, modo };
  }

  const serviciosMap = indexServicios(servicios);
  const tercerosMap = indexTerceros(terceros);
  const prefijo = resolucionContext?.prefijo || '';

  if (modo === 'auto') {
    if (clienteParse.vacio) {
      errores.push('Hoja Cliente: indique el NIT del tercero para crear la factura');
    }

    let cliente = null;
    if (!clienteParse.vacio) {
      const filaCliente = clienteParse.filas[0];
      if (clienteParse.filas.length > 1) {
        advertencias.push('Modo automático: solo se usará la primera fila de Cliente');
      }
      if (!celdaVacia(filaCliente.n_factura_raw)) {
        errores.push(`Cliente fila ${filaCliente.fila}: deje n_factura vacío para consecutivo automático`);
      }

      const tercero = resolverTercero(tercerosMap, filaCliente.nit, filaCliente.tipo_doc);
      if (!tercero) {
        errores.push(`Cliente fila ${filaCliente.fila}: NIT "${filaCliente.nit}" no está en el catálogo`);
      } else if (!tercero.activo) {
        errores.push(`Cliente fila ${filaCliente.fila}: tercero "${tercero.razon_social}" inactivo`);
      } else {
        cliente = tercero;
      }
    }

    const lineas = [];
    for (const fila of detalleParse.filas) {
      if (!celdaVacia(fila.n_factura_raw)) {
        errores.push(`Detalle fila ${fila.fila}: deje n_factura vacío para consecutivo automático`);
        continue;
      }
      const linea = validarLineaDetalle(fila, serviciosMap, errores);
      if (linea) lineas.push(linea);
    }

    if (!lineas.length && !errores.some((e) => e.startsWith('Detalle fila'))) {
      errores.push('La hoja "Detalle" no tiene líneas válidas');
    }

    return {
      ok: errores.length === 0 && lineas.length > 0 && !!cliente,
      modo: 'auto',
      cliente,
      lineas,
      facturas: null,
      errores,
      advertencias,
    };
  }

  // modo consecutivo
  const clientesPorNumero = new Map();
  for (const fila of clienteParse.filas) {
    const numero = parseNumeroFactura(fila.n_factura_raw, prefijo);
    if (numero == null) {
      errores.push(`Cliente fila ${fila.fila}: n_factura inválido (${fila.n_factura_raw})`);
      continue;
    }
    if (clientesPorNumero.has(numero)) {
      errores.push(`Cliente fila ${fila.fila}: n_factura ${numero} duplicado en hoja Cliente`);
      continue;
    }

    const tercero = resolverTercero(tercerosMap, fila.nit, fila.tipo_doc);
    if (!tercero) {
      errores.push(`Cliente fila ${fila.fila}: NIT "${fila.nit}" no está en el catálogo`);
      continue;
    }
    if (!tercero.activo) {
      errores.push(`Cliente fila ${fila.fila}: tercero "${tercero.razon_social}" inactivo`);
      continue;
    }

    clientesPorNumero.set(numero, { numero, fila: fila.fila, cliente: tercero });
  }

  const detallePorNumero = new Map();
  for (const fila of detalleParse.filas) {
    const numero = parseNumeroFactura(fila.n_factura_raw, prefijo);
    if (numero == null) {
      errores.push(`Detalle fila ${fila.fila}: n_factura inválido (${fila.n_factura_raw})`);
      continue;
    }

    const linea = validarLineaDetalle(fila, serviciosMap, errores);
    if (!linea) continue;

    if (!detallePorNumero.has(numero)) detallePorNumero.set(numero, []);
    detallePorNumero.get(numero).push(linea);
  }

  const numerosCliente = [...clientesPorNumero.keys()];
  const numerosDetalle = [...detallePorNumero.keys()];

  for (const n of numerosDetalle) {
    if (!clientesPorNumero.has(n)) {
      errores.push(`Detalle: n_factura ${n} no tiene cliente en hoja Cliente`);
    }
  }
  for (const n of numerosCliente) {
    if (!detallePorNumero.has(n)) {
      errores.push(`Cliente: n_factura ${n} no tiene líneas en hoja Detalle`);
    }
  }

  const secuencia = validarSecuenciaFrontend(
    numerosCliente.length ? numerosCliente : numerosDetalle,
    resolucionContext,
  );
  if (!secuencia.ok) errores.push(secuencia.error);

  const facturas = secuencia.ok
    ? secuencia.numeros.map((numero) => ({
        numero,
        numero_completo: prefijo ? `${prefijo}${numero}` : String(numero),
        cliente: clientesPorNumero.get(numero).cliente,
        lineas: detallePorNumero.get(numero) || [],
      }))
    : [];

  return {
    ok: errores.length === 0 && facturas.length > 0,
    modo: 'consecutivo',
    cliente: null,
    lineas: null,
    facturas,
    errores,
    advertencias,
  };
}

export async function leerFacturaExcel(file) {
  const buffer = await file.arrayBuffer();
  return XLSX.read(buffer, { type: 'array' });
}

export function generarPlantillaFacturaExcel() {
  const wb = XLSX.utils.book_new();

  const clienteData = [
    ['n_factura', 'nit', 'tipo_doc'],
    ['', '900123456', '31'],
  ];
  const wsCliente = XLSX.utils.aoa_to_sheet(clienteData);
  wsCliente['!cols'] = [{ wch: 12 }, { wch: 18 }, { wch: 12 }];

  const detalleData = [
    ['n_factura', 'codigo', 'cantidad'],
    ['', 'SERV-001', 1],
    ['', 'PROD-015', 2],
  ];
  const wsDetalle = XLSX.utils.aoa_to_sheet(detalleData);
  wsDetalle['!cols'] = [{ wch: 12 }, { wch: 20 }, { wch: 12 }];

  XLSX.utils.book_append_sheet(wb, wsCliente, HOJA_CLIENTE);
  XLSX.utils.book_append_sheet(wb, wsDetalle, HOJA_DETALLE);

  XLSX.writeFile(wb, 'plantilla_factura.xlsx');
}

export function itemsDesdeImportacion(lineas, crearItemDesdeServicio) {
  return lineas.map((ln, i) => ({
    ...crearItemDesdeServicio(ln.servicio),
    cantidad: ln.cantidad,
    idx: i + 1,
  }));
}
