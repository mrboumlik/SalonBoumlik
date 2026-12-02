import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    let hadInitialController = Boolean(navigator.serviceWorker.controller);
    const SW_RELOAD_FLAG = 'sb_sw_reloaded_v1';

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadInitialController) {
        hadInitialController = true;
        return;
      }
      try {
        if (window.sessionStorage && window.sessionStorage.getItem(SW_RELOAD_FLAG) === '1') {
          return;
        }
        window.sessionStorage?.setItem(SW_RELOAD_FLAG, '1');
      } catch {
        // Ignore sessionStorage restrictions
      }
      window.location.reload();
    });

    const isValidServiceWorkerScript = async (scriptUrl: string): Promise<boolean> => {
      if (typeof fetch !== 'function') return true;
      try {
        const res = await fetch(scriptUrl, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok) return false;
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        return contentType.includes('javascript') || contentType.includes('ecmascript');
      } catch {
        return false;
      }
    };

    const startPwaRegistration = () => {
      registerSW({
        immediate: true,
        onRegisteredSW(swUrl, registration) {
          if (!registration) return;
          let lastCheckAt = Date.now();
          let updateInFlight = false;

          const checkForUpdates = async () => {
            const now = Date.now();
            if (updateInFlight || now - lastCheckAt < 5 * 60 * 1000) return;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

            lastCheckAt = now;
            updateInFlight = true;
            try {
              const targetUrl =
                registration.active?.scriptURL ||
                registration.installing?.scriptURL ||
                registration.waiting?.scriptURL ||
                swUrl ||
                (import.meta.env.DEV ? '/dev-sw.js?dev-sw' : '/sw.js');

              const scriptValid = await isValidServiceWorkerScript(targetUrl);
              if (!scriptValid) {
                return;
              }
              await registration.update();
            } catch {
              // Ignore transient SW update errors (e.g., offline or gateway cold-start)
            } finally {
              updateInFlight = false;
            }
          };

          const triggerCheck = () => {
            void checkForUpdates();
          };

          window.addEventListener('focus', triggerCheck);
          window.addEventListener('online', triggerCheck);
          if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', () => {
              if (document.visibilityState === 'visible') {
                triggerCheck();
              }
            });
          }
        },
        onRegisterError(error) {
          console.warn('PWA service worker registration note:', error);
        },
      });
    };

    const initPwaServiceWorker = async () => {
      const targetSwPath = import.meta.env.DEV ? '/dev-sw.js?dev-sw' : '/sw.js';
      const retryDelays = [0, 3500, 7000];
      for (const delayMs of retryDelays) {
        if (delayMs > 0) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, delayMs));
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          return;
        }
        const valid = await isValidServiceWorkerScript(targetSwPath);
        if (valid) {
          startPwaRegistration();
          return;
        }
      }
    };

    void initPwaServiceWorker();
  } catch (err) {
    console.warn('PWA registration skipped in restricted context:', err);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    const CHUNK_RELOAD_FLAG = 'sb_chunk_recover_v1';
    try {
      if (window.sessionStorage && window.sessionStorage.getItem(CHUNK_RELOAD_FLAG) === '1') {
        return;
      }
      window.sessionStorage?.setItem(CHUNK_RELOAD_FLAG, '1');
    } catch {
      // Ignore sessionStorage restrictions
    }
    const clearAndReload = async () => {
      try {
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
        if ('caches' in window) {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((k) => window.caches.delete(k)));
        }
      } catch {
        // Ignore cache clearing errors
      }
      window.location.reload();
    };
    void clearAndReload();
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
  if (typeof window !== 'undefined') {
    (window as unknown as { __SB_BOOT_OK?: boolean }).__SB_BOOT_OK = true;
    try {
      window.sessionStorage?.removeItem('sb_boot_recover_v1');
      window.sessionStorage?.removeItem('sb_chunk_recover_v1');
    } catch {
      // Ignore
    }
  }
}
