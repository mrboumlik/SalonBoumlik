import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {transform as lightningTransform} from 'lightningcss';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

function stripAtSupportsColorMix(input: string): string {
  let out = '';
  let i = 0;
  const marker = '@supports (color:color-mix(';
  while (i < input.length) {
    const idx = input.indexOf(marker, i);
    if (idx === -1) {
      out += input.slice(i);
      break;
    }
    out += input.slice(i, idx);
    const braceStart = input.indexOf('{', idx);
    if (braceStart === -1) {
      out += input.slice(idx);
      break;
    }
    let depth = 0;
    let j = braceStart;
    while (j < input.length) {
      if (input[j] === '{') depth++;
      else if (input[j] === '}') {
        depth--;
        if (depth === 0) {
          j++;
          break;
        }
      }
      j++;
    }
    i = j;
  }
  return out;
}

function unwrapAtLayers(input: string): string {
  const cleaned = input.replace(/@layer\s+[a-zA-Z0-9_,\s-]+;/g, '');
  let out = '';
  let i = 0;
  while (i < cleaned.length) {
    const idx = cleaned.indexOf('@layer ', i);
    if (idx === -1) {
      out += cleaned.slice(i);
      break;
    }
    out += cleaned.slice(i, idx);
    const braceStart = cleaned.indexOf('{', idx);
    if (braceStart === -1) {
      out += cleaned.slice(idx);
      break;
    }
    let depth = 0;
    let j = braceStart;
    while (j < cleaned.length) {
      if (cleaned[j] === '{') depth++;
      else if (cleaned[j] === '}') {
        depth--;
        if (depth === 0) {
          out += cleaned.slice(braceStart + 1, j);
          j++;
          break;
        }
      }
      j++;
    }
    i = j;
  }
  return out;
}

function downlevelLegacyCss(rawCss: string, filename: string, minify: boolean): string {
  let css = stripAtSupportsColorMix(rawCss);
  css = unwrapAtLayers(css);
  // Make space-*/divide-* utilities work on Chrome < 88 without :where()
  css = css.replace(/:where\((\.(?:space|divide)-[xy]-[^)]+>:not\(:last-child\))\)/g, '$1');

  const result = lightningTransform({
    filename,
    code: Buffer.from(css, 'utf8'),
    minify,
    targets: {
      chrome: 79 << 16,
      safari: 13 << 16,
      firefox: 78 << 16,
    },
  });
  return Buffer.from(result.code).toString('utf8');
}

function legacyCssCompatibilityPlugin(): Plugin {
  return {
    name: 'salon-boumlik-legacy-css-compat',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'asset' && fileName.endsWith('.css')) {
          const sourceText =
            typeof chunk.source === 'string'
              ? chunk.source
              : Buffer.from(chunk.source).toString('utf8');
          chunk.source = downlevelLegacyCss(sourceText, fileName, true);
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      legacyCssCompatibilityPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: false,
        includeAssets: [
          'favicon.ico',
          'favicon-64x64.png',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'sw-push.js',
        ],
        workbox: {
          importScripts: ['/sw-push.js'],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['favicon.ico', 'pwa-192x192.png', 'icon.svg'],
          navigateFallback: null,
          ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^__sb_v$/],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                url.origin === location.origin &&
                /^\/(?:sw\.js|dev-sw\.js|sw-push\.js|workbox-.*)$/.test(url.pathname),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ url, request }) =>
                url.origin === location.origin &&
                (request.mode === 'navigate' || url.pathname === '/index.html') &&
                !url.pathname.startsWith('/api/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'sb-pages-v2',
                networkTimeoutSeconds: 6,
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(?:firestore|firebase|firebaseinstallations|identitytoolkit|securetoken|fcm)\.googleapis\.com\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ url }) =>
                url.origin === location.origin && url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ url, request }) =>
                url.origin === location.origin &&
                url.pathname.startsWith('/assets/') &&
                (request.destination === 'script' || request.destination === 'style'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'sb-assets-v2',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ url, request }) =>
                url.origin === location.origin && request.destination === 'image',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'sb-images-v1',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: {
                  maxEntries: 8,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      target: ['es2020', 'chrome79', 'safari14', 'firefox78'],
      cssTarget: ['chrome79', 'safari13', 'firefox78'],
    },
    resolve: {
      alias: {
        '@': ROOT_DIR,
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
