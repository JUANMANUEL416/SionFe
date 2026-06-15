<template>
  <div class="row q-col-gutter-sm">
    <template v-if="mode === 'full'">
      <q-select v-model="form.tipo" :options="terceroTipoOptions" label="Tipo *" outlined dense emit-value map-options class="col-4" />
      <q-select v-model="form.tipo_documento" :options="terceroTipoDocOptions" label="Tipo doc. *" outlined dense emit-value map-options class="col-4"
        @update:model-value="$emit('tipo-doc-change', $event)" />
      <q-select v-model="form.tipo_persona" :options="terceroTipoPersonaOptions" label="Persona" outlined dense emit-value map-options class="col-4" />
    </template>
    <template v-else>
      <q-select v-model="form.tipo_documento" :options="terceroTipoDocClienteOptions" label="Tipo doc. *"
        outlined dense emit-value map-options class="col-4" @update:model-value="$emit('tipo-doc-change', $event)" />
    </template>

    <q-input v-model="form.numero_documento" label="Número documento *" outlined dense :class="mode === 'full' ? 'col-7' : 'col-5'"
      :rules="[v => !!v || 'Requerido']" @update:model-value="$emit('documento-change', $event)" />
    <q-input v-model="form.dv" label="DV" outlined dense maxlength="1" :class="mode === 'full' ? 'col-2' : 'col-3'"
      :readonly="requiereDvDoc" :hint="requiereDvDoc ? 'Auto' : ''" />
    <q-input v-model="form.razon_social" label="Razón social / Nombre *" outlined dense class="col-12"
      :rules="[v => !!v || 'Requerido']" />

    <template v-if="mode === 'full'">
      <q-input v-model="form.nombre_comercial" label="Nombre comercial" outlined dense class="col-6" />
      <q-select v-model="form.regimen" :options="regimenOptions" label="Régimen (49) *"
        outlined dense emit-value map-options class="col-6" :rules="[v => !!v || 'Requerido']" />
      <q-select v-model="form.responsabilidad_fiscal" :options="respFiscalOptions"
        label="Resp. fiscal (48) *" outlined dense emit-value map-options class="col-12"
        :rules="[v => !!v || 'Requerido']" />
    </template>

    <q-input v-model="form.direccion" label="Dirección" outlined dense class="col-12" />
    <q-select v-model="form.departamento_codigo" :options="deptoOpts" :label="mode === 'full' ? 'Departamento *' : 'Departamento'" outlined dense
      emit-value map-options class="col-6" :loading="loadingDeptos" :use-input="mode === 'full'" :input-debounce="mode === 'full' ? 200 : 0"
      @update:model-value="$emit('depto-change', $event)" />
    <q-select v-model="form.ciudad_codigo" :options="mpioOpts" :label="mode === 'full' ? 'Municipio *' : 'Municipio'" outlined dense
      emit-value map-options class="col-6" :loading="loadingMpios" :disable="!form.departamento_codigo"
      :use-input="mode === 'full'" :input-debounce="mode === 'full' ? 200 : 0"
      @filter="(val, update) => $emit('filter-mpios', val, update)"
      @update:model-value="$emit('mpio-change', $event)" />
    <q-input v-model="form.telefono" label="Teléfono" outlined dense class="col-6" />
    <q-input v-model="form.email" label="Email" outlined dense class="col-6" />
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { requiereDv } from 'src/utils/nitDv';
import { regimenOptions, responsabilidadFiscalOptions } from 'src/utils/dianCatalogos';
import {
  terceroTipoOptions, terceroTipoDocOptions, terceroTipoDocClienteOptions, terceroTipoPersonaOptions,
} from 'src/utils/catalogOptions';

const form = defineModel({ type: Object, required: true });

defineProps({
  mode: { type: String, default: 'full', validator: (v) => ['full', 'quick'].includes(v) },
  deptoOpts: { type: Array, default: () => [] },
  mpioOpts: { type: Array, default: () => [] },
  loadingDeptos: { type: Boolean, default: false },
  loadingMpios: { type: Boolean, default: false },
});

defineEmits(['tipo-doc-change', 'documento-change', 'depto-change', 'mpio-change', 'filter-mpios']);

const respFiscalOptions = responsabilidadFiscalOptions;

const requiereDvDoc = computed(() => requiereDv(form.value.tipo_documento));
</script>
