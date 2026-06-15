<template>
  <q-page class="page-container">
    <PageHeader title="Terceros" subtitle="Clientes y proveedores del catálogo" icon="contacts" help-id="terceros">
      <template #actions>
        <q-btn v-if="canEdit" color="primary" icon="person_add" label="Nuevo Tercero" unelevated @click="openDialog()" />
      </template>
    </PageHeader>

    <FilterBar>
      <q-input v-model="search" label="Buscar (nombre o documento)" outlined dense clearable class="col-12 col-sm-6"
        debounce="400" @update:model-value="loadTerceros">
        <template v-slot:prepend><q-icon name="search" /></template>
      </q-input>
      <q-select v-model="filtroTipo" :options="tipoOptions" label="Tipo" outlined dense emit-value map-options clearable
        class="col-6 col-sm-3" @update:model-value="loadTerceros" />
    </FilterBar>

    <DataTableCard :rows="terceros" :columns="columns" row-key="id" :loading="loading"
      :pagination="{ rowsPerPage: 15 }">
      <template v-slot:body-cell-tipo="props">
        <q-td :props="props">
          <q-badge :color="tipoColor(props.row.tipo)">{{ props.row.tipo }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-activo="props">
        <q-td :props="props">
          <q-badge :color="props.row.activo ? 'positive' : 'grey'">{{ props.row.activo ? 'Activo' : 'Inactivo' }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <template v-if="canEdit">
            <q-btn flat dense size="sm" icon="edit" color="primary" @click="openDialog(props.row)" />
            <q-btn flat dense size="sm" icon="delete" color="negative" @click="deleteTercero(props.row)" />
          </template>
          <span v-else class="text-grey text-caption">Solo lectura</span>
        </q-td>
      </template>
    </DataTableCard>

    <TerceroFormDialog
      v-model="dialogOpen"
      v-model:form="form"
      :editing="editing"
      :saving="saving"
      :depto-opts="deptoOpts"
      :mpio-opts="mpioOpts"
      :loading-deptos="loadingDeptos"
      :loading-mpios="loadingMpios"
      @save="saveTercero"
      @tipo-doc-change="onTipoDocChange"
      @documento-change="onDocumentoChange"
      @depto-change="onDeptoChange"
      @mpio-change="onMpioChange"
      @filter-mpios="filterMpios"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { apiPath } from 'src/utils/ciaApi';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { useGeoCatalog } from 'src/composables/useGeoCatalog';
import { calcularDvNit, requiereDv } from 'src/utils/nitDv';
import { terceroTipoOptions } from 'src/utils/catalogOptions';
import { canManageCatalog } from 'src/utils/catalogPermissions';
import { useAuthStore } from 'src/stores/auth';
import TerceroFormDialog from 'src/components/dialogs/TerceroFormDialog.vue';

const $q = useQuasar();
const auth = useAuthStore();
const canEdit = computed(() => canManageCatalog(auth.userRol));

const {
  loadDepartamentos, loadMunicipios, deptoOptions, mpioOptions,
  findDeptoNombre, findMpioNombre, loadingDeptos, loadingMpios,
} = useGeoCatalog();
const deptoOpts = ref([]);
const mpioOpts = ref([]);

const terceros = ref([]);
const loading = ref(false);
const saving = ref(false);
const dialogOpen = ref(false);
const editing = ref(false);
const editId = ref(null);
const search = ref('');
const filtroTipo = ref(null);

const tipoOptions = terceroTipoOptions;

const emptyForm = {
  tipo: 'cliente', tipo_documento: '31', numero_documento: '', dv: '', razon_social: '',
  nombre_comercial: '', tipo_persona: '1', regimen: '48', responsabilidad_fiscal: 'O-48',
  direccion: '', ciudad: '', departamento: '', ciudad_codigo: null, departamento_codigo: null,
  telefono: '', email: '', activo: true,
};
const form = ref({ ...emptyForm });

const columns = [
  { name: 'tipo', label: 'Tipo', field: 'tipo', align: 'center' },
  { name: 'numero_documento', label: 'Documento', field: 'numero_documento', align: 'left', sortable: true },
  { name: 'razon_social', label: 'Razón social', field: 'razon_social', align: 'left', sortable: true },
  { name: 'ciudad', label: 'Ciudad', field: 'ciudad', align: 'left' },
  { name: 'telefono', label: 'Teléfono', field: 'telefono', align: 'left' },
  { name: 'email', label: 'Email', field: 'email', align: 'left' },
  { name: 'activo', label: 'Estado', field: 'activo', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

function tipoColor(tipo) {
  return { cliente: 'primary', proveedor: 'orange', ambos: 'purple' }[tipo] || 'grey';
}

function onDocumentoChange(val) {
  if (requiereDv(form.value.tipo_documento)) {
    form.value.dv = calcularDvNit(val);
  }
}

function onTipoDocChange(tipo) {
  if (requiereDv(tipo)) {
    form.value.dv = calcularDvNit(form.value.numero_documento);
  } else {
    form.value.dv = '';
  }

  if (tipo === '31') {
    if (!form.value.regimen) form.value.regimen = '48';
    if (!form.value.responsabilidad_fiscal || form.value.responsabilidad_fiscal === 'R-99-PN') {
      form.value.responsabilidad_fiscal = 'O-48';
    }
  } else {
    if (!form.value.regimen) form.value.regimen = '49';
    if (!form.value.responsabilidad_fiscal || form.value.responsabilidad_fiscal === 'O-48') {
      form.value.responsabilidad_fiscal = 'R-99-PN';
    }
    if (tipo === '13' || tipo === '12' || tipo === '22') {
      form.value.tipo_persona = '2';
    }
  }
}

async function loadTerceros() {
  loading.value = true;
  try {
    const params = {};
    if (search.value) params.q = search.value;
    if (filtroTipo.value) params.tipo = filtroTipo.value;
    const { data } = await api.get(apiPath('terceros'), { params });
    terceros.value = data;
  } finally { loading.value = false; }
}

async function onDeptoChange(codigo) {
  form.value.departamento = findDeptoNombre(codigo);
  form.value.ciudad_codigo = null;
  form.value.ciudad = '';
  if (codigo) {
    await loadMunicipios(codigo);
    mpioOpts.value = mpioOptions();
  } else {
    mpioOpts.value = [];
  }
}

function onMpioChange(codigo) {
  const m = mpioOpts.value.find((o) => o.value === codigo);
  form.value.ciudad = m?.nombre || findMpioNombre(codigo);
}

function filterMpios(val, update) {
  update(async () => {
    if (form.value.departamento_codigo) {
      await loadMunicipios(form.value.departamento_codigo, val);
      mpioOpts.value = mpioOptions();
    }
  });
}

function openDialog(row) {
  if (row) {
    editing.value = true; editId.value = row.id; form.value = { ...row };
    if (row.departamento_codigo) {
      loadMunicipios(row.departamento_codigo).then(() => { mpioOpts.value = mpioOptions(); });
    }
  } else {
    editing.value = false; editId.value = null; form.value = { ...emptyForm };
    mpioOpts.value = [];
  }
  dialogOpen.value = true;
}

async function saveTercero() {
  if (requiereDv(form.value.tipo_documento) && form.value.numero_documento) {
    form.value.dv = calcularDvNit(form.value.numero_documento);
  }
  saving.value = true;
  try {
    if (editing.value) await api.put(apiPath('terceros', editId.value), form.value);
    else await api.post(apiPath('terceros'), form.value);
    $q.notify({ type: 'positive', message: editing.value ? 'Tercero actualizado' : 'Tercero creado' });
    dialogOpen.value = false;
    loadTerceros();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally { saving.value = false; }
}

async function deleteTercero(row) {
  $q.dialog({ title: 'Confirmar', message: `¿Eliminar tercero ${row.razon_social}?`, cancel: true })
    .onOk(async () => {
      try { await api.delete(apiPath('terceros', row.id)); $q.notify({ type: 'positive', message: 'Eliminado' }); loadTerceros(); }
      catch (e) { $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error eliminando' }); }
    });
}

onMounted(async () => {
  await loadDepartamentos();
  deptoOpts.value = deptoOptions();
  loadTerceros();
});
</script>
