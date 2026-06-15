<template>
  <q-page class="page-container">
    <PageHeader title="Sedes" subtitle="Puntos de emisión y ubicación" icon="store" help-id="sedes">
      <template #actions>
        <q-btn v-if="isSuperadmin" color="primary" icon="add_location_alt" label="Nueva Sede" unelevated @click="openDialog()" />
      </template>
    </PageHeader>

    <DataTableCard :rows="sedes" :columns="columns" row-key="id" :loading="loading">
      <template v-slot:body-cell-activo="props">
        <q-td :props="props">
          <q-badge :color="props.row.activo ? 'positive' : 'grey'">{{ props.row.activo ? 'Activo' : 'Inactivo' }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <template v-if="isSuperadmin">
            <q-btn flat dense size="sm" icon="edit" color="primary" @click="openDialog(props.row)" />
            <q-btn flat dense size="sm" icon="delete" color="negative" @click="deleteSede(props.row)" />
          </template>
          <span v-else class="text-grey text-caption">Solo lectura</span>
        </q-td>
      </template>
    </DataTableCard>

    <SedeFormDialog
      v-model="dialogOpen"
      v-model:form="form"
      :editing="editing"
      :saving="saving"
      :depto-opts="deptoOpts"
      :mpio-opts="mpioOpts"
      :loading-deptos="loadingDeptos"
      :loading-mpios="loadingMpios"
      @save="saveSede"
      @depto-change="onDeptoChange"
      @mpio-change="onMpioChange"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { apiPath } from 'src/utils/ciaApi';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { useGeoCatalog } from 'src/composables/useGeoCatalog';
import { useAuthStore } from 'src/stores/auth';
import SedeFormDialog from 'src/components/dialogs/SedeFormDialog.vue';

const $q = useQuasar();
const auth = useAuthStore();
const isSuperadmin = computed(() => auth.isSuperadmin);

const {
  loadDepartamentos, loadMunicipios, deptoOptions, mpioOptions,
  findDeptoNombre, findMpioNombre, loadingDeptos, loadingMpios,
} = useGeoCatalog();
const deptoOpts = ref([]);
const mpioOpts = ref([]);

const sedes = ref([]);
const loading = ref(false);
const saving = ref(false);
const dialogOpen = ref(false);
const editing = ref(false);
const editId = ref(null);

const emptyForm = { codigo: '', nombre: '', direccion: '', ciudad: '', departamento: '', ciudad_codigo: null, departamento_codigo: null, telefono: '', email: '', activo: true };
const form = ref({ ...emptyForm });

const columns = [
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left' },
  { name: 'nombre', label: 'Nombre', field: 'nombre', align: 'left', sortable: true },
  { name: 'direccion', label: 'Dirección', field: 'direccion', align: 'left' },
  { name: 'ciudad', label: 'Ciudad', field: 'ciudad', align: 'left' },
  { name: 'telefono', label: 'Teléfono', field: 'telefono', align: 'left' },
  { name: 'activo', label: 'Estado', field: 'activo', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

async function loadSedes() {
  loading.value = true;
  try {
    const { data } = await api.get(apiPath('sedes'));
    sedes.value = data;
  } catch (e) {
    sedes.value = [];
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error cargando sedes' });
  } finally { loading.value = false; }
}

async function onDeptoChange(codigo) {
  form.value.departamento = findDeptoNombre(codigo);
  form.value.ciudad_codigo = null;
  form.value.ciudad = '';
  if (codigo) {
    await loadMunicipios(codigo);
    mpioOpts.value = mpioOptions();
  } else mpioOpts.value = [];
}

function onMpioChange(codigo) {
  form.value.ciudad = findMpioNombre(codigo);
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

async function saveSede() {
  saving.value = true;
  try {
    if (editing.value) await api.put(apiPath('sedes', editId.value), form.value);
    else await api.post(apiPath('sedes'), form.value);
    $q.notify({ type: 'positive', message: editing.value ? 'Sede actualizada' : 'Sede creada' });
    dialogOpen.value = false;
    loadSedes();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally { saving.value = false; }
}

async function deleteSede(row) {
  $q.dialog({ title: 'Confirmar', message: `¿Eliminar sede ${row.nombre}?`, cancel: true })
    .onOk(async () => {
      try { await api.delete(apiPath('sedes', row.id)); $q.notify({ type: 'positive', message: 'Eliminada' }); loadSedes(); }
      catch (e) { $q.notify({ type: 'negative', message: 'Error eliminando' }); }
    });
}

onMounted(async () => {
  await loadDepartamentos();
  deptoOpts.value = deptoOptions();
  loadSedes();
});
</script>
