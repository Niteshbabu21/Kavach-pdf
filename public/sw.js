/* Kavach PDF service worker.
 *
 * Purpose: the app genuinely works offline after the first load, which is
 * part of the privacy story — no server is involved in processing files.
 *
 * Strategy:
 *  - Navigations: network-first, falling back to the cached app shell.
 *  - Same-origin assets (JS/CSS/icons): cache-first, filled at runtime,
 *    so hashed build assets and the OCR engine are cached on first use
 *    rather than forced into the install download.
 *  - Nothing cross-origin is fetched or cached; the app makes no
 *    cross-origin requests.
 * Bump CACHE_VERSION on every release so old caches are dropped.
 */
const CACHE_VERSION = 'kavach-v6.5.0';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.svg',
  './fonts/playfair-display-variable.woff2',
  './fonts/inter-variable.woff2',
  './fonts/jetbrains-mono-variable.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// The page asks the waiting worker to take over when the user accepts
// the "new version" prompt.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches
            .open(CACHE_VERSION)
            .then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() =>
          caches
            .match('./index.html', { ignoreSearch: true })
            .then((cached) => cached || caches.match('./')),
        ),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches
            .open(CACHE_VERSION)
            .then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
