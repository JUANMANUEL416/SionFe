<template>
  <q-page class="page-container">
    <PageHeader title="Facturas" subtitle="Facturación electrónica DIAN" icon="receipt_long" help-id="facturas">
      <template #badge>
        <q-badge v-if="isDemoMode" color="warning" text-color="dark" class="q-ml-sm">Demostración</q-badge>
        <q-badge v-if="readOnly" color="grey" class="q-ml-sm">Solo lectura</q-badge>
      </template>
      <template #actions>
        <q-btn v-if="!readOnly" outline color="primary" icon="upload_file" label="Importar Excel"
          :loading="validandoHabilitacion" @click="irNuevaFacturaImport" />
        <q-btn v-if="!readOnly" color="primary" icon="note_add" label="Nueva Factura" unelevated
          :loading="validandoHabilitacion" @click="irNuevaFactura" />
      </template>
    </PageHeader>

    <q-banner v-if="isDemoMode" dense rounded class="bg-warning text-dark q-mb-md">
      <template #avatar><q-icon name="school" color="dark" /></template>
      Modo demostración: al pulsar <strong>Enviar DIAN</strong> el documento se aprueba localmente sin conectarse a la DIAN.
    </q-banner>

    <DataTableCard :rows="facturas" :columns="columns" row-key="id" :loading="loading"
      :pagination="{ rowsPerPage: 20 }">
      <template v-slot:body-cell-estado="props">
        <q-td :props="props">
          <q-badge :color="estadoColor(props.row.estado)">{{ props.row.estado }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-total_factura="props">
        <q-td :props="props" class="text-right">
          {{ formatMoney(props.row.total_factura) }}
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <template v-if="!readOnly">
            <q-btn v-if="puedeEnviarDian(props.row)" flat dense size="sm" icon="send" color="primary"
              :label="props.row.estado === 'borrador' ? 'Enviar DIAN' : 'Reenviar DIAN'"
              @click="enviarDian(props.row)" :loading="enviando === props.row.id" />
          </template>
          <q-btn v-if="puedeConsultarDianFactura(props.row)" flat dense size="sm" icon="sync" color="orange"
            @click="consultarDian(props.row)" :loading="consultandoDian === props.row.id">
            <q-tooltip>Consultar estado en DIAN</q-tooltip>
          </q-btn>
          <q-btn v-if="puedeDescargarPdfFactura(props.row)" flat dense size="sm" icon="picture_as_pdf" color="red-8"
            @click="descargarPdf(props.row)" :loading="descargandoPdf === props.row.id">
            <q-tooltip>Ver / descargar PDF</q-tooltip>
          </q-btn>
          <q-btn v-if="puedeEnviarEmailFactura(props.row)" flat dense size="sm" icon="email" color="teal"
            @click="enviarEmail(props.row)" :loading="enviandoEmail === props.row.id">
            <q-tooltip>{{ props.row.email_enviado_at ? 'Reenviar correo' : 'Enviar correo al cliente' }}</q-tooltip>
          </q-btn>
          <q-btn flat dense size="sm" icon="visibility" color="grey" @click="verDetalle(props.row)" />
          <template v-if="!readOnly">
            <q-btn v-if="props.row.estado === 'borrador'" flat dense size="sm" icon="delete" color="negative"
              @click="deleteFactura(props.row)" />
          </template>
        </q-td>
      </template>
    </DataTableCard>

    <FacturaDetalleDialog
      v-model="detalleOpen"
      :factura-id="detalleFacturaId"
      @updated="loadFacturas"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { apiPath } from 'src/utils/ciaApi';
import { formatMoney } from 'src/utils/format';
import { parseDianErrores } from 'src/utils/dianErrores';
import {
  estadoColor,
  puedeEnviarDian,
  puedeEnviarEmailFactura,
  puedeDescargarPdfFactura,
  puedeConsultarDianFactura,
  isFacturacionReadOnly,
} from 'src/utils/facturaStatus';
import { checkFacturaHabilitacion, notifyNoHabilitado } from 'src/utils/facturaHabilitacion';
import { useAuthStore } from 'src/stores/auth';
import { useEmpresaMode } from 'src/composables/useEmpresaMode';
import FacturaDetalleDialog from 'src/components/dialogs/FacturaDetalleDialog.vue';

const $q = useQuasar();
const router = useRouter();
const auth = useAuthStore();
const { isDemoMode } = useEmpresaMode();
const readOnly = computed(() => isFacturacionReadOnly(auth.userRol));

const facturas = ref([]);
const loading = ref(false);
const enviando = ref(null);
const descargandoPdf = ref(null);
const enviandoEmail = ref(null);
const consultandoDian = ref(null);
const detalleOpen = ref(false);
const detalleFacturaId = ref(null);
const validandoHabilitacion = ref(false);

const columns = [
  { name: 'numero_completo', label: 'Número', field: 'numero_completo', align: 'left', sortable: true },
  { name: 'fecha_emision', label: 'Fecha', field: 'fecha_emision', align: 'center', format: (v) => v?.substring(0, 10) },
  { name: 'cliente_razon_social', label: 'Cliente', field: 'cliente_razon_social', align: 'left' },
  { name: 'cliente_nit', label: 'NIT Cliente', field: 'cliente_nit', align: 'left' },
  { name: 'total_factura', label: 'Total', field: 'total_factura', align: 'right', sortable: true },
  { name: 'estado', label: 'Estado', field: 'estado', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

async function irNuevaFactura() {
  validandoHabilitacion.value = true;
  try {
    const { habilitado, motivo } = await checkFacturaHabilitacion();
    if (!habilitado) {
      notifyNoHabilitado($q, motivo);
      return;
    }
    router.push('/facturas/nueva');
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'No se pudo verificar la habilitación para facturar' });
  } finally {
    validandoHabilitacion.value = false;
  }
}

async function irNuevaFacturaImport() {
  validandoHabilitacion.value = true;
  try {
    const { habilitado, motivo } = await checkFacturaHabilitacion();
    if (!habilitado) {
      notifyNoHabilitado($q, motivo);
      return;
    }
    router.push({ path: '/facturas/nueva', query: { import: '1' } });
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'No se pudo verificar la habilitación para facturar' });
  } finally {
    validandoHabilitacion.value = false;
  }
}

async function loadFacturas() {
  loading.value = true;
  try {
    const { data } = await api.get(apiPath('facturas'));
    facturas.value = data;
  } finally {
    loading.value = false;
  }
}

function verDetalle(row) {
  detalleFacturaId.value = row.id;
  detalleOpen.value = true;
}

async function enviarDian(row) {
  enviando.value = row.id;
  try {
    const { data } = await api.post(apiPath('facturas', row.id, 'enviar'));
    if (data.aprobada) {
      let msg = `Factura ${row.numero_completo} aprobada por DIAN`;
      if (data.email_enviado) {
        msg += ` — correo enviado a ${data.email_destinatario}`;
      } else if (data.email_error) {
        msg += ` — correo no enviado: ${data.email_error}`;
      }
      $q.notify({ type: 'positive', message: msg, multiLine: !!data.email_error });
    } else {
      const errores = parseDianErrores(data.errores);
      const detalleErrores = errores.length ? `\n${errores.join('\n')}` : '';
      $q.notify({
        type: 'warning',
        message: `DIAN [${data.codigo}]: ${data.mensaje}${detalleErrores}`,
        timeout: errores.length ? 12000 : 5000,
        multiLine: true,
      });
    }
    loadFacturas();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error enviando a DIAN' });
  } finally {
    enviando.value = null;
  }
}

async function consultarDian(row) {
  if (!row?.id) return;
  consultandoDian.value = row.id;
  try {
    const { data } = await api.post(apiPath('facturas', row.id, 'consultar-dian'));
    if (data.aprobada) {
      $q.notify({ type: 'positive', message: `Factura ${row.numero_completo} aprobada por DIAN` });
    } else if (data.consultado) {
      const errores = parseDianErrores(data.errores);
      const detalle = errores.length ? `\n${errores.join('\n')}` : '';
      $q.notify({
        type: 'warning',
        message: `DIAN [${data.codigo}]: ${data.mensaje || 'Sin respuesta'}${detalle}`,
        multiLine: true,
        timeout: errores.length ? 12000 : 5000,
      });
    } else {
      $q.notify({ type: 'warning', message: data.motivo || 'No se pudo consultar el estado en DIAN' });
    }
    await loadFacturas();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error consultando DIAN' });
  } finally {
    consultandoDian.value = null;
  }
}

async function enviarEmail(row) {
  if (!row?.id) return;
  enviandoEmail.value = row.id;
  try {
    const { data } = await api.post(apiPath('facturas', row.id, 'enviar-email'));
    $q.notify({ type: 'positive', message: `Correo enviado a ${data.destinatario}` });
    loadFacturas();
  } catch (e) {
    const msg = e.response?.data?.motivo || e.response?.data?.error || 'Error enviando correo';
    $q.notify({ type: 'negative', message: msg });
  } finally {
    enviandoEmail.value = null;
  }
}

async function descargarPdf(row) {
  if (!row?.id) return;
  descargandoPdf.value = row.id;
  try {
    const response = await api.get(apiPath('facturas', row.id, 'pdf'), { responseType: 'blob' });
    const blob = new Blob([response.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => window.URL.revokeObjectURL(url), 60000);
  } catch (e) {
    let msg = 'Error generando PDF';
    if (e.response?.data instanceof Blob) {
      try {
        const text = await e.response.data.text();
        const json = JSON.parse(text);
        if (json.error) msg = json.error;
      } catch { /* ignore */ }
    } else if (e.response?.data?.error) {
      msg = e.response.data.error;
    }
    $q.notify({ type: 'negative', message: msg });
  } finally {
    descargandoPdf.value = null;
  }
}

async function deleteFactura(row) {
  $q.dialog({ title: 'Confirmar', message: `¿Eliminar factura ${row.numero_completo}?`, cancel: true })
    .onOk(async () => {
      try {
        await api.delete(apiPath('facturas', row.id));
        $q.notify({ type: 'positive', message: 'Eliminada' });
        loadFacturas();
      } catch (e) {
        $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
      }
    });
}

onMounted(loadFacturas);
</script>
