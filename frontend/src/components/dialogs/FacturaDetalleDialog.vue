<template>
  <AppDialog
    v-model="open"
    :title="`Factura ${factura?.numero_completo || ''}`"
    subtitle="Detalle y estado DIAN"
    icon="receipt"
    min-width="860px"
    max-width="900px"
    scrollable
    :persistent="false"
    @update:model-value="onOpenChange"
  >
    <div v-if="loading" class="text-center q-pa-xl">
      <q-spinner color="primary" size="40px" />
      <div class="text-caption text-grey q-mt-sm">Cargando detalle...</div>
    </div>
    <template v-else-if="factura">
      <DialogSection title="Información general">
        <div class="row q-col-gutter-sm">
          <div class="col-12 col-sm-6"><strong>Cliente:</strong> {{ factura.cliente_razon_social }}</div>
          <div class="col-6 col-sm-3"><strong>NIT:</strong> {{ factura.cliente_nit }}</div>
          <div class="col-6 col-sm-3">
            <strong>Estado:</strong>
            <q-badge :color="estadoColor(factura.estado)" class="q-ml-xs">{{ factura.estado }}</q-badge>
          </div>
        </div>
      </DialogSection>

      <DialogSection
        v-if="factura.cliente_email || factura.email_enviado_at || factura.email_error"
        title="Correo electrónico"
      >
        <div class="text-body2">
          <span v-if="factura.cliente_email"><strong>Cliente:</strong> {{ factura.cliente_email }}</span>
          <q-badge v-if="factura.email_enviado_at" color="positive" class="q-ml-sm">Enviado</q-badge>
          <q-badge v-else-if="factura.email_error" color="negative" class="q-ml-sm">Error</q-badge>
        </div>
        <div v-if="factura.email_enviado_at" class="text-caption text-grey-7 q-mt-xs">
          Enviado: {{ formatFechaHora(factura.email_enviado_at) }}
        </div>
        <div v-if="factura.email_error" class="text-caption text-negative q-mt-xs">
          {{ factura.email_error }}
        </div>
      </DialogSection>

      <DialogSection title="CUFE">
        <div class="text-caption bg-grey-2 q-pa-sm rounded-borders" style="word-break: break-all">
          {{ factura.cufe || 'Pendiente' }}
        </div>
      </DialogSection>

      <DialogSection v-if="factura.dian_status_code || dianErroresLista.length" title="Respuesta DIAN">
        <div v-if="factura.dian_status_code">
          <strong>Código:</strong> {{ factura.dian_status_code }}
          <q-badge v-if="factura.dian_is_valid === true" color="positive" class="q-ml-sm">Válido</q-badge>
          <q-badge v-else-if="factura.dian_is_valid === false" color="negative" class="q-ml-sm">Inválido</q-badge>
        </div>
        <div v-if="factura.dian_status_message" class="q-mt-xs">
          <strong>Mensaje:</strong> {{ factura.dian_status_message }}
        </div>
        <div v-if="dianErroresLista.length" class="q-mt-sm">
          <strong>Errores / notificaciones ({{ dianErroresLista.length }}):</strong>
          <q-list dense bordered class="rounded-borders q-mt-xs bg-red-1">
            <q-item v-for="(err, idx) in dianErroresLista" :key="idx" class="q-py-sm">
              <q-item-section>
                <q-item-label class="text-body2" style="white-space: pre-wrap; word-break: break-word">{{ err }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </div>
      </DialogSection>

      <DialogSection title="Detalle de ítems">
        <q-table v-if="items.length" :rows="items" :columns="detColumns" row-key="id" flat bordered dense />
        <div class="text-right text-h6 q-mt-md">Total: {{ formatMoney(factura.total_factura) }}</div>
      </DialogSection>
    </template>
    <template #actions>
      <q-btn
        v-if="factura && puedeConsultarDianFactura(factura)"
        flat
        icon="sync"
        color="orange"
        label="Consultar DIAN"
        :loading="consultandoDian"
        @click="consultarDian"
      />
      <q-btn
        v-if="factura && puedeEnviarEmailFactura(factura)"
        flat
        icon="email"
        color="teal"
        label="Enviar correo"
        :loading="enviandoEmail"
        @click="enviarEmail"
      />
      <q-btn
        v-if="factura && puedeDescargarPdfFactura(factura)"
        flat
        icon="picture_as_pdf"
        color="red-8"
        label="PDF"
        :loading="descargandoPdf"
        @click="descargarPdf"
      />
      <q-btn flat icon="close" label="Cerrar" @click="cerrar" />
    </template>
  </AppDialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { apiPath } from 'src/utils/ciaApi';
import { formatMoney, formatFechaHora } from 'src/utils/format';
import { parseDianErrores } from 'src/utils/dianErrores';
import {
  estadoColor,
  puedeEnviarEmailFactura,
  puedeDescargarPdfFactura,
  puedeConsultarDianFactura,
} from 'src/utils/facturaStatus';

const $q = useQuasar();

const open = defineModel({ type: Boolean, default: false });

const props = defineProps({
  facturaId: { type: [Number, null], default: null },
});

const emit = defineEmits(['updated']);

const factura = ref(null);
const items = ref([]);
const loading = ref(false);
const enviandoEmail = ref(false);
const descargandoPdf = ref(false);
const consultandoDian = ref(false);

const dianErroresLista = computed(() => parseDianErrores(factura.value?.dian_errores));

const detColumns = [
  { name: 'linea', label: '#', field: 'linea', align: 'center' },
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left' },
  { name: 'descripcion', label: 'Descripción', field: 'descripcion', align: 'left' },
  { name: 'cantidad', label: 'Cant', field: 'cantidad', align: 'right' },
  { name: 'precio_unitario', label: 'Precio', field: 'precio_unitario', align: 'right', format: (v) => formatMoney(v) },
  { name: 'iva_valor', label: 'IVA', field: 'iva_valor', align: 'right', format: (v) => formatMoney(v) },
  { name: 'total_linea', label: 'Total', field: 'total_linea', align: 'right', format: (v) => formatMoney(v) },
];

function reset() {
  factura.value = null;
  items.value = [];
  loading.value = false;
}

function cerrar() {
  open.value = false;
}

function onOpenChange(isOpen) {
  if (!isOpen) reset();
}

async function cargarDetalle(id) {
  loading.value = true;
  factura.value = null;
  items.value = [];
  try {
    const { data } = await api.get(apiPath('facturas', id));
    factura.value = data;
    items.value = data.detalle || [];
  } catch {
    open.value = false;
    $q.notify({ type: 'negative', message: 'Error cargando detalle' });
  } finally {
    loading.value = false;
  }
}

watch(
  () => [open.value, props.facturaId],
  ([isOpen, id]) => {
    if (isOpen && id) cargarDetalle(id);
  },
);

async function consultarDian() {
  if (!factura.value?.id) return;
  consultandoDian.value = true;
  try {
    const { data } = await api.post(apiPath('facturas', factura.value.id, 'consultar-dian'));
    if (data.aprobada) {
      $q.notify({ type: 'positive', message: `Factura ${factura.value.numero_completo} aprobada por DIAN` });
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
    await cargarDetalle(factura.value.id);
    emit('updated');
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error consultando DIAN' });
  } finally {
    consultandoDian.value = false;
  }
}

async function enviarEmail() {
  if (!factura.value?.id) return;
  enviandoEmail.value = true;
  try {
    const { data } = await api.post(apiPath('facturas', factura.value.id, 'enviar-email'));
    $q.notify({ type: 'positive', message: `Correo enviado a ${data.destinatario}` });
    await cargarDetalle(factura.value.id);
    emit('updated');
  } catch (e) {
    const msg = e.response?.data?.motivo || e.response?.data?.error || 'Error enviando correo';
    $q.notify({ type: 'negative', message: msg });
  } finally {
    enviandoEmail.value = false;
  }
}

async function descargarPdf() {
  if (!factura.value?.id) return;
  descargandoPdf.value = true;
  try {
    const response = await api.get(apiPath('facturas', factura.value.id, 'pdf'), { responseType: 'blob' });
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
    descargandoPdf.value = false;
  }
}
</script>
