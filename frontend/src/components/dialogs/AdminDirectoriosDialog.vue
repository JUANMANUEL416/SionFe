<template>
  <AppDialog
    v-model="open"
    title="Directorios del cliente"
    subtitle="Rutas de XML, certificados y archivos"
    icon="folder_open"
    min-width="520px"
    scrollable
  >
    <div v-if="dirStatus" class="row q-col-gutter-sm">
      <div v-for="(exists, dir) in dirStatus.dirs" :key="dir" class="col-12 col-sm-6">
        <q-icon :name="exists ? 'check_circle' : 'cancel'" :color="exists ? 'positive' : 'negative'" class="q-mr-xs" />
        <code>{{ dir }}</code>
      </div>
    </div>
    <div v-else class="text-grey text-center q-pa-md">Sin información de directorios</div>

    <q-btn class="q-mt-md full-width" color="primary" icon="create_new_folder" label="Crear/Verificar directorios"
      :loading="creating" unelevated @click="$emit('create')" />

    <template #actions>
      <q-btn flat label="Cerrar" v-close-popup />
    </template>
  </AppDialog>
</template>

<script setup>
const open = defineModel({ type: Boolean, default: false });

defineProps({
  dirStatus: { type: Object, default: null },
  creating: { type: Boolean, default: false },
});

defineEmits(['create']);
</script>
