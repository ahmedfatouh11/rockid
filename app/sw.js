/* RockID service worker. Versioned by the build hash: a new deploy is a new cache, and the
   old ones are deleted on activate. Nothing here is allowed to break the app if it fails. */
var CACHE = 'rockid-redesign20261218';

/* last resort: never answer a navigation with nothing, which is what a blank screen looks like */
function offlinePage(){
  var html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="margin:0;height:100vh;display:grid;place-items:center;background:#0A0A0B;color:#E9EDEF;' +
    'font:600 17px/1.5 system-ui,sans-serif;text-align:center;padding:24px">' +
    '<div><p style="margin:0 0 6px">Lithos</p>' +
    '<p style="margin:0 0 14px;font-weight:400;font-size:14px;color:#8a8f98">The page could not load. Check the connection, then try again. · لم تُحمَّل الصفحة. تحقق من الاتصال ثم حاول مرة أخرى.</p>' +
    '<a href="." style="color:#A78BFA;font-size:14px">Try again</a></div></body>';
  return new Response(html, {headers:{"Content-Type":"text/html; charset=utf-8"}});
}
var PRECACHE = [
 "index.html",
 "db.js",
 "db_version.json",
 "app.css",
 "ui.js",
 "app.js",
 "mineral_index.json",
 "bg.js",
 "auth.js",
 "rock.js",
 "identify.js",
 "features.js",
 "update.js",
 "data.json",
 "photos/s_gabbro.jpg",
 "photos/s_gneiss_garnet.jpg",
 "photos/s_gneiss_garnet_2.jpg",
 "photos/s_quartzite.jpg",
 "photos/s_gneiss_hornblende.jpg",
 "photos/s_serpentinite.jpg",
 "photos/s_andesite.jpg",
 "photos/s_granofels.jpg",
 "photos/s_granodiorite.jpg",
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
 "fonts/Fraunces-latin.woff2",
 "fonts/Plex-SemiBold.woff2",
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
  /* no skipWaiting here: the new worker waits until update.js offers the refresh
     prompt and the person accepts (message 'skip' below). First install activates
     on its own because there is no older worker to wait behind. */
  e.waitUntil(caches.open(CACHE).then(function(c){
    return c.addAll(PRECACHE.map(function(p){ return new Request(p, {cache:'reload'}); }));
  }).catch(function(){ /* a missing file must not block the install */ }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    /* only its own caches: the root worker owns rockid-root-* and must not be wiped from here */
    return Promise.all(keys.map(function(k){
      if (k === CACHE || k.indexOf("rockid-root-") === 0) return null;
      return caches.delete(k); }));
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
    e.respondWith(fetch(req, {cache:'no-store'}).then(function(r){
      var copy = r.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
      return r;
    }).catch(function(){
      return caches.match(req).then(function(h){ return h || caches.match('index.html'); })
        .then(function(r){ return r || offlinePage(); });
    }));
    return;
  }
  // stale-while-revalidate: answer from the cache at once and refresh it in the background, so a returning
  // visitor gets the new file on the load after next even if a version stamp was missed
  e.respondWith(caches.match(req).then(function(hit){
    var net = fetch(req).then(function(r){
      if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function(c){ c.put(req, copy); }); }
      return r;
    });
    if (hit) { net.catch(function(){}); return hit; }
    return net.then(function(r){ return r;
    });
  }));
});
