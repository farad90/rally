import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.1.0') },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        id: '/',
        name: 'My Court',
        short_name: 'My Court',
        description: 'رقابت رده‌بندی‌شده در ورزش‌های راکتی',
        lang: 'fa',
        dir: 'rtl',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-maskable.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never cache API responses — this is a live-data app, not an
        // offline-first one in phase 1. Only the static app shell is
        // precached, so a stale service worker can't silently serve old
        // standings/challenges (the exact class of bug this repo's own
        // CLAUDE.md has hit more than once with a stuck PWA cache).
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  server: { port: 5180 },
});
