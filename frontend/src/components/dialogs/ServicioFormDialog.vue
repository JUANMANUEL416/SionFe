<template>
  <AppDialog
    v-model="open"
    :title="dialogTitle"
    icon="inventory_2"
    :compact="mode === 'quick'"
    :min-width="mode === 'quick' ? '520px' : '620px'"
    :max-width="mode === 'quick' ? '640px' : undefined"
  >
    <q-form :class="mode === 'quick' ? 'dialog-form-compact' : 'q-gutter-sm'" @submit.prevent="$emit('save')">
      <ServicioFormFields v-model="form" :mode="mode" />
    </q-form>
    <template #actions>
      <DialogFormActions
        :editing="editing"
        :loading="saving"
        :create-label="mode === 'quick' ? 'Crear y agregar' : 'Crear'"
        :create-icon="mode === 'quick' ? 'playlist_add' : 'add_shopping_cart'"
        @cancel="open = false"
        @save="$emit('save')"
      />
    </template>
  </AppDialog>
</template>

<script setup>
import { computed } from 'vue';
import ServicioFormFields from 'src/components/forms/ServicioFormFields.vue';

const open = defineModel({ type: Boolean, default: false });
const form = defineModel('form', { type: Object, required: true });

const props = defineProps({
  mode: { type: String, default: 'full', validator: (v) => ['full', 'quick'].includes(v) },
  editing: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
});

defineEmits(['save']);

const dialogTitle = computed(() => {
  if (props.mode === 'quick') return 'Nuevo servicio / producto';
  return `${props.editing ? 'Editar' : 'Nuevo'} Servicio`;
});
</script>
