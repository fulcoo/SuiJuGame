import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import './assets/main.css';
import { router } from './router';

function bootstrap() {
  const app = createApp(App);
  app.use(createPinia());
  app.use(router);
  app.mount('#app');
}

// Wait for deviceready when running inside Cordova, otherwise mount immediately
const isCordovaRuntime =
  typeof window !== 'undefined' &&
  Boolean(
    window._cordovaNative ||
      window.cordova ||
      (typeof navigator !== 'undefined' &&
        (navigator.userAgent.includes('SuiJuCordovaApp') || navigator.userAgent.includes('Cordova')))
  );

if (typeof document !== 'undefined' && isCordovaRuntime) {
  let mounted = false;
  const start = () => {
    if (mounted) return;
    mounted = true;
    bootstrap();
  };
  document.addEventListener('deviceready', start, false);
  if (!window.cordova) {
    const script = document.createElement('script');
    script.src = 'cordova.js';
    script.async = false;
    document.head.appendChild(script);
  }
  setTimeout(start, 3000);
} else {
  bootstrap();
}
