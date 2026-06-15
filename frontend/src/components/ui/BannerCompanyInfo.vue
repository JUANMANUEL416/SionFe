<template>
  <div v-if="cia" class="banner-company-wrap">
    <div class="banner-company">
      <div class="banner-company__avatar">
        <img v-if="logoUrl" :src="logoUrl" :alt="cia.razon_social" />
        <q-icon v-else name="business" size="18px" />
      </div>
      <div class="banner-company__info">
        <div class="banner-company__name">{{ cia.razon_social }}</div>
        <div class="banner-company__meta">
          NIT {{ cia.nit }}<span v-if="cia.digito_verificacion">-{{ cia.digito_verificacion }}</span>
        </div>
      </div>
      <div class="banner-company__badges">
        <q-badge :color="cia.estado === 'activo' ? 'positive' : 'grey'" :label="cia.estado" />
        <q-badge v-if="isDemo" color="warning" text-color="dark" label="demostración" />
        <q-badge color="blue-grey-1" text-color="blue-grey-9" :label="cia.ambiente_dian || 'habilitacion'" />
      </div>
      <q-btn
        v-if="showClose"
        flat
        dense
        round
        icon="close"
        size="sm"
        class="banner-company__close"
        @click="$emit('close')"
      >
        <q-tooltip>Quitar selección de empresa</q-tooltip>
      </q-btn>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onUnmounted, computed } from 'vue';
import { fetchCiaLogoUrl, revokeCiaLogoUrl } from 'src/utils/ciaLogo';

const props = defineProps({
  cia: { type: Object, default: null },
  showClose: { type: Boolean, default: false },
});

defineEmits(['close']);

const isDemo = computed(() => props.cia?.send_to_dian !== true && props.cia?.test_mode !== true);

const logoUrl = ref(null);

watch(() => props.cia?.id, async (id) => {
  revokeCiaLogoUrl(logoUrl.value);
  logoUrl.value = null;
  if (!id) return;
  logoUrl.value = await fetchCiaLogoUrl();
}, { immediate: true });

onUnmounted(() => revokeCiaLogoUrl(logoUrl.value));
</script>

<style scoped>
.banner-company-wrap {
  padding: 2px 12px 5px;
}

.banner-company {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  min-width: 0;
  padding: 7px 12px;
  border-radius: 9px;
  background: linear-gradient(
    180deg,
    rgba(0, 0, 0, 0.14) 0%,
    rgba(255, 255, 255, 0.05) 55%,
    rgba(0, 0, 0, 0.08) 100%
  );
  border: 1px solid rgba(0, 0, 0, 0.14);
  border-bottom-color: rgba(255, 255, 255, 0.08);
  box-shadow:
    inset 0 2px 6px rgba(0, 0, 0, 0.22),
    inset 0 1px 1px rgba(0, 0, 0, 0.12),
    inset 0 -1px 0 rgba(255, 255, 255, 0.06);
}

.banner-company__avatar {
  width: 32px;
  height: 32px;
  border-radius: 7px;
  background: rgba(0, 0, 0, 0.12);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  color: rgba(255, 255, 255, 0.9);
}

.banner-company__avatar img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.banner-company__info {
  min-width: 0;
  flex: 1 1 10rem;
}

.banner-company__name {
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1.2;
  color: #fff;
  word-break: break-word;
}

.banner-company__meta {
  font-size: 0.72rem;
  line-height: 1.2;
  color: rgba(255, 255, 255, 0.82);
  margin-top: 2px;
}

.banner-company__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.banner-company__close {
  color: rgba(255, 255, 255, 0.88);
  margin-left: auto;
  flex-shrink: 0;
}

@media (max-width: 599px) {
  .banner-company-wrap {
    padding-left: 8px;
    padding-right: 8px;
  }

  .banner-company {
    padding: 7px 10px;
  }

  .banner-company__name {
    font-size: 0.8rem;
  }
}
</style>
