export function estadoColor(estado) {
  const map = {
    borrador: 'grey',
    firmada: 'info',
    enviada: 'warning',
    aprobada: 'positive',
    rechazada: 'negative',
  };
  return map[estado] || 'grey';
}

export function puedeEnviarDian(row) {
  if (row.estado === 'borrador') return true;
  if (row.estado === 'rechazada' || row.estado === 'enviada') return true;
  if (row.estado === 'aprobada' && String(row.dian_status_message || '').includes('MODO DE PRUEBA')) return true;
  return false;
}

export function puedeEnviarEmail(row) {
  return facturaAprobadaDian(row);
}

export function facturaAprobadaDian(row) {
  return row?.estado === 'aprobada';
}

export function puedeDescargarPdfFactura(row) {
  return facturaAprobadaDian(row);
}

export function puedeEnviarEmailFactura(row) {
  return facturaAprobadaDian(row);
}

/** Factura enviada de forma asíncrona: consultar estado en DIAN antes de PDF/correo. */
export function puedeConsultarDianFactura(row) {
  if (!row) return false;
  return row.estado === 'enviada' && !!row.dian_zip_key;
}

/** PDF y correo de notas solo si la DIAN aprobó el documento. */
export function notaAprobadaDian(row) {
  return row?.estado === 'aprobada';
}

export function puedeDescargarPdfNota(row) {
  return notaAprobadaDian(row);
}

export function puedeEnviarEmailNota(row) {
  return notaAprobadaDian(row);
}

/** Superadmin y admin consultan facturas/notas; solo usuario opera documentos. */
export function isFacturacionReadOnly(rol) {
  return rol === 'superadmin' || rol === 'admin';
}
