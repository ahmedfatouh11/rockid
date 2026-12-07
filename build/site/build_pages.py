# -*- coding: utf-8 -*-
"""Split build: plain static site for GitHub Pages (subpath-safe, relative paths)."""
import os, json, base64, importlib.util, shutil, hashlib

SITE = '/downloads/rockid-site'
spec = importlib.util.spec_from_file_location('b', os.path.expanduser('~/rockid2/web/build.py'))
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
data, css, ui, app = b.data, b.css, b.ui, b.app

if os.path.isdir(SITE): shutil.rmtree(SITE)
APP = os.path.join(SITE, 'app')          # the app itself lives under /app/, the root is the landing page
os.makedirs(os.path.join(APP, 'photos'), exist_ok=True)

def dump_photos(key, prefix):
    for k, uri in list(data[key].items()):
        raw = base64.b64decode(uri.split(',', 1)[1])
        name = '%s_%s.jpg' % (prefix, k)
        open(os.path.join(APP, 'photos', name), 'wb').write(raw)
        data[key][k] = 'photos/' + name

dump_photos('photos', 'm')
dump_photos('rphotos', 'r')

# small thumbs for list rows: a 128px file decodes at once instead of a 250 KB photo
from PIL import Image
os.makedirs(os.path.join(APP, 'photos', 't'), exist_ok=True)
thumbs = {}
for key in ('photos', 'rphotos'):
    for k, rel in list(data[key].items()):
        src = os.path.join(APP, rel)
        im = Image.open(src).convert('RGB')
        im.thumbnail((200, 200), Image.LANCZOS)
        name = 't_' + os.path.basename(rel)
        im.save(os.path.join(APP, 'photos', 't', name), 'JPEG', quality=82, optimize=True)
        thumbs[k] = 'photos/t/' + name
data['thumbs'] = thumbs

# okImg must accept relative photo paths, not only data URIs
old = 'const okImg = u => typeof u === "string" && u.indexOf("data:image/") === 0;'
new = ('const okImg = u => typeof u === "string" && (u.indexOf("data:image/") === 0'
       ' || /^photos\\/[\\w.-]+\\.jpg$/.test(u));')
assert old in app
app = app.replace(old, new)

os.makedirs(os.path.join(APP, 'fonts'), exist_ok=True)
os.makedirs(os.path.join(SITE, 'fonts'), exist_ok=True)
for f in ('Montserrat-latin.woff2', 'Plex-Regular.woff2', 'Plex-SemiBold.woff2', 'Plex-Bold.woff2',
          'Limelight-400-latin.woff2', 'AlegreyaSansSC-400-latin.woff2', 'AlegreyaSansSC-700-latin.woff2',
          'ElMessiri-400-arabic.woff2', 'ElMessiri-600-arabic.woff2', 'Almarai-400-arabic.woff2', 'Almarai-700-arabic.woff2'):
    shutil.copy('/tmp/fonts/' + f, os.path.join(APP, 'fonts', f))
    shutil.copy('/tmp/fonts/' + f, os.path.join(SITE, 'fonts', f))

open(os.path.join(APP, 'app.css'), 'w', encoding='utf-8').write(css)
open(os.path.join(APP, 'ui.js'), 'w', encoding='utf-8').write(ui)
open(os.path.join(APP, 'app.js'), 'w', encoding='utf-8').write(app)
json.dump(data, open(os.path.join(APP, 'data.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, separators=(',', ':'))

_h = hashlib.sha1()
for _f in ('app.css', 'ui.js', 'app.js', 'data.json'):
    _h.update(open(os.path.join(APP, _f), 'rb').read())
VER = _h.hexdigest()[:8]

html = """<!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<meta name="description" content="RockID — offline rock and mineral identification for Egypt. الصخور والمعادن">
<title>الصخور والمعادن — RockID</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23161b22'/%3E%3Cpath d='M6 24l7-14 5 9 3-4 5 9z' fill='%23c9a227'/%3E%3C/svg%3E">
<link rel="stylesheet" href="app.css?v=__VER__">
</head>
<body>
<div id="boot" style="min-height:100vh;display:flex;align-items:center;justify-content:center;font:600 15px/1.4 system-ui,sans-serif;color:#8a8f98">الصخور والمعادن</div>
<script>
(function(){
  var load = function(src){ return new Promise(function(res, rej){ var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function(){ rej(new Error(src)); }; document.body.appendChild(s); }); };
  fetch('data.json?v=__VER__').then(function(r){ if(!r.ok) throw new Error('data.json ' + r.status); return r.json(); }).then(function(d){
    window.__DATA__ = d;
    var boot = document.getElementById('boot'); if (boot) boot.remove();
    return load('ui.js?v=__VER__').then(function(){ return load('app.js?v=__VER__'); });
  }).catch(function(e){
    document.body.innerHTML = '<pre style="color:#f66;padding:24px;font:13px/1.5 monospace"></pre>';
    document.body.firstChild.textContent = 'load failed: ' + (e && e.message || e);
  });
})();
</script>
</body>
</html>
"""
open(os.path.join(APP, 'index.html'), 'w', encoding='utf-8').write(html.replace('__VER__', VER))


# ---------------------------------------------------------------- the reading page at the root
import landing as _landing
_made = _landing.make_images(SITE)
print('enc images', len(_made))
open(os.path.join(SITE, 'index.html'), 'w', encoding='utf-8').write(_landing.build(data, VER, SITE))
os.makedirs(os.path.join(SITE, 'enc'), exist_ok=True)
open(os.path.join(SITE, 'enc', 'index.html'), 'w', encoding='utf-8').write(_landing.build(data, VER, SITE, mode='enc'))
print('enc page ok')
print('guide', _landing.build_guide(data, VER, SITE))

tot = 0; big = ('', 0)
for root, _, files in os.walk(SITE):
    for f in files:
        p = os.path.join(root, f); n = os.path.getsize(p); tot += n
        if n > big[1]: big = (os.path.relpath(p, SITE), n)
first = sum(os.path.getsize(os.path.join(APP, f)) for f in ('index.html', 'app.css', 'ui.js', 'app.js', 'data.json'))
print('files', sum(len(f) for _,_,f in os.walk(SITE)))
print('total_bytes', tot)
print('first_load_bytes', first)
print('largest', big[0], big[1])
print('photos', len(data['photos']), len(data['rphotos']))

# ---------------- app icons, drawn here so a rebuild never loses them ----------------
from PIL import Image as _Im, ImageDraw as _Dr
def _icon(size, maskable):
    im = _Im.new('RGBA', (size, size), (0, 0, 0, 0))
    d = _Dr.Draw(im)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=(22, 27, 34, 255))
    s = size * (0.62 if maskable else 0.70)
    cx, cy = size / 2.0, size / 2.0
    x0, y0 = cx - s / 2.0, cy - s / 2.0
    d.polygon([(x0, y0 + s * 0.86), (x0 + s * 0.36, y0 + s * 0.20), (x0 + s * 0.60, y0 + s * 0.62),
               (x0 + s * 0.72, y0 + s * 0.44), (x0 + s, y0 + s * 0.86)], fill=(201, 162, 39, 255))
    return im
for _n, _sz, _m in (('icon-192.png', 192, False), ('icon-512.png', 512, False),
                    ('icon-maskable-512.png', 512, True), ('apple-touch-icon.png', 180, False)):
    _icon(_sz, _m).save(os.path.join(APP, _n))

# ---------------- installable app: manifest, service worker, update bar ----------------
import os as _os, json as _json
_manifest = {
    "name": "الصخور والمعادن — Rocks & Minerals",
    "short_name": "الصخور والمعادن",
    "description": "تعريف الصخور والمعادن من صورة، يعمل دون اتصال. Rock and mineral identification from a photo, offline.",
    "lang": "ar", "dir": "rtl",
    "start_url": "./", "scope": "./",
    "display": "standalone", "orientation": "portrait",
    "background_color": "#0A0A0B", "theme_color": "#0A0A0B",
    "categories": ["education", "utilities", "productivity"],
    "icons": [
        {"src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        {"src": "apple-touch-icon.png", "sizes": "180x180", "type": "image/png", "purpose": "any"},
    ],
}
_json.dump(_manifest, open(_os.path.join(APP, 'manifest.webmanifest'), 'w', encoding='utf-8'),
           ensure_ascii=False, indent=1)

_pre = ['index.html', 'app.css', 'ui.js', 'app.js', 'data.json', 'manifest.webmanifest',
        'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']
for _d, _s, _fs in _os.walk(_os.path.join(APP, 'fonts')):
    for _f in sorted(_fs): _pre.append(_os.path.relpath(_os.path.join(_d, _f), APP))
# the library photographs are large; the small ones are enough to install fast and identify,
# and a full photo is cached the first time it is looked at
for _d, _s, _fs in _os.walk(_os.path.join(APP, 'photos', 't')):
    for _f in sorted(_fs): _pre.append(_os.path.relpath(_os.path.join(_d, _f), APP))

_sw = """/* RockID service worker. Versioned by the build hash: a new deploy is a new cache, and the
   old ones are deleted on activate. Nothing here is allowed to break the app if it fails. */
var CACHE = 'rockid-%(ver)s';
var PRECACHE = %(pre)s;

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
""" % {'ver': VER, 'pre': _json.dumps(_pre, indent=1)}
open(_os.path.join(APP, 'sw.js'), 'w', encoding='utf-8').write(_sw)


# The root link is the installable app: a manifest whose start_url is the app, and a root service
# worker that covers the reading pages. The app under /app/ keeps its own worker; the root worker
# ignores /app/ so the two never fight over the same cache.
_root_manifest = dict(_manifest, start_url='app/', scope='./', icons=[
    dict(i, src='app/' + i['src']) for i in _manifest['icons']])
_json.dump(_root_manifest, open(_os.path.join(SITE, 'manifest.webmanifest'), 'w', encoding='utf-8'),
           ensure_ascii=False, indent=1)
_root_pre = [p for p in ['index.html', 'enc/index.html', 'guide/index.html', 'manifest.webmanifest',
                         'enc/hero-800.jpg', 'enc/hero-1400.jpg'] if _os.path.exists(_os.path.join(SITE, p))]
for _f in sorted(_os.listdir(_os.path.join(SITE, 'fonts'))):
    _root_pre.append('fonts/' + _f)
_root_sw = """/* RockID root service worker: landing, encyclopedia, guide. The app under /app/ has its own. */
var CACHE = 'rockid-root-%(ver)s';
var PRECACHE = %(pre)s;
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
  if (url.pathname.indexOf('/app/') !== -1) return;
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
""" % {'ver': VER, 'pre': _json.dumps(_root_pre, indent=1)}
open(_os.path.join(SITE, 'sw.js'), 'w', encoding='utf-8').write(_root_sw)
_lp = _os.path.join(SITE, 'index.html')
_lh = open(_lp, encoding='utf-8').read()
_lh = _lh.replace('<title>', '<link rel="manifest" href="manifest.webmanifest">\n'
                  '<meta name="theme-color" content="#0A0A0B">\n'
                  '<link rel="apple-touch-icon" href="app/apple-touch-icon.png">\n'
                  '<meta name="apple-mobile-web-app-capable" content="yes">\n<title>', 1)
_lh = _lh.replace('</body>', '<script>if("serviceWorker" in navigator){addEventListener("load",function(){'
                  'navigator.serviceWorker.register("sw.js").catch(function(){});});}</script>\n</body>', 1)
open(_lp, 'w', encoding='utf-8').write(_lh)

_p = _os.path.join(APP, 'index.html')
_h = open(_p, encoding='utf-8').read()
_head_add = ('<link rel="manifest" href="manifest.webmanifest">\n'
             '<meta name="theme-color" content="#0A0A0B">\n'
             '<link rel="apple-touch-icon" href="apple-touch-icon.png">\n'
             '<meta name="apple-mobile-web-app-capable" content="yes">\n'
             '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n')
_h = _h.replace('</head>', _head_add + '</head>', 1)
_reg = """<script>
/* Installable app: the service worker makes it open with no network and picks up a new build.
   If any of this is unavailable the app simply behaves as a web page. */
(function(){
  if (!('serviceWorker' in navigator)) return;
  var reloading = false, bar = null;
  function offer(worker){
    if (bar) return;
    var ar = document.documentElement.lang === 'ar';
    bar = document.createElement('div');
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;z-index:99;inset-inline:12px;bottom:calc(74px + env(safe-area-inset-bottom));' +
      'display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#1C1C1F;color:#F4F4F5;' +
      'border:1px solid rgba(255,255,255,.14);font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)';
    var t = document.createElement('span');
    t.style.flex = '1';
    t.textContent = ar ? 'نسخة جديدة جاهزة' : 'A new version is ready';
    var b = document.createElement('button');
    b.textContent = ar ? 'تحديث' : 'Update';
    b.style.cssText = 'border:0;border-radius:999px;padding:8px 14px;font:700 13px system-ui,sans-serif;' +
      'background:linear-gradient(135deg,#8B3DFF,#E8388F);color:#fff;cursor:pointer';
    b.onclick = function(){ try { worker.postMessage('skip'); } catch (e) { location.reload(); } };
    bar.appendChild(t); bar.appendChild(b);
    document.body.appendChild(bar);
  }
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    if (reloading) return; reloading = true; location.reload();
  });
  try {
    navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(function(reg){
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', function(){
        var w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', function(){
          if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
        });
      });
    }).catch(function(){ /* no service worker: the app works as a plain page */ });
  } catch (e) { }
})();
</script>
"""
_h = _h.replace('</body>', _reg + '</body>', 1)
open(_p, 'w', encoding='utf-8').write(_h)
print('pwa: manifest, sw.js (%d files precached), update bar' % len(_pre))

# The hero photograph: one crop, two widths. The phone gets the small file, a desktop gets the wide one.
try:
    from PIL import Image
    _src = os.path.expanduser('~/rockid2/web/photos_hi/m_azurite.jpg')
    _enc = os.path.join(SITE, 'enc')
    if os.path.exists(_src) and os.path.isdir(_enc):
        _im = Image.open(_src).convert('RGB')
        _W, _H = _im.size
        _ch = int(_W * 0.58)
        _top = max(0, min(_H - _ch, int(_H * 0.22)))
        _crop = _im.crop((0, _top, _W, _top + _ch))
        _crop.resize((800, int(800 * _ch / float(_W))), Image.LANCZOS).save(
            os.path.join(_enc, 'hero-800.jpg'), quality=80, optimize=True)
        _crop.resize((1400, int(1400 * _ch / float(_W))), Image.LANCZOS).save(
            os.path.join(_enc, 'hero-1400.jpg'), quality=82, optimize=True)
        print('hero: 800 and 1400 wide crops written')
except Exception as e:
    print('hero: skipped', e)
