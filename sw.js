const CACHE_NAME = 'zen-cache-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request);

      const networkFetch = fetch(event.request, { cache: 'no-cache' })
        .then(async (response) => {
          if (response && response.status === 200) {
            const responseForCache = response.clone();
            const responseForCompare = response.clone();

            let changed = false;
            if (cached) {
              try {
                const [oldText, newText] = await Promise.all([
                  cached.clone().text(),
                  responseForCompare.text()
                ]);
                changed = oldText !== newText;
              } catch (e) {}
            }

            await cache.put(event.request, responseForCache);

            if (changed) {
              const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
              clients.forEach((client) => client.postMessage({ type: 'APP_UPDATED' }));
            }
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const networkResponse = await networkFetch;
      return networkResponse || Response.error();
    })
  );
});
