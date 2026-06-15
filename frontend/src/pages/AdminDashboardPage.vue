<template>
  <q-page class="page-container">
    <PageHeader
      title="Panel de Administración"
      :subtitle="ciaSubtitle"
      :logo-url="logoUrl || ''"
      icon="business"
      help-id="admin-config"
    >
      <template #meta>
        <q-badge :color="cia?.estado === 'activo' ? 'positive' : 'grey'" :label="`Estado: ${cia?.estado || '—'}`" />
        <q-badge color="blue-grey-2" text-color="blue-grey-9" :label="`DIAN: ${ambienteLabel}`" />
        <q-badge :color="dianProcesoColor" :label="dianProcesoLabel" />
      </template>
      <template #actions>
        <q-btn flat dense icon="close" label="Cambiar empresa" @click="goDashboard" />
      </template>
    </PageHeader>

    <div class="row q-col-gutter-md q-mb-xl">
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--primary">
          <q-card-section class="row items-center no-wrap">
            <q-icon name="store" size="32px" class="stat-card__icon" />
            <div>
              <div class="stat-card__label">Sedes Activas</div>
              <div class="stat-card__value">{{ stats.sedes?.activas || 0 }}</div>
              <div class="stat-card__hint">de {{ stats.sedes?.total || 0 }} total</div>
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--positive">
          <q-card-section class="row items-center no-wrap">
            <q-icon name="receipt_long" size="32px" class="stat-card__icon" />
            <div>
              <div class="stat-card__label">Facturas Aprobadas</div>
              <div class="stat-card__value">{{ stats.facturas?.aprobadas || 0 }}</div>
              <div class="stat-card__hint">de {{ stats.facturas?.total || 0 }} total</div>
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--warning">
          <q-card-section class="row items-center no-wrap">
            <q-icon name="vpn_key" size="32px" class="stat-card__icon" />
            <div>
              <div class="stat-card__label">Licencias Activas</div>
              <div class="stat-card__value">{{ stats.licencias?.activas || 0 }}</div>
              <div class="stat-card__hint">{{ stats.licencias?.vencidas || 0 }} vencidas</div>
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-sm-6 col-md-3">
        <q-card class="stat-card stat-card--info">
          <q-card-section class="row items-center no-wrap">
            <q-icon name="send" size="32px" class="stat-card__icon" />
            <div>
              <div class="stat-card__label">Envíos DIAN Hoy</div>
              <div class="stat-card__value">{{ stats.dian?.hoy || 0 }}</div>
              <div class="stat-card__hint">{{ stats.dian?.rechazadas || 0 }} rechazadas</div>
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <div class="admin-section-title">Administración</div>
    <div class="row q-col-gutter-md q-mb-lg">
      <router-link
        v-for="item in adminModules"
        :key="item.label"
        :to="item.to"
        class="module-tile-link col-12 col-sm-6 col-md-4 col-lg-3"
      >
        <q-card flat bordered class="module-tile module-tile--admin" clickable v-ripple>
          <q-card-section class="row items-center no-wrap">
            <q-icon :name="item.icon" size="28px" class="module-tile__icon q-mr-md" />
            <div>
              <div class="text-subtitle2 text-weight-medium">{{ item.label }}</div>
              <div class="text-caption text-grey">{{ item.desc }}</div>
            </div>
          </q-card-section>
        </q-card>
      </router-link>
    </div>

    <div class="admin-section-title">Operación</div>
    <div class="row q-col-gutter-md q-mb-lg">
      <router-link
        v-for="item in operacionModules"
        :key="item.label"
        :to="item.to"
        class="module-tile-link col-12 col-sm-6 col-md-4 col-lg-3"
      >
        <q-card flat bordered class="module-tile module-tile--catalogo" clickable v-ripple>
          <q-card-section class="row items-center no-wrap">
            <q-icon :name="item.icon" size="28px" class="module-tile__icon q-mr-md" />
            <div>
              <div class="text-subtitle2 text-weight-medium">{{ item.label }}</div>
              <div class="text-caption text-grey">{{ item.desc }}</div>
            </div>
          </q-card-section>
        </q-card>
      </router-link>
    </div>

    <div class="admin-section-title">Consulta</div>
    <div class="row q-col-gutter-md">
      <router-link
        v-for="item in consultaModules"
        :key="item.label"
        :to="item.to"
        class="module-tile-link col-12 col-sm-6 col-md-4 col-lg-3"
      >
        <q-card flat bordered class="module-tile module-tile--readonly" clickable v-ripple>
          <q-card-section class="row items-center no-wrap">
            <q-icon :name="item.icon" size="28px" class="module-tile__icon q-mr-md" />
            <div>
              <div class="text-subtitle2 text-weight-medium">{{ item.label }}</div>
              <div class="text-caption text-grey">{{ item.desc }}</div>
            </div>
          </q-card-section>
        </q-card>
      </router-link>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { api } from 'src/boot/axios';
import { getSelectedCia, clearSelectedCia } from 'src/utils/selectedCia';
import { fetchCiaLogoUrl, revokeCiaLogoUrl } from 'src/utils/ciaLogo';

const router = useRouter();
const cia = ref(getSelectedCia());
const ciaId = computed(() => cia.value?.id);
const stats = ref({});
const logoUrl = ref(null);

const ciaSubtitle = computed(() => {
  if (!cia.value) return '';
  const dv = cia.value.digito_verificacion ? `-${cia.value.digito_verificacion}` : '';
  return `${cia.value.razon_social} · NIT ${cia.value.nit}${dv}`;
});

const ambienteLabel = computed(() => {
  const a = cia.value?.ambiente_dian || 'habilitacion';
  return a === 'produccion' ? 'Producción' : 'Habilitación';
});

const dianProcesoLabel = computed(() => {
  if (!cia.value) return 'Proceso: —';
  if (cia.value.test_mode) return 'Proceso: Modo prueba';
  if (cia.value.send_to_dian) return 'Proceso: Envío DIAN activo';
  return 'Proceso: Sin envío DIAN';
});

const dianProcesoColor = computed(() => {
  if (cia.value?.test_mode) return 'warning';
  if (cia.value?.send_to_dian) return 'positive';
  return 'grey';
});

const adminModules = computed(() => [
  { label: 'Log DIAN', icon: 'history', desc: 'Historial de envíos', to: '/admin/dian-log' },
  { label: 'Licencias', icon: 'vpn_key', desc: 'Planes y vencimientos', to: '/admin/licencias' },
  { label: 'Config. Cliente', icon: 'settings', desc: 'DIAN, correo y apariencia', to: '/admin/config' },
  { label: 'Catálogo Geo', icon: 'public', desc: 'DIVIPOLA global', to: '/admin/geo' },
]);

const operacionModules = computed(() => [
  { label: 'Sedes', icon: 'store', desc: 'Puntos de emisión', to: '/sedes' },
  { label: 'Resoluciones', icon: 'verified', desc: 'Rangos DIAN', to: '/resoluciones' },
  { label: 'Terceros', icon: 'contacts', desc: 'Clientes y proveedores', to: '/terceros' },
  { label: 'Servicios', icon: 'sell', desc: 'Catálogo de venta', to: '/servicios' },
  { label: 'Usuarios', icon: 'people', desc: 'Accesos del sistema', to: '/usuarios' },
]);

const consultaModules = computed(() => [
  { label: 'Facturas', icon: 'receipt_long', desc: 'Solo lectura', to: '/facturas' },
  { label: 'Notas DB/CR', icon: 'note', desc: 'Solo lectura', to: '/notas' },
]);

function goDashboard() {
  clearSelectedCia();
  router.push('/dashboard');
}

async function loadLogo() {
  revokeCiaLogoUrl(logoUrl.value);
  logoUrl.value = null;
  if (!ciaId.value) return;
  logoUrl.value = await fetchCiaLogoUrl();
}

async function loadData() {
  if (!ciaId.value) return;
  try {
    const [statsRes, ciaRes] = await Promise.all([
      api.get(`/admin/cias/${ciaId.value}/stats`),
      api.get('/empresa'),
    ]);
    stats.value = statsRes.data;
    cia.value = { ...cia.value, ...ciaRes.data };
    await loadLogo();
  } catch (e) {
    console.error(e);
  }
}

onMounted(loadData);

onUnmounted(() => revokeCiaLogoUrl(logoUrl.value));
</script>

<style scoped>
.admin-section-title {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--sion-text-muted);
  margin-bottom: 12px;
}

.stat-card {
  color: #fff;
  border-radius: 12px;
}

.stat-card--primary { background: linear-gradient(135deg, #1565c0, #1976d2); }
.stat-card--positive { background: linear-gradient(135deg, #2e7d32, #43a047); }
.stat-card--warning { background: linear-gradient(135deg, #ef6c00, #fb8c00); }
.stat-card--info { background: linear-gradient(135deg, #0277bd, #039be5); }

.stat-card__icon {
  opacity: 0.9;
  margin-right: 14px;
}

.stat-card__label { font-size: 0.72rem; opacity: 0.9; }
.stat-card__value { font-size: 1.75rem; font-weight: 600; line-height: 1.1; }
.stat-card__hint { font-size: 0.68rem; opacity: 0.85; }

.module-tile-link {
  display: block;
  color: inherit;
  text-decoration: none;
}

.module-tile {
  border-radius: 12px;
  transition: box-shadow 0.2s, border-color 0.2s;
}

.module-tile:hover { box-shadow: var(--sion-shadow); }

.module-tile--admin .module-tile__icon { color: #7c3aed; }
.module-tile--admin:hover { border-color: rgba(124, 58, 237, 0.35); }

.module-tile--catalogo .module-tile__icon { color: #1565c0; }
.module-tile--catalogo:hover { border-color: rgba(21, 101, 192, 0.35); }

.module-tile--readonly .module-tile__icon { color: #78909c; }
.module-tile--readonly:hover { border-color: rgba(120, 144, 156, 0.35); }
</style>
