import { createRouter, createWebHistory } from 'vue-router';
import { hasSelectedCia } from 'src/utils/selectedCia';
import { getToken, getUser } from 'src/utils/authSession';

function resolveUserRol(user) {
  return user?.rol || user?.grupo || '';
}

const companyMeta = { requireCompanyContext: true };

const routes = [
  {
    path: '/login',
    component: () => import('src/pages/LoginPage.vue'),
  },
  {
    path: '/',
    component: () => import('src/layouts/MainLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', component: () => import('src/pages/DashboardPage.vue') },
      { path: 'cias', component: () => import('src/pages/CiasPage.vue'), meta: { requireSuperadmin: true } },
      { path: 'sedes', component: () => import('src/pages/SedesPage.vue'), meta: { allowRoles: ['superadmin', 'admin', 'usuario'], ...companyMeta } },
      { path: 'resoluciones', component: () => import('src/pages/ResolucionesPage.vue'), meta: { allowRoles: ['superadmin', 'admin', 'usuario'], ...companyMeta } },
      { path: 'terceros', component: () => import('src/pages/TercerosPage.vue'), meta: { allowRoles: ['superadmin', 'admin', 'usuario'], ...companyMeta } },
      { path: 'servicios', component: () => import('src/pages/ServiciosPage.vue'), meta: { allowRoles: ['superadmin', 'admin', 'usuario'], ...companyMeta } },
      { path: 'facturas', component: () => import('src/pages/FacturasPage.vue'), meta: { allowRoles: ['superadmin', 'admin', 'usuario'], ...companyMeta } },
      { path: 'facturas/nueva', component: () => import('src/pages/FacturaNuevaPage.vue'), meta: { denyRoles: ['admin', 'superadmin'], ...companyMeta } },
      { path: 'notas', component: () => import('src/pages/NotasPage.vue'), meta: { allowRoles: ['superadmin', 'admin', 'usuario'], ...companyMeta } },
      { path: 'usuarios', component: () => import('src/pages/UsuariosPage.vue'), meta: { allowRoles: ['superadmin', 'admin'], ...companyMeta } },
      { path: 'admin', component: () => import('src/pages/AdminDashboardPage.vue'), meta: { requireSuperadmin: true, ...companyMeta } },
      { path: 'admin/dian-log', component: () => import('src/pages/AdminDianLogPage.vue'), meta: { requireSuperadmin: true, ...companyMeta } },
      { path: 'admin/licencias', component: () => import('src/pages/AdminLicenciasPage.vue'), meta: { requireSuperadmin: true, ...companyMeta } },
      { path: 'admin/geo', component: () => import('src/pages/AdminGeoPage.vue'), meta: { requireSuperadmin: true } },
      { path: 'admin/config', component: () => import('src/pages/AdminClientePage.vue'), meta: { requireSuperadmin: true, ...companyMeta } },
      // Redirecciones legacy (URLs con ID de empresa)
      { path: 'cias/:ciaId/sedes', redirect: '/sedes' },
      { path: 'cias/:ciaId/resoluciones', redirect: '/resoluciones' },
      { path: 'cias/:ciaId/terceros', redirect: '/terceros' },
      { path: 'cias/:ciaId/servicios', redirect: '/servicios' },
      { path: 'cias/:ciaId/facturas/nueva', redirect: '/facturas/nueva' },
      { path: 'cias/:ciaId/facturas', redirect: '/facturas' },
      { path: 'cias/:ciaId/notas', redirect: '/notas' },
      { path: 'cias/:ciaId/usuarios', redirect: '/usuarios' },
      { path: 'admin/cias/:ciaId', redirect: '/admin/config' },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    component: () => import('src/pages/ErrorNotFound.vue'),
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to, from, next) => {
  const token = getToken();
  const user = getUser() || {};

  if (to.matched.some((r) => r.meta.requiresAuth) && !token) {
    return next('/login');
  }
  if (to.path === '/login' && token) {
    return next('/dashboard');
  }

  const userRol = resolveUserRol(user);

  if (to.matched.some((r) => r.meta.requireSuperadmin) && userRol !== 'superadmin') {
    return next('/dashboard');
  }

  const denyRoles = to.matched.find((r) => r.meta.denyRoles)?.meta.denyRoles;
  if (denyRoles && denyRoles.includes(userRol)) {
    return next('/dashboard');
  }

  const allowRoles = to.matched.find((r) => r.meta.allowRoles)?.meta.allowRoles;
  if (allowRoles && !allowRoles.includes(userRol)) {
    return next('/dashboard');
  }

  if (to.path.includes('/usuarios') && userRol === 'admin' && !user.can_manage_users) {
    return next('/dashboard');
  }

  const requiresCompany = to.matched.some((r) => r.meta.requireCompanyContext);
  if (requiresCompany) {
    if (userRol === 'superadmin') {
      if (!hasSelectedCia()) {
        return next('/dashboard');
      }
    } else if (!user.cia_id) {
      return next('/dashboard');
    }
  }

  next();
});

export default router;
