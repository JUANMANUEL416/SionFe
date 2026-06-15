<template>
  <q-page class="page-container">
    <PageHeader title="Empresas (CIAs)" subtitle="Clientes del sistema de facturación" icon="business" help-id="cias">
      <template #actions>
        <q-btn color="primary" icon="domain_add" label="Nueva CIA" unelevated @click="openDialog()" />
      </template>
    </PageHeader>

    <DataTableCard :rows="cias" :columns="columns" row-key="id" :loading="loading">
      <template v-slot:body-cell-estado="props">
        <q-td :props="props">
          <q-badge :color="props.row.estado === 'activo' ? 'positive' : 'grey'">{{ props.row.estado }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <q-btn flat dense size="sm" icon="check_circle" color="primary" label="Seleccionar" @click="selectCia(props.row)" />
          <q-btn flat dense size="sm" icon="edit" color="grey" @click="openDialog(props.row)" />
          <q-btn flat dense size="sm" icon="delete" color="negative" @click="deleteCia(props.row)" />
        </q-td>
      </template>
    </DataTableCard>

    <AppDialog v-model="dialogOpen" :title="`${editing ? 'Editar' : 'Nueva'} CIA`" icon="business" min-width="640px">
      <q-form @submit.prevent="saveCia" class="q-gutter-sm">
        <div class="dialog-section">
          <div class="dialog-section__title">Datos de la empresa</div>
            <div class="row q-col-gutter-sm">
              <q-input v-model="form.codigo" label="Código *" outlined dense class="col-4" :rules="[v => !!v || 'Requerido']" />
              <q-input v-model="form.nit" label="NIT *" outlined dense class="col-4" :rules="[v => !!v || 'Requerido']" />
              <q-input v-model="form.digito_verificacion" label="DV" outlined dense class="col-4" />
            </div>
            <q-input v-model="form.razon_social" label="Razón Social *" outlined dense class="q-mt-sm" :rules="[v => !!v || 'Requerido']" />
        </div>
        <div class="dialog-section">
          <div class="dialog-section__title">Configuración DIAN</div>
            <q-input v-model="form.software_id" label="ID Software (DIAN)" outlined dense
              hint="UUID del software. La clave técnica se configura en cada Resolución." />
            <p class="text-caption text-grey q-mb-none q-mt-xs">
              La clave técnica de facturación no va aquí: configúrela en <strong>Resoluciones</strong> por cada numeración autorizada.
            </p>
            <div class="row q-col-gutter-sm q-mt-sm">
              <q-input v-model="form.cert_carpeta" label="Carpeta Certificado" outlined dense class="col-6" />
              <q-input v-model="form.cert_archivo" label="Archivo Certificado" outlined dense class="col-6" />
            </div>
            <q-input v-model="form.cert_password" label="Contraseña Certificado" type="password" outlined dense />
            <div class="row q-col-gutter-sm">
              <q-input v-model="form.ruta_xml_recibidos" label="Ruta XMLs Recibidos" outlined dense class="col-6" />
              <q-input v-model="form.ruta_xml_firmados" label="Ruta XMLs Firmados" outlined dense class="col-6" />
            </div>
            <div class="row q-col-gutter-sm items-center">
              <q-select v-model="form.ambiente_dian" :options="['habilitacion', 'produccion']" label="Ambiente" outlined dense class="col-4" />
              <q-select v-model="form.estado" :options="['activo', 'inactivo']" label="Estado" outlined dense class="col-4" />
              <div class="col-2"><q-toggle v-model="form.test_mode" label="Test" /></div>
              <div class="col-2"><q-toggle v-model="form.send_to_dian" label="Enviar DIAN" /></div>
            </div>
        </div>
      </q-form>
      <template #actions>
        <q-btn flat icon="close" label="Cancelar" v-close-popup />
        <q-btn color="primary" :icon="editing ? 'save' : 'domain_add'" :label="editing ? 'Guardar' : 'Crear'"
          :loading="saving" @click="saveCia" unelevated />
      </template>
    </AppDialog>
  </q-page>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { setSelectedCia } from 'src/utils/selectedCia';

const emit = defineEmits(['select-cia']);
const $q = useQuasar();
const router = useRouter();

const cias = ref([]);
const loading = ref(false);
const saving = ref(false);
const dialogOpen = ref(false);
const editing = ref(false);
const editId = ref(null);

const emptyForm = {
  codigo: '', nit: '', digito_verificacion: '', razon_social: '', estado: 'activo',
  software_id: '', clave_tecnica: '', cert_password: '', cert_carpeta: '', cert_archivo: '',
  ruta_xml_recibidos: '', ruta_xml_firmados: '', ambiente_dian: 'habilitacion',
  test_mode: false, send_to_dian: false,
};
const form = ref({ ...emptyForm });

const columns = [
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left', sortable: true },
  { name: 'nit', label: 'NIT', field: 'nit', align: 'left' },
  { name: 'razon_social', label: 'Razón Social', field: 'razon_social', align: 'left', sortable: true },
  { name: 'estado', label: 'Estado', field: 'estado', align: 'center' },
  { name: 'ambiente_dian', label: 'Ambiente', field: 'ambiente_dian', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

async function loadCias() {
  loading.value = true;
  try {
    const { data } = await api.get('/cias');
    cias.value = data;
  } catch (e) {
    $q.notify({ type: 'negative', message: 'Error cargando CIAs' });
  } finally {
    loading.value = false;
  }
}

function openDialog(row) {
  if (row) {
    editing.value = true;
    editId.value = row.id;
    form.value = { ...row };
  } else {
    editing.value = false;
    editId.value = null;
    form.value = { ...emptyForm };
  }
  dialogOpen.value = true;
}

async function saveCia() {
  saving.value = true;
  try {
    if (editing.value) {
      await api.put(`/cias/${editId.value}`, form.value);
      $q.notify({ type: 'positive', message: 'CIA actualizada' });
    } else {
      await api.post('/cias', form.value);
      $q.notify({ type: 'positive', message: 'CIA creada' });
    }
    dialogOpen.value = false;
    loadCias();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error guardando' });
  } finally {
    saving.value = false;
  }
}

async function deleteCia(row) {
  $q.dialog({ title: 'Confirmar', message: `¿Eliminar CIA ${row.razon_social}?`, cancel: true })
    .onOk(async () => {
      try {
        await api.delete(`/cias/${row.id}`);
        $q.notify({ type: 'positive', message: 'CIA eliminada' });
        loadCias();
      } catch (e) {
        $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error eliminando' });
      }
    });
}

function selectCia(row) {
  setSelectedCia(row);
  emit('select-cia', row);
  router.push('/admin');
}

onMounted(loadCias);
</script>
