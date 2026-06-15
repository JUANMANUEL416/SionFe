<template>
  <AppDialog
    v-model="open"
    :title="`Nota ${nota?.numero_completo || ''}`"
    :subtitle="tipoLabel"
    icon="note_alt"
    min-width="720px"
    max-width="860px"
    scrollable
    :persistent="false"
    @update:model-value="onOpenChange"
  >
    <div v-if="loading" class="text-center q-pa-xl">
      <q-spinner color="primary" size="40px" />
      <div class="text-caption text-grey q-mt-sm">Cargando detalle...</div>
    </div>
    <template v-else-if="nota">
      <DialogSection title="Información general">
        <div class="row q-col-gutter-sm">
          <div class="col-12 col-sm-6"><strong>Cliente:</strong> {{ nota.cliente_razon_social }}</div>
          <div class="col-6 col-sm-3"><strong>NIT:</strong> {{ nota.cliente_nit || '—' }}</div>
          <div class="col-6 col-sm-3">
            <strong>Estado:</strong>
            <q-badge :color="estadoColor(nota.estado)" class="q-ml-xs">{{ nota.estado }}</q-badge>
          </div>
          <div class="col-12 col-sm-6"><strong>Factura ref.:</strong> {{ nota.factura_ref_numero || '—' }}</div>
          <div class="col-6 col-sm-3"><strong>Concepto:</strong> {{ conceptoLabel }}</div>
          <div class="col-6 col-sm-3"><strong>Total:</strong> {{ formatMoney(nota.total_nota) }}</div>
        </div>
        <div v-if="nota.descripcion_motivo" class="text-caption text-grey-8 q-mt-sm">
          {{ nota.descripcion_motivo }}
        </div>
      </DialogSection>

      <DialogSection
        v-if="nota.cliente_email || nota.email_enviado_at || nota.email_error"
        title="Correo electrónico"
      >
        <div class="text-body2">
          <span v-if="nota.cliente_email"><strong>Cliente:</strong> {{ nota.cliente_email }}</span>
          <q-badge v-if="nota.email_enviado_at" color="positive" class="q-ml-sm">Enviado</q-badge>
          <q-badge v-else-if="nota.email_error" color="negative" class="q-ml-sm">Error</q-badge>
        </div>
        <div v-if="nota.email_enviado_at" class="text-caption text-grey-7 q-mt-xs">
          Enviado: {{ formatFechaHora(nota.email_enviado_at) }}
        </div>
        <div v-if="nota.email_error" class="text-caption text-negative q-mt-xs">
          {{ nota.email_error }}
        </div>
      </DialogSection>

      <DialogSection title="CUDE">
        <div class="text-caption bg-grey-2 q-pa-sm rounded-borders" style="word-break: break-all">
          {{ nota.cude || 'Pendiente' }}
        </div>
      </DialogSection>

      <DialogSection v-if="nota.dian_status_code || dianErroresLista.length" title="Respuesta DIAN">
        <div v-if="nota.dian_status_code">
          <strong>Código:</strong> {{ nota.dian_status_code }}
          <q-badge v-if="nota.dian_is_valid === true" color="positive" class="q-ml-sm">Válido</q-badge>
          <q-badge v-else-if="nota.dian_is_valid === false" color="negative" class="q-ml-sm">Inválido</q-badge>
        </div>
        <div v-if="nota.dian_status_message" class="q-mt-xs">
          <strong>Mensaje:</strong> {{ nota.dian_status_message }}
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

      <DialogSection v-else-if="['enviada', 'rechazada', 'aprobada'].includes(nota.estado)" title="Respuesta DIAN">
        <div class="text-caption text-grey">Sin detalle de respuesta DIAN registrado.</div>
      </DialogSection>
    </template>
    <template #actions>
      <q-btn
        v-if="nota && puedeEnviarEmailNota(nota)"
        flat
        icon="email"
        color="teal"
        label="Enviar correo"
        :loading="enviandoEmail"
        @click="enviarEmail"
      />
      <q-btn
        v-if="nota && puedeDescargarPdfNota(nota)"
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
import { estadoColor, puedeDescargarPdfNota, puedeEnviarEmailNota } from 'src/utils/facturaStatus';
import { CONCEPTO_LABELS } from 'src/utils/notaConceptos';

const $q = useQuasar();

const open = defineModel({ type: Boolean, default: false });

const props = defineProps({
  notaId: { type: [Number, null], default: null },
});

const emit = defineEmits(['updated']);

const nota = ref(null);
const loading = ref(false);
const enviandoEmail = ref(false);
const descargandoPdf = ref(false);

const dianErroresLista = computed(() => parseDianErrores(nota.value?.dian_errores));

const tipoLabel = computed(() => {
  if (!nota.value) return 'Detalle y estado DIAN';
  return nota.value.tipo === '92' ? 'Nota débito' : 'Nota crédito';
});

const conceptoLabel = computed(() => {
  const n = nota.value;
  if (!n) return '—';
  if (n.tipo === '92' && n.concepto_correccion === '2') return '—';
  return CONCEPTO_LABELS[n.concepto_correccion] || n.concepto_correccion || '—';
});

function reset() {
  nota.value = null;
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
  nota.value = null;
  try {
    const { data } = await api.get(apiPath('notas', id));
    nota.value = data;
  } catch {
    open.value = false;
    $q.notify({ type: 'negative', message: 'Error cargando detalle de la nota' });
  } finally {
    loading.value = false;
  }
}

watch(
  () => [open.value, props.notaId],
  ([isOpen, id]) => {
    if (isOpen && id) cargarDetalle(id);
  },
);

async function enviarEmail() {
  if (!nota.value?.id) return;
  enviandoEmail.value = true;
  try {
    const { data } = await api.post(apiPath('notas', nota.value.id, 'enviar-email'));
    $q.notify({ type: 'positive', message: `Correo enviado a ${data.destinatario}` });
    await cargarDetalle(nota.value.id);
    emit('updated');
  } catch (e) {
    const msg = e.response?.data?.motivo || e.response?.data?.error || 'Error enviando correo';
    $q.notify({ type: 'negative', message: msg });
  } finally {
    enviandoEmail.value = false;
  }
}

async function descargarPdf() {
  if (!nota.value?.id) return;
  descargandoPdf.value = true;
  try {
    const response = await api.get(apiPath('notas', nota.value.id, 'pdf'), { responseType: 'blob' });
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
