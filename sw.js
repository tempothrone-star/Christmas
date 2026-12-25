/* Service worker — cache-first app shell with runtime caching.
   Optional: the site works fully without it.

   Versioning note: the cache name must change whenever index.html, the
   stylesheet or the scripts change, otherwise returning visitors keep the
   old copy. Bump the number below with each release. */
const CACHE = 'christmas-journey-v27';
const CORE = [
  './',
  'index.html',
  'css/main.css?v=27',
  'js/main.js?v=27',
  'js/snow.js?v=27',
  'js/audio.js?v=27',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // Fetch the new shell from the server even if the HTTP cache still
      // contains an earlier copy of index.html.
      .then((cache) => cache.addAll(CORE.map((path) => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* Audio is handled separately: the music file is large, and browsers fetch
   media with Range requests, which a cache-first handler would get wrong. */
function isMedia(req, url) {
  if (req.headers.get('range')) return true;
  if (req.destination === 'audio' || req.destination === 'video') return true;
  return /\.(mp3|m4a|aac|ogg|oga|wav|opus|mp4|webm)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isMedia(req, url)) return; // let the browser fetch audio itself, with ranges

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => {
          // Offline: pages fall back to the cached app shell; anything else
          // must fail honestly, never answer with the HTML page.
          if (req.mode === 'navigate' || req.destination === 'document') {
            return caches.match('index.html').then((page) => page || Response.error());
          }
          return Response.error();
        });
    })
  );
});
