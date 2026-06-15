import { boot } from 'quasar/wrappers';
import { useAuthStore } from 'src/stores/auth';
import {
  getToken,
  getUser,
  subscribeAuthChannel,
} from 'src/utils/authSession';
import { getSelectedCia } from 'src/utils/selectedCia';

function notifySessionChanged() {
  window.dispatchEvent(new CustomEvent('sion:session-changed', {
    detail: { selectedCia: getSelectedCia() },
  }));
}

export default boot(({ app, router }) => {
  const pinia = app.config.globalProperties.$pinia;

  function applySessionFromStorage({ redirectLogin = false, reloadOnUserChange = false } = {}) {
    const auth = useAuthStore(pinia);
    const prevUserId = auth.user?.id;
    const token = getToken();
    const user = getUser();

    if (!token) {
      auth.$patch({ token: null, user: null });
      notifySessionChanged();
      if (redirectLogin && router.currentRoute.value.path !== '/login') {
        router.replace('/login');
      }
      return;
    }

    const userChanged = prevUserId != null && user?.id != null && prevUserId !== user.id;
    auth.$patch({ token, user });
    notifySessionChanged();

    if (userChanged && reloadOnUserChange) {
      window.location.reload();
    }
  }

  window.addEventListener('storage', (event) => {
    if (!event.key || !['token', 'user', 'selectedCia'].includes(event.key)) return;

    if (event.key === 'selectedCia') {
      notifySessionChanged();
      return;
    }

    if (!event.newValue && event.key === 'token') {
      applySessionFromStorage({ redirectLogin: true });
      return;
    }

    applySessionFromStorage({ reloadOnUserChange: true });
  });

  subscribeAuthChannel((message) => {
    if (!message?.type) return;

    if (message.type === 'logout') {
      applySessionFromStorage({ redirectLogin: true });
    } else if (message.type === 'session-update') {
      applySessionFromStorage();
    }
  });
});
