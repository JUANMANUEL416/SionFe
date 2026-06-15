<template>
  <div v-if="cia" class="selected-client-card">
    <div class="selected-client-card__top">
      <div class="selected-client-card__avatar">
        <img v-if="logoUrl" :src="logoUrl" :alt="cia.razon_social" />
        <q-icon v-else name="business" size="20px" />
      </div>
      <div class="selected-client-card__info">
        <div class="selected-client-card__name">{{ cia.razon_social }}</div>
        <div class="selected-client-card__nit">
          NIT {{ cia.nit }}<span v-if="cia.digito_verificacion">-{{ cia.digito_verificacion }}</span>
        </div>
      </div>
      <q-btn v-if="showClose" flat dense round icon="close" size="sm" class="selected-client-card__close"
        @click="$emit('close')">
        <q-tooltip>Quitar selección</q-tooltip>
      </q-btn>
    </div>
    <div class="selected-client-card__badges">
      <q-badge :color="cia.estado === 'activo' ? 'positive' : 'grey'" :label="cia.estado" />
      <q-badge v-if="isDemo" color="warning" text-color="dark" label="demostración" />
      <q-badge color="blue-grey-3" text-color="blue-grey-9" outline :label="cia.ambiente_dian || 'habilitacion'" />
    </div>
    <div v-if="compactActions" class="selected-client-card__actions">
      <q-btn flat dense no-caps size="sm" color="primary" icon="settings" label="Configurar"
        :to="`/admin/config`" />
      <q-btn flat dense no-caps size="sm" color="grey-8" icon="dashboard" label="Panel"
        to="/admin" />
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onUnmounted, computed } from 'vue';
import { fetchCiaLogoUrl, revokeCiaLogoUrl } from 'src/utils/ciaLogo';

const props = defineProps({
  cia: { type: Object, default: null },
  showClose: { type: Boolean, default: true },
  compactActions: { type: Boolean, default: true },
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
.selected-client-card {
  margin: 8px 10px 12px;
  padding: 12px;
  border-radius: 12px;
  background: linear-gradient(145deg, #1e3a5f 0%, #1565c0 100%);
  color: #fff;
  box-shadow: 0 6px 18px rgba(21, 101, 192, 0.25);
}

.selected-client-card__top {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.selected-client-card__avatar {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.selected-client-card__avatar img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.selected-client-card__info {
  flex: 1;
  min-width: 0;
}

.selected-client-card__name {
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.25;
  word-break: break-word;
}

.selected-client-card__nit {
  font-size: 0.68rem;
  opacity: 0.85;
  margin-top: 2px;
}

.selected-client-card__close {
  color: rgba(255, 255, 255, 0.85);
  margin: -4px -4px 0 0;
}

.selected-client-card__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.selected-client-card__actions {
  display: flex;
  gap: 4px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.15);
}

.selected-client-card__actions .q-btn {
  color: rgba(255, 255, 255, 0.92);
}
</style>
