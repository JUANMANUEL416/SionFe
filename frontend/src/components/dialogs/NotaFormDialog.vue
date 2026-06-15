<template>
  <AppDialog
    v-model="open"
    :title="dialogTitle"
    icon="note_add"
    compact
    min-width="860px"
    max-width="960px"
  >
    <q-form class="nota-form dialog-form-compact" @submit.prevent="$emit('save')">
      <div class="dialog-section nota-form__shell">
        <div class="row q-col-gutter-xs items-end">
          <div class="col-12 col-sm-4">
            <q-select
              v-model="form.tipo"
              :options="tipoOpts"
              label="Tipo de nota *"
              outlined
              dense
              hide-bottom-space
              emit-value
              map-options
              :disable="isEdit"
              :rules="[v => !!v || 'Requerido']"
              @update:model-value="onTipoChange"
            />
          </div>
          <div class="col-12 col-sm-8">
            <q-select
              v-model="form.factura_ref_id"
              :options="facturaOptsFiltradas"
              label="Factura de referencia *"
              outlined
              dense
              hide-bottom-space
              emit-value
              map-options
              :disable="isEdit"
              :loading="loadingFacturas"
              :rules="[v => !!v || 'Requerido']"
              @update:model-value="$emit('factura-change', $event)"
            />
          </div>
        </div>

        <q-linear-progress v-if="loadingRef" indeterminate class="q-mt-xs" />

        <template v-if="refInfo && !loadingRef">
          <div class="nota-form__refbar q-mt-sm">
            <div v-for="item in refItems" :key="item.label" class="nota-form__ref-item">
              <span class="nota-form__ref-label">{{ item.label }}</span>
              <span class="nota-form__ref-value">{{ item.value }}</span>
            </div>
            <div class="nota-form__ref-item nota-form__ref-item--numero">
              <span class="nota-form__ref-label">Número nota</span>
              <span v-if="refInfo.consecutivo" class="nota-form__numero">{{ refInfo.consecutivo.numero_completo }}</span>
              <span v-else class="nota-form__ref-value text-grey">—</span>
            </div>
          </div>

          <div class="row q-col-gutter-xs items-end q-mt-sm">
            <div class="col-12 col-md-5">
              <q-select
                v-model="form.concepto_correccion"
                :options="conceptoOpts"
                label="Concepto de corrección *"
                outlined
                dense
                hide-bottom-space
                emit-value
                map-options
                :rules="[v => !!v || 'Requerido']"
                @update:model-value="onConceptoChange"
              />
            </div>
            <div class="col-4 col-md-2">
              <q-input
                v-model.number="form.subtotal"
                label="Subtotal"
                type="number"
                step="0.01"
                min="0"
                outlined
                dense
                hide-bottom-space
                :disable="subtotalIvaReadonly"
                @update:model-value="onSubtotalChange"
              />
            </div>
            <div class="col-4 col-md-2">
              <q-input
                v-model.number="form.total_iva"
                label="IVA"
                type="number"
                step="0.01"
                min="0"
                outlined
                dense
                hide-bottom-space
                :disable="subtotalIvaReadonly"
                @update:model-value="onIvaChange"
              />
            </div>
            <div class="col-4 col-md-3">
              <q-input
                v-model.number="form.total_nota"
                label="Total nota *"
                type="number"
                step="0.01"
                min="0"
                outlined
                dense
                hide-bottom-space
                :disable="valoresBloqueados"
                @update:model-value="onTotalNotaChange"
              />
            </div>
          </div>

          <div
            v-if="valoresBloqueados || esCredito"
            class="nota-form__hint"
            :class="valoresBloqueados ? 'text-orange-8' : 'text-grey-7'"
          >
            <template v-if="valoresBloqueados">Anulación: valores fijos de la factura.</template>
            <template v-else-if="ivaAutomatico">
              IVA calculado automáticamente ({{ tasaIvaLabel }}%) según el total a descontar.
              Saldo disponible: <strong>{{ formatMoney(saldoDisponible) }}</strong>
            </template>
            <template v-else-if="esCredito">
              Saldo disponible: <strong>{{ formatMoney(saldoDisponible) }}</strong>
            </template>
          </div>

          <div class="row q-col-gutter-xs items-end q-mt-xs">
            <div class="col-12 col-md-6">
              <q-input
                v-model="form.descripcion_motivo"
                label="Descripción del motivo"
                outlined
                dense
                hide-bottom-space
              />
            </div>
            <div class="col-12 col-md-6">
              <q-input
                v-model="form.observaciones"
                label="Observaciones"
                outlined
                dense
                hide-bottom-space
              />
            </div>
          </div>
        </template>
      </div>
    </q-form>

    <template #actions>
      <q-btn flat icon="close" label="Cancelar" v-close-popup />
      <q-btn
        color="primary"
        icon="save"
        :label="saveLabel"
        :loading="saving"
        :disable="!canSave"
        unelevated
        @click="$emit('save')"
      />
    </template>
  </AppDialog>
</template>

<script setup>
import { computed, watch } from 'vue';
import {
  TIPO_NOTA_OPTS,
  conceptosPorTipo,
  esNotaCredito,
  facturaTieneIva,
  tasaIvaEfectivaFactura,
  calcularValoresNotaDesdeFactura,
} from 'src/utils/notaConceptos';

const open = defineModel({ type: Boolean, default: false });
const form = defineModel('form', { type: Object, required: true });

const props = defineProps({
  saving: { type: Boolean, default: false },
  editingId: { type: [Number, String], default: null },
  facturaOpts: { type: Array, default: () => [] },
  refInfo: { type: Object, default: null },
  loadingFacturas: { type: Boolean, default: false },
  loadingRef: { type: Boolean, default: false },
});

const emit = defineEmits(['save', 'factura-change', 'tipo-change']);

const tipoOpts = TIPO_NOTA_OPTS;
const isEdit = computed(() => !!props.editingId);
const esCredito = computed(() => esNotaCredito(form.value.tipo));
const dialogTitle = computed(() => {
  const tipo = form.value.tipo === '92' ? 'Débito' : 'Crédito';
  return isEdit.value ? `Editar Nota ${tipo}` : `Nueva Nota ${tipo}`;
});
const saveLabel = computed(() => {
  if (isEdit.value) return 'Guardar cambios';
  return form.value.tipo === '92' ? 'Crear nota débito' : 'Crear nota crédito';
});
const canSave = computed(() => !!props.refInfo && !props.loadingRef && (isEdit.value || !!props.refInfo.consecutivo));
const conceptoOpts = computed(() => conceptosPorTipo(form.value.tipo));
const valoresBloqueados = computed(() => esCredito.value && form.value.concepto_correccion === '2');
const saldoDisponible = computed(() => Number(props.refInfo?.factura?.saldo_disponible || 0));
const facturaRef = computed(() => props.refInfo?.factura || null);
const ivaAutomatico = computed(() => esCredito.value && !valoresBloqueados.value && facturaTieneIva(facturaRef.value));
const subtotalIvaReadonly = computed(() => valoresBloqueados.value || ivaAutomatico.value);
const tasaIvaLabel = computed(() => {
  const tasa = tasaIvaEfectivaFactura(facturaRef.value);
  return Number.isInteger(tasa) ? String(tasa) : tasa.toFixed(2);
});

const facturaOptsFiltradas = computed(() => {
  if (esCredito.value) {
    return props.facturaOpts.filter(
      (f) => f.saldo > 0 || (isEdit.value && f.value === form.value.factura_ref_id)
    );
  }
  return props.facturaOpts;
});

const refItems = computed(() => {
  const f = props.refInfo?.factura;
  if (!f) return [];
  const items = [
    { label: 'Factura', value: f.numero_completo },
    { label: 'Cliente', value: f.cliente_razon_social },
    { label: 'Total', value: formatMoney(f.total_factura) },
  ];
  if (esCredito.value) {
    items.push(
      { label: 'Aplicado NC', value: formatMoney(f.total_notas_credito) },
      { label: 'Saldo', value: formatMoney(f.saldo_disponible) }
    );
  }
  return items;
});

function formatMoney(val) {
  const n = Number(val || 0);
  return n.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
}

function onTipoChange(tipo) {
  const permitidos = conceptosPorTipo(tipo).map((o) => o.value);
  if (!permitidos.includes(form.value.concepto_correccion)) {
    form.value.concepto_correccion = permitidos[0];
  }
  if (tipo === '92' && form.value.concepto_correccion === '2') {
    form.value.concepto_correccion = permitidos[0];
  }
  form.value.factura_ref_id = null;
  emit('tipo-change', tipo);
}

function onConceptoChange(val) {
  if (val === '2' && esCredito.value && props.refInfo?.valores_anulacion) {
    const v = props.refInfo.valores_anulacion;
    form.value.subtotal = v.subtotal;
    form.value.total_iva = v.total_iva;
    form.value.total_nota = v.total_nota;
    if (!form.value.descripcion_motivo) {
      form.value.descripcion_motivo = `Anulación de factura ${props.refInfo.factura?.numero_completo || ''}`;
    }
  } else {
    form.value.subtotal = 0;
    form.value.total_iva = 0;
    form.value.total_nota = 0;
  }
}

function aplicarIvaAutomatico() {
  if (!ivaAutomatico.value || !facturaRef.value) return;
  const total = Number(form.value.total_nota || 0);
  if (total <= 0) {
    form.value.subtotal = 0;
    form.value.total_iva = 0;
    return;
  }
  const v = calcularValoresNotaDesdeFactura(facturaRef.value, total);
  form.value.subtotal = v.subtotal;
  form.value.total_iva = v.total_iva;
  form.value.total_nota = v.total_nota;
}

function onTotalNotaChange() {
  if (valoresBloqueados.value) return;
  if (ivaAutomatico.value) {
    aplicarIvaAutomatico();
    return;
  }
  recalcTotal();
}

function onSubtotalChange() {
  if (subtotalIvaReadonly.value) return;
  recalcTotal();
}

function onIvaChange() {
  if (subtotalIvaReadonly.value) return;
  recalcTotal();
}

function recalcTotal() {
  if (valoresBloqueados.value || ivaAutomatico.value) return;
  const sub = Number(form.value.subtotal || 0);
  const iva = Number(form.value.total_iva || 0);
  form.value.total_nota = Math.round((sub + iva) * 100) / 100;
}

watch(() => form.value.tipo, (tipo) => {
  if (tipo === '92' && form.value.concepto_correccion === '2') {
    form.value.concepto_correccion = '1';
  }
});
</script>

<style scoped>
.nota-form__shell.dialog-section {
  padding: 10px 12px;
  margin-bottom: 0;
}

.nota-form__refbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 4px 14px;
  padding: 6px 10px;
  background: rgba(0, 0, 0, 0.025);
  border: 1px solid var(--sion-border, rgba(0, 0, 0, 0.1));
  border-radius: 6px;
}

.nota-form__ref-item {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100%;
}

.nota-form__ref-item--numero {
  margin-left: auto;
  text-align: right;
}

.nota-form__ref-label {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #888;
  line-height: 1.1;
}

.nota-form__ref-value {
  font-size: 12px;
  font-weight: 500;
  line-height: 1.25;
  word-break: break-word;
}

.nota-form__numero {
  font-size: 1rem;
  font-weight: 700;
  font-family: monospace;
  letter-spacing: 0.04em;
  color: var(--q-primary);
  line-height: 1.2;
}

.nota-form__hint {
  font-size: 11px;
  line-height: 1.2;
  margin-top: 4px;
}
</style>
