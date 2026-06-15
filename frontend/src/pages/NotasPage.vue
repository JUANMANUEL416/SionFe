<template>
  <q-page class="page-container">
    <PageHeader title="Notas Débito / Crédito" icon="note_alt" help-id="notas">
      <template #badge>
        <q-badge v-if="readOnly" color="grey" class="q-ml-sm">Solo lectura</q-badge>
      </template>
      <template #actions>
        <q-btn
          v-if="!readOnly"
          color="primary"
          icon="post_add"
          label="Nueva Nota"
          unelevated
          @click="openDialog()"
        />
      </template>
    </PageHeader>

    <DataTableCard :rows="notas" :columns="columns" row-key="id" :loading="loading">
      <template v-slot:body-cell-tipo="props">
        <q-td :props="props">
          <q-badge :color="props.row.tipo === '91' ? 'info' : 'orange'">{{ props.row.tipo === '91' ? 'NC' : 'ND' }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-concepto_correccion="props">
        <q-td :props="props">
          {{ conceptoLabel(props.row.concepto_correccion, props.row.tipo) }}
        </q-td>
      </template>
      <template v-slot:body-cell-total_nota="props">
        <q-td :props="props" class="text-right">
          {{ formatMoney(props.row.total_nota) }}
        </q-td>
      </template>
      <template v-slot:body-cell-estado="props">
        <q-td :props="props">
          <q-badge :color="estadoColor(props.row.estado)">{{ props.row.estado }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <q-btn
            v-if="!readOnly && props.row.estado === 'borrador'"
            flat dense size="sm" icon="edit" color="primary"
            @click="openEditDialog(props.row)"
          >
            <q-tooltip>Editar</q-tooltip>
          </q-btn>
          <q-btn flat dense size="sm" icon="visibility" color="grey" @click="verDetalle(props.row)">
            <q-tooltip>Ver detalle / errores DIAN</q-tooltip>
          </q-btn>
          <q-btn v-if="puedeDescargarPdfNota(props.row)" flat dense size="sm" icon="picture_as_pdf" color="red-8"
            @click="descargarPdf(props.row)" :loading="descargandoPdf === props.row.id">
            <q-tooltip>Ver / descargar PDF</q-tooltip>
          </q-btn>
          <q-btn v-if="puedeEnviarEmailNota(props.row)" flat dense size="sm" icon="email" color="teal"
            @click="enviarEmail(props.row)" :loading="enviandoEmail === props.row.id">
            <q-tooltip>{{ props.row.email_enviado_at ? 'Reenviar correo' : 'Enviar correo al cliente' }}</q-tooltip>
          </q-btn>
          <q-btn
            v-if="!readOnly && puedeEnviarDian(props.row)"
            flat dense size="sm" icon="send" color="primary"
            :label="props.row.estado === 'borrador' ? 'Enviar DIAN' : 'Reenviar DIAN'"
            :loading="enviando === props.row.id"
            @click="enviarDian(props.row)"
          />
          <q-btn
            v-if="!readOnly && props.row.estado === 'borrador'"
            flat dense size="sm" icon="delete" color="negative"
            @click="deleteNota(props.row)"
          />
        </q-td>
      </template>
    </DataTableCard>

    <NotaDetalleDialog
      v-model="detalleOpen"
      :nota-id="detalleNotaId"
      @updated="loadNotas"
    />

    <NotaFormDialog
      v-model="dialogOpen"
      v-model:form="form"
      :editing-id="editingId"
      :saving="saving"
      :factura-opts="facturaOpts"
      :ref-info="refInfo"
      :loading-facturas="loadingFacturas"
      :loading-ref="loadingRef"
      @tipo-change="onTipoChange"
      @factura-change="onFacturaChange"
      @save="saveNota"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { apiPath } from 'src/utils/ciaApi';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import {
  isFacturacionReadOnly,
  puedeEnviarDian,
  puedeDescargarPdfNota,
  puedeEnviarEmailNota,
} from 'src/utils/facturaStatus';
import { parseDianErrores } from 'src/utils/dianErrores';
import { CONCEPTO_LABELS, esNotaCredito } from 'src/utils/notaConceptos';
import { useAuthStore } from 'src/stores/auth';
import NotaFormDialog from 'src/components/dialogs/NotaFormDialog.vue';
import NotaDetalleDialog from 'src/components/dialogs/NotaDetalleDialog.vue';

const $q = useQuasar();
const auth = useAuthStore();
const readOnly = computed(() => isFacturacionReadOnly(auth.userRol));

const notas = ref([]);
const loading = ref(false);
const saving = ref(false);
const enviando = ref(null);
const descargandoPdf = ref(null);
const enviandoEmail = ref(null);
const editingId = ref(null);
const detalleOpen = ref(false);
const detalleNotaId = ref(null);
const dialogOpen = ref(false);
const loadingFacturas = ref(false);
const loadingRef = ref(false);
const facturaOpts = ref([]);
const refInfo = ref(null);

const emptyForm = {
  tipo: '91',
  factura_ref_id: null,
  concepto_correccion: '1',
  descripcion_motivo: '',
  observaciones: '',
  subtotal: 0,
  total_iva: 0,
  total_nota: 0,
};
const form = ref({ ...emptyForm });

const columns = [
  { name: 'numero_completo', label: 'Número', field: 'numero_completo', align: 'left' },
  { name: 'tipo', label: 'Tipo', field: 'tipo', align: 'center' },
  { name: 'factura_ref_numero', label: 'Factura Ref', field: 'factura_ref_numero', align: 'left' },
  { name: 'concepto_correccion', label: 'Concepto', field: 'concepto_correccion', align: 'left' },
  { name: 'fecha_emision', label: 'Fecha', field: 'fecha_emision', align: 'center', format: (v) => v?.substring(0, 10) },
  { name: 'cliente_razon_social', label: 'Cliente', field: 'cliente_razon_social', align: 'left' },
  { name: 'total_nota', label: 'Total', field: 'total_nota', align: 'right' },
  { name: 'estado', label: 'Estado', field: 'estado', align: 'center' },
  { name: 'acciones', label: '', field: 'acciones', align: 'center' },
];

function conceptoLabel(val, tipo) {
  if (tipo === '92' && val === '2') return '—';
  return CONCEPTO_LABELS[val] || val || '—';
}

function formatMoney(val) {
  const n = Number(val || 0);
  return n.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
}

function estadoColor(e) {
  const map = { borrador: 'grey', enviada: 'warning', aprobada: 'positive', rechazada: 'negative' };
  return map[e] || 'grey';
}


async function loadNotas() {
  loading.value = true;
  try {
    const { data } = await api.get(apiPath('notas'));
    notas.value = data;
  } finally {
    loading.value = false;
  }
}

async function loadFacturasElegibles(excluirNotaId = null) {
  loadingFacturas.value = true;
  try {
    const [{ data: facturas }, { data: notas }] = await Promise.all([
      api.get(apiPath('facturas')),
      api.get(apiPath('notas')),
    ]);

    const comprometidoPorFactura = notas
      .filter((n) => n.tipo === '91' && ['borrador', 'enviada', 'aprobada'].includes(n.estado))
      .reduce((acc, n) => {
        if (excluirNotaId && n.id === excluirNotaId) return acc;
        acc[n.factura_ref_id] = (acc[n.factura_ref_id] || 0) + Number(n.total_nota || 0);
        return acc;
      }, {});

    facturaOpts.value = facturas
      .filter((f) => ['aprobada', 'enviada'].includes(f.estado))
      .map((f) => {
        const comprometido = comprometidoPorFactura[f.id] || 0;
        const saldo = Math.max(0, Number(f.total_factura || 0) - comprometido);
        return {
          label: `${f.numero_completo} — ${f.cliente_razon_social}${saldo > 0 ? ` (Saldo NC: ${formatMoney(saldo)})` : ''}`,
          value: f.id,
          saldo,
          total_factura: Number(f.total_factura || 0),
          cliente_razon_social: f.cliente_razon_social,
          numero_completo: f.numero_completo,
          total_notas_credito: comprometido,
        };
      });
  } catch (e) {
    facturaOpts.value = [];
    console.error(e);
  } finally {
    loadingFacturas.value = false;
  }
}

function openDialog() {
  editingId.value = null;
  form.value = { ...emptyForm };
  refInfo.value = null;
  dialogOpen.value = true;
  loadFacturasElegibles();
}

async function openEditDialog(row) {
  editingId.value = row.id;
  form.value = {
    tipo: row.tipo,
    factura_ref_id: row.factura_ref_id,
    concepto_correccion: row.concepto_correccion || '1',
    descripcion_motivo: row.descripcion_motivo || '',
    observaciones: row.observaciones || '',
    subtotal: Number(row.subtotal || 0),
    total_iva: Number(row.total_iva || 0),
    total_nota: Number(row.total_nota || 0),
  };
  refInfo.value = null;
  dialogOpen.value = true;
  await loadFacturasElegibles(row.id);

  loadingRef.value = true;
  try {
    const { data } = await api.get(apiPath('notas', 'factura-referencia', row.factura_ref_id), {
      params: { tipo: row.tipo, excluir_nota_id: row.id },
    });
    refInfo.value = {
      ...data,
      consecutivo: { numero_completo: row.numero_completo },
    };
  } catch (e) {
    const fac = facturaOpts.value.find((f) => f.value === row.factura_ref_id);
    if (fac) {
      refInfo.value = {
        factura: {
          numero_completo: fac.numero_completo,
          cliente_razon_social: fac.cliente_razon_social,
          total_factura: fac.total_factura,
          total_notas_credito: fac.total_notas_credito,
          saldo_disponible: Math.max(fac.saldo, Number(row.total_nota || 0)),
        },
        consecutivo: { numero_completo: row.numero_completo },
        valores_anulacion: row.tipo === '91' && row.concepto_correccion === '2'
          ? {
            subtotal: Number(row.subtotal || 0),
            total_iva: Number(row.total_iva || 0),
            total_nota: Number(row.total_nota || 0),
          }
          : null,
      };
    } else {
      $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error cargando nota' });
      dialogOpen.value = false;
      editingId.value = null;
    }
  } finally {
    loadingRef.value = false;
  }
}

function onTipoChange() {
  refInfo.value = null;
  form.value.subtotal = 0;
  form.value.total_iva = 0;
  form.value.total_nota = 0;
}

async function onFacturaChange(facturaId) {
  refInfo.value = null;
  if (!facturaId) return;

  loadingRef.value = true;
  try {
    const { data } = await api.get(apiPath('notas', 'factura-referencia', facturaId), {
      params: { tipo: form.value.tipo },
    });
    refInfo.value = data;

    if (esNotaCredito(form.value.tipo) && form.value.concepto_correccion === '2' && data.valores_anulacion) {
      const v = data.valores_anulacion;
      form.value.subtotal = v.subtotal;
      form.value.total_iva = v.total_iva;
      form.value.total_nota = v.total_nota;
    } else if (!form.value.concepto_correccion || form.value.concepto_correccion === '2') {
      form.value.subtotal = 0;
      form.value.total_iva = 0;
      form.value.total_nota = 0;
    }
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error cargando factura de referencia' });
    form.value.factura_ref_id = null;
  } finally {
    loadingRef.value = false;
  }
}

async function saveNota() {
  if (!form.value.factura_ref_id) {
    $q.notify({ type: 'warning', message: 'Seleccione la factura de referencia' });
    return;
  }
  if (!editingId.value && !refInfo.value?.consecutivo) {
    $q.notify({ type: 'warning', message: 'No se pudo asignar consecutivo para la sede' });
    return;
  }
  if (form.value.tipo === '92' && form.value.concepto_correccion === '2') {
    $q.notify({ type: 'warning', message: 'La anulación no aplica a notas débito' });
    return;
  }

  if (esNotaCredito(form.value.tipo) && !editingId.value) {
    const saldo = Number(refInfo.value.factura?.saldo_disponible || 0);
    if (Number(form.value.total_nota) > saldo) {
      $q.notify({ type: 'warning', message: `El total no puede superar el saldo (${formatMoney(saldo)})` });
      return;
    }
  }

  saving.value = true;
  try {
    const payload = {
      concepto_correccion: form.value.concepto_correccion,
      descripcion_motivo: form.value.descripcion_motivo,
      observaciones: form.value.observaciones,
      subtotal: form.value.subtotal,
      total_iva: form.value.total_iva,
      total_nota: form.value.total_nota,
    };

    if (editingId.value) {
      await api.put(apiPath('notas', editingId.value), payload);
      $q.notify({ type: 'positive', message: 'Nota actualizada' });
    } else {
      await api.post(apiPath('notas'), {
        tipo: form.value.tipo,
        factura_ref_id: form.value.factura_ref_id,
        ...payload,
      });
      const msg = form.value.tipo === '92' ? 'Nota débito creada' : 'Nota crédito creada';
      $q.notify({ type: 'positive', message: msg });
    }
    dialogOpen.value = false;
    editingId.value = null;
    await loadNotas();
    await loadFacturasElegibles();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally {
    saving.value = false;
  }
}

function verDetalle(row) {
  detalleNotaId.value = row.id;
  detalleOpen.value = true;
}

async function enviarDian(row) {
  enviando.value = row.id;
  try {
    const { data } = await api.post(apiPath('notas', row.id, 'enviar'));
    if (data.aprobada) {
      let msg = `Nota ${row.numero_completo} aprobada por DIAN`;
      if (data.email_enviado) {
        msg += ` — correo enviado a ${data.email_destinatario}`;
      } else if (data.email_error) {
        msg += ` — correo no enviado: ${data.email_error}`;
      }
      $q.notify({ type: 'positive', message: msg, multiLine: !!data.email_error });
    } else {
      const errores = parseDianErrores(data.errores);
      const detalleErrores = errores.length ? `\n${errores.join('\n')}` : '';
      $q.notify({
        type: 'warning',
        message: `DIAN [${data.codigo}]: ${data.mensaje}${detalleErrores}`,
        timeout: errores.length ? 12000 : 5000,
        multiLine: true,
        actions: [{ label: 'Ver detalle', color: 'white', handler: () => verDetalle({ id: row.id }) }],
      });
    }
    await loadNotas();
  } catch (e) {
    $q.notify({
      type: 'negative',
      message: e.response?.data?.error || 'Error enviando a DIAN',
      actions: row?.id ? [{ label: 'Ver nota', color: 'white', handler: () => verDetalle(row) }] : undefined,
    });
  } finally {
    enviando.value = null;
  }
}

async function enviarEmail(row) {
  if (!row?.id) return;
  enviandoEmail.value = row.id;
  try {
    const { data } = await api.post(apiPath('notas', row.id, 'enviar-email'));
    $q.notify({ type: 'positive', message: `Correo enviado a ${data.destinatario}` });
    await loadNotas();
  } catch (e) {
    const msg = e.response?.data?.motivo || e.response?.data?.error || 'Error enviando correo';
    $q.notify({ type: 'negative', message: msg });
  } finally {
    enviandoEmail.value = null;
  }
}

async function descargarPdf(row) {
  if (!row?.id) return;
  descargandoPdf.value = row.id;
  try {
    const response = await api.get(apiPath('notas', row.id, 'pdf'), { responseType: 'blob' });
    const blob = new Blob([response.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => window.URL.revokeObjectURL(url), 60000);
  } catch (e) {
    let msg = 'Error generando PDF';
    if (e.response?.data instanceof Blob) {
      try {
        const text = await e.response.data.text();
        const json = JSON.parse(text);
        if (json.error) msg = json.error;
      } catch { /* ignore */ }
    } else if (e.response?.data?.error) {
      msg = e.response.data.error;
    }
    $q.notify({ type: 'negative', message: msg });
  } finally {
    descargandoPdf.value = null;
  }
}

async function deleteNota(row) {
  $q.dialog({ title: 'Confirmar', message: `¿Eliminar nota ${row.numero_completo}?`, cancel: true })
    .onOk(async () => {
      try {
        await api.delete(apiPath('notas', row.id));
        $q.notify({ type: 'positive', message: 'Eliminada' });
        await loadNotas();
        await loadFacturasElegibles();
      } catch (e) {
        $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
      }
    });
}

onMounted(() => {
  loadNotas();
});
</script>
