<template>
  <q-page class="page-container">
    <PageHeader title="Usuarios" subtitle="Gestión de accesos del sistema" icon="people" help-id="usuarios" />

    <q-banner v-if="!canManageUsers" dense rounded class="bg-orange-1 text-orange-10 q-mb-md">
      <template v-slot:avatar><q-icon name="info" /></template>
      Solo el administrador creado por superadmin puede gestionar usuarios de esta empresa.
    </q-banner>

    <DataTableCard v-else :rows="usuarios" :columns="columns" row-key="id" :loading="loading">
      <template v-slot:top-right>
        <q-btn color="primary" icon="person_add" label="Nuevo Usuario" unelevated @click="openDialog(null)" />
      </template>
      <template v-slot:body-cell-activo="props">
        <q-td :props="props">
          <q-badge :color="props.row.activo ? 'positive' : 'grey'">
            {{ props.row.activo ? 'Activo' : 'Inactivo' }}
          </q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-rol="props">
        <q-td :props="props">
          <q-badge :color="rolColor(props.row.rol)">{{ props.row.rol }}</q-badge>
        </q-td>
      </template>
      <template v-slot:body-cell-acciones="props">
        <q-td :props="props">
          <q-btn flat dense size="sm" icon="edit" color="primary" @click="openDialog(props.row)" />
          <q-btn flat dense size="sm" icon="delete" color="negative" @click="deleteUser(props.row)" />
        </q-td>
      </template>
    </DataTableCard>

    <AppDialog v-model="dialog" :title="`${editing ? 'Editar' : 'Nuevo'} Usuario`" icon="manage_accounts" compact min-width="460px">
      <q-form class="q-gutter-sm">
        <DialogSection title="Datos de acceso">
          <q-input v-model="form.nombre" label="Nombre *" outlined dense :rules="[v => !!v || 'Requerido']" />
          <q-input v-model="form.email" label="Email *" outlined dense type="email" class="q-mt-sm" :rules="[v => !!v || 'Requerido']" />
          <q-input v-model="form.password" label="Contraseña" outlined dense type="password" class="q-mt-sm"
            :hint="editing ? 'Dejar vacío para no cambiar' : 'Requerida'"
            :rules="editing ? [] : [v => !!v || 'Requerido']" />
          <q-select v-if="canPickRole" v-model="form.rol" label="Rol" outlined dense class="q-mt-sm"
            :options="rolOptions" emit-value map-options />
          <q-toggle v-if="editing" v-model="form.activo" label="Activo" class="q-mt-sm" />
        </DialogSection>
      </q-form>
      <template #actions>
        <DialogFormActions :editing="!!editing" :loading="saving" @cancel="dialog = false" @save="saveUser" />
      </template>
    </AppDialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { apiPath } from 'src/utils/ciaApi';
import { useQuasar } from 'quasar';
import { api } from 'src/boot/axios';
import { useAuthStore } from 'src/stores/auth';

const $q = useQuasar();
const auth = useAuthStore();

const userRol = computed(() => auth.userRol);
const canManageUsers = computed(() => auth.canManageUsers);
const canPickRole = computed(() => userRol.value === 'superadmin');
const rolOptions = computed(() => userRol.value === 'superadmin'
  ? [{ label: 'Administrador', value: 'admin' }, { label: 'Usuario', value: 'usuario' }]
  : [{ label: 'Usuario', value: 'usuario' }]);

const loading = ref(false);
const saving = ref(false);
const dialog = ref(false);
const editing = ref(null);
const usuarios = ref([]);

const form = ref({ nombre: '', email: '', password: '', rol: 'usuario', activo: true });

const columns = [
  { name: 'nombre', label: 'Nombre', field: 'nombre', align: 'left', sortable: true },
  { name: 'email', label: 'Email', field: 'email', align: 'left', sortable: true },
  { name: 'rol', label: 'Rol', field: 'rol', align: 'center' },
  { name: 'activo', label: 'Estado', field: 'activo', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'acciones', align: 'center' },
];

function rolColor(rol) {
  return { superadmin: 'purple', admin: 'primary', usuario: 'teal' }[rol] || 'grey';
}

async function loadUsuarios() {
  if (!canManageUsers.value) return;
  loading.value = true;
  try {
    const { data } = await api.get(apiPath('usuarios'));
    usuarios.value = data;
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error cargando usuarios' });
  } finally {
    loading.value = false;
  }
}

function openDialog(row) {
  editing.value = row;
  if (row) {
    form.value = { nombre: row.nombre, email: row.email, password: '', rol: row.rol, activo: row.activo };
  } else {
    form.value = {
      nombre: '', email: '', password: '',
      rol: userRol.value === 'superadmin' ? 'admin' : 'usuario',
      activo: true,
    };
  }
  dialog.value = true;
}

async function saveUser() {
  if (!form.value.nombre || !form.value.email) {
    $q.notify({ type: 'warning', message: 'Nombre y email son requeridos' });
    return;
  }
  if (!editing.value && !form.value.password) {
    $q.notify({ type: 'warning', message: 'La contraseña es requerida' });
    return;
  }

  saving.value = true;
  try {
    const payload = { ...form.value };
    if (editing.value && !payload.password) delete payload.password;

    if (editing.value) {
      await api.put(apiPath('usuarios', editing.value.id), payload);
      $q.notify({ type: 'positive', message: 'Usuario actualizado' });
    } else {
      await api.post(apiPath('usuarios'), payload);
      $q.notify({ type: 'positive', message: 'Usuario creado' });
    }
    dialog.value = false;
    loadUsuarios();
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
  } finally {
    saving.value = false;
  }
}

function deleteUser(row) {
  $q.dialog({
    title: 'Eliminar Usuario',
    message: `¿Eliminar a ${row.nombre} (${row.email})?`,
    cancel: true,
  }).onOk(async () => {
    try {
      await api.delete(apiPath('usuarios', row.id));
      $q.notify({ type: 'positive', message: 'Usuario eliminado' });
      loadUsuarios();
    } catch (e) {
      $q.notify({ type: 'negative', message: e.response?.data?.error || 'Error' });
    }
  });
}

onMounted(loadUsuarios);
</script>
