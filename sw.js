/* Guarda la app (no los datos) para que abra sin conexión. Sube VERSION al cambiar archivos. */
const VERSION = 'visor-5.18.0';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'parser.js', 'calc.js', 'lock.js', 'sync.js', 'pp.js', 'analisis.js', 'chart.umd.min.js', 'xlsx.full.min.js', 'figtree.woff2', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('visor-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Primero la red, para ver siempre la última versión. La copia para usar sin conexión solo se cambia entera, al instalar:
// si se guardara archivo a archivo, una descarga a medias mezclaría versiones.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || new URL(e.request.url).pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
