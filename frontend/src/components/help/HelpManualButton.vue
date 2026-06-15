<template>
  <q-btn
    flat
    dense
    round
    color="primary"
    icon="help_outline"
    :aria-label="label"
    @click="open = true"
  >
    <q-tooltip>{{ label }}</q-tooltip>
  </q-btn>

  <HelpManualDialog
    v-model="open"
    :manual-id="manualId"
    :section-id="sectionId"
  />
</template>

<script setup>
import { ref } from 'vue';
import HelpManualDialog from './HelpManualDialog.vue';

defineProps({
  manualId: { type: String, required: true },
  sectionId: { type: String, default: '' },
  label: { type: String, default: 'Ayuda' },
});

const open = ref(false);
</script>
