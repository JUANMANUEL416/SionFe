<template>
  <AppDialog
    v-model="open"
    :title="dialogTitle"
    icon="badge"
    compact
    min-width="740px"
    max-width="820px"
  >
    <q-form class="dialog-form-compact" @submit.prevent="$emit('save')">
      <TerceroFormFields
        v-model="form"
        mode="full"
        :depto-opts="deptoOpts"
        :mpio-opts="mpioOpts"
        :loading-deptos="loadingDeptos"
        :loading-mpios="loadingMpios"
        @tipo-doc-change="$emit('tipo-doc-change', $event)"
        @documento-change="$emit('documento-change', $event)"
        @depto-change="$emit('depto-change', $event)"
        @mpio-change="$emit('mpio-change', $event)"
        @filter-mpios="(val, update) => $emit('filter-mpios', val, update)"
      />
    </q-form>
    <template #actions>
      <DialogFormActions
        :editing="editing"
        :loading="saving"
        create-label="Crear"
        create-icon="person_add"
        @cancel="open = false"
        @save="$emit('save')"
      />
    </template>
  </AppDialog>
</template>

<script setup>
import { computed } from 'vue';
import TerceroFormFields from 'src/components/forms/TerceroFormFields.vue';

const open = defineModel({ type: Boolean, default: false });
const form = defineModel('form', { type: Object, required: true });

const props = defineProps({
  editing: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  deptoOpts: { type: Array, default: () => [] },
  mpioOpts: { type: Array, default: () => [] },
  loadingDeptos: { type: Boolean, default: false },
  loadingMpios: { type: Boolean, default: false },
});

defineEmits(['save', 'tipo-doc-change', 'documento-change', 'depto-change', 'mpio-change', 'filter-mpios']);

const dialogTitle = computed(() => `${props.editing ? 'Editar' : 'Nuevo'} Tercero`);
</script>
