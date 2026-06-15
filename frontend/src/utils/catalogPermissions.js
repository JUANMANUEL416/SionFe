/** Admin y superadmin gestionan catálogo; usuario solo consulta y factura cantidades. */
export function canManageCatalog(rol) {
  return rol === 'superadmin' || rol === 'admin';
}
