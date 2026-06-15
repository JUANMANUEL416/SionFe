<template>
  <div>
    <DialogSection v-if="mode === 'full'" title="Datos del ítem">
      <div class="row q-col-gutter-sm">
        <q-input v-model="form.codigo" label="Código *" outlined dense class="col-4" :rules="[v => !!v || 'Requerido']" />
        <q-select v-model="form.tipo" :options="servicioTipoOptions" label="Tipo *" outlined dense emit-value map-options class="col-4" />
        <q-input v-model="form.unidad_medida" label="Unidad" outlined dense class="col-4" />
      </div>
      <q-input v-model="form.descripcion" label="Descripción *" outlined dense type="textarea" autogrow class="q-mt-sm" :rules="[v => !!v || 'Requerido']" />
      <div class="row q-col-gutter-sm q-mt-sm">
        <q-input v-model.number="form.precio_unitario" label="Precio unitario *" outlined dense type="number" :step="mode === 'full' ? '0.01' : undefined" class="col-4" :rules="[v => v >= 0 || 'Inválido']" />
        <q-input v-model.number="form.iva_porcentaje" label="IVA %" outlined dense type="number" :step="mode === 'full' ? '0.01' : undefined" class="col-4" />
        <q-input v-if="mode === 'full'" v-model.number="form.ico_porcentaje" label="INC %" outlined dense type="number" step="0.01" class="col-4" />
      </div>
    </DialogSection>

    <div v-else class="row q-col-gutter-sm">
      <q-input v-model="form.codigo" label="Código *" outlined dense class="col-4" :rules="[v => !!v || 'Requerido']" />
      <q-select v-model="form.tipo" :options="servicioTipoOptions" label="Tipo" outlined dense emit-value map-options class="col-4" />
      <q-input v-model="form.unidad_medida" label="Unidad" outlined dense class="col-4" />
      <q-input v-model="form.descripcion" label="Descripción *" outlined dense class="col-12" :rules="[v => !!v || 'Requerido']" />
      <q-input v-model.number="form.precio_unitario" label="Precio unitario *" outlined dense type="number" class="col-6" />
      <q-input v-model.number="form.iva_porcentaje" label="IVA %" outlined dense type="number" class="col-6" />
    </div>

    <DialogSection v-if="mode === 'full'" title="Codificación estándar">
      <div class="row q-col-gutter-sm">
        <q-input v-model="form.codigo_estandar" label="Código estándar (UNSPSC)" outlined dense class="col-8" />
        <q-input v-model="form.tipo_codigo_estandar" label="Tipo cód." outlined dense class="col-4" />
      </div>
    </DialogSection>
  </div>
</template>

<script setup>
import { servicioTipoOptions } from 'src/utils/catalogOptions';

const form = defineModel({ type: Object, required: true });

defineProps({
  mode: { type: String, default: 'full', validator: (v) => ['full', 'quick'].includes(v) },
});
</script>
