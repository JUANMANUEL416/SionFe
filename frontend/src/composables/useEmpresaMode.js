import { inject, computed } from 'vue';

/**
 * Modo demostración: firma local, sin envío a DIAN real.
 * Requiere provide desde MainLayout.
 */
export function useEmpresaMode() {
  const empresaCia = inject('empresaCia', null);
  const isDemoMode = inject(
    'isDemoMode',
    computed(() => {
      const cia = empresaCia?.value;
      if (!cia) return false;
      return cia.send_to_dian !== true && cia.test_mode !== true;
    })
  );

  return { empresaCia, isDemoMode };
}
