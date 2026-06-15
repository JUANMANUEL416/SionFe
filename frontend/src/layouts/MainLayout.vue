<template>
  <q-layout view="lHh Lpr lFf">
    <q-header elevated class="bg-primary text-white sion-header">
      <q-toolbar class="sion-toolbar">
        <q-btn flat dense round icon="menu" @click="leftDrawerOpen = !leftDrawerOpen" />
        <div class="sion-toolbar__title">
          <span class="sion-toolbar__brand-text">
            SION - Soluciones Informáticas Organizacionales
          </span>
        </div>
        <q-space />
        <img
          src="/brand/sion/logo_sion_blanco.svg"
          alt="SION — Soluciones Informáticas Organizacionales"
          class="sion-toolbar__logo q-mr-sm"
        />
        <q-badge v-if="userRol" :color="rolColor" class="q-mr-sm">{{ userRol }}</q-badge>
        <span class="q-mr-md text-caption gt-xs">{{ auth.userName }}</span>
        <q-btn flat dense round icon="lock" @click="showChangePass = true">
          <q-tooltip>Cambiar contraseña</q-tooltip>
        </q-btn>
        <q-btn flat dense icon="logout" @click="handleLogout" label="Salir" />
      </q-toolbar>
      <BannerCompanyInfo
        v-if="hasClientContext && activeCia"
        :cia="activeCia"
        :show-close="isSuperadmin"
        @close="clearClientSelection"
      />
    </q-header>
    <q-banner v-if="showDemoBanner" dense class="bg-warning text-dark" inline-actions>
      <template #avatar><q-icon name="school" color="dark" /></template>
      <strong>Modo demostración / capacitación</strong> — Los documentos se firman y aprueban localmente. No se envían a la DIAN.
    </q-banner>

    <q-drawer v-model="leftDrawerOpen" show-if-above bordered :width="228" class="sion-drawer">
      <q-scroll-area class="fit">
        <q-list padding>
          <div class="nav-group__label">General</div>
          <q-item clickable v-ripple to="/dashboard" exact
            active-class="nav-item--active" class="nav-item nav-item--general">
            <q-item-section avatar><q-icon name="dashboard" /></q-item-section>
            <q-item-section>Dashboard</q-item-section>
          </q-item>
          <q-item v-if="isSuperadmin" clickable v-ripple to="/cias" exact
            active-class="nav-item--active" class="nav-item nav-item--general">
            <q-item-section avatar><q-icon name="business" /></q-item-section>
            <q-item-section>Empresas</q-item-section>
          </q-item>
          <q-item v-if="isSuperadmin" clickable v-ripple to="/admin/geo" exact
            active-class="nav-item--active" class="nav-item nav-item--general">
            <q-item-section avatar><q-icon name="public" /></q-item-section>
            <q-item-section>Catálogo Geo</q-item-section>
          </q-item>

          <template v-if="isSuperadmin && !hasClientContext">
            <div class="nav-hint">
              Seleccione un cliente en el Dashboard para habilitar administración y módulos operativos.
            </div>
          </template>

          <template v-if="isSuperadmin && hasClientContext">
            <q-separator spaced />
            <div class="nav-group__label">Administración</div>
            <q-item clickable v-ripple to="/admin" exact
              active-class="nav-item--active" class="nav-item nav-item--admin">
              <q-item-section avatar><q-icon name="admin_panel_settings" /></q-item-section>
              <q-item-section>Panel Admin</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/admin/dian-log"
              active-class="nav-item--active" class="nav-item nav-item--admin">
              <q-item-section avatar><q-icon name="history" /></q-item-section>
              <q-item-section>Log DIAN</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/admin/licencias"
              active-class="nav-item--active" class="nav-item nav-item--admin">
              <q-item-section avatar><q-icon name="vpn_key" /></q-item-section>
              <q-item-section>Licencias</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/admin/config"
              active-class="nav-item--active" class="nav-item nav-item--config">
              <q-item-section avatar><q-icon name="settings" /></q-item-section>
              <q-item-section>Config. Cliente</q-item-section>
            </q-item>

            <div class="nav-group__label">Operación</div>
            <q-item clickable v-ripple to="/sedes"
              active-class="nav-item--active" class="nav-item nav-item--catalogo">
              <q-item-section avatar><q-icon name="store" /></q-item-section>
              <q-item-section>Sedes</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/resoluciones"
              active-class="nav-item--active" class="nav-item nav-item--catalogo">
              <q-item-section avatar><q-icon name="verified" /></q-item-section>
              <q-item-section>Resoluciones</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/terceros"
              active-class="nav-item--active" class="nav-item nav-item--catalogo">
              <q-item-section avatar><q-icon name="contacts" /></q-item-section>
              <q-item-section>Terceros</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/servicios"
              active-class="nav-item--active" class="nav-item nav-item--catalogo">
              <q-item-section avatar><q-icon name="sell" /></q-item-section>
              <q-item-section>Servicios</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/usuarios"
              active-class="nav-item--active" class="nav-item nav-item--catalogo">
              <q-item-section avatar><q-icon name="people" /></q-item-section>
              <q-item-section>Usuarios</q-item-section>
            </q-item>

            <div class="nav-group__label">Consulta</div>
            <q-item clickable v-ripple to="/facturas"
              active-class="nav-item--active" class="nav-item nav-item--readonly">
              <q-item-section avatar><q-icon name="receipt_long" /></q-item-section>
              <q-item-section>Facturas</q-item-section>
            </q-item>
            <q-item clickable v-ripple to="/notas"
              active-class="nav-item--active" class="nav-item nav-item--readonly">
              <q-item-section avatar><q-icon name="note" /></q-item-section>
              <q-item-section>Notas DB/CR</q-item-section>
            </q-item>
          </template>

          <template v-if="!isSuperadmin && companyCiaId">
            <q-separator spaced />

            <template v-if="isAdmin && canManageUsers">
              <div class="nav-group__label">Administración</div>
              <q-item clickable v-ripple to="/usuarios"
                active-class="nav-item--active" class="nav-item nav-item--catalogo">
                <q-item-section avatar><q-icon name="people" /></q-item-section>
                <q-item-section>Usuarios</q-item-section>
              </q-item>
            </template>

            <template v-if="isCompanyStaff">
              <div class="nav-group__label">Operación</div>
              <q-item clickable v-ripple to="/sedes"
                active-class="nav-item--active" class="nav-item nav-item--catalogo">
                <q-item-section avatar><q-icon name="store" /></q-item-section>
                <q-item-section>Sedes</q-item-section>
              </q-item>
              <q-item clickable v-ripple to="/resoluciones"
                active-class="nav-item--active" class="nav-item nav-item--catalogo">
                <q-item-section avatar><q-icon name="verified" /></q-item-section>
                <q-item-section>Resoluciones</q-item-section>
              </q-item>
              <q-item clickable v-ripple to="/terceros"
                active-class="nav-item--active" class="nav-item nav-item--catalogo">
                <q-item-section avatar><q-icon name="contacts" /></q-item-section>
                <q-item-section>Terceros</q-item-section>
              </q-item>
              <q-item clickable v-ripple to="/servicios"
                active-class="nav-item--active" class="nav-item nav-item--catalogo">
                <q-item-section avatar><q-icon name="sell" /></q-item-section>
                <q-item-section>Servicios</q-item-section>
              </q-item>
              <div class="nav-group__label">{{ isAdmin ? 'Consulta' : 'Facturación' }}</div>
              <q-item clickable v-ripple to="/facturas"
                active-class="nav-item--active" class="nav-item nav-item--catalogo">
                <q-item-section avatar><q-icon name="receipt_long" /></q-item-section>
                <q-item-section>Facturas</q-item-section>
              </q-item>
              <q-item clickable v-ripple to="/notas"
                active-class="nav-item--active" class="nav-item nav-item--catalogo">
                <q-item-section avatar><q-icon name="note" /></q-item-section>
                <q-item-section>Notas DB/CR</q-item-section>
              </q-item>
            </template>
          </template>
        </q-list>
      </q-scroll-area>
    </q-drawer>

    <q-page-container>
      <router-view v-slot="{ Component }">
        <component :is="Component" :selectedCia="activeCia" @select-cia="selectCia" />
      </router-view>
    </q-page-container>

    <AppDialog v-model="showChangePass" title="Cambiar Contraseña" subtitle="Actualice su clave de acceso" icon="lock_reset" compact min-width="420px">
      <q-form class="q-gutter-sm">
        <DialogSection>
          <q-input v-model="passForm.current" label="Contraseña actual *" outlined dense type="password"
            :rules="[v => !!v || 'Requerido']" />
          <q-input v-model="passForm.newPass" label="Nueva contraseña *" outlined dense type="password" class="q-mt-sm"
            :rules="[v => !!v || 'Requerido', v => v.length >= 6 || 'Mínimo 6 caracteres']" />
          <q-input v-model="passForm.confirm" label="Confirmar contraseña *" outlined dense type="password" class="q-mt-sm"
            :rules="[v => v === passForm.newPass || 'No coinciden']" />
        </DialogSection>
      </q-form>
      <template #actions>
        <q-btn flat icon="close" label="Cancelar" @click="showChangePass = false" />
        <q-btn color="primary" icon="check_circle" label="Cambiar" :loading="changingPass" @click="changePassword" unelevated />
      </template>
    </AppDialog>
  </q-layout>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch, provide } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useQuasar } from 'quasar';
import { useAuthStore } from 'src/stores/auth';
import { api } from 'src/boot/axios';
import { getSelectedCia, hasSelectedCia, setSelectedCia, clearSelectedCia } from 'src/utils/selectedCia';
import BannerCompanyInfo from 'src/components/ui/BannerCompanyInfo.vue';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const $q = useQuasar();
const leftDrawerOpen = ref(false);
const selectedCia = ref(getSelectedCia());

const user = computed(() => auth.user || {});
const userRol = computed(() => user.value.rol);
const isSuperadmin = computed(() => userRol.value === 'superadmin');
const isAdmin = computed(() => userRol.value === 'admin');
const canManageUsers = computed(() => !!user.value?.can_manage_users);
const isUsuario = computed(() => userRol.value === 'usuario');
const isCompanyStaff = computed(() => isAdmin.value || isUsuario.value);
const companyCiaId = computed(() => activeCia.value?.id || user.value.cia_id);

const activeCia = computed(() => {
  if (userRol.value !== 'superadmin') {
    return userCia.value;
  }
  return selectedCia.value || getSelectedCia();
});

const isDemoMode = computed(() => {
  const cia = activeCia.value;
  if (!cia) return false;
  return cia.send_to_dian !== true && cia.test_mode !== true;
});

const showDemoBanner = isDemoMode;

provide('empresaCia', activeCia);
provide('isDemoMode', isDemoMode);

const hasClientContext = computed(() => {
  if (isSuperadmin.value) return !!(selectedCia.value?.id || hasSelectedCia());
  return !!activeCia.value;
});

const rolColor = computed(() => ({
  superadmin: 'purple', admin: 'blue', usuario: 'teal',
}[userRol.value] || 'grey'));

const userCia = ref(null);

function selectCia(cia) {
  if (cia) {
    selectedCia.value = cia;
    setSelectedCia(cia);
  } else {
    selectedCia.value = null;
    clearSelectedCia();
  }
}

function clearClientSelection() {
  selectedCia.value = null;
  clearSelectedCia();
  router.push('/dashboard');
}

watch(() => route.path, (path) => {
  if (!isSuperadmin.value) return;
  if (path === '/dashboard') {
    selectedCia.value = null;
    clearSelectedCia();
    return;
  }
  const stored = getSelectedCia();
  if (stored) selectedCia.value = stored;
});

function handleLogout() {
  auth.logout();
  selectedCia.value = null;
  userCia.value = null;
  clearSelectedCia();
  router.push('/login');
}

const showChangePass = ref(false);
const changingPass = ref(false);
const passForm = ref({ current: '', newPass: '', confirm: '' });

async function changePassword() {
  if (!passForm.value.current || !passForm.value.newPass) {
    $q.notify({ type: 'warning', message: 'Llene todos los campos' });
    return;
  }
  if (passForm.value.newPass !== passForm.value.confirm) {
    $q.notify({ type: 'warning', message: 'Las contraseñas no coinciden' });
    return;
  }
  if (passForm.value.newPass.length < 6) {
    $q.notify({ type: 'warning', message: 'Mínimo 6 caracteres' });
    return;
  }
  changingPass.value = true;
  try {
    await api.put('/auth/change-password', {
      current_password: passForm.value.current,
      new_password: passForm.value.newPass,
    });
    $q.notify({ type: 'positive', message: 'Contraseña cambiada correctamente' });
    showChangePass.value = false;
    passForm.value = { current: '', newPass: '', confirm: '' };
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error al cambiar contraseña' });
  } finally {
    changingPass.value = false;
  }
}

function onSessionChanged() {
  if (!auth.token) {
    selectedCia.value = null;
    userCia.value = null;
    return;
  }
  selectedCia.value = getSelectedCia();
}

onMounted(async () => {
  window.addEventListener('sion:session-changed', onSessionChanged);

  if (userRol.value !== 'superadmin') {
    selectedCia.value = null;
    clearSelectedCia();
  }

  try {
    const { data } = await api.get('/auth/me');
    auth.updateUser({ ...auth.user, ...data });
  } catch (e) { /* ignore */ }

  if (user.value.cia_id && userRol.value !== 'superadmin') {
    try {
      const { data } = await api.get('/empresa');
      userCia.value = data;
    } catch (e) { /* ignore */ }
  }
});

onUnmounted(() => {
  window.removeEventListener('sion:session-changed', onSessionChanged);
});
</script>

<style scoped>
.sion-header {
  color: #fff;
}

.sion-toolbar {
  min-height: 52px;
  height: auto;
  padding-top: 6px;
  padding-bottom: 6px;
  align-items: center;
}
.sion-toolbar__title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 0.95rem;
  line-height: 1.25;
  overflow: visible;
  white-space: normal;
}

.sion-toolbar__brand-text {
  display: block;
  font-weight: 600;
  font-size: 0.82rem;
  letter-spacing: 0.01em;
  line-height: 1.25;
  white-space: normal;
  overflow: visible;
  word-break: normal;
}

.sion-toolbar__logo {
  height: 36px;
  width: auto;
  max-width: min(38vw, 200px);
  object-fit: contain;
  object-position: right center;
  flex-shrink: 0;
}

@media (min-width: 1024px) {
  .sion-toolbar__brand-text {
    font-size: 0.88rem;
    white-space: nowrap;
  }

  .sion-toolbar__logo {
    height: 40px;
    max-width: 220px;
  }
}

@media (max-width: 599px) {
  .sion-toolbar__brand-text {
    font-size: 0.68rem;
    line-height: 1.2;
  }

  .sion-toolbar__logo {
    height: 32px;
    max-width: 110px;
  }
}
</style>
