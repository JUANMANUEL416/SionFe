<template>
  <AppDialog
    v-model="open"
    title="Gestionar certificados"
    subtitle="Certificado digital .pfx para firma DIAN"
    icon="security"
    min-width="480px"
  >
    <q-list bordered separator v-if="certificados.length">
      <q-item v-for="cert in certificados" :key="cert.nombre">
        <q-item-section avatar><q-icon name="security" color="orange" /></q-item-section>
        <q-item-section>
          <q-item-label>{{ cert.nombre }}</q-item-label>
          <q-item-label caption>
            {{ (cert.tamano / 1024).toFixed(1) }} KB — {{ new Date(cert.modificado).toLocaleDateString('es-CO') }}
          </q-item-label>
        </q-item-section>
      </q-item>
    </q-list>
    <div v-else class="text-grey text-center q-pa-md">No hay certificados cargados</div>

    <q-btn class="q-mt-md full-width" color="primary" icon="upload" label="Subir certificado .pfx"
      @click="$refs.certInput.click()" />
    <input ref="certInput" type="file" accept=".p12,.pfx" style="display:none"
      @change="e => $emit('upload', e)" />
    <div class="text-caption text-grey q-mt-xs">Formato .pfx o .p12</div>

    <template #actions>
      <q-btn flat label="Cerrar" v-close-popup />
    </template>
  </AppDialog>
</template>

<script setup>
const open = defineModel({ type: Boolean, default: false });

defineProps({
  certificados: { type: Array, default: () => [] },
});

defineEmits(['upload']);
</script>
