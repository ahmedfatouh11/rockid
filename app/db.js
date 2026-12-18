/* RockID on-device database. IndexedDB, seeded from app/data.json and app/mineral_index.json once per data version,
   then searched from the stores. If IndexedDB is unavailable or refuses to open, every call resolves to null and the
   page keeps its current behaviour instead of showing an empty library. */
(function () {
  var DB = "rockid-db", VER = 1, base = "", dbp = null, info = { ok: false, reason: "not-started" };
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
      r.onupgradeneeded = function (e) {           /* version 1 creates; later versions add here without losing data */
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
  function getMeta(db, k) { return tx(db, "meta", "readonly", function (s) { return s.get(k); }).then(function (r) { return r; }); }
  function putMeta(db, k, v) { return tx(db, "meta", "readwrite", function (s) { s.put({ id: k, v: v }); }); }
  function clear(db, store) { return tx(db, store, "readwrite", function (s) { s.clear(); }); }
  function putChunk(db, store, rows) {
    return new Promise(function (res, rej) {
      var t = db.transaction(store, "readwrite"), s = t.objectStore(store);
      for (var i = 0; i < rows.length; i++) s.put(rows[i]);
      t.oncomplete = function () { res(rows.length); };
      t.onerror = function () { rej(t.error); };
    });
  }
  function yield1() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function putAll(db, store, rows, onChunk) {
    var i = 0, n = 0;
    function step() {
      if (i >= rows.length) return Promise.resolve(n);
      var part = rows.slice(i, i + 1500); i += part.length;
      return putChunk(db, store, part).then(function (k) {
        n += k;
        if (onChunk) { try { onChunk(n, rows.length); } catch (e) {} }
        return yield1().then(step);      /* hand the main thread back between chunks */
      });
    }
    return step();
  }
  function fetchJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("fetch " + r.status); return r.json(); });
  }

  /* ---------- rows ---------- */
  function speciesRows(data, idx) {
    var arByQid = {}, i;
    var all = [].concat(data.minerals || [], data.tier2 || []);
    for (i = 0; i < all.length; i++) if (all[i].qid && all[i].id !== "garnet" && all[i].id !== "tourmaline") arByQid[all[i].qid] = all[i].ar;
    var out = [];
    for (i = 0; i < idx.items.length; i++) {
      var x = idx.items[i];
      out.push({
        id: x.q, seq: i, en: x.en, f: (x.f && x.f[0]) || "", sys: (x.sys && x.sys[0]) || "", ima: x.ima || "",
        enLc: String(x.en || "").toLowerCase(), fLc: String((x.f && x.f[0]) || "").toLowerCase(),
        arN: arByQid[x.q] ? norm(arByQid[x.q]) : ""
      });
    }
    return out;
  }
  function longSections(data, id) {
    var lg = (data.long || {})[id] || {}, out = {}, k;
    for (k in lg) if (lg[k] && lg[k].length && k !== "src" && k !== "appnote") out[k] = lg[k];
    return out;
  }
  function articleRows(data) {
    var out = [], i;
    function add(o, kind, seq) {
      out.push({
        id: o.id, seq: seq, kind: kind, ar: o.ar, en: o.en, qid: o.qid || "",
        formula: o.formula || "", group: o.group || "", cls: o.cls || "",
        photo: (kind === "m" ? (data.photos || {})[o.id] : (data.rphotos || {})[o.id]) || "",
        thumb: (data.thumbs || {})[o.id] || "",
        props: kind === "m"
          ? { hardness: [o.hMin, o.hMax], gravity: [o.sgMin, o.sgMax], streak: o.streak, lustre: o.lustre, cleavage: o.cleavage, fracture: o.fracture, colours: o.colours, habit: o.habit, system: o.system, group: o.group, formula: o.formula }
          : { cls: o.cls, structure: o.structure, grain: o.grain, shade: o.shade, keyMinerals: o.keyMinerals, ref: o.ref || "" },
        sections: kind === "m"
          ? (o.desc ? { made: [o.desc[0]], hand: o.desc.slice(1) } : longSections(data, o.id))
          : longSections(data, o.id),
        where: o.where || "", sources: o.src || ((data.long || {})[o.id] || {}).src || [],
        search: norm([o.ar, o.en, o.formula || "", (o.alias || ""), ((data.labels || {}).alias || ""), o.id].join(" "))
      });
    }
    var m = (data.minerals || []).concat(data.tier2 || []);
    for (i = 0; i < m.length; i++) add(m[i], "m", i);
    var r = (data.rocks || []).concat(data.rocks2 || []);
    for (i = 0; i < r.length; i++) {
      add(r[i], "r", i);
      var e = out[out.length - 1];
      if (r[i].secs) { for (var k in r[i].secs) e.sections[k] = r[i].secs[k]; }
      if (r[i].leadEn) e.leadEn = r[i].leadEn;
    }
    return out;
  }

  /* ---------- seed ---------- */
  function seed(db, onP) {
    var T = {}, t = performance.now(), out;
    function mark(k) { T[k] = Math.round(performance.now() - t); t = performance.now(); }
    return fetchJSON(base + "db_version.json").then(function (v) {
      return getMeta(db, "seed").then(function (cur) {
        mark("version");
        if (cur && cur.v === v.hash) return { skipped: true, version: v, phases: T };
        /* the version file can lag the data by one cached load, so the counts must agree too */
        return Promise.all([fetchJSON(base + "data.json"), fetchJSON(base + "mineral_index.json")]).then(function (both) {
          mark("fetch");
          var sp = speciesRows(both[0], both[1]), ar = articleRows(both[0]);
          mark("build");
          if (cur && cur.v === v.hash && v.species === sp.length && v.articles === ar.length) return { skipped: true, version: v, phases: T };
          if (onP) { try { onP({ phase: "start", species: sp.length, articles: ar.length }); } catch (e) {} }
          return clear(db, "species").then(function () { return clear(db, "articles"); })
            .then(function () {
              return putAll(db, "species", sp, function (d, n) { if (onP) { try { onP({ store: "species", done: d, total: n }); } catch (e) {} } });
            })
            .then(function () {
              return putAll(db, "articles", ar, function (d, n) { if (onP) { try { onP({ store: "articles", done: d, total: n }); } catch (e) {} } });
            })
            .then(function () { mark("write"); if (onP) onP({phase: "meta1"}); return putMeta(db, "seed", v.hash); })
            .then(function () { if (onP) onP({phase: "meta2"}); })
            .then(function () { return putMeta(db, "seedcounts", { species: sp.length, articles: ar.length }); })
            .then(function () { return { seeded: true, species: sp.length, articles: ar.length, version: v, phases: T }; });
        });
      });
    });
  }

  /* ---------- migrate what is in localStorage now ---------- */
  function migrate(db) {
    return getMeta(db, "migrated").then(function (m) {
      if (m && m.v) return { already: true };
      var state = {}, ulib = null, n = 0;
      try { state = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch (e) { state = {}; }
      try { ulib = JSON.parse(localStorage.getItem(ULIB) || "null"); } catch (e) { ulib = null; }
      var samples = Array.isArray(state.specimens) ? state.specimens : [];
      var rows = samples.map(function (s, i) { return { id: String((s && s.id) || ("s" + i)), at: (s && s.at) || null, item: s }; });
      var nb = [];
      if (state.kit && typeof state.kit === "object") nb.push({ id: "kit", at: null, item: state.kit });
      if (ulib) nb.push({ id: "userlib", at: null, item: ulib });
      return clear(db, "samples").then(function () { return putAll(db, "samples", rows); })
        .then(function () { return clear(db, "notebook"); })
        .then(function () { return putAll(db, "notebook", nb); })
        .then(function () { n = rows.length + nb.length; return putMeta(db, "migrated", { at: new Date().toISOString(), rows: n }); })
        .then(function () { return { migrated: n }; });
    });
  }

  /* ---------- search ---------- */
  function scan(db, store, pred) {
    return new Promise(function (res, rej) {
      var out = [], t = db.transaction(store, "readonly"), s = t.objectStore(store);
      var c = s.openCursor();
      c.onsuccess = function (e) {
        var cur = e.target.result;
        if (!cur) return;
        if (pred(cur.value)) out.push(cur.value);
        cur.continue();
      };
      t.oncomplete = function () { out.sort(function (a, b) { return a.seq - b.seq; }); res(out); };
      t.onerror = function () { rej(t.error); };
    });
  }
  function search(kind, q) {
    if (!dbp) return Promise.resolve(null);
    return dbp.then(function (db) {
      if (!db) return null;
      var s = String(q == null ? "" : q).trim().toLowerCase(), ns = norm(s);
      if (kind === "species") {
        return scan(db, "species", function (x) {
          if (!s) return true;
          return x.enLc.indexOf(s) >= 0 || x.fLc.indexOf(s) >= 0 || (x.arN && x.arN.indexOf(ns) >= 0);
        });
      }
      return scan(db, "articles", function (x) { return !ns || x.search.indexOf(ns) >= 0; });
    });
  }
  function countsOf(db) {                       /* the counts of an open database, without waiting on init */
    var out = {};
    return Promise.all(STORES.slice(1).map(function (st) {
      return tx(db, st, "readonly", function (s) { return s.count(); }).then(function (n) { out[st] = n; });
    })).then(function () { return out; });
  }
  function counts() {
    if (!dbp) return Promise.resolve(null);
    return dbp.then(function (db) { return db ? countsOf(db) : null; });
  }
  function syncState(state) {
    if (!dbp) return Promise.resolve(null);
    return dbp.then(function (db) {
      if (!db) return null;
      var samples = (state && Array.isArray(state.specimens)) ? state.specimens : [];
      var rows = samples.map(function (s, i) { return { id: String((s && s.id) || ("s" + i)), at: (s && s.at) || null, item: s }; });
      return clear(db, "samples").then(function () { return putAll(db, "samples", rows); })
        .then(function () { return tx(db, "notebook", "readwrite", function (s) { if (state && state.kit) s.put({ id: "kit", at: new Date().toISOString(), item: state.kit }); }); });
    });
  }
  function init(opts) {
    opts = opts || {}; base = opts.base || "";
    if (dbp) return dbp;
    var t0 = performance.now(), onP = opts.onProgress || null;
    function relay(pr) { info.progress = pr; if (onP) { try { onP(pr); } catch (e) {} } }
    dbp = open().then(function (db) {
      return seed(db, relay).then(function (s) { if (onP) relay({phase: "migrate"}); return migrate(db).then(function (m) { if (onP) relay({phase: "counts"}); return countsOf(db).then(function (c) { info = { ok: true, seeded: s, migrated: m, counts: c, phases: s.phases, ms: Math.round(performance.now() - t0) }; return db; }); }); });
    }).catch(function (e) {
      info = { ok: false, reason: String((e && e.message) || e) };
      dbp = Promise.resolve(null);
      return null;
    });
    return dbp;
  }
  window.RockDB = { init: init, search: search, counts: counts, syncState: syncState, norm: norm, info: function () { return info; } };
})();
