import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';

const isPreviewOrDev =
  typeof window !== 'undefined' &&
  (window.location.hostname.includes('ais-dev-') ||
    window.location.hostname.includes('ais-pre-') ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    Boolean(import.meta.env.DEV));

if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  if (isPreviewOrDev) {
    // In preview/dev environments, unregister service workers to prevent stale-chunk reload loops
    try {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => void r.unregister());
      }).catch(() => {});
    } catch {
      // Ignore
    }
  } else {
    try {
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
                  '/sw.js';

                const scriptValid = await isValidServiceWorkerScript(targetUrl);
                if (!scriptValid) {
                  return;
                }
                await registration.update();
              } catch {
                // Ignore transient SW update errors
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
        const targetSwPath = '/sw.js';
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
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    // Intercept dynamic preload errors without triggering a forced reload loop
    event.preventDefault();
    console.warn('Vite dynamic module preload warning:', event);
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
