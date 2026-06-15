<template>
  <q-page class="page-container">
    <PageHeader title="Gestión de Licencias" :subtitle="ciaLabel" icon="vpn_key" help-id="admin-licencias">
      <template #actions>
        <q-btn color="primary" icon="add" label="Nueva Licencia" unelevated @click="openDialog(null)" />
      </template>
    </PageHeader>

    <DataTableCard :rows="licencias" :columns="columns" row-key="id" :loading="loading">
      <template v-slot:body-cell-estado="props">
        <q-td :props="props">
          <q-badge :color="props.row.estado === 'activa' ? 'positive' : props.row.estado === 'vencida' ? 'negative' : 'grey'">
            {{ props.row.estado }}
          </q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <q-btn flat dense size="sm" icon="edit" color="primary" @click="openDialog(props.row)" />
          <q-btn flat dense size="sm" icon="delete" color="negative" @click="deleteLicencia(props.row)" />
        </q-td>
      </template>
    </DataTableCard>

    <AppDialog v-model="dialog" :title="`${editing ? 'Editar' : 'Nueva'} Licencia`" icon="vpn_key" compact min-width="460px">
      <q-form class="q-gutter-sm">
        <q-select v-model="form.tipo_plan" label="Plan" outlined dense
          :options="['basico', 'profesional', 'empresarial']" />
        <div class="row q-col-gutter-sm">
          <div class="col-6">
            <q-input v-model="form.fecha_inicio" label="Inicio" outlined dense type="date" />
          </div>
          <div class="col-6">
            <q-input v-model="form.fecha_fin" label="Fin *" outlined dense type="date"
              :rules="[v => !!v || 'Requerido']" />
          </div>
        </div>
        <q-input v-model.number="form.max_facturas_mes" label="Máx. facturas/mes" outlined dense type="number" />
        <q-select v-if="editing" v-model="form.estado" label="Estado" outlined dense
          :options="['activa', 'vencida', 'suspendida', 'cancelada']" />
        <q-input v-model="form.notas" label="Notas" outlined dense type="textarea" rows="2" />
      </q-form>
      <template #actions>
        <DialogFormActions :editing="!!editing" :loading="saving" @cancel="dialog = false" @save="saveLicencia" />
      </template>
    </AppDialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { getSelectedCia } from 'src/utils/selectedCia';

const $q = useQuasar();
const cia = getSelectedCia();
const ciaId = cia?.id;

const ciaLabel = computed(() => cia ? `${cia.razon_social} · NIT ${cia.nit}` : '');

const loading = ref(false);
const saving = ref(false);
const dialog = ref(false);
const editing = ref(null);
const licencias = ref([]);

const form = ref({
  cia_id: ciaId, tipo_plan: 'basico', fecha_inicio: '', fecha_fin: '',
  max_facturas_mes: 100, estado: 'activa', notas: '',
});

const columns = [
  { name: 'tipo_plan', label: 'Plan', field: 'tipo_plan', align: 'center' },
  { name: 'fecha_inicio', label: 'Inicio', field: 'fecha_inicio', align: 'center',
    format: (v) => (v ? new Date(v).toLocaleDateString('es-CO') : '-') },
  { name: 'fecha_fin', label: 'Fin', field: 'fecha_fin', align: 'center',
    format: (v) => (v ? new Date(v).toLocaleDateString('es-CO') : '-') },
  { name: 'max_facturas_mes', label: 'Máx/Mes', field: 'max_facturas_mes', align: 'center' },
  { name: 'estado', label: 'Estado', field: 'estado', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

async function loadLicencias() {
  if (!ciaId) return;
  loading.value = true;
  try {
    const { data } = await api.get(`/admin/cias/${ciaId}/licencias`);
    licencias.value = data;
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
}

function openDialog(row) {
  editing.value = row;
  if (row) {
    form.value = {
      cia_id: ciaId, tipo_plan: row.tipo_plan,
      fecha_inicio: row.fecha_inicio?.split('T')[0] || '',
      fecha_fin: row.fecha_fin?.split('T')[0] || '',
      max_facturas_mes: row.max_facturas_mes, estado: row.estado, notas: row.notas || '',
    };
  } else {
    form.value = {
      cia_id: ciaId, tipo_plan: 'basico',
      fecha_inicio: new Date().toISOString().split('T')[0], fecha_fin: '',
      max_facturas_mes: 100, estado: 'activa', notas: '',
    };
  }
  dialog.value = true;
}

async function saveLicencia() {
  if (!form.value.fecha_fin) {
    $q.notify({ type: 'warning', message: 'La fecha fin es requerida' });
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await api.put(`/admin/cias/${ciaId}/licencias/${editing.value.id}`, form.value);
      $q.notify({ type: 'positive', message: 'Licencia actualizada' });
    } else {
      await api.post(`/admin/cias/${ciaId}/licencias`, form.value);
      $q.notify({ type: 'positive', message: 'Licencia creada' });
    }
    dialog.value = false;
    loadLicencias();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally {
    saving.value = false;
  }
}

function deleteLicencia(row) {
  $q.dialog({
    title: 'Eliminar Licencia',
    message: `¿Eliminar la licencia ${row.tipo_plan}?`,
    cancel: true,
  }).onOk(async () => {
    try {
      await api.delete(`/admin/cias/${ciaId}/licencias/${row.id}`);
      $q.notify({ type: 'positive', message: 'Licencia eliminada' });
      loadLicencias();
    } catch (e) {
      $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
    }
  });
}

onMounted(loadLicencias);
</script>
