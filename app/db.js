/* RockID on-device database: the user's own records only (samples + notebook kit),
   partitioned per account. The encyclopedia/species seeding that used to live here was
   removed: nothing searched those stores (library search runs on the already-loaded
   data.json, universal search fetches the species index), so seeding ~6,600 rows on
   every data version was dead weight on low-end phones. On first run after the change
   the seeded stores are cleared once; samples/notebook rows are kept and gain an
   owner. If IndexedDB is unavailable every call resolves to null and localStorage
   remains the source of truth. */
(function () {
  var DB = "rockid-db", VER = 1, dbp = null, info = { ok: false, reason: "not-started" };
  var STORES = ["meta", "species", "articles", "samples", "notebook"];
  var LS = "rockid.web.v1", ULIB = "rockid.userlib.1";

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  }
  function open() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error("no-indexeddb"));
      var r;
      try { r = indexedDB.open(DB, VER); } catch (e) { return rej(e); }
      r.onupgradeneeded = function (e) {
        var db = e.target.result;
        for (var i = 0; i < STORES.length; i++) if (!db.objectStoreNames.contains(STORES[i])) db.createObjectStore(STORES[i], { keyPath: "id" });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error("open-failed")); };
      r.onblocked = function () { rej(new Error("blocked")); };
    });
  }
  function tx(db, store, mode, fn) {
    return new Promise(function (res, rej) {
      var t = db.transaction(store, mode), s = t.objectStore(store), out = fn(s);
      t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
      t.onerror = function () { rej(t.error); };
      t.onabort = function () { rej(t.error || new Error("aborted")); };
    });
  }
  function getMeta(db, k) { return tx(db, "meta", "readonly", function (s) { return s.get(k); }); }
  function putMeta(db, k, v) { return tx(db, "meta", "readwrite", function (s) { s.put({ id: k, v: v }); }); }
  function clear(db, store) { return tx(db, store, "readwrite", function (s) { s.clear(); }); }
  function putAll(db, store, rows) {
    return new Promise(function (res, rej) {
      if (!rows.length) return res(0);
      var t = db.transaction(store, "readwrite"), s = t.objectStore(store);
      for (var i = 0; i < rows.length; i++) s.put(rows[i]);
      t.oncomplete = function () { res(rows.length); };
      t.onerror = function () { rej(t.error); };
    });
  }
  /* rows are keyed "<owner>:<id>" and carry owner + updatedAt: the sync-ready shape.
     Replacing one owner's rows never touches another account's. */
  function specimenRows(owner, specimens) {
    return (specimens || []).map(function (s, i) {
      return { id: owner + ":" + String((s && s.id) || ("s" + i)), owner: owner,
               at: (s && (s.updatedAt || s.date)) || null, item: s };
    });
  }
  function replaceOwner(db, store, owner, rows) {
    return new Promise(function (res, rej) {
      var t = db.transaction(store, "readwrite"), s = t.objectStore(store);
      var c = s.openCursor();
      c.onsuccess = function (e) {
        var cur = e.target.result;
        if (!cur) return;
        var v = cur.value;
        if (v && (v.owner === owner || String(v.id).indexOf(owner + ":") === 0)) cur.delete();
        cur.continue();
      };
      t.oncomplete = function () { putAll(db, store, rows).then(res, rej); };
      t.onerror = function () { rej(t.error); };
    });
  }

  /* one-time migration: drop the dead seeded stores, keep user rows */
  function unseed(db) {
    return getMeta(db, "seedRemoved").then(function (m) {
      if (m && m.v) return { already: true };
      return clear(db, "species").then(function () { return clear(db, "articles"); })
        .then(function () { return putMeta(db, "seedRemoved", { at: new Date().toISOString() }); })
        .then(function () { return { cleared: true }; });
    });
  }
  /* first-run copy of what localStorage already holds, under the legacy owner */
  function migrate(db) {
    return getMeta(db, "migrated").then(function (m) {
      if (m && m.v) return { already: true };
      var state = {}, ulib = null;
      try { state = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch (e) { state = {}; }
      try { ulib = JSON.parse(localStorage.getItem(ULIB) || "null"); } catch (e) { ulib = null; }
      var rows = specimenRows("legacy", Array.isArray(state.specimens) ? state.specimens : []);
      var nb = [];
      if (state.kit && typeof state.kit === "object") nb.push({ id: "legacy:kit", owner: "legacy", at: null, item: state.kit });
      if (ulib) nb.push({ id: "legacy:userlib", owner: "legacy", at: null, item: ulib });
      return putAll(db, "samples", rows)
        .then(function () { return putAll(db, "notebook", nb); })
        .then(function () { return putMeta(db, "migrated", { at: new Date().toISOString(), rows: rows.length + nb.length }); })
        .then(function () { return { migrated: rows.length + nb.length }; });
    });
  }
  function countsOf(db) {
    var out = {};
    return Promise.all(STORES.slice(1).map(function (st) {
      return tx(db, st, "readonly", function (s) { return s.count(); }).then(function (n) { out[st] = n; });
    })).then(function () { return out; });
  }
  function counts() {
    if (!dbp) return Promise.resolve(null);
    return dbp.then(function (db) { return db ? countsOf(db) : null; });
  }
  function syncState(state, owner) {
    if (!dbp) return Promise.resolve(null);
    owner = owner || "guest";
    return dbp.then(function (db) {
      if (!db) return null;
      var rows = specimenRows(owner, state && state.specimens);
      return replaceOwner(db, "samples", owner, rows)
        .then(function () {
          return replaceOwner(db, "notebook", owner,
            state && state.kit ? [{ id: owner + ":kit", owner: owner, at: new Date().toISOString(), item: state.kit }] : []);
        });
    });
  }
  function init(opts) {
    opts = opts || {};
    if (dbp) return dbp;
    var t0 = performance.now();
    dbp = open().then(function (db) {
      return unseed(db).then(function (u) {
        return migrate(db).then(function (m) {
          return countsOf(db).then(function (c) {
            info = { ok: true, unseeded: u, migrated: m, counts: c, ms: Math.round(performance.now() - t0) };
            return db;
          });
        });
      });
    }).catch(function (e) {
      info = { ok: false, reason: String((e && e.message) || e) };
      dbp = Promise.resolve(null);
      return null;
    });
    return dbp;
  }
  /* search() is deprecated: it seeded stores nothing queried. It resolves null so any
     stale caller falls back to in-memory search instead of showing an empty library. */
  function search() { return Promise.resolve(null); }
  window.RockDB = { init: init, search: search, counts: counts, syncState: syncState, norm: norm,
    info: function () { return info; }, _specimenRows: specimenRows };
})();
