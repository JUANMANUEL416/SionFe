<template>
  <AppDialog
    v-model="open"
    title="Editar configuración DIAN"
    subtitle="ID Software, PIN y certificado digital"
    icon="verified_user"
    scrollable
    min-width="640px"
  >
    <q-form class="q-gutter-sm" @submit.prevent="$emit('save')">
      <div class="row q-col-gutter-sm">
        <q-input v-model="form.software_id" label="ID Software (DIAN)" outlined dense class="col-12 col-md-6"
          hint="UUID asignado al registrar el software en la DIAN" />
        <q-input v-model="form.clave_tecnica" label="PIN del Software (DIAN)" outlined dense
          class="col-12 col-md-3" hint="PIN numérico del portal DIAN (huella SSC)" />
        <q-input v-model="form.test_set_id" label="TestSetId (habilitación)" outlined dense
          class="col-12 col-md-3" hint="Solo si envía por lote (DIAN_USE_TEST_SET=true)" />
      </div>
      <q-input v-model="form.cert_password" label="Contraseña del certificado .pfx" outlined dense
        type="password" autocomplete="new-password"
        hint="Deje vacío para mantener la actual. Se vacía al guardar por seguridad." />
      <div v-if="certArchivo" class="text-caption text-grey">
        Archivo actual: {{ certArchivo }}
      </div>
      <div class="row q-col-gutter-sm items-center">
        <q-select v-model="form.ambiente_dian" :options="['habilitacion', 'produccion']"
          label="Ambiente DIAN" outlined dense class="col-12 col-sm-4" />
        <div class="col-12 col-sm-4">
          <q-toggle v-model="form.test_mode" label="Modo prueba (sin firma)" />
          <div class="text-caption text-grey">Solo desarrollo: XML sin firmar</div>
        </div>
        <div class="col-12 col-sm-4">
          <q-toggle v-model="form.send_to_dian" label="Enviar a DIAN real" />
          <div class="text-caption text-grey">Desactivado = demostración y capacitación</div>
        </div>
      </div>
    </q-form>
    <template #actions>
      <q-btn outline color="primary" icon="science" label="Probar certificado" :loading="testingCert"
        @click="$emit('test-cert')" />
      <DialogFormActions editing :loading="saving" @cancel="open = false" @save="$emit('save')" />
    </template>
  </AppDialog>
</template>

<script setup>
const open = defineModel({ type: Boolean, default: false });
const form = defineModel('form', { type: Object, required: true });

defineProps({
  saving: { type: Boolean, default: false },
  testingCert: { type: Boolean, default: false },
  certArchivo: { type: String, default: '' },
});

defineEmits(['save', 'test-cert']);
</script>
