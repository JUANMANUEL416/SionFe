<template>
  <AppDialog
    v-model="open"
    title="Editar configuración de correo"
    subtitle="SMTP para envío automático de facturas"
    icon="mail"
    scrollable
    min-width="560px"
  >
    <q-form class="q-gutter-sm" @submit.prevent="$emit('save')">
      <div class="row q-col-gutter-sm">
        <div class="col-8">
          <q-input v-model="form.smtp_host" label="SMTP Host" outlined dense />
        </div>
        <div class="col-4">
          <q-input v-model.number="form.smtp_port" label="Puerto" outlined dense type="number" />
        </div>
      </div>
      <div class="row q-col-gutter-sm">
        <div class="col-6">
          <q-input v-model="form.smtp_user" label="Usuario SMTP" outlined dense />
        </div>
        <div class="col-6">
          <q-input v-model="form.smtp_password" label="Contraseña SMTP" outlined dense type="password"
            hint="Deje vacío para mantener la actual" />
        </div>
      </div>
      <div class="row q-col-gutter-sm">
        <div class="col-6">
          <q-input v-model="form.from_email" label="Email remitente" outlined dense />
        </div>
        <div class="col-6">
          <q-input v-model="form.from_name" label="Nombre remitente" outlined dense />
        </div>
      </div>
      <q-toggle v-model="form.smtp_secure" label="Conexión segura (SSL/TLS)" />
      <q-toggle v-model="form.activo" label="Envío de correo activo" />
    </q-form>
    <template #actions>
      <q-btn outline color="teal" icon="send" label="Enviar prueba" :loading="testingEmail"
        @click="$emit('test')" />
      <DialogFormActions editing :loading="saving" @cancel="open = false" @save="$emit('save')" />
    </template>
  </AppDialog>
</template>

<script setup>
const open = defineModel({ type: Boolean, default: false });
const form = defineModel('form', { type: Object, required: true });

defineProps({
  saving: { type: Boolean, default: false },
  testingEmail: { type: Boolean, default: false },
});

defineEmits(['save', 'test']);
</script>
