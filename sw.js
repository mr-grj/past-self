const PREFIX = 'pastself-';
const VERSION = PREFIX + 'v10';
const FILES = ['./', 'index.html', 'style.css', 'icon.svg', 'icon-512.png', 'manifest.webmanifest',
  'src/config.js', 'src/sim.js', 'src/replay.js', 'src/storage.js', 'src/platform.js', 'src/leaderboard.js', 'src/audio.js', 'src/render.js', 'src/main.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== VERSION).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(req).then((r) => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return r;
  }).catch(() => caches.match(req, { cacheName: VERSION }).then((hit) => hit || caches.match(req, { cacheName: VERSION, ignoreSearch: true }))
    .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./', { cacheName: VERSION }) : Response.error()))));
});
