<template>
  <q-page class="page-container">
    <PageHeader
      v-if="!isSuperadmin && userCia"
      :title="userCia.razon_social"
      :subtitle="ciaSubtitle"
      :logo-url="logoUrl || ''"
      help-id="dashboard"
    >
      <template #meta>
        <q-badge :color="userCia.estado === 'activo' ? 'positive' : 'grey'" :label="`Estado: ${userCia.estado}`" />
        <q-badge color="blue-grey-2" text-color="blue-grey-9" :label="`DIAN: ${ambienteLabel}`" />
        <q-badge :color="dianProcesoColor" :label="dianProcesoLabel" />
      </template>
    </PageHeader>

    <PageHeader
      v-else
      title="Dashboard"
      subtitle="Seleccione una empresa para administrarla"
      icon="dashboard"
      help-id="dashboard"
    />

    <div class="row q-col-gutter-md q-mb-lg">
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--primary">
          <q-card-section>
            <div class="stat-card__label">{{ isSuperadmin ? 'Empresas' : 'Sedes Activas' }}</div>
            <div class="stat-card__value">{{ isSuperadmin ? stats.cias : (stats.sedes?.activas || 0) }}</div>
            <div v-if="isSuperadmin" class="stat-card__hint">{{ stats.ciasActivas }} activas</div>
            <div v-else class="stat-card__hint">de {{ stats.sedes?.total || 0 }} total</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--positive">
          <q-card-section>
            <div class="stat-card__label">Facturas Aprobadas</div>
            <div class="stat-card__value">{{ stats.aprobadas }}</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--warning">
          <q-card-section>
            <div class="stat-card__label">Facturas Pendientes</div>
            <div class="stat-card__value">{{ stats.pendientes }}</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--negative">
          <q-card-section>
            <div class="stat-card__label">Rechazadas</div>
            <div class="stat-card__value">{{ stats.rechazadas }}</div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <template v-if="isSuperadmin">
      <div class="text-h6 q-mb-sm">Empresas registradas</div>
      <p class="text-caption text-grey q-mb-md">
        Elija una empresa para abrir el panel de administración y gestionar sus módulos.
      </p>

      <div class="row q-col-gutter-md">
        <div v-for="cia in cias" :key="cia.id" class="col-12 col-sm-6 col-md-4">
          <q-card flat bordered class="client-picker-card" @click="selectCia(cia)">
            <q-card-section class="row items-center no-wrap q-col-gutter-sm">
              <div class="col-auto">
                <div class="client-picker-card__icon flex flex-center">
                  <q-icon name="business" size="28px" color="primary" />
                </div>
              </div>
              <div class="col">
                <div class="text-subtitle2 text-weight-medium ellipsis">{{ cia.razon_social }}</div>
                <div class="text-caption text-grey">NIT {{ cia.nit }}</div>
                <div class="q-mt-xs">
                  <q-badge :color="cia.estado === 'activo' ? 'positive' : 'grey'" class="q-mr-xs">{{ cia.estado }}</q-badge>
                  <q-badge color="blue-grey" outline>{{ cia.ambiente_dian || 'habilitacion' }}</q-badge>
                </div>
              </div>
              <div class="col-auto">
                <q-icon name="chevron_right" color="primary" size="24px" />
              </div>
            </q-card-section>
          </q-card>
        </div>
      </div>
    </template>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { fetchCiaLogoUrl, revokeCiaLogoUrl } from 'src/utils/ciaLogo';
import { setSelectedCia } from 'src/utils/selectedCia';
import { useAuthStore } from 'src/stores/auth';

const emit = defineEmits(['select-cia']);

const $q = useQuasar();
const router = useRouter();
const auth = useAuthStore();

const isSuperadmin = computed(() => auth.isSuperadmin);

const userCia = ref(null);
const logoUrl = ref(null);
const stats = ref({ cias: 0, ciasActivas: 0, sedes: null, aprobadas: 0, pendientes: 0, rechazadas: 0 });
const cias = ref([]);

const ciaSubtitle = computed(() => {
  if (!userCia.value) return 'Resumen de su empresa';
  const dv = userCia.value.digito_verificacion ? `-${userCia.value.digito_verificacion}` : '';
  const codigo = userCia.value.codigo ? `Código ${userCia.value.codigo} · ` : '';
  return `${codigo}NIT ${userCia.value.nit}${dv}`;
});

const ambienteLabel = computed(() => {
  const a = userCia.value?.ambiente_dian || 'habilitacion';
  return a === 'produccion' ? 'Producción' : 'Habilitación';
});

const dianProcesoLabel = computed(() => {
  if (!userCia.value) return 'Proceso: —';
  if (userCia.value.test_mode) return 'Proceso: Modo prueba (sin firma)';
  if (!userCia.value.send_to_dian) return 'Proceso: Demostración / capacitación';
  if (userCia.value.send_to_dian) return 'Proceso: Envío DIAN activo';
  return 'Proceso: Sin envío DIAN';
});

const dianProcesoColor = computed(() => {
  if (userCia.value?.test_mode) return 'warning';
  if (!userCia.value?.send_to_dian) return 'orange';
  if (userCia.value?.send_to_dian) return 'positive';
  return 'grey';
});

function selectCia(cia) {
  setSelectedCia(cia);
  emit('select-cia', cia);
  $q.notify({
    type: 'positive',
    message: `Administrando: ${cia.razon_social}`,
    icon: 'admin_panel_settings',
  });
  router.push('/admin');
}

async function loadGlobalStats() {
  const { data } = await api.get('/admin/stats');
  stats.value = {
    cias: parseInt(data.cias?.total) || 0,
    ciasActivas: parseInt(data.cias?.activas) || 0,
    sedes: null,
    aprobadas: parseInt(data.facturas?.aprobadas) || 0,
    pendientes: parseInt(data.facturas?.borradores) || 0,
    rechazadas: parseInt(data.facturas?.rechazadas) || 0,
  };
}

async function loadCiaStats() {
  const [sedesRes, facturasRes] = await Promise.all([
    api.get('/empresa/sedes'),
    api.get('/empresa/facturas'),
  ]);
  const sedes = sedesRes.data || [];
  const facturas = facturasRes.data || [];
  stats.value = {
    cias: 0,
    ciasActivas: 0,
    sedes: {
      total: sedes.length,
      activas: sedes.filter((s) => s.activo).length,
    },
    aprobadas: facturas.filter((f) => f.estado === 'aprobada').length,
    pendientes: facturas.filter((f) => f.estado === 'borrador').length,
    rechazadas: facturas.filter((f) => f.estado === 'rechazada').length,
  };
}

onMounted(async () => {
  try {
    if (isSuperadmin.value) {
      const { data } = await api.get('/cias');
      cias.value = data;
      await loadGlobalStats();
    } else if (auth.user?.cia_id) {
      const { data } = await api.get('/empresa');
      userCia.value = data;
      logoUrl.value = await fetchCiaLogoUrl();
      await loadCiaStats();
    }
  } catch (e) {
    console.error(e);
  }
});

onUnmounted(() => revokeCiaLogoUrl(logoUrl.value));
</script>

<style scoped>
.stat-card {
  color: #fff;
  border-radius: 12px;
}

.stat-card--primary { background: linear-gradient(135deg, #1565c0, #1976d2); }
.stat-card--positive { background: linear-gradient(135deg, #2e7d32, #43a047); }
.stat-card--warning { background: linear-gradient(135deg, #ef6c00, #fb8c00); }
.stat-card--negative { background: linear-gradient(135deg, #c62828, #e53935); }

.stat-card__label {
  font-size: 0.72rem;
  opacity: 0.9;
}

.stat-card__value {
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 1.1;
}

.stat-card__hint {
  font-size: 0.68rem;
  opacity: 0.85;
}

.client-picker-card__icon {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  background: rgba(21, 101, 192, 0.08);
}
</style>
