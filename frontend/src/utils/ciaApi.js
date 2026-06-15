/** Rutas API de empresa: el ID va en el JWT (o header X-Cia-Context para superadmin). */
export function apiPath(...segments) {
  const path = segments.filter((s) => s != null && s !== '').join('/');
  return path ? `/empresa/${path}` : '/empresa';
}
