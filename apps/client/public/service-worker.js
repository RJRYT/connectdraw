/* ConnectDraw PWA service worker. Private API and Socket.IO traffic is never cached. */
const CACHE_PREFIX = 'connectdraw-';
const APP_CACHE = `${CACHE_PREFIX}app-v1`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-v1`;
const APP_SHELL = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_CACHE);
      await cache.addAll(APP_SHELL);

      // Precache Vite's hashed entry JavaScript/CSS during install. The first page
      // load is normally uncontrolled, so runtime caching alone would miss it.
      const index = await cache.match('/index.html');
      if (index) {
        const html = await index.text();
        const assetPaths = [...html.matchAll(/(?:src|href)=[\"']([^\"']+)[\"']/g)]
          .map((match) => match[1])
          .map((assetPath) => new URL(assetPath, self.location.origin))
          .filter(
            (assetUrl) =>
              assetUrl.origin === self.location.origin && assetUrl.pathname.startsWith('/assets/'),
          )
          .map((assetUrl) => assetUrl.href);
        if (assetPaths.length) await cache.addAll(assetPaths);
      }

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) => name.startsWith(CACHE_PREFIX) && ![APP_CACHE, RUNTIME_CACHE].includes(name),
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache authenticated API responses, socket handshakes, or live collaboration traffic.
  if (
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/socket.io/')
  )
    return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(APP_CACHE);
            await cache.put('/index.html', response.clone());
          }
          return response;
        } catch {
          return (
            (await caches.match(request)) ||
            (await caches.match('/index.html')) ||
            (await caches.match('/offline.html'))
          );
        }
      })(),
    );
    return;
  }

  const isAppAsset =
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest';
  if (!isAppAsset) return;

  const cachePromise = caches.open(RUNTIME_CACHE);
  const refreshPromise = fetch(request).then(async (response) => {
    if (response.ok && response.type === 'basic') {
      const cache = await cachePromise;
      await cache.put(request, response.clone());
    }
    return response;
  });
  // Register the background cache write while the fetch event is still active.
  event.waitUntil(refreshPromise.then(() => undefined).catch(() => undefined));
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return refreshPromise.catch(() => new Response('', { status: 504, statusText: 'Offline' }));
    }),
  );
});
