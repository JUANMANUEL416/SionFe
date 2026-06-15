<template>
  <q-page class="page-container">
    <PageHeader title="Servicios a vender" subtitle="Catálogo de productos y servicios" icon="sell" help-id="servicios">
      <template #actions>
        <q-btn v-if="canEdit" color="primary" icon="add_shopping_cart" label="Nuevo Servicio" unelevated @click="openDialog()" />
      </template>
    </PageHeader>

    <FilterBar>
      <q-input v-model="search" label="Buscar (descripción o código)" outlined dense clearable class="col-12 col-sm-6"
        debounce="400" @update:model-value="loadServicios">
        <template v-slot:prepend><q-icon name="search" /></template>
      </q-input>
      <q-select v-model="filtroTipo" :options="tipoOptions" label="Tipo" outlined dense emit-value map-options clearable
        class="col-6 col-sm-3" @update:model-value="loadServicios" />
    </FilterBar>

    <DataTableCard :rows="servicios" :columns="columns" row-key="id" :loading="loading"
      :pagination="{ rowsPerPage: 15 }">
      <template v-slot:body-cell-tipo="props">
        <q-td :props="props">
          <q-badge :color="props.row.tipo === 'producto' ? 'teal' : 'indigo'">{{ props.row.tipo }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-precio_unitario="props">
        <q-td :props="props" class="text-right">{{ formatMoney(props.row.precio_unitario, 'COP', 2) }}</q-td>
      </template>
      <template v-slot:body-cell-iva_porcentaje="props">
        <q-td :props="props" class="text-right">{{ props.row.iva_porcentaje }}%</q-td>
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
            <q-btn flat dense size="sm" icon="delete" color="negative" @click="deleteServicio(props.row)" />
          </template>
          <span v-else class="text-grey text-caption">Solo lectura</span>
        </q-td>
      </template>
    </DataTableCard>

    <ServicioFormDialog
      v-model="dialogOpen"
      v-model:form="form"
      mode="full"
      :editing="editing"
      :saving="saving"
      @save="saveServicio"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { apiPath } from 'src/utils/ciaApi';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { formatMoney } from 'src/utils/format';
import { servicioTipoOptions } from 'src/utils/catalogOptions';
import { canManageCatalog } from 'src/utils/catalogPermissions';
import { useAuthStore } from 'src/stores/auth';
import ServicioFormDialog from 'src/components/dialogs/ServicioFormDialog.vue';

const $q = useQuasar();
const auth = useAuthStore();
const canEdit = computed(() => canManageCatalog(auth.userRol));

const servicios = ref([]);
const loading = ref(false);
const saving = ref(false);
const dialogOpen = ref(false);
const editing = ref(false);
const editId = ref(null);
const search = ref('');
const filtroTipo = ref(null);

const tipoOptions = servicioTipoOptions;

const emptyForm = {
  codigo: '', descripcion: '', tipo: 'servicio', unidad_medida: 'EA', precio_unitario: 0,
  iva_porcentaje: 0, ico_porcentaje: 0, codigo_estandar: '', tipo_codigo_estandar: '999', activo: true,
};
const form = ref({ ...emptyForm });

const columns = [
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left', sortable: true },
  { name: 'descripcion', label: 'Descripción', field: 'descripcion', align: 'left', sortable: true },
  { name: 'tipo', label: 'Tipo', field: 'tipo', align: 'center' },
  { name: 'unidad_medida', label: 'Unidad', field: 'unidad_medida', align: 'center' },
  { name: 'precio_unitario', label: 'Precio', field: 'precio_unitario', align: 'right', sortable: true },
  { name: 'iva_porcentaje', label: 'IVA', field: 'iva_porcentaje', align: 'right' },
  { name: 'activo', label: 'Estado', field: 'activo', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

async function loadServicios() {
  loading.value = true;
  try {
    const params = {};
    if (search.value) params.q = search.value;
    if (filtroTipo.value) params.tipo = filtroTipo.value;
    const { data } = await api.get(apiPath('servicios'), { params });
    servicios.value = data;
  } finally { loading.value = false; }
}

function openDialog(row) {
  if (row) { editing.value = true; editId.value = row.id; form.value = { ...row }; }
  else { editing.value = false; editId.value = null; form.value = { ...emptyForm }; }
  dialogOpen.value = true;
}

async function saveServicio() {
  saving.value = true;
  try {
    if (editing.value) await api.put(apiPath('servicios', editId.value), form.value);
    else await api.post(apiPath('servicios'), form.value);
    $q.notify({ type: 'positive', message: editing.value ? 'Servicio actualizado' : 'Servicio creado' });
    dialogOpen.value = false;
    loadServicios();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally { saving.value = false; }
}

async function deleteServicio(row) {
  $q.dialog({ title: 'Confirmar', message: `¿Eliminar servicio ${row.descripcion}?`, cancel: true })
    .onOk(async () => {
      try { await api.delete(apiPath('servicios', row.id)); $q.notify({ type: 'positive', message: 'Eliminado' }); loadServicios(); }
      catch (e) { $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error eliminando' }); }
    });
}

onMounted(loadServicios);
</script>
