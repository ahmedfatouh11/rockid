/* RockID service worker. Versioned by the build hash: a new deploy is a new cache, and the
   old ones are deleted on activate. Nothing here is allowed to break the app if it fails. */
var CACHE = 'rockid-e11237de';
var PRECACHE = [
 "index.html",
 "app.css",
 "ui.js",
 "app.js",
 "data.json",
 "manifest.webmanifest",
 "icon-192.png",
 "icon-512.png",
 "icon-maskable-512.png",
 "apple-touch-icon.png",
 "fonts/AlegreyaSansSC-400-latin.woff2",
 "fonts/AlegreyaSansSC-700-latin.woff2",
 "fonts/Almarai-400-arabic.woff2",
 "fonts/Almarai-700-arabic.woff2",
 "fonts/ElMessiri-400-arabic.woff2",
 "fonts/ElMessiri-600-arabic.woff2",
 "fonts/Limelight-400-latin.woff2",
 "fonts/Montserrat-latin.woff2",
 "fonts/Plex-Bold.woff2",
 "fonts/Plex-Regular.woff2",
 "fonts/Plex-SemiBold.woff2",
 "photos/m_anhydrite.jpg",
 "photos/m_apatite.jpg",
 "photos/m_arsenopyrite.jpg",
 "photos/m_augite.jpg",
 "photos/m_azurite.jpg",
 "photos/m_barite.jpg",
 "photos/m_beryl.jpg",
 "photos/m_biotite.jpg",
 "photos/m_calcite.jpg",
 "photos/m_cassiterite.jpg",
 "photos/m_cerussite.jpg",
 "photos/m_chalcopyrite.jpg",
 "photos/m_chlorite.jpg",
 "photos/m_chromite.jpg",
 "photos/m_chrysocolla.jpg",
 "photos/m_copper.jpg",
 "photos/m_corundum.jpg",
 "photos/m_dolomite.jpg",
 "photos/m_epidote.jpg",
 "photos/m_fluorite.jpg",
 "photos/m_galena.jpg",
 "photos/m_garnet.jpg",
 "photos/m_goethite.jpg",
 "photos/m_gold.jpg",
 "photos/m_graphite.jpg",
 "photos/m_gypsum.jpg",
 "photos/m_halite.jpg",
 "photos/m_hematite.jpg",
 "photos/m_hornblende.jpg",
 "photos/m_ilmenite.jpg",
 "photos/m_kaolinite.jpg",
 "photos/m_limonite.jpg",
 "photos/m_magnesite.jpg",
 "photos/m_magnetite.jpg",
 "photos/m_malachite.jpg",
 "photos/m_muscovite.jpg",
 "photos/m_olivine.jpg",
 "photos/m_orthoclase.jpg",
 "photos/m_plagioclase.jpg",
 "photos/m_pyrite.jpg",
 "photos/m_quartz.jpg",
 "photos/m_realgar.jpg",
 "photos/m_serpentine.jpg",
 "photos/m_siderite.jpg",
 "photos/m_sphalerite.jpg",
 "photos/m_sulfur.jpg",
 "photos/m_talc.jpg",
 "photos/m_topaz.jpg",
 "photos/m_tourmaline.jpg",
 "photos/m_turquoise.jpg",
 "photos/m_wolframite.jpg",
 "photos/r_amphibolite.jpg",
 "photos/r_andesite.jpg",
 "photos/r_basalt.jpg",
 "photos/r_chert.jpg",
 "photos/r_coal.jpg",
 "photos/r_conglomerate.jpg",
 "photos/r_diorite.jpg",
 "photos/r_dolostone.jpg",
 "photos/r_gabbro.jpg",
 "photos/r_gneiss.jpg",
 "photos/r_granite.jpg",
 "photos/r_granodiorite.jpg",
 "photos/r_hornfels.jpg",
 "photos/r_limestone.jpg",
 "photos/r_marble.jpg",
 "photos/r_pegmatite.jpg",
 "photos/r_peridotite.jpg",
 "photos/r_phyllite.jpg",
 "photos/r_quartzite.jpg",
 "photos/r_rhyolite.jpg",
 "photos/r_sandstone.jpg",
 "photos/r_schist.jpg",
 "photos/r_serpentinite.jpg",
 "photos/r_shale.jpg",
 "photos/r_siltstone.jpg",
 "photos/r_slate.jpg",
 "photos/r_syenite.jpg",
 "photos/t/t_m_anhydrite.jpg",
 "photos/t/t_m_apatite.jpg",
 "photos/t/t_m_arsenopyrite.jpg",
 "photos/t/t_m_augite.jpg",
 "photos/t/t_m_azurite.jpg",
 "photos/t/t_m_barite.jpg",
 "photos/t/t_m_beryl.jpg",
 "photos/t/t_m_biotite.jpg",
 "photos/t/t_m_calcite.jpg",
 "photos/t/t_m_cassiterite.jpg",
 "photos/t/t_m_cerussite.jpg",
 "photos/t/t_m_chalcopyrite.jpg",
 "photos/t/t_m_chlorite.jpg",
 "photos/t/t_m_chromite.jpg",
 "photos/t/t_m_chrysocolla.jpg",
 "photos/t/t_m_copper.jpg",
 "photos/t/t_m_corundum.jpg",
 "photos/t/t_m_dolomite.jpg",
 "photos/t/t_m_epidote.jpg",
 "photos/t/t_m_fluorite.jpg",
 "photos/t/t_m_galena.jpg",
 "photos/t/t_m_garnet.jpg",
 "photos/t/t_m_goethite.jpg",
 "photos/t/t_m_gold.jpg",
 "photos/t/t_m_graphite.jpg",
 "photos/t/t_m_gypsum.jpg",
 "photos/t/t_m_halite.jpg",
 "photos/t/t_m_hematite.jpg",
 "photos/t/t_m_hornblende.jpg",
 "photos/t/t_m_ilmenite.jpg",
 "photos/t/t_m_kaolinite.jpg",
 "photos/t/t_m_limonite.jpg",
 "photos/t/t_m_magnesite.jpg",
 "photos/t/t_m_magnetite.jpg",
 "photos/t/t_m_malachite.jpg",
 "photos/t/t_m_muscovite.jpg",
 "photos/t/t_m_olivine.jpg",
 "photos/t/t_m_orthoclase.jpg",
 "photos/t/t_m_plagioclase.jpg",
 "photos/t/t_m_pyrite.jpg",
 "photos/t/t_m_quartz.jpg",
 "photos/t/t_m_realgar.jpg",
 "photos/t/t_m_serpentine.jpg",
 "photos/t/t_m_siderite.jpg",
 "photos/t/t_m_sphalerite.jpg",
 "photos/t/t_m_sulfur.jpg",
 "photos/t/t_m_talc.jpg",
 "photos/t/t_m_topaz.jpg",
 "photos/t/t_m_tourmaline.jpg",
 "photos/t/t_m_turquoise.jpg",
 "photos/t/t_m_wolframite.jpg",
 "photos/t/t_r_amphibolite.jpg",
 "photos/t/t_r_andesite.jpg",
 "photos/t/t_r_basalt.jpg",
 "photos/t/t_r_chert.jpg",
 "photos/t/t_r_coal.jpg",
 "photos/t/t_r_conglomerate.jpg",
 "photos/t/t_r_diorite.jpg",
 "photos/t/t_r_dolostone.jpg",
 "photos/t/t_r_gabbro.jpg",
 "photos/t/t_r_gneiss.jpg",
 "photos/t/t_r_granite.jpg",
 "photos/t/t_r_granodiorite.jpg",
 "photos/t/t_r_hornfels.jpg",
 "photos/t/t_r_limestone.jpg",
 "photos/t/t_r_marble.jpg",
 "photos/t/t_r_pegmatite.jpg",
 "photos/t/t_r_peridotite.jpg",
 "photos/t/t_r_phyllite.jpg",
 "photos/t/t_r_quartzite.jpg",
 "photos/t/t_r_rhyolite.jpg",
 "photos/t/t_r_sandstone.jpg",
 "photos/t/t_r_schist.jpg",
 "photos/t/t_r_serpentinite.jpg",
 "photos/t/t_r_shale.jpg",
 "photos/t/t_r_siltstone.jpg",
 "photos/t/t_r_slate.jpg",
 "photos/t/t_r_syenite.jpg"
];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    return c.addAll(PRECACHE.map(function(p){ return new Request(p, {cache:'reload'}); }));
  }).catch(function(){ /* a missing file must not block the install */ }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ return k === CACHE ? null : caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('message', function(e){
  if (e.data === 'skip') self.skipWaiting();
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // the page itself: try the network so a new build is picked up, fall back to the cache offline
    e.respondWith(fetch(req).then(function(r){
      var copy = r.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
      return r;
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
