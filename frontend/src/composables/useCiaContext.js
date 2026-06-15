import { computed } from 'vue';
import { useAuthStore } from 'src/stores/auth';
import { getSelectedCia } from 'src/utils/selectedCia';
import { apiPath } from 'src/utils/ciaApi';

export function useCiaContext() {
  const auth = useAuthStore();

  const ciaId = computed(() => {
    if (auth.user?.rol === 'superadmin') {
      return getSelectedCia()?.id ?? null;
    }
    return auth.user?.cia_id ?? null;
  });

  const hasCompanyContext = computed(() => !!ciaId.value);

  return {
    ciaId,
    hasCompanyContext,
    apiPath,
  };
}
