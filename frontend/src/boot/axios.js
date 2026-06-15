import { boot } from 'quasar/wrappers';
import axios from 'axios';
import { getSelectedCia } from 'src/utils/selectedCia';
import { getToken, getUser, clearSession, broadcastAuthEvent } from 'src/utils/authSession';

const api = axios.create({ baseURL: 'http://localhost:3010/api' });

api.interceptors.request.use((config) => {
  const token = getToken();
  const user = getUser() || {};

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (user?.session_id) {
    config.headers['X-Session-Id'] = user.session_id;
  }

  const isSuperadmin = user?.rol === 'superadmin' || user?.grupo === 'superadmin';
  if (isSuperadmin) {
    const cia = getSelectedCia();
    const path = String(config.url || '');
    if (cia?.id && path.includes('/empresa')) {
      config.headers['X-Cia-Context'] = String(cia.id);
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearSession();
      broadcastAuthEvent('logout');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default boot(({ app }) => {
  app.config.globalProperties.$api = api;
});

export { api };
