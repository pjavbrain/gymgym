// Service worker: precache total -> la app funciona 100% sin conexion.

const CACHE = 'gymgym-v7';

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './rutina.json',
  './casa-equipo.json',
  './casa-sin-equipo.json',
  './css/styles.css',
  './js/app.js',
  './js/db.js',
  './js/rutina.js',
  './js/ui.js',
  './js/timer.js',
  './js/reloj.js',
  './js/sonido.js',
  './js/exportar.js',
  './js/ayuda.js',
  './js/glosario.js',
  './js/vistas/modos.js',
  './js/vistas/dias.js',
  './js/vistas/casa.js',
  './js/vistas/ejercicios.js',
  './js/vistas/ejercicio.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;

  ev.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && new URL(req.url).origin === self.location.origin) {
            const copia = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copia));
          }
          return res;
        })
        .catch(() => {
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'offline' });
        });
    })
  );
});
