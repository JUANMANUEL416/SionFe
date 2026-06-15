<template>
  <q-btn flat icon="close" label="Cancelar" @click="$emit('cancel')" />
  <q-btn
    color="primary"
    :icon="editing ? saveIcon : createIcon"
    :label="editing ? saveLabel : createLabel"
    :loading="loading"
    unelevated
    @click="$emit('save')"
  />
</template>

<script setup>
defineProps({
  editing: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  createLabel: { type: String, default: 'Crear' },
  saveLabel: { type: String, default: 'Guardar' },
  createIcon: { type: String, default: 'add' },
  saveIcon: { type: String, default: 'save' },
});

defineEmits(['cancel', 'save']);
</script>
