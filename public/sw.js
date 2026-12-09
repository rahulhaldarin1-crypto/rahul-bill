/* Glamour Galleria Safe Service Worker (PWABuilder / TWA compatible)
 * Bypass rules ensure Firebase Auth, Google OAuth redirects, live Firestore,
 * Cloudinary uploads/media, /api/* routes, and hashed Vite /assets/* bundles
 * are never served stale or corrupted with an HTML fallback.
 */

const CACHE_NAME = 'glamour-galleria-shell-v7';
const SHELL_URLS = [
  '/offline.html',
  '/manifest.json',
  '/manifest-admin.json',
  '/manifest-message.json',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/gg-message-logo.png',
  '/gg-message-192x192.png',
  '/gg-message-512x512.png',
  '/gg-message-maskable-512x512.png',
  '/gg-message-apple-touch-icon.png',
  '/gg-message-og.png',
  '/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(SHELL_URLS).catch(() => undefined);
        try {
          const rootResp = await fetch('/', { cache: 'no-store' });
          const ct = (rootResp.headers.get('content-type') || '').toLowerCase();
          if (rootResp.ok && rootResp.type === 'basic' && ct.includes('text/html')) {
            await cache.put('/', rootResp);
          }
        } catch {
          // Ignore network failure during install
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldBypassRequest(request) {
  if (request.method !== 'GET') return true;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return true;
  }

  // Never intercept cross-origin calls (Firebase, Google OAuth, Cloudinary, Fonts, etc.)
  if (url.origin !== self.location.origin) {
    return true;
  }

  // Never intercept Firebase Auth handlers, Firebase reserved paths, API routes,
  // live APK version metadata, or Vite content-hashed /assets/* bundles
  if (
    url.pathname === '/robots.txt' ||
    url.pathname === '/sitemap.xml' ||
    url.pathname === '/apk-version.json' ||
    url.pathname === '/index.html' ||
    url.pathname.startsWith('/__/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/assets/')
  ) {
    return true;
  }

  // Never intercept OAuth/redirect or live cache-busting query callbacks
  if (
    url.searchParams.has('code') ||
    url.searchParams.has('state') ||
    url.searchParams.has('apiKey') ||
    url.searchParams.has('authuser') ||
    url.searchParams.has('gg_ota') ||
    url.searchParams.has('gg_boot') ||
    url.searchParams.has('gg_v')
  ) {
    return true;
  }

  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (shouldBypassRequest(request)) {
    return;
  }

  // Navigation requests: Network-first so mobile browsers always receive the latest hashed CSS/JS refs
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (
            response &&
            response.ok &&
            response.type === 'basic' &&
            contentType.includes('text/html')
          ) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(async () => {
          const cached =
            (await caches.match('/')) ||
            (await caches.match('/index.html')) ||
            (await caches.match('/offline.html'));
          return cached || Response.error();
        })
    );
    return;
  }

  // Same-origin manifest & PWA icons
  const url = new URL(request.url);
  if (
    url.pathname === '/manifest.json' ||
    url.pathname === '/manifest-admin.json' ||
    url.pathname === '/manifest-message.json'
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (response && response.ok && !contentType.includes('text/html')) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || Response.error())
    );
    return;
  }

  const isIconAsset = /\.(?:png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname);
  if (!isIconAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          const contentType = (
            networkResponse.headers.get('content-type') || ''
          ).toLowerCase();
          if (
            networkResponse &&
            networkResponse.ok &&
            networkResponse.type === 'basic' &&
            !contentType.includes('text/html')
          ) {
            const copy = networkResponse.clone();
            void caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse || Response.error());

      return cachedResponse || networkFetch;
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow('/');
        }
        return undefined;
      })
  );
});
