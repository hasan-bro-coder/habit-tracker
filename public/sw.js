// Offline support: pre-caches the app shell on install, then keeps it fresh.
const CACHE = 'habits-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const base = self.registration.scope;
      const urls = new Set([
        base,
        base + 'manifest.webmanifest',
        base + 'icon.svg',
        base + 'icon-192.png',
        base + 'icon-512.png',
        base + 'apple-touch-icon.png',
      ]);

      // Find the hashed JS/CSS files that the built index.html points to.
      try {
        const html = await (await fetch(base, { cache: 'reload' })).text();
        for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
          const u = new URL(m[1], base);
          if (u.origin === location.origin) urls.add(u.href);
        }
      } catch {
        /* offline during install: runtime caching will fill in later */
      }

      await Promise.all([...urls].map((u) => cache.add(u).catch(() => {})));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Pages: network first so updates arrive, cache when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(self.registration.scope, copy));
          return res;
        })
        .catch(() => caches.match(self.registration.scope))
    );
    return;
  }

  // Everything else: serve from cache instantly, refresh in the background.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
