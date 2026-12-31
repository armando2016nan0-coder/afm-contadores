// Checador AFM: guarda la aplicación para abrirla aunque no haya internet.
const CACHE = 'checador-v1';
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const c = r.clone();
          caches.open(CACHE).then((k) => k.put(e.request, c));
        }
        return r;
      })
      .catch(() => caches.match(e.request)),
  );
});
