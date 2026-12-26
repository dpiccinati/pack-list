// Offline support: serves the app from cache, refreshing it in the background.
// Bump VERSION whenever you deploy changes so phones pick them up.
const VERSION = 'pack-list-v13x';
const SHELL = [
  './', './index.html', './styles.css', './app.js', './store.js', './starter-data.js', './ui.js', './trip.js', './pack.js', './itinerary.js', './tripsheets.js', './templates.js', './prefs.js', './themes.js', './device.js', './icons.js', './weather.js', './categories.js', './game.js', './install.js',
  './guide.js', './telemetry.js', './feedback.js', './share.js', './inbox.js', './kidfun.js',
  './firebase-config.js', './vendor/firebase.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/icon.svg',
  './gnomes/base-winning.webp', './gnomes/pack-winning.webp', './gnomes/snow-winning.webp', './gnomes/beach-winning.webp', // the dancing gnome
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const ours = url.origin === self.location.origin;
  if (!ours) return; // Firestore/Auth traffic goes straight to the network
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((res) => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});
