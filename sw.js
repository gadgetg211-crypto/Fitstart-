const CACHE_PREFIX = 'fitstart-';
const CACHE_NAME = CACHE_PREFIX + 'v21';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
const PHOTO_HOSTS = ['www.themealdb.com', 'images.unsplash.com', 'raw.githubusercontent.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const save = async (request, response) => {
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response).catch(() => {});
};

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // The page: network first, saved copy when offline
  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request.url, { cache: 'no-cache' })
        .then(async (res) => {
          if (res.ok) await save('./index.html', res.clone());
          return res;
        })
        .catch(async () => (await caches.match('./index.html')) || Response.error())
    );
    return;
  }

  const photo = PHOTO_HOSTS.includes(url.hostname);
  if (!photo && url.origin !== self.location.origin) return;

  // Files and photos: saved copy first. Photos also refresh in the background.
  e.respondWith(caches.match(request).then((hit) => {
    if (hit && !photo) return hit;
    const net = fetch(request).then(async (res) => {
      if (res.ok || res.type === 'opaque') await save(request, res.clone());
      return res;
    });
    if (!hit) return net;
    e.waitUntil(net.catch(() => {}));
    return hit;
  }));
});
