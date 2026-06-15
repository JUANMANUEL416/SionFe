<template>
  <div>
    <DialogSection title="Información general">
      <div class="row q-col-gutter-sm">
        <q-input v-model="form.codigo" label="Código *" outlined dense class="col-4" :rules="[v => !!v || 'Requerido']" />
        <q-input v-model="form.nombre" label="Nombre *" outlined dense class="col-8" :rules="[v => !!v || 'Requerido']" />
      </div>
    </DialogSection>
    <DialogSection title="Ubicación y contacto">
      <q-input v-model="form.direccion" label="Dirección" outlined dense />
      <div class="row q-col-gutter-sm q-mt-sm">
        <q-select v-model="form.departamento_codigo" :options="deptoOpts" label="Departamento" outlined dense
          emit-value map-options class="col-6" :loading="loadingDeptos" @update:model-value="$emit('depto-change', $event)" />
        <q-select v-model="form.ciudad_codigo" :options="mpioOpts" label="Municipio" outlined dense
          emit-value map-options class="col-6" :loading="loadingMpios" :disable="!form.departamento_codigo"
          @update:model-value="$emit('mpio-change', $event)" />
      </div>
      <div class="row q-col-gutter-sm">
        <q-input v-model="form.telefono" label="Teléfono" outlined dense class="col-6" />
        <q-input v-model="form.email" label="Email" outlined dense class="col-6" />
      </div>
    </DialogSection>
  </div>
</template>

<script setup>
const form = defineModel({ type: Object, required: true });

defineProps({
  deptoOpts: { type: Array, default: () => [] },
  mpioOpts: { type: Array, default: () => [] },
  loadingDeptos: { type: Boolean, default: false },
  loadingMpios: { type: Boolean, default: false },
});

defineEmits(['depto-change', 'mpio-change']);
</script>
