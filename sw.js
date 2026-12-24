// İnternet varken hep son sürüm gelir, yokken en son açılan sürüm oynanır
const KEEP = 'devirme';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'lib/three.min.js', 'lib/rapier.mjs', ...['main', 'sim', 'track', 'levels', 'view', 'audio', 'scores', 'isim', 'config'].map(f => `src/${f}.js`)];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(KEEP).then(c => c.addAll(FILES))); });
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && r.status === 200) { const k = r.clone(); caches.open(KEEP).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
