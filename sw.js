const PREFIX = 'pastself-';
const VERSION = PREFIX + 'v16';
const SONGS = 'pastselfsongs-';
const MEDIA = SONGS + '1';
const FILES = ['./', 'index.html', 'style.css', 'icon.svg', 'icon-512.png', 'manifest.webmanifest',
  'src/config.js', 'src/sim.js', 'src/replay.js', 'src/stages.js', 'src/icons.js', 'src/storage.js', 'src/audio.js', 'src/leaderboard.js', 'src/render.js', 'src/drift.js', 'src/drift-sky.js', 'src/drift-eras.js', 'src/drift-pen.js', 'src/drift-lands.js', 'src/drift-lands2.js', 'src/drift-finds.js', 'src/drift-space.js', 'src/drift-world.js', 'src/drift-view.js', 'src/drift-sound.js', 'src/drift-play.js', 'src/drift-museum.js', 'src/main.js',
  'assets/fonts/oxanium.woff2', 'assets/fx/swirl.png', 'assets/fx/sigil.png', 'assets/fx/compass.png', 'assets/fx/eclipse.png', 'assets/fx/reactor.png', 'assets/fx/lens.svg', 'assets/ships/dart.png', 'assets/ships/needle.png', 'assets/ships/manta.png', 'assets/ships/flint.png', 'assets/ships/rocket.png', 'assets/ships/lancer.png', 'assets/ships/talon.png', 'assets/ships/warden.png', 'assets/ships/voyager.svg', 'assets/sfx/boom.mp3', 'assets/sfx/field.mp3'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => (k.startsWith(PREFIX) && k !== VERSION) || (k.startsWith(SONGS) && k !== MEDIA)).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  if (req.url.startsWith(self.registration.scope + 'assets/music/')) {
    e.respondWith(caches.open(MEDIA).then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => {
      if (r.status === 200) c.put(req, r.clone());
      return r;
    }))));
    return;
  }
  e.respondWith(fetch(req).then((r) => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return r;
  }).catch(() => caches.match(req, { cacheName: VERSION }).then((hit) => hit || caches.match(req, { cacheName: VERSION, ignoreSearch: true }))
    .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./', { cacheName: VERSION }) : Response.error()))));
});
