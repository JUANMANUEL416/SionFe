<template>
  <AppDialog
    v-model="open"
    title="Editar logo y formatos"
    subtitle="Apariencia de facturas y notas"
    icon="palette"
    scrollable
    min-width="560px"
  >
    <q-form class="q-gutter-md" @submit.prevent="$emit('save')">
      <DialogSection title="Logo del cliente">
        <div class="flex flex-center bg-grey-2 rounded-borders q-pa-md" style="min-height: 120px">
          <img v-if="logoUrl" :src="logoUrl" alt="Logo" style="max-height: 100px; max-width: 100%" />
          <div v-else class="text-grey text-center">
            <q-icon name="image" size="40px" />
            <div class="text-caption q-mt-sm">Sin logo</div>
          </div>
        </div>
        <q-btn class="q-mt-sm" outline color="primary" icon="upload" label="Subir logo"
          @click="$refs.logoInput.click()" />
        <input ref="logoInput" type="file" accept=".png,.jpg,.jpeg,.webp,.svg,.gif" style="display:none"
          @change="e => $emit('upload-logo', e)" />
        <div class="text-caption text-grey q-mt-xs">PNG, JPG, WEBP o SVG. Máx. recomendado 500x200 px.</div>
      </DialogSection>

      <DialogSection title="Formatos de impresión">
        <q-select v-model="form.formato_factura" :options="formatoOptions" label="Formato de factura"
          outlined dense emit-value map-options />
        <div v-if="form.formato_factura === 'personalizado'" class="row items-center q-gutter-sm q-mt-sm">
          <q-btn outline color="primary" icon="upload" label="Subir plantilla factura"
            @click="$refs.formatoFacturaInput.click()" />
          <span v-if="formatoFacturaPath" class="text-caption text-positive">
            {{ formatFileName(formatoFacturaPath) }}
          </span>
          <input ref="formatoFacturaInput" type="file" accept=".html,.htm,.pdf" style="display:none"
            @change="e => $emit('upload-formato', e, 'factura')" />
        </div>

        <q-select v-model="form.formato_nota_credito" :options="formatoOptions" label="Formato de nota crédito"
          outlined dense emit-value map-options class="q-mt-md" />
        <div v-if="form.formato_nota_credito === 'personalizado'" class="row items-center q-gutter-sm q-mt-sm">
          <q-btn outline color="primary" icon="upload" label="Subir plantilla nota crédito"
            @click="$refs.formatoNotaInput.click()" />
          <span v-if="formatoNotaPath" class="text-caption text-positive">
            {{ formatFileName(formatoNotaPath) }}
          </span>
          <input ref="formatoNotaInput" type="file" accept=".html,.htm,.pdf" style="display:none"
            @change="e => $emit('upload-formato', e, 'nota_credito')" />
        </div>
      </DialogSection>
    </q-form>
    <template #actions>
      <DialogFormActions editing :loading="saving" @cancel="open = false" @save="$emit('save')" />
    </template>
  </AppDialog>
</template>

<script setup>
const open = defineModel({ type: Boolean, default: false });
const form = defineModel('form', { type: Object, required: true });

defineProps({
  saving: { type: Boolean, default: false },
  logoUrl: { type: String, default: null },
  formatoOptions: { type: Array, default: () => [] },
  formatoFacturaPath: { type: String, default: '' },
  formatoNotaPath: { type: String, default: '' },
});

defineEmits(['save', 'upload-logo', 'upload-formato']);

function formatFileName(filePath) {
  if (!filePath) return '';
  return filePath.split(/[/\\]/).pop();
}
</script>
