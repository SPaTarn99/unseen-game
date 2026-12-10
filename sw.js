// Offline support: try the network first so updates arrive, fall back to the cached copy.
const CACHE = 'unseen-v5';
const FILES = ['./', './index.html', './table3d.js', './net.js', './manifest.webmanifest', './icon-180.png',
  './vendor/three/three.module.min.js', './vendor/three/three.core.js', './vendor/three/RoundedBoxGeometry.js', './vendor/three/RoomEnvironment.js',
  ...['crab', 'duck', 'frog', 'betta', 'rabbit'].map(n => `./backs/${n}.png`),
  ...['pick', 'flip', 'land', 'slide', 'ask', 'yes', 'no', 'win', 'lose', 'strike'].map(n => `./sounds/${n}.mp3`)];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});
// the other games share this origin (github.io), so only clear our own old caches
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('unseen-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      // keep only good answers, so a passing 404 never replaces the offline copy
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      // offline: read only this version's cache, never a leftover older one
      .catch(() => caches.open(CACHE).then(c => c.match(e.request, {ignoreSearch: true}).then(r => r || c.match('./index.html'))))
  );
});
