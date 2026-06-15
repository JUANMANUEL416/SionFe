import { defineStore } from 'pinia';
import { api } from 'src/boot/axios';
import {
  getToken,
  getUser,
  setSession,
  updateStoredUser,
  clearSession,
  broadcastAuthEvent,
} from 'src/utils/authSession';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: getToken(),
    user: getUser(),
  }),

  getters: {
    isLoggedIn: (state) => !!state.token,
    userName: (state) => state.user?.nombre || '',
    userCiaId: (state) => state.user?.cia_id,
    userRol: (state) => state.user?.rol || '',
    isSuperadmin: (state) => state.user?.rol === 'superadmin' || state.user?.grupo === 'superadmin',
    isAdmin: (state) => state.user?.rol === 'admin' || state.user?.grupo === 'admin',
    canManageUsers: (state) => {
      if (!state.user) return false;
      if (state.user.rol === 'superadmin' || state.user.grupo === 'superadmin') return true;
      return !!state.user.can_manage_users;
    },
  },

  actions: {
    async login(email, password) {
      const { data } = await api.post('/auth/login', { email, password });
      this.token = data.token;
      this.user = data.user;
      setSession(data.token, data.user);
      return data;
    },

    updateUser(user) {
      this.user = { ...this.user, ...user };
      updateStoredUser(this.user);
      broadcastAuthEvent('session-update', { userId: this.user?.id });
    },

    logout() {
      this.token = null;
      this.user = null;
      clearSession();
      broadcastAuthEvent('logout');
    },
  },
});
