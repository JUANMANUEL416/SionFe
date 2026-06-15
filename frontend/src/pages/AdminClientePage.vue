<template>
  <q-page class="page-container">
    <PageHeader :title="`Administración de ${cia?.razon_social || 'Cliente'}`"
      subtitle="Configuración DIAN, correo y apariencia" icon="settings" help-id="admin-config" />

    <div v-if="loadingCia" class="text-center q-pa-xl text-grey">
      Cargando...
    </div>
    <div v-else-if="loadError" class="text-center q-pa-xl">
      <q-icon name="error_outline" size="48px" color="negative" />
      <div class="text-negative q-mt-sm">{{ loadError }}</div>
      <q-btn class="q-mt-md" color="primary" label="Reintentar" @click="loadCia" />
    </div>

    <template v-else-if="cia">
      <FormSection title="Información General" icon="info">
        <ReadOnlyGrid :items="generalItems" />
      </FormSection>

      <FormSection title="Configuración DIAN y Software" icon="verified_user"
        subtitle="ID Software, PIN y certificado digital">
        <template #actions>
          <q-btn flat dense color="primary" icon="edit" label="Editar" @click="openDianDialog" />
        </template>
        <ReadOnlyGrid :items="dianItems" />
        <div class="q-mt-sm">
          <q-btn flat dense color="primary" icon="gavel" label="Ir a Resoluciones" to="/resoluciones" />
        </div>
      </FormSection>

      <FormSection title="Logo y Formatos de Impresión" icon="palette">
        <template #actions>
          <q-btn flat dense color="primary" icon="edit" label="Editar" @click="showAparienciaDialog = true" />
        </template>
        <div class="row q-col-gutter-lg">
          <div class="col-12 col-md-4">
            <div class="text-caption text-grey-7 q-mb-xs">Logo del cliente</div>
            <div class="flex flex-center bg-grey-2 rounded-borders q-pa-md" style="min-height: 120px">
              <img v-if="logoUrl" :src="logoUrl" alt="Logo" style="max-height: 100px; max-width: 100%" />
              <div v-else class="text-grey text-center">
                <q-icon name="image" size="40px" />
                <div class="text-caption q-mt-sm">Sin logo</div>
              </div>
            </div>
          </div>
          <div class="col-12 col-md-8">
            <ReadOnlyGrid :items="aparienciaItems" />
          </div>
        </div>
      </FormSection>

      <FormSection title="Directorios" icon="folder_open">
        <template #actions>
          <q-btn flat dense color="primary" icon="edit" label="Editar" @click="showDirectoriosDialog = true" />
        </template>
        <div v-if="dirStatus" class="row q-col-gutter-sm">
          <div v-for="(exists, dir) in dirStatus.dirs" :key="dir" class="col-6 col-md-4">
            <q-icon :name="exists ? 'check_circle' : 'cancel'" :color="exists ? 'positive' : 'negative'" class="q-mr-xs" />
            <code>{{ dir }}</code>
          </div>
        </div>
        <div v-else class="text-grey">Sin información de directorios</div>
      </FormSection>

      <FormSection title="Certificados" icon="security">
        <template #actions>
          <q-btn flat dense color="primary" icon="edit" label="Editar" @click="showCertificadosDialog = true" />
        </template>
        <q-list bordered separator v-if="certificados.length">
          <q-item v-for="cert in certificados" :key="cert.nombre">
            <q-item-section avatar><q-icon name="security" color="orange" /></q-item-section>
            <q-item-section>
              <q-item-label>{{ cert.nombre }}</q-item-label>
              <q-item-label caption>
                {{ (cert.tamano / 1024).toFixed(1) }} KB — {{ new Date(cert.modificado).toLocaleDateString('es-CO') }}
              </q-item-label>
            </q-item-section>
          </q-item>
        </q-list>
        <div v-else class="text-grey text-center q-pa-md">No hay certificados cargados</div>
      </FormSection>

      <FormSection title="Configuración de Correo" icon="mail" subtitle="SMTP para envío automático de facturas">
        <template #actions>
          <q-btn flat dense color="primary" icon="edit" label="Editar" @click="openEmailDialog" />
        </template>
        <ReadOnlyGrid :items="emailItems" />
      </FormSection>

      <FormSection title="Licencias" icon="vpn_key">
        <q-list bordered separator v-if="licenciasList.length">
          <q-item v-for="lic in licenciasList" :key="lic.id">
            <q-item-section>
              <q-item-label>Plan: <strong>{{ lic.tipo_plan }}</strong></q-item-label>
              <q-item-label caption>
                {{ lic.fecha_inicio?.split('T')[0] }} → {{ lic.fecha_fin?.split('T')[0] }}
                | Máx: {{ lic.max_facturas_mes }}/mes
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-badge :color="lic.estado === 'activa' ? 'positive' : 'negative'">{{ lic.estado }}</q-badge>
            </q-item-section>
          </q-item>
        </q-list>
        <div v-else class="text-grey text-center q-pa-md">Sin licencias asignadas</div>
      </FormSection>
    </template>

    <AdminDianConfigDialog
      v-model="showDianDialog"
      v-model:form="dianConfig"
      :saving="savingDian"
      :testing-cert="testingCert"
      :cert-archivo="cia?.cert_archivo"
      @save="saveDianConfig"
      @test-cert="probarCertificado"
    />

    <AdminAparienciaDialog
      v-model="showAparienciaDialog"
      v-model:form="apariencia"
      :saving="savingApariencia"
      :logo-url="logoUrl"
      :formato-options="formatoOptions"
      :formato-factura-path="cia?.formato_factura_path"
      :formato-nota-path="cia?.formato_nota_credito_path"
      @save="saveApariencia"
      @upload-logo="uploadLogo"
      @upload-formato="uploadFormato"
    />

    <AdminDirectoriosDialog
      v-model="showDirectoriosDialog"
      :dir-status="dirStatus"
      :creating="creatingDirs"
      @create="createDirs"
    />

    <AdminCertificadosDialog
      v-model="showCertificadosDialog"
      :certificados="certificados"
      @upload="uploadCert"
    />

    <AdminEmailConfigDialog
      v-model="showEmailDialog"
      v-model:form="emailConfig"
      :saving="savingEmail"
      :testing-email="testingEmail"
      @save="saveEmailConfig"
      @test="testEmailConfig"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { getSelectedCia } from 'src/utils/selectedCia';
import AdminDianConfigDialog from 'src/components/dialogs/AdminDianConfigDialog.vue';
import AdminAparienciaDialog from 'src/components/dialogs/AdminAparienciaDialog.vue';
import AdminEmailConfigDialog from 'src/components/dialogs/AdminEmailConfigDialog.vue';
import AdminCertificadosDialog from 'src/components/dialogs/AdminCertificadosDialog.vue';
import AdminDirectoriosDialog from 'src/components/dialogs/AdminDirectoriosDialog.vue';

const $q = useQuasar();
const ciaId = computed(() => getSelectedCia()?.id);

const formatoOptions = [
  { label: 'Estándar', value: 'estandar' },
  { label: 'Detallado', value: 'detallado' },
  { label: 'Compacto', value: 'compacto' },
  { label: 'Personalizado (subir archivo)', value: 'personalizado' },
];

const cia = ref(null);
const loadingCia = ref(true);
const loadError = ref(null);
const dirStatus = ref(null);
const certificados = ref([]);
const licenciasList = ref([]);
const creatingDirs = ref(false);
const savingEmail = ref(false);
const testingEmail = ref(false);
const savingApariencia = ref(false);
const savingDian = ref(false);
const testingCert = ref(false);
const logoUrl = ref(null);
const emailConfigured = ref(false);

const showDianDialog = ref(false);
const showAparienciaDialog = ref(false);
const showDirectoriosDialog = ref(false);
const showCertificadosDialog = ref(false);
const showEmailDialog = ref(false);

const dianConfig = ref({
  software_id: '',
  clave_tecnica: '',
  test_set_id: '',
  cert_password: '',
  ambiente_dian: 'habilitacion',
  test_mode: false,
  send_to_dian: false,
});

const apariencia = ref({
  formato_factura: 'estandar',
  formato_nota_credito: 'estandar',
});

const emailConfig = ref({
  smtp_host: '', smtp_port: 587, smtp_secure: false, activo: true,
  smtp_user: '', smtp_password: '', from_email: '', from_name: '',
});

function yesNo(val) {
  return val ? 'Sí' : 'No';
}

function maskOrEmpty(val) {
  return val ? '••••••••' : '—';
}

function formatoLabel(value) {
  return formatoOptions.find((o) => o.value === value)?.label || value || '—';
}

function formatFileName(filePath) {
  if (!filePath) return '—';
  return filePath.split(/[/\\]/).pop();
}

const generalItems = computed(() => [
  { label: 'Razón social', value: cia.value?.razon_social, class: 'col-12 col-md-6' },
  { label: 'Código', value: cia.value?.codigo },
  { label: 'NIT', value: `${cia.value?.nit}-${cia.value?.digito_verificacion}` },
  { label: 'Estado', value: cia.value?.estado, badge: true, badgeColor: cia.value?.estado === 'activo' ? 'positive' : 'grey' },
  { label: 'Ambiente DIAN', value: cia.value?.ambiente_dian },
]);

const dianItems = computed(() => [
  { label: 'ID Software (DIAN)', value: cia.value?.software_id || '—', class: 'col-12 col-md-6' },
  { label: 'PIN del Software', value: maskOrEmpty(cia.value?.clave_tecnica) },
  { label: 'TestSetId', value: cia.value?.test_set_id || '—' },
  { label: 'Certificado', value: cia.value?.cert_archivo || '—', class: 'col-12 col-md-6' },
  { label: 'Contraseña certificado', value: cia.value?.cert_archivo ? 'Configurada en servidor' : '—' },
  { label: 'Ambiente DIAN', value: cia.value?.ambiente_dian },
  { label: 'Modo prueba', value: yesNo(cia.value?.test_mode) },
  { label: 'Enviar a DIAN real', value: yesNo(cia.value?.send_to_dian) },
]);

const aparienciaItems = computed(() => [
  { label: 'Formato de factura', value: formatoLabel(cia.value?.formato_factura) },
  { label: 'Plantilla factura', value: formatFileName(cia.value?.formato_factura_path) },
  { label: 'Formato nota crédito', value: formatoLabel(cia.value?.formato_nota_credito) },
  { label: 'Plantilla nota crédito', value: formatFileName(cia.value?.formato_nota_credito_path) },
]);

const emailItems = computed(() => [
  { label: 'SMTP Host', value: emailConfig.value.smtp_host || '—', class: 'col-12 col-md-6' },
  { label: 'Puerto', value: emailConfig.value.smtp_port || '—' },
  { label: 'Usuario SMTP', value: emailConfig.value.smtp_user || '—' },
  { label: 'Contraseña SMTP', value: emailConfigured.value ? 'Configurada' : '—' },
  { label: 'Email remitente', value: emailConfig.value.from_email || '—' },
  { label: 'Nombre remitente', value: emailConfig.value.from_name || '—' },
  { label: 'Conexión segura (SSL/TLS)', value: yesNo(emailConfig.value.smtp_secure) },
  { label: 'Envío activo', value: yesNo(emailConfig.value.activo), badge: true, badgeColor: emailConfig.value.activo ? 'positive' : 'grey' },
]);

function syncDianFromCia(data) {
  dianConfig.value = {
    software_id: data.software_id || '',
    clave_tecnica: data.clave_tecnica || '',
    test_set_id: data.test_set_id || '',
    cert_password: '',
    ambiente_dian: data.ambiente_dian || 'habilitacion',
    test_mode: !!data.test_mode,
    send_to_dian: !!data.send_to_dian,
  };
}

function syncAparienciaFromCia(data) {
  apariencia.value = {
    formato_factura: data.formato_factura || 'estandar',
    formato_nota_credito: data.formato_nota_credito || 'estandar',
  };
}

function openDianDialog() {
  syncDianFromCia(cia.value);
  showDianDialog.value = true;
}

function openEmailDialog() {
  showEmailDialog.value = true;
}

async function loadCia() {
  loadingCia.value = true;
  loadError.value = null;
  try {
    const { data } = await api.get('/empresa');
    cia.value = data;
    syncAparienciaFromCia(data);
    syncDianFromCia(data);
    loadLogo();
  } catch (e) {
    cia.value = null;
    loadError.value = e.response?.data?.error || 'Error cargando empresa. Verifique que tenga un cliente seleccionado.';
    $q.notify({ type: 'negative', message: loadError.value });
  } finally {
    loadingCia.value = false;
  }
}

async function loadLogo() {
  if (logoUrl.value) {
    URL.revokeObjectURL(logoUrl.value);
    logoUrl.value = null;
  }
  if (!cia.value?.logo_path) return;
  try {
    const { data } = await api.get('/empresa/logo', { responseType: 'blob' });
    logoUrl.value = URL.createObjectURL(data);
  } catch (e) { /* sin logo */ }
}

async function uploadLogo(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    await api.post(`/admin/cias/${ciaId.value}/logo/upload`, buffer, {
      headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': file.name },
    });
    $q.notify({ type: 'positive', message: 'Logo actualizado' });
    await loadCia();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error subiendo logo' });
  }
  event.target.value = '';
}

async function uploadFormato(event, tipo) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    await api.post(`/admin/cias/${ciaId.value}/formatos/upload`, buffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Filename': file.name,
        'X-Format-Type': tipo,
      },
    });
    $q.notify({ type: 'positive', message: 'Plantilla subida correctamente' });
    await loadCia();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error subiendo plantilla' });
  }
  event.target.value = '';
}

async function probarCertificado() {
  testingCert.value = true;
  try {
    const body = dianConfig.value.cert_password ? { cert_password: dianConfig.value.cert_password } : {};
    const { data } = await api.post(`/admin/cias/${ciaId.value}/certificados/test`, body);
    $q.notify({
      type: 'positive',
      message: `Certificado OK — vence ${data.vence}`,
      caption: data.subject,
      timeout: 6000,
    });
  } catch (e) {
    $q.notify({
      type: 'negative',
      message: e.response?.data?.error || 'Error probando certificado',
      timeout: 8000,
    });
  } finally {
    testingCert.value = false;
  }
}

async function saveDianConfig() {
  savingDian.value = true;
  try {
    const payload = {
      software_id: dianConfig.value.software_id,
      clave_tecnica: dianConfig.value.clave_tecnica,
      test_set_id: dianConfig.value.test_set_id,
      ambiente_dian: dianConfig.value.ambiente_dian,
      test_mode: dianConfig.value.test_mode,
      send_to_dian: dianConfig.value.send_to_dian,
    };
    const nuevaPassword = (dianConfig.value.cert_password || '').trim();
    if (nuevaPassword) payload.cert_password = nuevaPassword;

    const { data } = await api.put(`/admin/cias/${ciaId.value}/dian-config`, payload);
    cia.value = { ...cia.value, ...data };
    syncDianFromCia(cia.value);

    let msg = 'Configuración DIAN guardada';
    if (data.cert_password_updated) {
      try {
        await api.post(`/admin/cias/${ciaId.value}/certificados/test`, {});
        msg += '. Contraseña del certificado guardada y verificada';
      } catch (testErr) {
        msg += '. Contraseña guardada pero NO abre el .pfx — revísela';
        $q.notify({ type: 'warning', message: testErr.response?.data?.error || 'Certificado no válido', timeout: 8000 });
      }
    }
    $q.notify({ type: 'positive', message: msg, timeout: 5000 });
    showDianDialog.value = false;
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error guardando configuración DIAN' });
  } finally {
    savingDian.value = false;
  }
}

async function saveApariencia() {
  savingApariencia.value = true;
  try {
    const { data } = await api.put(`/admin/cias/${ciaId.value}/apariencia`, apariencia.value);
    cia.value = { ...cia.value, ...data };
    syncAparienciaFromCia(cia.value);
    $q.notify({ type: 'positive', message: 'Formatos guardados' });
    showAparienciaDialog.value = false;
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error guardando formatos' });
  } finally {
    savingApariencia.value = false;
  }
}

async function loadDirs() {
  try {
    const { data } = await api.get(`/admin/cias/${ciaId.value}/directorios`);
    dirStatus.value = data;
    certificados.value = data.certificados || [];
  } catch (e) { /* ignore */ }
}

async function createDirs() {
  creatingDirs.value = true;
  try {
    await api.post(`/admin/cias/${ciaId.value}/directorios`);
    $q.notify({ type: 'positive', message: 'Directorios creados/verificados' });
    await loadDirs();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally {
    creatingDirs.value = false;
  }
}

async function uploadCert(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const buffer = await file.arrayBuffer();
    await api.post(`/admin/cias/${ciaId.value}/certificados/upload`, buffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Filename': file.name,
      },
    });
    $q.notify({ type: 'positive', message: `Certificado ${file.name} subido` });
    await loadDirs();
    await loadCia();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error subiendo certificado' });
  }
  event.target.value = '';
}

async function loadEmailConfig() {
  try {
    const { data } = await api.get(`/admin/cias/${ciaId.value}/email-config`);
    if (data) {
      emailConfig.value = { ...emailConfig.value, ...data, smtp_password: '' };
      emailConfigured.value = true;
    } else {
      emailConfigured.value = false;
    }
  } catch (e) {
    emailConfigured.value = false;
  }
}

async function saveEmailConfig() {
  if (!emailConfig.value.smtp_host || !emailConfig.value.smtp_user || !emailConfig.value.from_email) {
    $q.notify({ type: 'warning', message: 'Host, usuario y email remitente son requeridos' });
    return;
  }
  savingEmail.value = true;
  try {
    const payload = { ...emailConfig.value };
    if (!payload.smtp_password) delete payload.smtp_password;
    await api.post(`/admin/cias/${ciaId.value}/email-config`, payload);
    emailConfigured.value = true;
    emailConfig.value.smtp_password = '';
    $q.notify({ type: 'positive', message: 'Configuración de correo guardada' });
    showEmailDialog.value = false;
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally {
    savingEmail.value = false;
  }
}

async function testEmailConfig() {
  if (!emailConfig.value.from_email) {
    $q.notify({ type: 'warning', message: 'Configure el email remitente primero' });
    return;
  }
  testingEmail.value = true;
  try {
    if (emailConfig.value.smtp_host && emailConfig.value.smtp_user) {
      const payload = { ...emailConfig.value };
      if (!payload.smtp_password) delete payload.smtp_password;
      await api.post(`/admin/cias/${ciaId.value}/email-config`, payload);
      emailConfigured.value = true;
    }
    const { data } = await api.post(`/admin/cias/${ciaId.value}/email-config/test`, {
      to_email: emailConfig.value.from_email,
    });
    $q.notify({ type: 'positive', message: `Correo de prueba enviado a ${data.destinatario}` });
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error en prueba de correo' });
  } finally {
    testingEmail.value = false;
  }
}

async function loadLicencias() {
  try {
    const { data } = await api.get(`/admin/cias/${ciaId.value}/licencias`);
    licenciasList.value = data;
  } catch (e) { /* ignore */ }
}

onMounted(() => {
  loadCia();
  loadDirs();
  loadEmailConfig();
  loadLicencias();
});

onUnmounted(() => {
  if (logoUrl.value) URL.revokeObjectURL(logoUrl.value);
});
</script>
