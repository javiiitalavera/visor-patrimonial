/* Guarda la app (no los datos) para que abra sin conexión. Sube VERSION al cambiar archivos. */
const VERSION = 'visor-4.5.0';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'parser.js', 'calc.js', 'lock.js', 'pp.js', 'analisis.js', 'chart.umd.min.js', 'xlsx.full.min.js', 'figtree.woff2', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('visor-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Primero la red, para ver siempre la última versión; sin conexión, la copia guardada.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
