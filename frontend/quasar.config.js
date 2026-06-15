const { configure } = require('quasar/wrappers');

module.exports = configure(function () {
  return {
    boot: ['axios', 'auth-sync', 'ui-components'],
    css: ['app.scss'],
    extras: ['roboto-font', 'material-icons'],
    build: {
      target: { browser: ['es2019', 'edge88', 'firefox78', 'chrome87', 'safari13.1'] },
      vueRouterMode: 'history',
      vitePlugins: [],
    },
    devServer: {
      port: 8080,
      open: false,
    },
    framework: {
      config: {
        notify: { position: 'top-right', timeout: 3000 },
      },
      plugins: ['Notify', 'Dialog', 'Loading', 'LocalStorage'],
    },
    animations: [],
  };
});
