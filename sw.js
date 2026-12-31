const CACHE_PREFIX = 'fitstart-';
const CACHE_NAME = CACHE_PREFIX + 'v18';
const ASSETS = ['./', './index.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        const fresh = (url) => new Request(url, { cache: 'reload' });
        await cache.addAll(ASSETS.map(fresh));
        for (const url of ['./manifest.json', './icon-wr-192.png', './icon-wr-512.png', './assets/hero.jpg', './assets/cover.jpg', './assets/train.jpg']) {
          await cache.add(fresh(url)).catch(() => {});
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Only remove FitStart caches: other apps on the same domain share this storage
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request.url, { cache: 'no-cache' });
    if (response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (err) {
    return (await cache.match(request, { ignoreSearch: true }))
      || (await cache.match('./index.html'))
      || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isPage = request.mode === 'navigate'
    || (url.origin === self.location.origin && url.pathname.endsWith('/index.html'));

  if (isPage) {
    e.respondWith(networkFirst(request));
    return;
  }

  // Online photos: show the saved copy at once and refresh it in the background
  if (['www.themealdb.com', 'images.unsplash.com', 'raw.githubusercontent.com'].includes(url.hostname)) {
    e.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(request);
      const net = fetch(request).then((res) => {
        cache.put(request, res.clone()).catch(() => {});
        return res;
      });
      if (hit) {
        net.catch(() => {});
        return hit;
      }
      return net;
    }));
    return;
  }

  // Everything else: cache first, then network
  e.respondWith(
    caches.open(CACHE_NAME)
      .then((cache) => cache.match(request))
      .then((res) => res || fetch(request))
  );
});
