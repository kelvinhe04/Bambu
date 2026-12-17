/* Bambú: guarda la app para usarla sin internet (la IA sí necesita conexión, salvo Ollama local) */
const CACHE = 'ritmo-v27';
const CORE = ['./', 'index.html', 'app.js', 'words.js', 'hsk-book.js', 'hanzi-writer.min.js', 'icon.svg', 'manifest.webmanifest'];
// Datos grandes que casi no cambian: primero desde la caché. El resto (página y código): primero desde internet.
const DATA = /\/(dict-zh-|strokes-|ex-|aud-zh|grammar-zh|hanzi-writer|fb-)/;
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ritmo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const save = r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; };
  if (DATA.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(save)));
  } else {
    e.respondWith((e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request, { cache: 'no-cache' })).then(save).catch(() => caches.match(e.request)));
  }
});
