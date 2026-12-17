// Service worker: guarda la app en caché para que funcione sin conexión.
// Estrategia "stale-while-revalidate": sirve lo guardado y actualiza en segundo plano.
// Al cambiar la lista de archivos, sube la versión.
const CACHE = 'gymlog-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/db.js',
  './js/utils.js',
  './js/ui.js',
  './js/stats.js',
  './js/workouts.js',
  './js/rest.js',
  './js/picker.js',
  './js/data/exercises.js',
  './js/views/calendar.js',
  './js/views/workout-detail.js',
  './js/views/workout-edit.js',
  './js/views/train.js',
  './js/views/routines.js',
  './js/views/routine-edit.js',
  './js/views/exercises.js',
  './js/views/exercise-detail.js',
  './js/views/settings.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
