/**
 * Calcula el siguiente consecutivo libre para una resolución.
 * Continúa después de la última factura emitida; si no hay facturas, usa nro_actual.
 * @param {{ nro_inicial: string|number, nro_final: string|number, nro_actual: string|number, prefijo?: string }} resol
 * @param {Array<string|number>} numerosUsados
 * @param {string|number|null} ultimoNumeroEmitido - último consecutivo usado (por orden de creación)
 */
function calcularSiguienteConsecutivo(resol, numerosUsados = [], ultimoNumeroEmitido = null) {
  const inicial = Number(resol.nro_inicial);
  const final = Number(resol.nro_final);
  const used = new Set(numerosUsados.map((n) => Number(n)).filter((n) => !Number.isNaN(n)));

  let numero;
  if (ultimoNumeroEmitido != null && ultimoNumeroEmitido !== '') {
    numero = Number(ultimoNumeroEmitido) + 1;
  } else {
    numero = Math.max(Number(resol.nro_actual) || inicial, inicial);
  }

  while (used.has(numero) && numero <= final) numero += 1;

  if (numero < inicial) numero = inicial;
  while (used.has(numero) && numero <= final) numero += 1;

  if (numero > final) {
    return { numero: null, agotado: true, disponibles: 0 };
  }

  let disponibles = 0;
  for (let n = numero; n <= final; n++) {
    if (!used.has(n)) disponibles += 1;
  }

  return { numero, agotado: false, disponibles };
}

/**
 * Valida que los números importados sean consecutivos desde el siguiente disponible.
 */
function validarSecuenciaConsecutivosImport(numeros, resol, numerosUsados = [], ultimoNumeroEmitido = null) {
  const { numero: esperadoInicio, agotado } = calcularSiguienteConsecutivo(
    resol, numerosUsados, ultimoNumeroEmitido
  );

  if (agotado || esperadoInicio == null) {
    return { ok: false, error: 'No hay consecutivos disponibles en la resolución' };
  }

  if (!numeros?.length) {
    return { ok: false, error: 'No se indicaron números de factura' };
  }

  const parsed = numeros.map((n) => Number(n));
  if (parsed.some((n) => !Number.isFinite(n) || n <= 0)) {
    return { ok: false, error: 'Todos los n_factura deben ser números válidos' };
  }

  const sorted = [...parsed].sort((a, b) => a - b);
  const unique = [...new Set(sorted)];
  if (unique.length !== parsed.length) {
    return { ok: false, error: 'Hay números de factura (n_factura) duplicados en el archivo' };
  }

  const inicial = Number(resol.nro_inicial);
  const final = Number(resol.nro_final);
  const used = new Set(numerosUsados.map((n) => Number(n)).filter((n) => !Number.isNaN(n)));

  for (let i = 0; i < unique.length; i++) {
    const esperado = esperadoInicio + i;
    if (unique[i] !== esperado) {
      return {
        ok: false,
        error: `Los consecutivos deben ser continuos desde ${esperadoInicio}. Se esperaba ${esperado} pero se encontró ${unique[i]}`,
      };
    }
    if (unique[i] < inicial || unique[i] > final) {
      return { ok: false, error: `Factura ${unique[i]} fuera del rango autorizado (${inicial}-${final})` };
    }
    if (used.has(unique[i])) {
      return { ok: false, error: `El consecutivo ${unique[i]} ya fue utilizado` };
    }
  }

  return { ok: true, numeros: unique, esperadoInicio };
}

function enriquecerResolucion(resol, numerosUsados = [], ultimoNumeroEmitido = null) {
  const { numero, agotado, disponibles } = calcularSiguienteConsecutivo(
    resol, numerosUsados, ultimoNumeroEmitido
  );
  return {
    ...resol,
    siguiente_numero: numero,
    siguiente_completo: numero != null ? `${resol.prefijo}${numero}` : null,
    rango_agotado: agotado,
    disponibles,
  };
}

module.exports = { calcularSiguienteConsecutivo, enriquecerResolucion, validarSecuenciaConsecutivosImport };
