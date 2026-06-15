<template>
  <q-page class="page-container">
    <PageHeader title="Resoluciones DIAN" subtitle="Autorización y clave técnica DIAN (facturas). Las notas usan consecutivo propio por sede." icon="verified" help-id="resoluciones">
      <template #actions>
        <q-btn v-if="isSuperadmin" color="primary" icon="add_moderator" label="Nueva Resolución" unelevated @click="openDialog()" />
      </template>
    </PageHeader>

    <DataTableCard :rows="resoluciones" :columns="columns" row-key="id" :loading="loading">
      <template v-slot:body-cell-vencida="props">
        <q-td :props="props">
          <q-badge :color="props.row.vencida ? 'negative' : 'positive'">{{ props.row.vencida ? 'Vencida' : 'Vigente' }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-rango="props">
        <q-td :props="props">
          {{ props.row.nro_actual }} / {{ props.row.nro_final }}
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <template v-if="isSuperadmin">
            <q-btn flat dense size="sm" icon="edit" color="primary" @click="openDialog(props.row)" />
            <q-btn flat dense size="sm" icon="delete" color="negative" @click="deleteResol(props.row)" />
          </template>
          <span v-else class="text-grey text-caption">Solo lectura</span>
        </q-td>
      </template>
    </DataTableCard>

    <AppDialog v-model="dialogOpen" :title="`${editing ? 'Editar' : 'Nueva'} Resolución`" icon="gavel" min-width="580px">
      <q-form @submit.prevent="saveResol" class="q-gutter-sm">
        <div class="dialog-section">
          <div class="dialog-section__title">Resolución y sede</div>
            <q-select v-model="form.sede_id" :options="sedeOpts" label="Sede *" outlined dense emit-value map-options
              :rules="[v => !!v || 'Requerido']" />
            <div class="row q-col-gutter-sm q-mt-sm">
              <q-input v-model="form.nro_resolucion" label="Nro Resolución *" outlined dense class="col-6" :rules="[v => !!v || 'Requerido']" />
              <q-input v-model="form.prefijo" label="Prefijo *" outlined dense class="col-6" :rules="[v => !!v || 'Requerido']" />
            </div>
            <div class="row q-col-gutter-sm">
              <q-input v-model="form.fecha_expedicion" label="Fecha Expedición *" type="date" outlined dense class="col-6" :rules="[v => !!v || 'Requerido']" />
              <q-input v-model="form.fecha_vencimiento" label="Fecha Vencimiento *" type="date" outlined dense class="col-6" :rules="[v => !!v || 'Requerido']" />
            </div>
            <div class="row q-col-gutter-sm">
              <q-input v-model.number="form.nro_inicial" label="Nro Inicial *" type="number" outlined dense class="col-4" :rules="[v => !!v || 'Requerido']" />
              <q-input v-model.number="form.nro_final" label="Nro Final *" type="number" outlined dense class="col-4" :rules="[v => !!v || 'Requerido']" />
              <q-input v-model.number="form.nro_actual" label="Nro Actual" type="number" outlined dense class="col-4" />
            </div>
            <q-input v-model="form.clave_tecnica" label="Clave Técnica (resolución DIAN) *" outlined dense
              :type="showClave ? 'text' : 'password'"
              :rules="[v => !!v || 'Requerida para CUFE y huella del software']"
              hint="Clave técnica DIAN. En notas crédito/débito se reutiliza para firmar; el número de nota (01C…) es independiente.">
              <template v-slot:append>
                <q-icon :name="showClave ? 'visibility_off' : 'visibility'" class="cursor-pointer"
                  @click="showClave = !showClave" />
              </template>
            </q-input>
            <q-select v-model="form.tipo_documento" :options="tipoDocOpts" label="Tipo Documento" outlined dense emit-value map-options class="q-mt-sm" />
        </div>
      </q-form>
      <template #actions>
        <q-btn flat icon="close" label="Cancelar" v-close-popup />
        <q-btn color="primary" :icon="editing ? 'save' : 'add_moderator'" :label="editing ? 'Guardar' : 'Crear'"
          :loading="saving" @click="saveResol" unelevated />
      </template>
    </AppDialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { apiPath } from 'src/utils/ciaApi';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { useAuthStore } from 'src/stores/auth';

const $q = useQuasar();
const auth = useAuthStore();
const isSuperadmin = computed(() => auth.isSuperadmin);

const resoluciones = ref([]);
const sedeOpts = ref([]);
const loading = ref(false);
const saving = ref(false);
const dialogOpen = ref(false);
const editing = ref(false);
const editId = ref(null);
const showClave = ref(false);

const tipoDocOpts = [
  { label: '01 - Factura', value: '01' },
  { label: '91 - Nota Crédito (solo autorización DIAN, opcional)', value: '91' },
  { label: '92 - Nota Débito (solo autorización DIAN, opcional)', value: '92' },
];

const emptyForm = { sede_id: null, nro_resolucion: '', prefijo: '', fecha_expedicion: '', fecha_vencimiento: '', nro_inicial: null, nro_final: null, nro_actual: null, clave_tecnica: '', tipo_documento: '01', activo: true };
const form = ref({ ...emptyForm });

const columns = [
  { name: 'sede_nombre', label: 'Sede', field: 'sede_nombre', align: 'left' },
  { name: 'nro_resolucion', label: 'Resolución', field: 'nro_resolucion', align: 'left' },
  { name: 'prefijo', label: 'Prefijo', field: 'prefijo', align: 'left' },
  { name: 'clave_tecnica', label: 'Clave Técnica', field: 'clave_tecnica', align: 'left',
    format: v => v ? '••••••••' : '—' },
  { name: 'fecha_expedicion', label: 'Expedición', field: 'fecha_expedicion', align: 'center', format: v => v?.substring(0, 10) },
  { name: 'fecha_vencimiento', label: 'Vencimiento', field: 'fecha_vencimiento', align: 'center', format: v => v?.substring(0, 10) },
  { name: 'rango', label: 'Actual / Final', field: 'rango', align: 'center' },
  { name: 'tipo_documento', label: 'Tipo', field: 'tipo_documento', align: 'center' },
  { name: 'vencida', label: 'Estado', field: 'vencida', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

async function loadResoluciones() {
  loading.value = true;
  try {
    const { data } = await api.get(apiPath('resoluciones'));
    resoluciones.value = data;
  } catch (e) {
    resoluciones.value = [];
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error cargando resoluciones' });
  } finally { loading.value = false; }
}

async function loadSedes() {
  try {
    const { data } = await api.get(apiPath('sedes'));
    sedeOpts.value = data.filter((x) => x.activo).map((x) => ({ label: `${x.codigo} - ${x.nombre}`, value: x.id }));
  } catch (e) {
    sedeOpts.value = [];
  }
}

function openDialog(row) {
  if (row) {
    editing.value = true; editId.value = row.id;
    form.value = { ...row, fecha_expedicion: row.fecha_expedicion?.substring(0, 10), fecha_vencimiento: row.fecha_vencimiento?.substring(0, 10) };
  } else { editing.value = false; editId.value = null; form.value = { ...emptyForm }; }
  dialogOpen.value = true;
}

async function saveResol() {
  saving.value = true;
  try {
    const payload = { ...form.value };
    if (!payload.nro_actual) payload.nro_actual = payload.nro_inicial;
    if (editing.value) await api.put(apiPath('resoluciones', editId.value), payload);
    else await api.post(apiPath('resoluciones'), payload);
    $q.notify({ type: 'positive', message: editing.value ? 'Actualizada' : 'Creada' });
    dialogOpen.value = false;
    loadResoluciones();
  } catch (e) { $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' }); }
  finally { saving.value = false; }
}

async function deleteResol(row) {
  $q.dialog({ title: 'Confirmar', message: `¿Eliminar resolución ${row.nro_resolucion}?`, cancel: true })
    .onOk(async () => {
      try { await api.delete(apiPath('resoluciones', row.id)); $q.notify({ type: 'positive', message: 'Eliminada' }); loadResoluciones(); }
      catch (e) { $q.notify({ type: 'negative', message: 'Error' }); }
    });
}

onMounted(async () => { await loadSedes(); await loadResoluciones(); });
</script>
