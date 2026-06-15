import { ref } from 'vue';
import { api } from 'src/boot/axios';

const departamentosCache = ref(null);

export function useGeoCatalog() {
  const departamentos = ref([]);
  const municipios = ref([]);
  const loadingDeptos = ref(false);
  const loadingMpios = ref(false);

  async function loadDepartamentos() {
    if (departamentosCache.value?.length) {
      departamentos.value = departamentosCache.value;
      return departamentos.value;
    }
    loadingDeptos.value = true;
    try {
      const { data } = await api.get('/geo/departamentos');
      departamentos.value = data;
      departamentosCache.value = data;
      return data;
    } finally {
      loadingDeptos.value = false;
    }
  }

  async function loadMunicipios(departamentoCodigo, search = '') {
    if (!departamentoCodigo) {
      municipios.value = [];
      return [];
    }
    loadingMpios.value = true;
    try {
      const params = { departamento: departamentoCodigo };
      if (search) params.q = search;
      const { data } = await api.get('/geo/municipios', { params });
      municipios.value = data;
      return data;
    } finally {
      loadingMpios.value = false;
    }
  }

  function deptoOptions(list = departamentos.value) {
    return list.map((d) => ({ label: `${d.nombre} (${d.codigo})`, value: d.codigo, nombre: d.nombre }));
  }

  function mpioOptions(list = municipios.value) {
    return list.map((m) => ({ label: `${m.nombre} (${m.codigo})`, value: m.codigo, nombre: m.nombre }));
  }

  function findDeptoNombre(codigo) {
    const d = departamentos.value.find((x) => x.codigo === codigo);
    return d?.nombre || '';
  }

  function findMpioNombre(codigo) {
    const m = municipios.value.find((x) => x.codigo === codigo);
    return m?.nombre || '';
  }

  return {
    departamentos, municipios, loadingDeptos, loadingMpios,
    loadDepartamentos, loadMunicipios,
    deptoOptions, mpioOptions, findDeptoNombre, findMpioNombre,
  };
}
