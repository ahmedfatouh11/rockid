/* RockID root service worker. Covers the landing, the encyclopedia and the guide. The app
   under /app/ keeps its own worker; this one never touches it. Versioned by a build hash. */
var CACHE = 'rockid-root-e5c7582d14';
var PRECACHE = [
 "index.html",
 "enc/index.html",
 "enc/more/index.html",
 "guide/index.html",
 "manifest.webmanifest",
 "fonts/Montserrat-latin.woff2",
 "fonts/Plex-Regular.woff2",
 "fonts/Plex-SemiBold.woff2",
 "fonts/Plex-Bold.woff2",
 "fonts/Limelight-400-latin.woff2",
 "fonts/AlegreyaSansSC-400-latin.woff2",
 "fonts/AlegreyaSansSC-700-latin.woff2",
 "fonts/ElMessiri-400-arabic.woff2",
 "fonts/ElMessiri-600-arabic.woff2",
 "fonts/Almarai-400-arabic.woff2",
 "fonts/Almarai-700-arabic.woff2",
 "enc/hero-800.jpg",
 "enc/hero-1400.jpg"
];
self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    return c.addAll(PRECACHE.map(function(p){ return new Request(p, {cache:'reload'}); }));
  }).catch(function(){}));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ return k === CACHE ? null : caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.indexOf('/app/') !== -1) return;   /* the app owns its own cache */
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function(r){
      var copy = r.clone(); caches.open(CACHE).then(function(c){ c.put(req, copy); }); return r;
    }).catch(function(){ return caches.match(req).then(function(h){ return h || caches.match('index.html'); }); }));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    if (hit) return hit;
    return fetch(req).then(function(r){
      if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function(c){ c.put(req, copy); }); }
      return r;
    });
  }));
});
