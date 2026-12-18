/* Lithos update flow: the ONE service-worker update mechanism, shared by the landing
   (root worker) and the app (app worker). A new worker waits; the person is offered a
   refresh prompt and nothing reloads without their tap. No cache nuking, no unregister
   races, no build-probe fetch competing with the worker (the old app.js checkBuildOnce
   did all three and could delete the root worker's caches from inside the app).
   Usage: <script src="update.js" data-sw="sw.js"></script>  (path relative to the page) */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var script = document.currentScript;
  var swUrl = (script && script.getAttribute('data-sw')) || 'sw.js';
  var accepted = false, reloading = false, bar = null, reg = null;

  function reloadOnce() {
    if (reloading) return;
    reloading = true;
    location.reload();
  }
  function offer(worker) {
    if (bar || !worker) return;
    var ar = document.documentElement.lang === 'ar';
    bar = document.createElement('div');
    bar.id = 'lithos-update';
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;z-index:99;inset-inline:12px;bottom:calc(74px + env(safe-area-inset-bottom));' +
      'display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#1C1C1F;color:#F4F4F5;' +
      'border:1px solid rgba(255,255,255,.14);font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)';
    var t = document.createElement('span');
    t.style.flex = '1';
    t.textContent = ar ? 'نسخة جديدة من Lithos جاهزة' : 'A new version of Lithos is ready';
    var b = document.createElement('button');
    b.textContent = ar ? 'تحديث' : 'Update';
    b.style.cssText = 'border:0;border-radius:999px;padding:8px 14px;font:700 13px system-ui,sans-serif;' +
      'background:#C62F24;color:#fff;cursor:pointer';
    b.onclick = function () {
      accepted = true;
      b.disabled = true;
      b.textContent = ar ? 'جارٍ التحديث…' : 'Updating…';
      try { worker.postMessage('skip'); } catch (e) { reloadOnce(); return; }
      /* if controllerchange never comes (worker already active), reload anyway once */
      setTimeout(reloadOnce, 3000);
    };
    var later = document.createElement('button');
    later.textContent = ar ? 'لاحقًا' : 'Later';
    later.style.cssText = 'border:0;border-radius:999px;padding:8px 12px;font:600 13px system-ui,sans-serif;' +
      'background:transparent;color:#C9C9D1;cursor:pointer';
    later.onclick = function () { if (bar) bar.remove(); bar = null; };
    bar.appendChild(t); bar.appendChild(b); bar.appendChild(later);
    document.body.appendChild(bar);
  }

  /* A new worker takes control on its own now, so the page reloads once to show the build
     it brought. A first install (no controller yet) never reloads under the person. */
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (accepted || hadController) reloadOnce();
  });

  function check() { if (reg) { try { reg.update(); } catch (e) {} } }
  try {
    navigator.serviceWorker.register(swUrl, { updateViaCache: 'none' }).then(function (r) {
      reg = r;
      if (r.waiting && navigator.serviceWorker.controller) offer(r.waiting);
      check();
      document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
      r.addEventListener('updatefound', function () {
        var w = r.installing;
        if (!w) return;
        w.addEventListener('statechange', function () {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
        });
      });
    }).catch(function () { /* no service worker: the site works as plain pages */ });
  } catch (e) {}
  window.LithosUpdate = { check: check };
})();
