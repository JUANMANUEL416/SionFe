const { calcularSiguienteConsecutivo, validarSecuenciaConsecutivosImport } = require('./consecutivo');

async function normalizarDetalleUsuario(client, ciaId, detalle) {
  const normalizado = [];

  for (const item of detalle) {
    if (!item.servicio_id) {
      throw Object.assign(new Error('Cada línea debe seleccionarse del catálogo de servicios'), { status: 400 });
    }

    const srvRes = await client.query(
      `SELECT id, codigo, descripcion, precio_unitario, iva_porcentaje, ico_porcentaje, unidad_medida, activo
       FROM servicios WHERE id = $1 AND cia_id = $2`,
      [item.servicio_id, ciaId]
    );

    if (srvRes.rows.length === 0) {
      throw Object.assign(new Error('Servicio no válido para esta empresa'), { status: 400 });
    }

    const srv = srvRes.rows[0];
    if (!srv.activo) {
      throw Object.assign(new Error(`El servicio ${srv.codigo} está inactivo`), { status: 400 });
    }

    const cantidad = Number(item.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      throw Object.assign(new Error('La cantidad debe ser mayor a cero'), { status: 400 });
    }

    const precio = Number(srv.precio_unitario) || 0;
    const ivaPct = Number(srv.iva_porcentaje) || 0;
    const subtotal = cantidad * precio;
    const ivaValor = subtotal * (ivaPct / 100);

    normalizado.push({
      servicio_id: srv.id,
      codigo: srv.codigo,
      descripcion: srv.descripcion,
      cantidad,
      unidad_medida: srv.unidad_medida || 'EA',
      precio_unitario: precio,
      descuento: 0,
      iva_porcentaje: ivaPct,
      iva_valor: ivaValor,
      ico_porcentaje: Number(srv.ico_porcentaje) || 0,
      ico_valor: 0,
    });
  }

  return normalizado;
}

async function normalizarDetallePorCodigo(client, ciaId, detalle) {
  const normalizado = [];

  for (const item of detalle) {
    const codigo = String(item.codigo || '').trim();
    if (!codigo) {
      throw Object.assign(new Error('Cada línea debe incluir codigo'), { status: 400 });
    }

    const srvRes = await client.query(
      `SELECT id, codigo, descripcion, precio_unitario, iva_porcentaje, ico_porcentaje, unidad_medida, activo
       FROM servicios WHERE cia_id = $1 AND UPPER(TRIM(codigo)) = UPPER(TRIM($2))`,
      [ciaId, codigo]
    );

    if (srvRes.rows.length === 0) {
      throw Object.assign(new Error(`Servicio "${codigo}" no encontrado`), { status: 400 });
    }

    const srv = srvRes.rows[0];
    if (!srv.activo) {
      throw Object.assign(new Error(`El servicio ${srv.codigo} está inactivo`), { status: 400 });
    }

    const cantidad = Number(item.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      throw Object.assign(new Error(`Cantidad inválida para servicio ${codigo}`), { status: 400 });
    }

    const precio = Number(srv.precio_unitario) || 0;
    const ivaPct = Number(srv.iva_porcentaje) || 0;
    const subtotal = cantidad * precio;
    const ivaValor = subtotal * (ivaPct / 100);

    normalizado.push({
      servicio_id: srv.id,
      codigo: srv.codigo,
      descripcion: srv.descripcion,
      cantidad,
      unidad_medida: srv.unidad_medida || 'EA',
      precio_unitario: precio,
      descuento: 0,
      iva_porcentaje: ivaPct,
      iva_valor: ivaValor,
      ico_porcentaje: Number(srv.ico_porcentaje) || 0,
      ico_valor: 0,
    });
  }

  return normalizado;
}

async function resolverTerceroEncabezado(client, ciaId, cliente) {
  const nit = String(cliente?.nit || cliente?.numero_documento || '').trim();
  const tipoDoc = String(cliente?.tipo_doc || cliente?.tipo_documento || '31').trim();

  if (!nit) {
    throw Object.assign(new Error('cliente.nit es requerido'), { status: 400 });
  }

  const terceroRes = await client.query(
    `SELECT * FROM terceros
     WHERE cia_id = $1 AND numero_documento = $2
       AND (tipo_documento = $3 OR $3 IS NULL)
     ORDER BY CASE WHEN tipo_documento = $3 THEN 0 ELSE 1 END
     LIMIT 1`,
    [ciaId, nit, tipoDoc]
  );

  if (terceroRes.rows.length === 0) {
    throw Object.assign(new Error(`Cliente NIT ${nit} no encontrado en terceros`), { status: 400 });
  }

  const t = terceroRes.rows[0];
  if (!t.activo) {
    throw Object.assign(new Error(`Cliente ${t.razon_social} está inactivo`), { status: 400 });
  }

  return {
    cliente_nit: t.numero_documento,
    cliente_dv: t.dv,
    cliente_razon_social: t.razon_social,
    cliente_direccion: t.direccion,
    cliente_ciudad: t.ciudad,
    cliente_departamento: t.departamento,
    cliente_ciudad_codigo: t.ciudad_codigo,
    cliente_departamento_codigo: t.departamento_codigo,
    cliente_telefono: t.telefono,
    cliente_email: t.email,
    cliente_tipo_persona: t.tipo_persona,
    cliente_regimen: t.regimen,
    cliente_tipo_doc: t.tipo_documento,
  };
}

async function insertFacturaConDetalle(client, ciaId, resol, encabezado, lineasDetalle, numero) {
  const numero_completo = `${resol.prefijo}${numero}`;

  let subtotal = 0;
  let total_descuento = 0;
  let total_iva = 0;
  let total_ica = 0;
  for (const item of lineasDetalle) {
    const itemSubtotal = (item.cantidad * item.precio_unitario) - (item.descuento || 0);
    subtotal += itemSubtotal;
    total_descuento += item.descuento || 0;
    total_iva += item.iva_valor || 0;
    total_ica += item.ico_valor || 0;
  }
  const total_factura = subtotal + total_iva + total_ica;

  const encResult = await client.query(
    `INSERT INTO factura_encabezado (
      cia_id, sede_id, resolucion_id, prefijo, numero, numero_completo,
      cliente_nit, cliente_dv, cliente_razon_social, cliente_direccion,
      cliente_ciudad, cliente_departamento, cliente_ciudad_codigo, cliente_departamento_codigo,
      cliente_telefono, cliente_email,
      cliente_tipo_persona, cliente_regimen, cliente_tipo_doc,
      tipo_documento, fecha_emision, hora_emision, fecha_vencimiento,
      moneda, forma_pago, medio_pago,
      subtotal, total_descuento, base_gravable, total_iva, total_ica,
      total_consumo, total_retencion, total_factura, observaciones
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
      $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35
    ) RETURNING *`,
    [
      ciaId, encabezado.sede_id, resol.id, resol.prefijo, numero, numero_completo,
      encabezado.cliente_nit, encabezado.cliente_dv, encabezado.cliente_razon_social,
      encabezado.cliente_direccion, encabezado.cliente_ciudad, encabezado.cliente_departamento,
      encabezado.cliente_ciudad_codigo || null, encabezado.cliente_departamento_codigo || null,
      encabezado.cliente_telefono, encabezado.cliente_email,
      encabezado.cliente_tipo_persona, encabezado.cliente_regimen, encabezado.cliente_tipo_doc,
      encabezado.tipo_documento || '01',
      encabezado.fecha_emision || new Date().toISOString().split('T')[0],
      encabezado.hora_emision || new Date().toTimeString().split(' ')[0],
      encabezado.fecha_vencimiento,
      encabezado.moneda || 'COP', encabezado.forma_pago, encabezado.medio_pago,
      subtotal, total_descuento, subtotal, total_iva, total_ica,
      encabezado.total_consumo || 0, encabezado.total_retencion || 0, total_factura,
      encabezado.observaciones,
    ]
  );

  const facturaId = encResult.rows[0].id;

  for (let i = 0; i < lineasDetalle.length; i++) {
    const item = lineasDetalle[i];
    const itemSubtotal = (item.cantidad * item.precio_unitario) - (item.descuento || 0);
    const itemTotal = itemSubtotal + (item.iva_valor || 0) + (item.ico_valor || 0);

    await client.query(
      `INSERT INTO factura_detalle (
        factura_id, linea, codigo, descripcion, cantidad, unidad_medida,
        precio_unitario, descuento, subtotal, iva_porcentaje, iva_valor,
        ico_porcentaje, ico_valor, total_linea
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        facturaId, i + 1, item.codigo, item.descripcion, item.cantidad,
        item.unidad_medida || 'EA', item.precio_unitario, item.descuento || 0,
        itemSubtotal, item.iva_porcentaje || 0, item.iva_valor || 0,
        item.ico_porcentaje || 0, item.ico_valor || 0, itemTotal,
      ]
    );
  }

  return encResult.rows[0];
}

function numeroFacturaIndicado(val) {
  return val !== null && val !== undefined && String(val).trim() !== '';
}

async function obtenerResolucionBloqueada(client, ciaId, sedeId, tipoDoc) {
  const sedeCheck = await client.query(
    'SELECT id FROM sedes WHERE id = $1 AND cia_id = $2 AND activo = true',
    [sedeId, ciaId]
  );
  if (sedeCheck.rows.length === 0) {
    throw Object.assign(new Error('La sede seleccionada no está activa.'), { status: 403 });
  }

  const resolucion = await client.query(
    `SELECT r.* FROM resoluciones r
     WHERE r.sede_id = $1 AND r.cia_id = $2 AND r.tipo_documento = $3
       AND r.activo = true AND r.vencida = false
     FOR UPDATE OF r`,
    [sedeId, ciaId, tipoDoc]
  );
  if (resolucion.rows.length === 0) {
    throw Object.assign(new Error('No hay resolución DIAN activa para la sede y tipo de documento.'), { status: 403 });
  }
  if (resolucion.rows.length > 1) {
    throw Object.assign(new Error('Hay más de una resolución activa para esta sede.'), { status: 400 });
  }

  return resolucion.rows[0];
}

/**
 * Crea una o varias facturas en transacción.
 * @param {Array<{ numero?: number|null, encabezado: object, detalle: object[] }>} facturasItems
 * @param {{ normalizarDetalle: Function }} options
 */
async function crearFacturasEnLote(client, ciaId, encabezadoBase, facturasItems, options = {}) {
  const normalizarDetalle = options.normalizarDetalle || normalizarDetallePorCodigo;
  const tipoDoc = encabezadoBase.tipo_documento || '01';

  const resol = await obtenerResolucionBloqueada(client, ciaId, encabezadoBase.sede_id, tipoDoc);

  const usedRes = await client.query(
    'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1',
    [resol.id]
  );
  const ultimoRes = await client.query(
    'SELECT numero::bigint AS n FROM factura_encabezado WHERE resolucion_id = $1 ORDER BY id DESC LIMIT 1',
    [resol.id]
  );
  const used = usedRes.rows.map((r) => r.n);
  const ultimo = ultimoRes.rows[0]?.n ?? null;

  const conNumero = facturasItems.filter((f) => numeroFacturaIndicado(f.numero));
  const sinNumero = facturasItems.filter((f) => !numeroFacturaIndicado(f.numero));

  if (conNumero.length && sinNumero.length) {
    throw Object.assign(
      new Error('n_factura debe estar vacío en todas las facturas o indicado en todas'),
      { status: 400 }
    );
  }

  let numerosAsignados = [];

  if (conNumero.length) {
    const numerosImport = conNumero.map((f) => Number(f.numero));
    const secuencia = validarSecuenciaConsecutivosImport(numerosImport, resol, used, ultimo);
    if (!secuencia.ok) {
      throw Object.assign(new Error(secuencia.error), { status: 400 });
    }
    numerosAsignados = secuencia.numeros;
  } else {
    let cursorUsed = [...used];
    let cursorUltimo = ultimo;

    for (let i = 0; i < sinNumero.length; i++) {
      const { numero, agotado } = calcularSiguienteConsecutivo(resol, cursorUsed, cursorUltimo);
      if (agotado || numero == null) {
        throw Object.assign(new Error('No hay consecutivos disponibles en la resolución.'), { status: 403 });
      }
      numerosAsignados.push(numero);
      cursorUsed.push(numero);
      cursorUltimo = numero;
    }
  }

  const itemsOrdenados = facturasItems.map((item, idx) => ({
    ...item,
    numeroFinal: conNumero.length
      ? Number(item.numero)
      : numerosAsignados[idx],
  })).sort((a, b) => a.numeroFinal - b.numeroFinal);

  const creadas = [];

  for (const item of itemsOrdenados) {
    if (!item.encabezado || !item.detalle?.length) {
      throw Object.assign(
        new Error(`Factura ${item.numeroFinal}: se requiere cliente y al menos una línea de detalle`),
        { status: 400 }
      );
    }

    let lineasDetalle;
    try {
      lineasDetalle = await normalizarDetalle(client, ciaId, item.detalle);
    } catch (err) {
      throw Object.assign(
        new Error(`Factura ${item.numeroFinal}: ${err.message}`),
        { status: err.status || 400 }
      );
    }

    const encabezado = { ...encabezadoBase, ...item.encabezado };
    const factura = await insertFacturaConDetalle(
      client, ciaId, resol, encabezado, lineasDetalle, item.numeroFinal
    );
    creadas.push(factura);
  }

  const ultimoNumero = numerosAsignados[numerosAsignados.length - 1];
  await client.query(
    'UPDATE resoluciones SET nro_actual = $1, updated_at = NOW() WHERE id = $2',
    [ultimoNumero + 1, resol.id]
  );

  return creadas;
}

module.exports = {
  normalizarDetalleUsuario,
  normalizarDetallePorCodigo,
  resolverTerceroEncabezado,
  insertFacturaConDetalle,
  crearFacturasEnLote,
  obtenerResolucionBloqueada,
};
