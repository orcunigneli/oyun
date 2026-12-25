// Telefona kurulum ve internetsiz oynama. Dosya adlarının sonundaki sürüm numarası (?v=) sayesinde
// her sürüm yalnızca kendi dosyalarıyla çalışır. V ve FILES satırını surum.mjs yazar.
const V = 'c2cf7d73c0', FILES = ['style.css', 'lib/rapier.mjs', 'lib/three.min.js', 'src/audio.js', 'src/config.js', 'src/isim.js', 'src/levels.js', 'src/main.js', 'src/scores.js', 'src/sim.js', 'src/track.js', 'src/view.js'];
const KEEP = 'devirme-' + V, SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(KEEP).then(c => c.addAll([...SHELL, ...FILES.map(f => `${f}?v=${V}`)].map(u => new Request(u, { cache: 'reload' }))))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('devirme') && n !== KEEP).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Sayfa: hep en yenisi, internet yoksa kurulu olan. Sürümlü dosya: önce kurulu olan, yoksa internetten.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request.url, { cache: 'no-store' }).catch(() => caches.match('./')));
  else if (u.searchParams.has('v')) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  else e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
