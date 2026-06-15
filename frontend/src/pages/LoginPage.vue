<template>
  <q-layout>
    <q-page-container>
      <q-page class="login-page">
        <div class="login-page__layout">
          <div class="login-page__brand">
            <SionLogoAnimated />
            <div class="login-page__brand-tag">Facturación Electrónica DIAN</div>
          </div>

          <q-card class="login-card q-pa-none">
            <q-card-section class="login-card__header q-px-lg q-pt-lg q-pb-sm">
              <SionLogoAnimated class="login-card__logo" />
              <div class="login-card__product">Facturación Electrónica DIAN</div>
            </q-card-section>

            <q-card-section class="login-card__intro q-px-lg q-pt-none q-pb-sm">
              <p class="login-card__subtitle">Ingrese sus credenciales para continuar</p>
            </q-card-section>

            <q-card-section class="q-px-lg q-pb-lg">
              <q-form @submit.prevent="onLogin" class="q-gutter-md">
                <q-input v-model="email" label="Email" type="email" outlined dense
                  :rules="[v => !!v || 'Requerido']">
                  <template v-slot:prepend><q-icon name="email" /></template>
                </q-input>
                <q-input v-model="password" label="Contraseña" :type="showPass ? 'text' : 'password'" outlined dense
                  :rules="[v => !!v || 'Requerido']">
                  <template v-slot:prepend><q-icon name="lock" /></template>
                  <template v-slot:append>
                    <q-icon :name="showPass ? 'visibility_off' : 'visibility'" class="cursor-pointer" @click="showPass = !showPass" />
                  </template>
                </q-input>
                <q-btn type="submit" label="Ingresar" color="primary" icon="login" class="full-width" unelevated :loading="loading" />
              </q-form>
            </q-card-section>

            <q-card-section v-if="error" class="q-pt-none q-px-lg q-pb-lg">
              <q-banner dense rounded class="bg-negative text-white">
                <template v-slot:avatar><q-icon name="error_outline" color="white" /></template>
                {{ error }}
              </q-banner>
            </q-card-section>
          </q-card>
        </div>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from 'src/stores/auth';
import { clearSelectedCia } from 'src/utils/selectedCia';
import SionLogoAnimated from 'src/components/ui/SionLogoAnimated.vue';

const auth = useAuthStore();
const router = useRouter();
const email = ref('');
const password = ref('');
const showPass = ref(false);
const loading = ref(false);
const error = ref('');

async function onLogin() {
  loading.value = true;
  error.value = '';
  try {
    const { user } = await auth.login(email.value, password.value);
    clearSelectedCia();
    if (user.rol === 'superadmin') {
      router.push('/dashboard');
    } else if (user.rol === 'admin' && user.cia_id) {
      router.push(user.can_manage_users ? '/usuarios' : '/facturas');
    } else if (user.cia_id) {
      router.push('/facturas');
    } else {
      router.push('/dashboard');
    }
  } catch (err) {
    error.value = err.response?.data?.error || 'Error de conexión';
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page__layout {
  min-height: inherit;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 28px;
  padding: 24px 16px 32px;
}

.login-page__brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(100%, 360px);
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 16px;
  backdrop-filter: blur(6px);
}

.login-page__brand :deep(.sion-logo-animated) {
  width: 100%;
}

.login-page__brand :deep(.sion-logo-animated__name) {
  fill: #ffffff;
}

.login-page__brand :deep(.sion-logo-animated__tagline) {
  fill: #e8f4fc;
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.75px;
}

.login-page__brand :deep(.sion-logo-animated__line) {
  stroke: rgba(255, 255, 255, 0.55);
}

.login-page__brand :deep(.sion-logo-animated__circuit) {
  stroke: rgba(255, 255, 255, 0.45);
}

.login-page__brand :deep(.sion-logo-animated__node) {
  fill: rgba(255, 255, 255, 0.5);
}

.login-page__brand :deep(.sion-logo-animated__node--bright) {
  fill: rgba(255, 255, 255, 0.92);
}

.login-page__brand :deep(.sion-logo-animated__terminal) {
  fill: rgba(255, 255, 255, 0.55);
}

.login-page__brand :deep(.sion-logo-animated__divider) {
  stroke: rgba(255, 255, 255, 0.75);
}

.login-page__brand :deep(.sion-logo-animated__cube polygon:nth-child(1)) {
  fill: rgba(255, 255, 255, 0.92);
}

.login-page__brand :deep(.sion-logo-animated__cube polygon:nth-child(2)) {
  fill: rgba(200, 221, 240, 0.88);
}

.login-page__brand :deep(.sion-logo-animated__cube polygon:nth-child(3)) {
  fill: rgba(232, 243, 255, 0.92);
}

.login-page__brand-tag {
  margin-top: 10px;
  font-size: 0.82rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.88);
  text-align: center;
}

.login-card {
  width: min(100%, 440px);
}

.login-card__header {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.login-card__logo {
  width: min(100%, 320px);
}

.login-card__logo :deep(.sion-logo-animated) {
  width: 100%;
}

.login-card__product {
  margin-top: 10px;
  font-size: 0.82rem;
  color: #5a7a96;
  letter-spacing: 0.04em;
}

.login-card__intro {
  text-align: center;
}

.login-card__subtitle {
  margin: 0;
  font-size: 0.9rem;
  color: #64748b;
}

@media (min-width: 900px) {
  .login-page__layout {
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 48px;
    padding: 40px 32px;
  }

  .login-page__brand {
    width: min(42vw, 400px);
    flex-shrink: 0;
    align-items: flex-start;
    padding: 20px 22px;
  }

  .login-page__brand-tag {
    text-align: left;
  }
}
</style>
