const CACHE_NAME = 'shuangwen-reading-v1.2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './js/stories-data.js',
  './images/squirrel_1.jpg',
  './images/squirrel_2.jpg',
  './images/squirrel_3.jpg',
  '../css/style.css',
  '../js/analytics.js',
  '../js/app.js',
  '../images/icon-192.png',
  '../images/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME && key.startsWith('shuangwen-')).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.headers.get('range')) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
        }
        return networkRes;
      }).catch(() => cached);
    })
  );
});
