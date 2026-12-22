/* BCMC service worker — offline app shell.
   Lives beside index.html on the web host (GitHub Pages repo root),
   because a service worker can only control pages at or below its
   own path. Bump CACHE_VERSION whenever index.html changes shape
   enough that old shells must go; navigations are network-first,
   so a fresh index.html is picked up whenever there is signal. */
var CACHE_VERSION = "bcmc-v2";
var SHELL = [
  "./",
  "./index.html",
  "./assets/manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/bcm2-logo.jpg"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      /* Add files one by one: a missing optional file (say the
         logo under assets/) must not sink the whole install. */
      return Promise.all(SHELL.map(function (url) {
        return cache.add(url).catch(function () { /* optional */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE_VERSION ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  /* Cross-origin (Tremendous catalogue images, sandbox API):
     straight to the network — the app already degrades without
     them, and opaque responses would bloat the cache. */
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    /* Network-first for the page itself: fresh app when there is
       signal, cached shell when there is none. */
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE_VERSION).then(function (cache) {
          cache.put("./index.html", copy);
        });
        return res;
      }).catch(function () {
        return caches.match("./index.html", { ignoreSearch: true })
          .then(function (hit) { return hit || caches.match("./"); });
      })
    );
    return;
  }

  /* Same-origin files (icons, manifest, logo): cache-first,
     refreshed in the background. */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var refresh = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_VERSION).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || refresh;
    })
  );
});
