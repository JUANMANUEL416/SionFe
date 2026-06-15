<template>
  <AppDialog
    v-model="open"
    title="Importar desde Excel"
    subtitle="Hojas: Cliente y Detalle (columna n_factura)"
    icon="upload_file"
    min-width="680px"
    max-width="900px"
    scrollable
    max-body-height="65vh"
  >
    <div class="q-gutter-md">
      <q-banner dense rounded class="bg-blue-1 text-primary">
        <template v-slot:avatar><q-icon name="info" /></template>
        <div class="row items-center wrap q-gutter-sm">
          <span>
            <strong>n_factura vacío:</strong> consecutivo automático.
            <strong>Con número:</strong> consecutivos continuos desde {{ resolucionLabel }}.
          </span>
          <HelpManualButton manual-id="factura-nueva" section-id="excel" label="Manual Excel" />
        </div>
      </q-banner>

      <div class="row q-col-gutter-sm items-center">
        <q-btn outline color="primary" icon="download" label="Descargar plantilla" @click="descargarPlantilla" />
        <q-file
          v-model="archivo"
          label="Seleccionar archivo .xlsx"
          outlined
          dense
          accept=".xlsx,.xls"
          clearable
          class="col"
          @update:model-value="onArchivoChange"
        >
          <template v-slot:prepend><q-icon name="attach_file" /></template>
        </q-file>
      </div>

      <q-inner-loading :showing="procesando">
        <q-spinner size="40px" color="primary" />
      </q-inner-loading>

      <template v-if="resultado">
        <q-badge v-if="resultado.modo" :color="resultado.modo === 'auto' ? 'primary' : 'teal'" class="q-mb-sm">
          Modo: {{ resultado.modo === 'auto' ? 'consecutivo automático' : 'consecutivos del Excel' }}
        </q-badge>

        <q-banner v-if="resultado.advertencias.length" dense rounded class="bg-orange-1 text-orange-10">
          <template v-slot:avatar><q-icon name="warning" /></template>
          <ul class="q-my-none q-pl-md">
            <li v-for="(w, i) in resultado.advertencias" :key="'w' + i">{{ w }}</li>
          </ul>
        </q-banner>

        <q-banner v-if="resultado.errores.length" dense rounded class="bg-red-1 text-negative">
          <template v-slot:avatar><q-icon name="error" /></template>
          <ul class="q-my-none q-pl-md">
            <li v-for="(e, i) in resultado.errores" :key="'e' + i">{{ e }}</li>
          </ul>
        </q-banner>

        <div v-if="resultado.modo === 'auto' && resultado.cliente" class="text-body2">
          <strong>Cliente:</strong>
          {{ resultado.cliente.razon_social }}
          ({{ resultado.cliente.numero_documento }}{{ resultado.cliente.dv ? `-${resultado.cliente.dv}` : '' }})
        </div>

        <q-table
          v-if="resultado.modo === 'auto' && resultado.lineas?.length"
          :rows="resultado.lineas"
          :columns="lineaColumns"
          row-key="fila"
          flat
          bordered
          dense
          hide-bottom
          :pagination="{ rowsPerPage: 0 }"
        />

        <q-table
          v-if="resultado.modo === 'consecutivo' && resultado.facturas?.length"
          :rows="resultado.facturas"
          :columns="facturaColumns"
          row-key="numero"
          flat
          bordered
          dense
          hide-bottom
          :pagination="{ rowsPerPage: 0 }"
        />
      </template>
    </div>

    <template #actions>
      <q-btn flat label="Cancelar" v-close-popup />
      <q-btn
        color="primary"
        :icon="accionIcon"
        :label="accionLabel"
        unelevated
        :loading="aplicando"
        :disable="!resultado?.ok"
        @click="aplicar"
      />
    </template>
  </AppDialog>
</template>

<script setup>
import { ref, watch, computed } from 'vue';
import { useQuasar } from 'quasar';
import {
  leerFacturaExcel,
  validarFacturaExcel,
  generarPlantillaFacturaExcel,
} from 'src/utils/facturaExcelImport';
import HelpManualButton from 'src/components/help/HelpManualButton.vue';

const open = defineModel({ type: Boolean, default: false });

const props = defineProps({
  servicios: { type: Array, default: () => [] },
  terceros: { type: Array, default: () => [] },
  resolucion: { type: Object, default: null },
});

const emit = defineEmits(['apply']);

const $q = useQuasar();
const archivo = ref(null);
const procesando = ref(false);
const aplicando = ref(false);
const resultado = ref(null);

const resolucionLabel = computed(() => {
  if (!props.resolucion?.siguiente_completo) return 'seleccione sede';
  return props.resolucion.siguiente_completo;
});

const accionLabel = computed(() => {
  if (resultado.value?.modo === 'consecutivo') return 'Importar facturas';
  return 'Crear factura';
});

const accionIcon = computed(() => (
  resultado.value?.modo === 'consecutivo' ? 'cloud_upload' : 'save'
));

const lineaColumns = [
  { name: 'fila', label: 'Fila', field: 'fila', align: 'center', style: 'width: 50px' },
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left' },
  { name: 'descripcion', label: 'Descripción', field: 'descripcion', align: 'left' },
  { name: 'cantidad', label: 'Cant.', field: 'cantidad', align: 'right' },
];

const facturaColumns = [
  { name: 'numero_completo', label: 'n_factura', field: 'numero_completo', align: 'left' },
  { name: 'cliente', label: 'Cliente', field: (r) => r.cliente?.razon_social, align: 'left' },
  { name: 'lineas', label: 'Líneas', field: (r) => r.lineas?.length, align: 'center' },
];

function descargarPlantilla() {
  generarPlantillaFacturaExcel();
}

async function onArchivoChange(file) {
  resultado.value = null;
  if (!file) return;

  procesando.value = true;
  try {
    const workbook = await leerFacturaExcel(file);
    resultado.value = validarFacturaExcel(workbook, {
      servicios: props.servicios,
      terceros: props.terceros,
      resolucionContext: props.resolucion
        ? {
            siguiente_numero: props.resolucion.siguiente_numero,
            prefijo: props.resolucion.prefijo,
          }
        : null,
    });
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message || 'No se pudo leer el archivo Excel' });
  } finally {
    procesando.value = false;
  }
}

function aplicar() {
  if (!resultado.value?.ok) return;
  aplicando.value = true;
  emit('apply', { ...resultado.value });
  aplicando.value = false;
  open.value = false;
}

watch(open, (val) => {
  if (!val) {
    archivo.value = null;
    resultado.value = null;
    aplicando.value = false;
  }
});
</script>
