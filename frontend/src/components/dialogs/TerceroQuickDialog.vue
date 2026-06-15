<template>
  <AppDialog
    v-model="open"
    title="Nuevo cliente (tercero)"
    icon="person_add"
    compact
    min-width="640px"
    max-width="720px"
  >
    <q-form class="dialog-form-compact" @submit.prevent="$emit('save')">
      <TerceroFormFields
        v-model="form"
        mode="quick"
        :depto-opts="deptoOpts"
        :mpio-opts="mpioOpts"
        :loading-deptos="loadingDeptos"
        :loading-mpios="loadingMpios"
        @tipo-doc-change="$emit('tipo-doc-change', $event)"
        @documento-change="$emit('documento-change', $event)"
        @depto-change="$emit('depto-change', $event)"
        @mpio-change="$emit('mpio-change', $event)"
      />
    </q-form>
    <template #actions>
      <DialogFormActions
        create-label="Crear y usar"
        create-icon="person_add"
        :loading="saving"
        @cancel="open = false"
        @save="$emit('save')"
      />
    </template>
  </AppDialog>
</template>

<script setup>
import TerceroFormFields from 'src/components/forms/TerceroFormFields.vue';

const open = defineModel({ type: Boolean, default: false });
const form = defineModel('form', { type: Object, required: true });

defineProps({
  saving: { type: Boolean, default: false },
  deptoOpts: { type: Array, default: () => [] },
  mpioOpts: { type: Array, default: () => [] },
  loadingDeptos: { type: Boolean, default: false },
  loadingMpios: { type: Boolean, default: false },
});

defineEmits(['save', 'tipo-doc-change', 'documento-change', 'depto-change', 'mpio-change']);
</script>
