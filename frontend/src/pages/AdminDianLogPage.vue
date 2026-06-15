<template>
  <q-page class="page-container">
    <PageHeader title="Log de Envíos DIAN" :subtitle="ciaLabel" icon="history" help-id="admin-dian-log" />

    <FilterBar>
      <q-select v-model="filters.estado" label="Estado" outlined dense clearable
        class="col-6 col-sm-2" :options="['aprobada', 'rechazada', 'enviada']" @update:model-value="loadLog" />
      <q-input v-model="filters.desde" label="Desde" outlined dense type="date" class="col-6 col-sm-2"
        @update:model-value="loadLog" />
      <q-input v-model="filters.hasta" label="Hasta" outlined dense type="date" class="col-6 col-sm-2"
        @update:model-value="loadLog" />
      <q-btn color="primary" icon="refresh" label="Actualizar" class="col-auto" @click="loadLog" />
    </FilterBar>

    <DataTableCard :rows="logs" :columns="columns" row-key="id" :loading="loading"
      :pagination="pagination" @request="onRequest">
      <template v-slot:body-cell-estado="props">
        <q-td :props="props">
          <q-badge :color="estadoColor(props.row.estado)">{{ props.row.estado }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-fecha_envio="props">
        <q-td :props="props">{{ formatDate(props.row.fecha_envio) }}</q-td>
      </template>
      <template v-slot:body-cell-duracion_ms="props">
        <q-td :props="props">
          {{ props.row.duracion_ms ? `${(props.row.duracion_ms / 1000).toFixed(1)}s` : '-' }}
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <q-btn flat dense size="sm" icon="visibility" color="primary" @click="showDetail(props.row)" />
        </q-td>
      </template>
    </DataTableCard>

    <AppDialog v-model="detailDialog" title="Detalle Envío DIAN" icon="history" min-width="600px" scrollable>
      <template v-if="selectedLog">
        <DialogSection title="Documento">
          <div class="row q-col-gutter-sm">
            <div class="col-6"><strong>Documento:</strong> {{ selectedLog.numero_completo }}</div>
            <div class="col-6"><strong>Tipo:</strong> {{ tipoDoc(selectedLog.tipo_documento) }}</div>
            <div class="col-6"><strong>Estado:</strong>
              <q-badge :color="estadoColor(selectedLog.estado)">{{ selectedLog.estado }}</q-badge>
            </div>
            <div class="col-6"><strong>Código DIAN:</strong> {{ selectedLog.status_code }}</div>
            <div class="col-12"><strong>Mensaje:</strong> {{ selectedLog.status_message || '-' }}</div>
            <div class="col-12"><strong>CUFE/CUDE:</strong>
              <span class="text-caption">{{ selectedLog.cufe_cude || '-' }}</span>
            </div>
            <div class="col-6"><strong>Intento:</strong> {{ selectedLog.intento }}</div>
            <div class="col-6"><strong>Duración:</strong>
              {{ selectedLog.duracion_ms ? `${(selectedLog.duracion_ms / 1000).toFixed(1)}s` : '-' }}
            </div>
          </div>
        </DialogSection>
        <DialogSection v-if="selectedLog.errores" title="Errores">
          <pre class="bg-grey-2 q-pa-sm text-caption rounded-borders" style="white-space: pre-wrap">{{ selectedLog.errores }}</pre>
        </DialogSection>
      </template>
      <template #actions>
        <q-btn flat icon="close" label="Cerrar" @click="detailDialog = false" />
      </template>
    </AppDialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from 'src/boot/axios';
import { getSelectedCia } from 'src/utils/selectedCia';

const cia = getSelectedCia();
const ciaId = cia?.id;

const loading = ref(false);
const logs = ref([]);
const detailDialog = ref(false);
const selectedLog = ref(null);

const ciaLabel = computed(() => cia ? `${cia.razon_social} · NIT ${cia.nit}` : '');

const filters = ref({ estado: null, desde: '', hasta: '' });
const pagination = ref({ page: 1, rowsPerPage: 20, rowsNumber: 0 });

const columns = [
  { name: 'fecha_envio', label: 'Fecha', field: 'fecha_envio', align: 'left', sortable: true },
  { name: 'numero_completo', label: 'Documento', field: 'numero_completo', align: 'left' },
  { name: 'tipo_documento', label: 'Tipo', field: 'tipo_documento', align: 'center',
    format: (v) => ({ '01': 'Factura', '91': 'NC', '92': 'ND' }[v] || v) },
  { name: 'estado', label: 'Estado', field: 'estado', align: 'center' },
  { name: 'status_code', label: 'Código', field: 'status_code', align: 'center' },
  { name: 'duracion_ms', label: 'Duración', field: 'duracion_ms', align: 'center' },
  { name: 'intento', label: 'Intento', field: 'intento', align: 'center' },
  { name: 'acciones', label: '', field: 'acciones', align: 'center' },
];

function estadoColor(estado) {
  return { aprobada: 'positive', rechazada: 'negative', enviada: 'warning' }[estado] || 'grey';
}

function tipoDoc(tipo) {
  return { '01': 'Factura', '91': 'Nota Crédito', '92': 'Nota Débito' }[tipo] || tipo;
}

function formatDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleString('es-CO');
}

function showDetail(row) {
  selectedLog.value = row;
  detailDialog.value = true;
}

async function loadLog() {
  if (!ciaId) return;
  loading.value = true;
  try {
    const params = {
      cia_id: ciaId,
      limit: pagination.value.rowsPerPage,
      offset: (pagination.value.page - 1) * pagination.value.rowsPerPage,
    };
    if (filters.value.estado) params.estado = filters.value.estado;
    if (filters.value.desde) params.desde = filters.value.desde;
    if (filters.value.hasta) params.hasta = filters.value.hasta;

    const { data } = await api.get('/admin/dian-log', { params });
    logs.value = data.data;
    pagination.value.rowsNumber = data.total;
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
}

function onRequest(props) {
  pagination.value.page = props.pagination.page;
  pagination.value.rowsPerPage = props.pagination.rowsPerPage;
  loadLog();
}

onMounted(loadLog);
</script>
