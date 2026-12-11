/* Service worker de la app instalable (Aislaciones Quilmes).
   - Solo maneja la página en sí (index.html) y los íconos/manifest.
   - La página se pide SIEMPRE a la red primero (así cada vez se abre la
     última versión publicada y el control de versión de la app sigue
     funcionando igual); la copia guardada se usa solo si no hay conexión.
   - NUNCA toca los pedidos al backend (Apps Script / Google Sheet), ni a
     Google Fonts, ni nada de otro dominio: esos pasan directo, sin caché.
     Los datos siempre se leen y guardan en la planilla como hasta ahora. */
const CACHE = 'aq-app-v1';
const ESTATICOS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ESTATICOS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // backend, fuentes, etc.: sin tocar

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put('pagina', copia)); }
          return res;
        })
        .catch(() => caches.open(CACHE).then((c) => c.match('pagina')).then((r) => r || Response.error()))
    );
    return;
  }

  const nombre = url.pathname.split('/').pop();
  if (ESTATICOS.includes(nombre)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
  }
});
