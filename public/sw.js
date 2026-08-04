// Rally PWA service worker — a hand-written, dependency-free runtime cache
// (no Workbox: this app has no existing build-time asset-manifest
// integration to hook a precache list into, and a runtime strategy needs
// no extra tooling). Two rules only:
//   1. Same-origin static assets (JS/CSS/fonts/images, Expo's hashed
//      _expo/static/* bundle files) — cache-first, since a hashed
//      filename never changes meaning once fetched once.
//   2. Navigations (HTML) — network-first, falling back to the cached
//      app shell when offline, so a repeat visit still opens something.
// Everything cross-origin (the real API, object storage, etc.) is never
// touched here — those are always live, dynamic data and must never be
// served stale from a cache.
const CACHE_NAME = 'rally-shell-v1';
const SHELL_URL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll([SHELL_URL])),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never intercept cross-origin requests (the real API, object storage,
  // Sentry, etc.) — those must always be live network calls.
  if (url.origin !== self.location.origin) return;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(SHELL_URL).then((res) => res ?? Response.error()),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
