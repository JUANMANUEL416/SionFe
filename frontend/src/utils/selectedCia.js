export function getSelectedCia() {
  try {
    const cia = JSON.parse(localStorage.getItem('selectedCia') || 'null');
    if (!cia || cia.id == null) return null;
    return cia;
  } catch {
    return null;
  }
}

export function hasSelectedCia() {
  return !!getSelectedCia();
}

export function setSelectedCia(cia) {
  localStorage.setItem('selectedCia', JSON.stringify(cia));
  window.dispatchEvent(new CustomEvent('sion:session-changed', {
    detail: { selectedCia: cia },
  }));
}

export function clearSelectedCia() {
  localStorage.removeItem('selectedCia');
  window.dispatchEvent(new CustomEvent('sion:session-changed', {
    detail: { selectedCia: null },
  }));
}
