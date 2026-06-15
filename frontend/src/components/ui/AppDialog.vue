<template>
  <q-dialog
    class="app-dialog"
    :class="{ 'app-dialog--compact': compact }"
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :persistent="persistent"
    :maximized="maximized"
  >
    <q-card class="app-dialog-card" :class="{ 'app-dialog-card--compact': compact }" :style="cardStyle">
      <q-card-section class="app-dialog-header">
        <q-icon v-if="icon" :name="icon" class="app-dialog-header__icon" />
        <div class="col">
          <div class="app-dialog-title">{{ title }}</div>
          <div v-if="subtitle" class="app-dialog-subtitle">{{ subtitle }}</div>
        </div>
        <q-btn v-if="closable" flat round dense icon="close" color="white" v-close-popup />
      </q-card-section>

      <q-card-section
        class="app-dialog-body"
        :class="{ 'app-dialog-body--scroll': scrollable }"
        :style="bodyStyle"
      >
        <slot />
      </q-card-section>

      <q-card-actions v-if="$slots.actions" class="app-dialog-actions" align="right">
        <slot name="actions" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  icon: { type: String, default: 'edit_note' },
  persistent: { type: Boolean, default: true },
  maximized: { type: Boolean, default: false },
  closable: { type: Boolean, default: true },
  compact: { type: Boolean, default: false },
  scrollable: { type: Boolean, default: false },
  minWidth: { type: String, default: '520px' },
  maxWidth: { type: String, default: '92vw' },
  maxBodyHeight: { type: String, default: '70vh' },
});

defineEmits(['update:modelValue']);

const cardStyle = computed(() => ({
  minWidth: props.minWidth,
  maxWidth: props.maxWidth,
}));

const bodyStyle = computed(() => (
  props.scrollable ? { maxHeight: props.maxBodyHeight } : {}
));
</script>
