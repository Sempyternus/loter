// Service worker: la app abre sin conexión con lo último que vio. Siempre intenta la red primero
// (así nunca queda una versión vieja) y si no hay conexión usa la copia guardada.
// La marca de versión del nombre de la caché la reemplaza scripts/armar-sitio.js en cada publicación.
const CACHE = 'loter-__VERSION__';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()),
));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(resp => {
    if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
    return resp;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || Response.error())));
});
