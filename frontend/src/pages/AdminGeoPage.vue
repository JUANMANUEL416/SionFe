<template>
  <q-page class="page-container">
    <PageHeader
      title="Catálogo Geográfico DIVIPOLA"
      subtitle="Códigos DANE usados por la DIAN (departamentos y municipios)"
      icon="map"
      help-id="admin-geo"
    >
      <template #actions>
        <q-btn color="primary" icon="sync" label="Sincronizar desde DANE" :loading="syncing" @click="syncDivipola" />
      </template>
    </PageHeader>

    <div class="row q-col-gutter-md q-mb-lg">
      <div class="col-12 col-sm-4">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-caption text-grey">Departamentos</div>
            <div class="text-h4 text-primary">{{ stats.departamentos || 0 }}</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-4">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-caption text-grey">Municipios</div>
            <div class="text-h4 text-primary">{{ stats.municipios || 0 }}</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-4">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-caption text-grey">Fuente</div>
            <div class="text-body2">{{ stats.fuente || 'DANE DIVIPOLA' }}</div>
            <div class="text-caption text-grey-7">{{ stats.anexoDian }}</div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <q-banner dense class="q-mb-md rounded-borders bg-blue-1 text-primary">
      <template v-slot:avatar><q-icon name="info" /></template>
      Los usuarios seleccionan departamento y municipio desde listas; no digiten códigos manualmente.
      Sincronice el catálogo desde el DANE cuando haya actualizaciones DIVIPOLA.
    </q-banner>

    <q-tabs v-model="tab" dense class="text-primary q-mb-md" active-color="primary" indicator-color="primary">
      <q-tab name="deptos" label="Departamentos" />
      <q-tab name="mpios" label="Municipios" />
    </q-tabs>

    <q-tab-panels v-model="tab" animated>
      <q-tab-panel name="deptos" class="q-pa-none">
        <q-table :rows="departamentos" :columns="deptoCols" row-key="codigo" flat bordered dense :loading="loadingDeptos"
          :pagination="{ rowsPerPage: 20 }" />
      </q-tab-panel>
      <q-tab-panel name="mpios" class="q-pa-none">
        <div class="row q-col-gutter-sm q-mb-md">
          <q-select v-model="filtroDepto" :options="deptoOpts" label="Filtrar departamento" outlined dense clearable
            emit-value map-options class="col-12 col-sm-6" @update:model-value="loadMunicipiosAdmin" />
          <q-input v-model="searchMpio" label="Buscar municipio" outlined dense clearable class="col-12 col-sm-6"
            debounce="400" @update:model-value="loadMunicipiosAdmin">
            <template v-slot:prepend><q-icon name="search" /></template>
          </q-input>
        </div>
        <q-table :rows="municipios" :columns="mpioCols" row-key="codigo" flat bordered dense :loading="loadingMpios"
          :pagination="{ rowsPerPage: 25 }" />
      </q-tab-panel>
    </q-tab-panels>
  </q-page>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';

const $q = useQuasar();
const tab = ref('deptos');
const stats = ref({});
const departamentos = ref([]);
const municipios = ref([]);
const loadingDeptos = ref(false);
const loadingMpios = ref(false);
const syncing = ref(false);
const filtroDepto = ref(null);
const searchMpio = ref('');

const deptoCols = [
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left', sortable: true },
  { name: 'nombre', label: 'Nombre', field: 'nombre', align: 'left', sortable: true },
  { name: 'activo', label: 'Activo', field: 'activo', align: 'center' },
];
const mpioCols = [
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left', sortable: true },
  { name: 'nombre', label: 'Municipio', field: 'nombre', align: 'left', sortable: true },
  { name: 'departamento_nombre', label: 'Departamento', field: 'departamento_nombre', align: 'left' },
  { name: 'departamento_codigo', label: 'Cód. Depto', field: 'departamento_codigo', align: 'center' },
  { name: 'tipo', label: 'Tipo', field: 'tipo', align: 'left' },
];

const deptoOpts = ref([]);

async function loadStats() {
  const { data } = await api.get('/admin/geo/stats');
  stats.value = data;
}

async function loadDepartamentosAdmin() {
  loadingDeptos.value = true;
  try {
    const { data } = await api.get('/admin/geo/departamentos');
    departamentos.value = data;
    deptoOpts.value = data.filter((d) => d.activo).map((d) => ({
      label: `${d.nombre} (${d.codigo})`, value: d.codigo,
    }));
  } finally { loadingDeptos.value = false; }
}

async function loadMunicipiosAdmin() {
  loadingMpios.value = true;
  try {
    const params = {};
    if (filtroDepto.value) params.departamento = filtroDepto.value;
    if (searchMpio.value) params.q = searchMpio.value;
    const { data } = await api.get('/admin/geo/municipios', { params });
    municipios.value = data;
  } finally { loadingMpios.value = false; }
}

async function syncDivipola() {
  syncing.value = true;
  try {
    const { data } = await api.post('/admin/geo/sync-divipola');
    $q.notify({
      type: 'positive',
      message: `Sincronizado: ${data.departamentos} deptos, ${data.municipios} municipios`,
    });
    await Promise.all([loadStats(), loadDepartamentosAdmin(), loadMunicipiosAdmin()]);
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error al sincronizar' });
  } finally { syncing.value = false; }
}

onMounted(async () => {
  await loadStats();
  await loadDepartamentosAdmin();
  if (stats.value.municipios > 0) await loadMunicipiosAdmin();
});
</script>
