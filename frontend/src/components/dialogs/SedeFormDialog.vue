<template>
  <AppDialog
    v-model="open"
    :title="dialogTitle"
    icon="storefront"
    compact
    min-width="520px"
  >
    <q-form class="q-gutter-sm" @submit.prevent="$emit('save')">
      <SedeFormFields
        v-model="form"
        :depto-opts="deptoOpts"
        :mpio-opts="mpioOpts"
        :loading-deptos="loadingDeptos"
        :loading-mpios="loadingMpios"
        @depto-change="$emit('depto-change', $event)"
        @mpio-change="$emit('mpio-change', $event)"
      />
    </q-form>
    <template #actions>
      <DialogFormActions
        :editing="editing"
        :loading="saving"
        create-icon="add_location_alt"
        @cancel="open = false"
        @save="$emit('save')"
      />
    </template>
  </AppDialog>
</template>

<script setup>
import { computed } from 'vue';
import SedeFormFields from 'src/components/forms/SedeFormFields.vue';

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

defineEmits(['save', 'depto-change', 'mpio-change']);

const dialogTitle = computed(() => `${props.editing ? 'Editar' : 'Nueva'} Sede`);
</script>
