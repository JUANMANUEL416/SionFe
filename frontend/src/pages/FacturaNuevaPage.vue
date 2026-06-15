<template>
  <q-page class="page-container">
    <PageHeader title="Nueva Factura" subtitle="Complete los datos para emitir la factura electrónica" icon="receipt_long" help-id="factura-nueva">
      <template #actions>
        <q-btn outline color="primary" icon="upload_file" label="Importar Excel" @click="openExcelImport" />
      </template>
    </PageHeader>

    <q-banner v-if="!habilitacionCargando && !facturaHabilitada" dense rounded class="bg-red-1 text-negative q-mb-md">
      <template v-slot:avatar><q-icon name="block" /></template>
      {{ motivoNoHabilitado }}
    </q-banner>

    <q-form @submit.prevent="crearFactura">
      <FormSection title="Datos Generales" subtitle="Sede, resolución y condiciones de pago" icon="description">
          <div class="row q-col-gutter-sm">
            <q-select v-model="form.sede_id" :options="sedeOpts" label="Sede *" outlined dense
              emit-value map-options class="col-4" :rules="[v => !!v || 'Requerido']"
              @update:model-value="onSedeChange" />
            <q-select v-model="form.tipo_documento" :options="tipoDocOpts" label="Tipo Doc *" outlined dense
              emit-value map-options class="col-4" @update:model-value="onFacturaTipoDocChange" />
            <q-input :model-value="resolucionSeleccionada?.prefijo || '—'" label="Resolución (auto)" outlined dense
              class="col-4" readonly hint="Se asigna según sede y tipo de documento" />
          </div>
          <q-banner v-if="form.sede_id && !resolucionSeleccionada" dense class="q-mb-sm rounded-borders bg-orange-1 text-orange-10">
            <template v-slot:avatar><q-icon name="warning" /></template>
            No hay resolución activa configurada para esta sede y tipo de documento.
          </q-banner>
          <q-banner v-else-if="resolucionSeleccionada" dense class="q-mb-sm rounded-borders"
            :class="resolucionSeleccionada.rango_agotado ? 'bg-red-1 text-negative' : 'bg-blue-1 text-primary'">
            <template v-slot:avatar>
              <q-icon :name="resolucionSeleccionada.rango_agotado ? 'warning' : 'tag'" />
            </template>
            <span v-if="resolucionSeleccionada.rango_agotado">
              Rango agotado para {{ resolucionSeleccionada.prefijo }} (máx. {{ resolucionSeleccionada.nro_final }}).
            </span>
            <span v-else>
              Sede <strong>{{ resolucionSeleccionada.sede_nombre || resolucionSeleccionada.sede_codigo }}</strong>
              · Resolución <strong>{{ resolucionSeleccionada.prefijo }}</strong>
              · Siguiente: <strong>{{ resolucionSeleccionada.siguiente_completo }}</strong>
              ({{ resolucionSeleccionada.disponibles }} disponible{{ resolucionSeleccionada.disponibles === 1 ? '' : 's' }})
            </span>
          </q-banner>
          <div class="row q-col-gutter-sm">
            <q-input v-model="form.fecha_emision" label="Fecha Emisión" type="date" outlined dense class="col-3" />
            <q-input v-model="form.hora_emision" label="Hora" type="time" outlined dense class="col-3" />
            <q-select v-model="form.forma_pago" :options="[{label:'Contado',value:'1'},{label:'Crédito',value:'2'}]"
              label="Forma Pago" outlined dense emit-value map-options class="col-3" />
            <q-select v-model="form.medio_pago" :options="medioPagoOpts" label="Medio Pago" outlined dense
              emit-value map-options class="col-3" />
          </div>
      </FormSection>

      <FormSection title="Datos del Cliente" subtitle="Seleccione del catálogo o ingrese manualmente" icon="person">
        <template #actions>
          <q-btn v-if="canManageCatalog" outline dense color="primary" icon="person_add" label="Nuevo cliente" @click="openTerceroDialog" />
        </template>
        <q-select v-model="terceroId" :options="terceroOpts" label="Buscar cliente" outlined dense
          clearable use-input input-debounce="400" emit-value map-options class="q-mb-sm"
          :loading="loadingTerceros" @filter="filtrarTerceros" @update:model-value="onTerceroSelect">
          <template v-slot:prepend><q-icon name="person_search" /></template>
          <template v-slot:option="scope">
            <q-item v-bind="scope.itemProps">
              <q-item-section>
                <q-item-label>{{ scope.opt.label }}</q-item-label>
                <q-item-label caption>{{ scope.opt.caption }}</q-item-label>
              </q-item-section>
            </q-item>
          </template>
          <template v-slot:no-option>
            <q-item>
              <q-item-section class="text-grey">Sin resultados. Cree el cliente o refine la búsqueda.</q-item-section>
            </q-item>
          </template>
        </q-select>
        <div class="row q-col-gutter-xs">
          <q-select v-model="form.cliente_tipo_doc" :options="tipoDocClienteOpts" label="Tipo doc." outlined dense
            emit-value map-options class="col-12 col-sm-2" @update:model-value="onClienteTipoDocChange" />
          <q-input v-model="form.cliente_nit" label="NIT/CC *" outlined dense class="col-12 col-sm-3"
            :rules="[v => !!v || 'Requerido']" @update:model-value="onClienteManualChange" />
          <q-input v-model="form.cliente_dv" label="DV" outlined dense class="col-4 col-sm-1"
            :readonly="requiereDvCliente" />
          <q-input v-model="form.cliente_razon_social" label="Razón social *" outlined dense class="col-8 col-sm-6"
            :rules="[v => !!v || 'Requerido']" />
        </div>
        <div class="row q-col-gutter-xs q-mt-xs">
          <q-input v-model="form.cliente_direccion" label="Dirección" outlined dense class="col-12 col-sm-5" />
          <q-select v-model="form.cliente_departamento_codigo" :options="deptoOpts" label="Departamento" outlined dense
            emit-value map-options class="col-6 col-sm-3" :loading="loadingDeptos" @update:model-value="onClienteDeptoChange" />
          <q-select v-model="form.cliente_ciudad_codigo" :options="mpioOpts" label="Municipio" outlined dense
            emit-value map-options class="col-6 col-sm-4" :loading="loadingMpios" :disable="!form.cliente_departamento_codigo"
            @update:model-value="onClienteMpioChange" />
        </div>
        <div class="row q-col-gutter-xs q-mt-xs">
          <q-input v-model="form.cliente_telefono" label="Teléfono" outlined dense class="col-6 col-sm-4" />
          <q-input v-model="form.cliente_email" label="Email" outlined dense class="col-6 col-sm-8" />
        </div>
      </FormSection>

      <FormSection title="Detalle (Items)" subtitle="Productos y servicios de la factura" icon="shopping_cart">
        <template #actions>
          <q-btn outline dense color="primary" icon="upload_file" label="Importar Excel" @click="openExcelImport" />
          <q-btn v-if="canManageCatalog" outline dense color="primary" icon="add" label="Nuevo servicio" @click="openServicioDialog" />
        </template>
        <q-banner v-if="isUsuario" dense rounded class="bg-blue-1 text-primary q-mb-sm">
          <template v-slot:avatar><q-icon name="info" /></template>
          Solo puede modificar cantidades. Precio e IVA se toman del catálogo de servicios.
        </q-banner>
        <div class="row q-col-gutter-sm items-end q-mb-md">
          <q-select v-model="servicioSel" :options="servicioOpts" label="Buscar servicio / producto" outlined dense
            clearable use-input input-debounce="400" emit-value map-options class="col"
            :loading="loadingServicios" @filter="filtrarServicios" @update:model-value="onServicioSelect">
            <template v-slot:prepend><q-icon name="inventory_2" /></template>
            <template v-slot:option="scope">
              <q-item v-bind="scope.itemProps">
                <q-item-section>
                  <q-item-label>{{ scope.opt.label }}</q-item-label>
                  <q-item-label caption>{{ scope.opt.caption }}</q-item-label>
                </q-item-section>
              </q-item>
            </template>
            <template v-slot:no-option>
              <q-item><q-item-section class="text-grey">Sin resultados. Cree el servicio o refine la búsqueda.</q-item-section></q-item>
            </template>
          </q-select>
          <span v-if="!isUsuario" class="col-auto">
            <q-btn flat dense icon="add_circle_outline" color="primary" label="Nueva línea"
              :disable="!puedeAgregarLinea" @click="addItem" />
            <q-tooltip v-if="!puedeAgregarLinea">Complete la línea actual antes de agregar otra</q-tooltip>
          </span>
        </div>
          <q-table :rows="items" :columns="itemColumns" row-key="idx" flat bordered dense hide-bottom>
            <template v-slot:body="props">
              <q-tr :props="props">
                <q-td><q-input v-model="props.row.codigo" dense borderless :readonly="isUsuario" /></q-td>
                <q-td><q-input v-model="props.row.descripcion" dense borderless :readonly="isUsuario" /></q-td>
                <q-td><q-input v-model.number="props.row.cantidad" type="number" dense borderless min="0.01" step="any" /></q-td>
                <q-td><q-input v-model.number="props.row.precio_unitario" type="number" dense borderless :readonly="isUsuario" /></q-td>
                <q-td><q-input v-model.number="props.row.iva_porcentaje" type="number" dense borderless :readonly="isUsuario" /></q-td>
                <q-td class="text-right">{{ formatMoney(calcSubtotal(props.row)) }}</q-td>
                <q-td class="text-right">{{ formatMoney(calcIva(props.row)) }}</q-td>
                <q-td class="text-right text-weight-bold">{{ formatMoney(calcTotal(props.row)) }}</q-td>
                <q-td><q-btn flat dense icon="delete" color="negative" @click="removeItem(props.rowIndex)" /></q-td>
              </q-tr>
            </template>
          </q-table>

          <div class="totals-bar">
            <div><strong>Subtotal:</strong> {{ formatMoney(totalSubtotal) }}</div>
            <div><strong>IVA:</strong> {{ formatMoney(totalIva) }}</div>
            <div class="text-h6"><strong>Total:</strong> {{ formatMoney(totalFactura) }}</div>
          </div>
      </FormSection>

      <FormSection title="Observaciones" icon="notes" subtitle="Notas adicionales en la factura">
        <q-input v-model="form.observaciones" label="Observaciones" outlined dense type="textarea" autogrow />
      </FormSection>

      <FormActionsBar>
        <q-btn flat icon="arrow_back" label="Cancelar" @click="$router.back()" />
        <q-btn type="submit" color="primary" label="Crear Factura" icon="save" :loading="saving"
          :disable="!facturaHabilitada || habilitacionCargando" unelevated />
      </FormActionsBar>
    </q-form>

    <TerceroQuickDialog
      v-model="terceroDialog"
      v-model:form="terceroForm"
      :saving="savingTercero"
      :depto-opts="deptoOpts"
      :mpio-opts="terceroMpioOpts"
      :loading-deptos="loadingDeptos"
      :loading-mpios="loadingMpios"
      @save="guardarTerceroRapido"
      @tipo-doc-change="onTerceroFormTipoDoc"
      @documento-change="onTerceroFormDocumento"
      @depto-change="onTerceroFormDepto"
      @mpio-change="onTerceroFormMpio"
    />

    <ServicioFormDialog
      v-model="servicioDialog"
      v-model:form="servicioForm"
      mode="quick"
      :saving="savingServicio"
      @save="guardarServicioRapido"
    />

    <FacturaExcelImportDialog
      v-model="excelImportDialog"
      :servicios="serviciosCatalogo"
      :terceros="tercerosCatalogo"
      :resolucion="resolucionSeleccionada"
      @apply="aplicarImportacionExcel"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { apiPath } from 'src/utils/ciaApi';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { useGeoCatalog } from 'src/composables/useGeoCatalog';
import { calcularDvNit, requiereDv } from 'src/utils/nitDv';
import { formatMoney } from 'src/utils/format';
import { checkFacturaHabilitacion, notifyNoHabilitado } from 'src/utils/facturaHabilitacion';
import { terceroTipoDocClienteOptions } from 'src/utils/catalogOptions';
import { canManageCatalog as userCanManageCatalog } from 'src/utils/catalogPermissions';
import { useAuthStore } from 'src/stores/auth';
import TerceroQuickDialog from 'src/components/dialogs/TerceroQuickDialog.vue';
import ServicioFormDialog from 'src/components/dialogs/ServicioFormDialog.vue';
import FacturaExcelImportDialog from 'src/components/dialogs/FacturaExcelImportDialog.vue';
import { encabezadoDesdeTercero, detallePayloadDesdeLineas } from 'src/utils/facturaExcelImport';

const auth = useAuthStore();
const userRol = computed(() => auth.userRol);
const isUsuario = computed(() => userRol.value === 'usuario');
const canManageCatalog = computed(() => userCanManageCatalog(userRol.value));

const $q = useQuasar();
const router = useRouter();
const route = useRoute();
const saving = ref(false);
const facturaHabilitada = ref(false);
const motivoNoHabilitado = ref('');
const habilitacionCargando = ref(true);

const {
  loadDepartamentos, loadMunicipios, deptoOptions, mpioOptions,
  findDeptoNombre, findMpioNombre, loadingDeptos, loadingMpios,
} = useGeoCatalog();
const deptoOpts = ref([]);
const mpioOpts = ref([]);
const terceroId = ref(null);
const terceroOpts = ref([]);
const loadingTerceros = ref(false);
const terceroDialog = ref(false);
const savingTercero = ref(false);
const terceroMpioOpts = ref([]);

const servicioSel = ref(null);
const servicioOpts = ref([]);
const loadingServicios = ref(false);
const servicioDialog = ref(false);
const savingServicio = ref(false);
const excelImportDialog = ref(false);
const serviciosCatalogo = ref([]);
const tercerosCatalogo = ref([]);

const emptyTerceroForm = {
  tipo: 'cliente', tipo_documento: '31', numero_documento: '', dv: '', razon_social: '',
  tipo_persona: '1', regimen: '48', responsabilidad_fiscal: 'O-48',
  direccion: '', ciudad: '', departamento: '', ciudad_codigo: null, departamento_codigo: null,
  telefono: '', email: '',
};
const terceroForm = ref({ ...emptyTerceroForm });

const emptyServicioForm = {
  codigo: '', descripcion: '', tipo: 'servicio', unidad_medida: 'EA',
  precio_unitario: 0, iva_porcentaje: 19, ico_porcentaje: 0,
};
const servicioForm = ref({ ...emptyServicioForm });

const tipoDocClienteOpts = terceroTipoDocClienteOptions;

const requiereDvCliente = computed(() => requiereDv(form.value.cliente_tipo_doc));

const resoluciones = ref([]);
const sedeOpts = ref([]);
const tipoDocOpts = [
  { label: '01 - Factura Venta', value: '01' },
  { label: '02 - Exportación', value: '02' },
];
const medioPagoOpts = [
  { label: '10 - Efectivo', value: '10' },
  { label: '42 - Consignación', value: '42' },
  { label: '47 - Transferencia', value: '47' },
  { label: '48 - Tarjeta Crédito', value: '48' },
  { label: '49 - Tarjeta Débito', value: '49' },
];

const now = new Date();
const form = ref({
  sede_id: null, tipo_documento: '01',
  fecha_emision: now.toISOString().split('T')[0],
  hora_emision: now.toTimeString().substring(0, 5),
  forma_pago: '1', medio_pago: '10',
  cliente_nit: '', cliente_dv: '', cliente_razon_social: '',
  cliente_direccion: '', cliente_ciudad: '', cliente_departamento: '',
  cliente_ciudad_codigo: null, cliente_departamento_codigo: null,
  cliente_telefono: '', cliente_email: '', cliente_tipo_doc: '31',
  cliente_tipo_persona: '1', cliente_regimen: '',
  observaciones: '',
});

const items = ref([{ idx: 1, codigo: '', descripcion: '', cantidad: 1, precio_unitario: 0, iva_porcentaje: 19, unidad_medida: 'EA' }]);

const itemColumns = [
  { name: 'codigo', label: 'Código', field: 'codigo', align: 'left' },
  { name: 'descripcion', label: 'Descripción', field: 'descripcion', align: 'left', style: 'width: 200px' },
  { name: 'cantidad', label: 'Cant', field: 'cantidad', align: 'right' },
  { name: 'precio_unitario', label: 'Precio', field: 'precio_unitario', align: 'right' },
  { name: 'iva_porcentaje', label: 'IVA %', field: 'iva_porcentaje', align: 'right' },
  { name: 'subtotal', label: 'Subtotal', align: 'right' },
  { name: 'iva_valor', label: 'IVA $', align: 'right' },
  { name: 'total', label: 'Total', align: 'right' },
  { name: 'acciones', label: '', align: 'center' },
];

function calcSubtotal(item) { return (item.cantidad || 0) * (item.precio_unitario || 0); }
function calcIva(item) { return calcSubtotal(item) * ((item.iva_porcentaje || 0) / 100); }
function calcTotal(item) { return calcSubtotal(item) + calcIva(item); }

const totalSubtotal = computed(() => items.value.reduce((s, i) => s + calcSubtotal(i), 0));
const totalIva = computed(() => items.value.reduce((s, i) => s + calcIva(i), 0));
const totalFactura = computed(() => totalSubtotal.value + totalIva.value);

function itemCompleto(item) {
  const tieneDescripcion = !!String(item?.descripcion || '').trim();
  const cantidadOk = Number(item?.cantidad) > 0;
  if (isUsuario.value) {
    return tieneDescripcion && cantidadOk && !!item?.servicio_id;
  }
  return tieneDescripcion && cantidadOk && Number(item?.precio_unitario) >= 0;
}

const puedeAgregarLinea = computed(() => {
  if (!items.value.length) return false;
  return itemCompleto(items.value[items.value.length - 1]);
});

const resolucionSeleccionada = computed(() => {
  if (!form.value.sede_id) return null;
  return resoluciones.value.find((r) =>
    r.sede_id === form.value.sede_id && (r.tipo_documento || '01') === form.value.tipo_documento
  ) || null;
});

async function validarHabilitacionFactura(notificar = false) {
  habilitacionCargando.value = true;
  try {
    const { habilitado, motivo } = await checkFacturaHabilitacion(form.value.tipo_documento);
    facturaHabilitada.value = habilitado;
    motivoNoHabilitado.value = motivo || '';
    if (!habilitado && notificar) notifyNoHabilitado($q, motivo);
    return habilitado;
  } catch (e) {
    facturaHabilitada.value = false;
    motivoNoHabilitado.value = e.response?.data?.error || 'No se pudo verificar la habilitación para facturar.';
    if (notificar) {
      $q.notify({ type: 'negative', message: motivoNoHabilitado.value });
    }
    return false;
  } finally {
    habilitacionCargando.value = false;
  }
}

function onSedeChange() {
  reloadResoluciones();
}

function onFacturaTipoDocChange() {
  reloadResoluciones();
  validarHabilitacionFactura();
}

async function reloadResoluciones() {
  try {
    const { data } = await api.get(apiPath('resoluciones'));
    resoluciones.value = data.filter((x) => x.activo && !x.vencida);
  } catch (e) { /* ignore */ }
}

function mapServiciosToOpts(rows) {
  return rows
    .filter((s) => s.activo)
    .map((s) => ({
      label: `${s.codigo} — ${s.descripcion}`,
      value: s.id,
      caption: `${formatMoney(s.precio_unitario)} · IVA ${s.iva_porcentaje}%`,
      servicio: s,
    }));
}

async function cargarServicios(q = '') {
  loadingServicios.value = true;
  try {
    const params = {};
    if (q) params.q = q;
    const { data } = await api.get(apiPath('servicios'), { params });
    if (!q) serviciosCatalogo.value = data;
    servicioOpts.value = mapServiciosToOpts(data);
  } catch (e) {
    servicioOpts.value = [];
  } finally {
    loadingServicios.value = false;
  }
}

function filtrarServicios(val, update) {
  update(async () => {
    await cargarServicios(val);
  });
}

function crearItemDesdeServicio(s) {
  return {
    servicio_id: s.id,
    codigo: s.codigo,
    descripcion: s.descripcion,
    cantidad: 1,
    precio_unitario: Number(s.precio_unitario) || 0,
    iva_porcentaje: Number(s.iva_porcentaje) || 0,
    unidad_medida: s.unidad_medida || 'EA',
  };
}

function aplicarServicioEnDetalle(s) {
  const datos = crearItemDesdeServicio(s);
  const filaVaciaIdx = items.value.findIndex((i) => !String(i.descripcion || '').trim() && !String(i.codigo || '').trim());

  if (filaVaciaIdx >= 0) {
    items.value[filaVaciaIdx] = { ...datos, idx: items.value[filaVaciaIdx].idx };
  } else if (itemCompleto(items.value[items.value.length - 1])) {
    items.value.push({ ...datos, idx: items.value.length + 1 });
  } else {
    const last = items.value.length - 1;
    items.value[last] = { ...datos, idx: items.value[last].idx };
  }
}

function onServicioSelect(id) {
  if (!id) return;
  const opt = servicioOpts.value.find((o) => o.value === id);
  if (!opt?.servicio) return;
  aplicarServicioEnDetalle(opt.servicio);
  servicioSel.value = null;
}

function openServicioDialog() {
  servicioForm.value = { ...emptyServicioForm };
  servicioDialog.value = true;
}

async function guardarServicioRapido() {
  savingServicio.value = true;
  try {
    const { data } = await api.post(apiPath('servicios'), servicioForm.value);
    await cargarServicios();
    aplicarServicioEnDetalle(data);
    servicioSel.value = null;
    servicioDialog.value = false;
    $q.notify({ type: 'positive', message: 'Servicio creado y agregado' });
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error creando servicio' });
  } finally {
    savingServicio.value = false;
  }
}

function openTerceroDialog() {
  terceroForm.value = { ...emptyTerceroForm };
  terceroMpioOpts.value = [];
  terceroDialog.value = true;
}

function onTerceroFormDocumento(val) {
  if (requiereDv(terceroForm.value.tipo_documento)) {
    terceroForm.value.dv = calcularDvNit(val);
  }
}

function onTerceroFormTipoDoc(tipo) {
  if (requiereDv(tipo) && terceroForm.value.numero_documento) {
    terceroForm.value.dv = calcularDvNit(terceroForm.value.numero_documento);
  } else if (!requiereDv(tipo)) {
    terceroForm.value.dv = '';
  }
  if (tipo === '13') terceroForm.value.tipo_persona = '2';
}

async function onTerceroFormDepto(codigo) {
  terceroForm.value.departamento = findDeptoNombre(codigo);
  terceroForm.value.ciudad_codigo = null;
  terceroForm.value.ciudad = '';
  if (codigo) {
    await loadMunicipios(codigo);
    terceroMpioOpts.value = mpioOptions();
  } else {
    terceroMpioOpts.value = [];
  }
}

function onTerceroFormMpio(codigo) {
  terceroForm.value.ciudad = findMpioNombre(codigo);
}

async function guardarTerceroRapido() {
  savingTercero.value = true;
  try {
    const { data } = await api.post(apiPath('terceros'), terceroForm.value);
    await cargarTerceros();
    terceroId.value = data.id;
    await aplicarTercero(data);
    terceroDialog.value = false;
    $q.notify({ type: 'positive', message: 'Cliente creado y aplicado' });
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error creando cliente' });
  } finally {
    savingTercero.value = false;
  }
}

function mapTercerosToOpts(rows) {
  return rows
    .filter((t) => t.activo)
    .map((t) => ({
      label: t.razon_social,
      value: t.id,
      caption: `${t.numero_documento}${t.dv ? `-${t.dv}` : ''}${t.ciudad ? ` · ${t.ciudad}` : ''}`,
      tercero: t,
    }));
}

async function cargarTerceros(q = '') {
  loadingTerceros.value = true;
  try {
    const params = { tipo: 'cliente' };
    if (q) params.q = q;
    const { data } = await api.get(apiPath('terceros'), { params });
    if (!q) tercerosCatalogo.value = data;
    terceroOpts.value = mapTercerosToOpts(data);
  } catch (e) {
    terceroOpts.value = [];
  } finally {
    loadingTerceros.value = false;
  }
}

async function aplicarImportacionExcel(resultado) {
  const habilitado = await validarHabilitacionFactura(true);
  if (!habilitado) return;

  if (!form.value.sede_id) {
    $q.notify({ type: 'warning', message: 'Seleccione la sede antes de importar' });
    return;
  }
  if (!resolucionSeleccionada.value) {
    notifyNoHabilitado($q, 'No hay resolución DIAN activa para la sede seleccionada.');
    return;
  }
  if (resolucionSeleccionada.value.rango_agotado) {
    notifyNoHabilitado($q, 'La resolución no tiene consecutivos disponibles.');
    return;
  }

  saving.value = true;
  try {
    const encabezadoBase = { ...form.value };

    if (resultado.modo === 'auto') {
      const encabezado = { ...encabezadoBase, ...encabezadoDesdeTercero(resultado.cliente) };
      const detalle = detallePayloadDesdeLineas(resultado.lineas);
      const { data } = await api.post(apiPath('facturas'), { encabezado, detalle });
      $q.notify({ type: 'positive', message: `Factura ${data.numero_completo} creada desde Excel` });
      router.push('/facturas');
      return;
    }

    if (resultado.modo === 'consecutivo') {
      const facturas = resultado.facturas.map((f) => ({
        numero: f.numero,
        encabezado: encabezadoDesdeTercero(f.cliente),
        detalle: detallePayloadDesdeLineas(f.lineas),
      }));
      const { data } = await api.post(apiPath('facturas', 'import'), {
        encabezado_base: encabezadoBase,
        facturas,
      });
      $q.notify({
        type: 'positive',
        message: `${data.creadas} factura${data.creadas === 1 ? '' : 's'} importada${data.creadas === 1 ? '' : 's'}`,
      });
      router.push('/facturas');
    }
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error importando desde Excel' });
  } finally {
    saving.value = false;
  }
}

async function openExcelImport() {
  if (!form.value.sede_id) {
    $q.notify({ type: 'warning', message: 'Seleccione la sede antes de importar' });
    return;
  }
  try {
    const [serviciosRes, tercerosRes] = await Promise.all([
      api.get(apiPath('servicios')),
      api.get(apiPath('terceros'), { params: { tipo: 'cliente' } }),
      reloadResoluciones(),
    ]);
    serviciosCatalogo.value = serviciosRes.data;
    tercerosCatalogo.value = tercerosRes.data;
    excelImportDialog.value = true;
  } catch (e) {
    $q.notify({ type: 'negative', message: 'No se pudieron cargar los catálogos para importar' });
  }
}

function filtrarTerceros(val, update) {
  update(async () => {
    await cargarTerceros(val);
  });
}

async function aplicarTercero(t) {
  form.value.cliente_nit = t.numero_documento || '';
  form.value.cliente_dv = t.dv || '';
  form.value.cliente_razon_social = t.razon_social || '';
  form.value.cliente_direccion = t.direccion || '';
  form.value.cliente_ciudad = t.ciudad || '';
  form.value.cliente_departamento = t.departamento || '';
  form.value.cliente_ciudad_codigo = t.ciudad_codigo || null;
  form.value.cliente_departamento_codigo = t.departamento_codigo || null;
  form.value.cliente_telefono = t.telefono || '';
  form.value.cliente_email = t.email || '';
  form.value.cliente_tipo_doc = t.tipo_documento || '31';
  form.value.cliente_tipo_persona = t.tipo_persona || '1';
  form.value.cliente_regimen = t.regimen || '';

  if (requiereDv(form.value.cliente_tipo_doc) && form.value.cliente_nit) {
    form.value.cliente_dv = calcularDvNit(form.value.cliente_nit);
  }

  if (t.departamento_codigo) {
    await loadMunicipios(t.departamento_codigo);
    mpioOpts.value = mpioOptions();
  } else {
    mpioOpts.value = [];
  }
}

async function onTerceroSelect(id) {
  if (!id) return;
  const opt = terceroOpts.value.find((o) => o.value === id);
  if (opt?.tercero) {
    await aplicarTercero(opt.tercero);
    return;
  }
  try {
    const { data } = await api.get(apiPath('terceros', id));
    await aplicarTercero(data);
  } catch (e) {
    $q.notify({ type: 'negative', message: 'No se pudo cargar el tercero seleccionado' });
  }
}

function onClienteManualChange(val) {
  if (requiereDv(form.value.cliente_tipo_doc)) {
    form.value.cliente_dv = calcularDvNit(val);
  }
  terceroId.value = null;
}

function onClienteTipoDocChange(tipo) {
  if (requiereDv(tipo) && form.value.cliente_nit) {
    form.value.cliente_dv = calcularDvNit(form.value.cliente_nit);
  } else if (!requiereDv(tipo)) {
    form.value.cliente_dv = '';
  }
  if (tipo === '31') form.value.cliente_tipo_persona = '1';
  else if (['13', '12', '22'].includes(tipo)) form.value.cliente_tipo_persona = '2';
  terceroId.value = null;
}

async function onClienteDeptoChange(codigo) {
  form.value.cliente_departamento = findDeptoNombre(codigo);
  form.value.cliente_ciudad_codigo = null;
  form.value.cliente_ciudad = '';
  if (codigo) {
    await loadMunicipios(codigo);
    mpioOpts.value = mpioOptions();
  } else mpioOpts.value = [];
}

function onClienteMpioChange(codigo) {
  form.value.cliente_ciudad = findMpioNombre(codigo);
}

function addItem() {
  if (!puedeAgregarLinea.value) return;
  items.value.push({
    idx: items.value.length + 1,
    codigo: '', descripcion: '', cantidad: 1, precio_unitario: 0, iva_porcentaje: 19, unidad_medida: 'EA',
  });
}

function removeItem(idx) {
  if (items.value.length > 1) items.value.splice(idx, 1);
}

async function crearFactura() {
  if (saving.value) return;

  const habilitado = await validarHabilitacionFactura(true);
  if (!habilitado) return;

  if (!items.value.length || !items.value.some((i) => itemCompleto(i))) {
    $q.notify({
      type: 'warning',
      message: isUsuario.value
        ? 'Agregue al menos un servicio del catálogo con cantidad'
        : 'Agregue al menos un item con descripción, cantidad y precio',
    });
    return;
  }
  if (!form.value.sede_id) {
    $q.notify({ type: 'warning', message: 'Seleccione la sede' });
    return;
  }
  if (!resolucionSeleccionada.value) {
    notifyNoHabilitado($q, 'No está habilitado para generar facturas: no hay resolución DIAN activa para la sede y tipo de documento seleccionados.');
    return;
  }
  if (resolucionSeleccionada.value?.rango_agotado) {
    notifyNoHabilitado($q, 'No está habilitado para generar facturas: la resolución seleccionada no tiene consecutivos disponibles.');
    return;
  }
  saving.value = true;
  try {
    const detalle = items.value.filter((i) => itemCompleto(i)).map(i => ({
      servicio_id: i.servicio_id || null,
      codigo: i.codigo, descripcion: i.descripcion, cantidad: i.cantidad,
      unidad_medida: i.unidad_medida, precio_unitario: i.precio_unitario,
      iva_porcentaje: i.iva_porcentaje, iva_valor: calcIva(i),
    }));
    const { data } = await api.post(apiPath('facturas'), { encabezado: form.value, detalle });
    $q.notify({ type: 'positive', message: `Factura ${data.numero_completo} creada` });
    router.push('/facturas');
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error creando factura' });
  } finally { saving.value = false; }
}

onMounted(async () => {
  try {
    await Promise.all([loadDepartamentos(), cargarTerceros(), cargarServicios()]);
    await reloadResoluciones();
    const { data: sedes } = await api.get(apiPath('sedes'));
    sedeOpts.value = sedes.filter((x) => x.activo).map((x) => ({ label: `${x.codigo} - ${x.nombre}`, value: x.id }));
    if (sedeOpts.value.length === 1) form.value.sede_id = sedeOpts.value[0].value;
    deptoOpts.value = deptoOptions();
    await validarHabilitacionFactura(true);
    if (route.query.import === '1') {
      await openExcelImport();
      router.replace({ path: route.path, query: {} });
    }
  } catch (e) { console.error(e); }
});
</script>
