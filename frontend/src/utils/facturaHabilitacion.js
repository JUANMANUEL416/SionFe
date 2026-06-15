import { api } from 'src/boot/axios';

export async function checkFacturaHabilitacion(tipoDocumento = '01') {
  const { data } = await api.get('/empresa/facturas/habilitacion', {
    params: { tipo_documento: tipoDocumento },
  });
  return data;
}

export function notifyNoHabilitado($q, motivo) {
  $q.notify({
    type: 'negative',
    message: motivo || 'No está habilitado para generar facturas.',
    icon: 'block',
    timeout: 8000,
    multiLine: true,
  });
}
