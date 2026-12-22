// Service worker: guarda la app para que funcione sin conexión y gestiona las actualizaciones.
//
// VERSION la sustituye la GitHub Action en cada despliegue por el commit (ver .github/workflows/pages.yml).
// Al cambiar, el navegador instala la versión nueva "en espera" y la app muestra el aviso
// «Nueva versión disponible». Al pulsar «Actualizar» se activa y se recarga.
//
// Si añades archivos, inclúyelos en ASSETS (la Action comprueba que no falte ninguno).
const VERSION = '__BUILD__';
const DEV = VERSION.startsWith('__');
const CACHE = `gymlog-${VERSION}`;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/db.js',
  './js/utils.js',
  './js/ui.js',
  './js/stats.js',
  './js/workouts.js',
  './js/rest.js',
  './js/picker.js',
  './js/update.js',
  './js/cloud.js',
  './js/push.js',
  './js/body.js',
  './js/data/exercises.js',
  './js/views/calendar.js',
  './js/views/year.js',
  './js/views/progress.js',
  './js/views/workout-detail.js',
  './js/views/workout-edit.js',
  './js/views/train.js',
  './js/views/routines.js',
  './js/views/routine-edit.js',
  './js/views/exercises.js',
  './js/views/exercise-detail.js',
  './js/views/settings.js',
  './js/views/body.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' evita la caché HTTP (GitHub Pages cachea 10 min) y asegura archivos de esta versión.
    await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
    // Migración: la primera versión (gymlog-v1) no sabía mostrar el aviso; se sustituye directamente.
    if ((await caches.keys()).includes('gymlog-v1')) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('gymlog-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data?.type === 'VERSION') e.ports[0]?.postMessage(VERSION);
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  if (DEV) {
    // En local: siempre lo último de la red; la caché solo como respaldo sin conexión.
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })),
    );
    return;
  }

  // Publicada: primero la caché de esta versión (instantáneo y sin conexión).
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' ? await cache.match('./') : undefined);
    if (cached) return cached;
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  })());
});

// ---- Notificaciones push (recordatorio del peso de los lunes, ver js/push.js) ----
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Peso del lunes', {
    body: d.body || 'Apunta tu peso de esta semana',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: d.tag || 'body-weight',
    renotify: true,
    data: { url: d.url || '#/body?add=1' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '#/body?add=1', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((c) => c.url.startsWith(self.registration.scope));
    if (w) { await w.focus(); return w.navigate(url).catch(() => w.postMessage({ type: 'OPEN', url })); }
    return self.clients.openWindow(url);
  })());
});
