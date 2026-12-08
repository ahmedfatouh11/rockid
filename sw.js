/* RockID root service worker. Covers the landing, the encyclopedia and the guide. The app
   under /app/ keeps its own worker; this one never touches it. Versioned by a build hash. */
var CACHE = 'rockid-root-6ab034cb95';
var PRECACHE = [
 "index.html",
 "enc/index.html",
 "enc/minerals/index.html",
 "enc/rocks/index.html",
 "enc/m/gold/index.html",
 "enc/m/copper/index.html",
 "enc/m/sulfur/index.html",
 "enc/m/graphite/index.html",
 "enc/m/pyrite/index.html",
 "enc/m/chalcopyrite/index.html",
 "enc/m/arsenopyrite/index.html",
 "enc/m/galena/index.html",
 "enc/m/sphalerite/index.html",
 "enc/m/hematite/index.html",
 "enc/m/magnetite/index.html",
 "enc/m/goethite/index.html",
 "enc/m/limonite/index.html",
 "enc/m/ilmenite/index.html",
 "enc/m/chromite/index.html",
 "enc/m/cassiterite/index.html",
 "enc/m/corundum/index.html",
 "enc/m/calcite/index.html",
 "enc/m/dolomite/index.html",
 "enc/m/malachite/index.html",
 "enc/m/azurite/index.html",
 "enc/m/cerussite/index.html",
 "enc/m/magnesite/index.html",
 "enc/m/siderite/index.html",
 "enc/m/gypsum/index.html",
 "enc/m/anhydrite/index.html",
 "enc/m/barite/index.html",
 "enc/m/halite/index.html",
 "enc/m/fluorite/index.html",
 "enc/m/quartz/index.html",
 "enc/m/orthoclase/index.html",
 "enc/m/plagioclase/index.html",
 "enc/m/muscovite/index.html",
 "enc/m/biotite/index.html",
 "enc/m/hornblende/index.html",
 "enc/m/augite/index.html",
 "enc/m/olivine/index.html",
 "enc/m/talc/index.html",
 "enc/m/kaolinite/index.html",
 "enc/m/serpentine/index.html",
 "enc/m/chlorite/index.html",
 "enc/m/epidote/index.html",
 "enc/m/garnet/index.html",
 "enc/m/tourmaline/index.html",
 "enc/m/beryl/index.html",
 "enc/m/topaz/index.html",
 "enc/m/chrysocolla/index.html",
 "enc/m/turquoise/index.html",
 "enc/m/apatite/index.html",
 "enc/m/wolframite/index.html",
 "enc/m/realgar/index.html",
 "enc/m/orpiment/index.html",
 "enc/m/actinolite/index.html",
 "enc/m/albite/index.html",
 "enc/m/andalusite/index.html",
 "enc/m/anorthite/index.html",
 "enc/m/aragonite/index.html",
 "enc/m/bornite/index.html",
 "enc/m/celestine/index.html",
 "enc/m/chrysoberyl/index.html",
 "enc/m/cinnabar/index.html",
 "enc/m/cryolite/index.html",
 "enc/m/cuprite/index.html",
 "enc/m/diamond/index.html",
 "enc/m/diopside/index.html",
 "enc/m/kyanite/index.html",
 "enc/m/marcasite/index.html",
 "enc/m/montmorillonite/index.html",
 "enc/m/opal/index.html",
 "enc/m/pyrolusite/index.html",
 "enc/m/rhodochrosite/index.html",
 "enc/m/rutile/index.html",
 "enc/m/spinel/index.html",
 "enc/m/stibnite/index.html",
 "enc/m/uraninite/index.html",
 "enc/m/zircon/index.html",
 "enc/r/granite/index.html",
 "enc/r/granodiorite/index.html",
 "enc/r/diorite/index.html",
 "enc/r/gabbro/index.html",
 "enc/r/basalt/index.html",
 "enc/r/andesite/index.html",
 "enc/r/rhyolite/index.html",
 "enc/r/pegmatite/index.html",
 "enc/r/peridotite/index.html",
 "enc/r/syenite/index.html",
 "enc/r/sandstone/index.html",
 "enc/r/shale/index.html",
 "enc/r/siltstone/index.html",
 "enc/r/conglomerate/index.html",
 "enc/r/limestone/index.html",
 "enc/r/dolostone/index.html",
 "enc/r/rock_salt/index.html",
 "enc/r/gypsum_rock/index.html",
 "enc/r/chert/index.html",
 "enc/r/coal/index.html",
 "enc/r/marble/index.html",
 "enc/r/quartzite/index.html",
 "enc/r/schist/index.html",
 "enc/r/gneiss/index.html",
 "enc/r/slate/index.html",
 "enc/r/phyllite/index.html",
 "enc/r/hornfels/index.html",
 "enc/r/serpentinite/index.html",
 "enc/r/amphibolite/index.html",
 "enc/r/granofels/index.html",
 "enc/r/tonalite/index.html",
 "enc/r/monzonite/index.html",
 "enc/r/quartz_diorite/index.html",
 "enc/r/trachyte/index.html",
 "enc/r/dacite/index.html",
 "enc/r/diabase/index.html",
 "enc/r/tuff/index.html",
 "enc/r/obsidian/index.html",
 "enc/r/pumice/index.html",
 "enc/r/scoria/index.html",
 "enc/r/komatiite/index.html",
 "enc/r/dunite/index.html",
 "enc/r/pyroxenite/index.html",
 "enc/r/arkose/index.html",
 "enc/r/greywacke/index.html",
 "enc/r/mudstone/index.html",
 "enc/r/phosphorite/index.html",
 "enc/r/banded_iron_formation/index.html",
 "enc/r/oolitic_limestone/index.html",
 "enc/r/mylonite/index.html",
 "enc/r/greenschist/index.html",
 "enc/r/soapstone/index.html",
 "enc/species/index.html",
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
  self.skipWaiting();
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
