/* RockID photo identifier, runtime side: loads the DINOv2 session on first use, embeds the nine crops,
   ranks the library types, and drives the narrowing loop. Everything runs in this tab, offline.
   If anything here fails the caller keeps the existing matcher: this file never throws into the page. */
(function (root) {
  'use strict';
  var I = root.RockIDIdentify || (typeof require === 'function' ? require('./identify.js') : null);
  var DIR = new URL('model/', location.href).href;   // absolute: ort dynamic-imports <wasmPaths>ort-wasm-simd-threaded.mjs
  var S = { ready: null, session: null, head: null, props: null, questions: null, names: null, types: null, mean: null };

  function get(url, as) {
    return fetch(DIR + url).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return as === 'buf' ? r.arrayBuffer() : r.json(); });
  }
  function f32(buf) { return new Float32Array(buf); }

  /* bytes with a progress callback, so the first identification can show a real line instead of a spinner */
  function fetchWithProgress(url, onProgress) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      var total = +(r.headers.get('content-length') || 0);
      if (!r.body || !total) return r.arrayBuffer();
      var reader = r.body.getReader(), got = 0, chunks = [];
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            var out = new Uint8Array(got), at = 0;
            chunks.forEach(function (c) { out.set(c, at); at += c.length; });
            return out.buffer;
          }
          chunks.push(res.value); got += res.value.length;
          if (onProgress) onProgress(Math.min(1, got / total));
          return pump();
        });
      }
      return pump();
    });
  }

  // the display names are tiny and are needed even when the model never loads, so they come first
  fetch(DIR + 'questions.json').then(function (r) { return r.json(); }).then(function (j) { if (!S.questions) S.questions = j; }).catch(function () {});
  fetch(DIR + 'props.json').then(function (r) { return r.json(); }).then(function (j) { if (!S.props) S.props = j; }).catch(function () {});
  fetch(DIR + 'names.json').then(function (r) { return r.json(); }).then(function (j) { S.names = j; }).catch(function () {});

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error(src)); };
      document.body.appendChild(s);
    });
  }

  /* One session per tab. Resolves to true when the model is usable, false when it is not. */
  function load(onProgress) {
    if (S.ready) return S.ready;
    S.ready = Promise.all([get('head.json'), get('head_W.f32', 'buf'), get('head_b.f32', 'buf'), get('feat_mean.f32', 'buf'), get('props.json'), get('questions.json'), get('names.json')])
      .then(function (a) {
        var hj = a[0];
        S.head = { types: hj.types, dim: hj.dim || 384, K: hj.types.length, W: f32(a[1]), b: f32(a[2]) };
        S.mean = f32(a[3]); S.props = a[4]; S.questions = a[5]; S.names = a[6];
        S.types = Object.keys(S.props).filter(function (t) { return S.head.types.indexOf(t) >= 0; });
        // the choosers may only use properties that actually have question text: the texted set is the vocabulary
        var QK = Object.keys(S.questions || {}).filter(function (k) { return S.questions[k] && S.questions[k].vals; });
        S.qprops = {};
        Object.keys(S.props).forEach(function (t) { var o = {}; QK.forEach(function (k) { if (S.props[t][k] !== undefined) o[k] = S.props[t][k]; }); S.qprops[t] = o; });
        return root.ort ? null : loadScript(DIR + 'ort.min.js');
      })
      .then(function () {
        root.ort.env.wasm.wasmPaths = DIR;
        root.ort.env.wasm.numThreads = 1;         // no cross-origin isolation on Pages: stay single-threaded
        return fetchWithProgress(DIR + 'dinov2s_int8.onnx', onProgress);
      })
      .then(function (buf) { return root.ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); })
      .then(function (sess) { S.session = sess; return true; })
      .catch(function (e) { try { console.error('RockID model load failed:', e); } catch (_) {} S.ready = null; return false; });  // a failed load must not poison retry
    return S.ready;
  }

  function cropCanvas(img, w, h, rect) {
    var c = document.createElement('canvas'); c.width = rect[2]; c.height = rect[3];
    c.getContext('2d').drawImage(img, rect[0], rect[1], rect[2], rect[3], 0, 0, rect[2], rect[3]);
    return c;
  }

  /* Embed the nine crops, run the head, keep the best logit per type. Returns ranked candidates over the
     rock types only: the library claims rocks here, and a mineral was never the cause of a miss. */
  function identify(img, w, h) {
    if (!S.session) return Promise.reject(new Error('no session'));
    var plan = I.cropPlan(w, h);   // exactly the nine crops the head was measured with
    var input = S.session.inputNames[0];
    var best = null, scores = null;
    var chain = Promise.resolve();
    plan.forEach(function (rect) {
      chain = chain.then(function () {
        var cc = cropCanvas(img, w, h, rect);
        var t = new root.ort.Tensor('float32', I.prepCanvas(cc, rect[2], rect[3]), [1, 3, 224, 224]);
        var feed = {}; feed[input] = t;
        return S.session.run(feed).then(function (out) {
          var o = out[S.session.outputNames[0]];
          var dims = o.dims, n = dims[dims.length - 1], nTok = o.data.length / n;
          var cls = o.data.subarray(0, n);                    // CLS token at index 0
          var v = I.centre(Array.prototype.slice.call(cls), S.mean);   // exactly what the harness feeds the head
          var l = I.logits(v, S.head);
          if (!best) { best = new Float32Array(l.length); best.set(l); }
          else for (var k = 0; k < l.length; k++) if (l[k] > best[k]) best[k] = l[k];
        });
      });
    });
    return chain.then(function () {
      var cands = S.types.map(function (t) { return { type: t, score: best[S.head.types.indexOf(t)] }; })
        .sort(function (a, b) { return b.score - a.score; });
      return { candidates: cands, top3: cands.slice(0, 3), crops: plan.length };
    });
  }

  root.RockModel = {
    load: load, identify: identify,
    /* state for the UI: the loop needs props, questions and the display names */
    props: function () { return S.props; },
    questions: function () { return S.questions; },
    names: function () { return S.names; },
    nameOf: function (t, lang) { var n = S.names && (S.names[t] || S.names[('rock:' + t)]); return n ? (n[lang] || n.ar || n.en || t) : t; },
    next: function (cands, asked) { return I.nextQuestion(cands, S.qprops || S.props, asked); },
    apply: function (cands, prop, answer) { return I.applyAnswer(cands, S.props, prop, answer); },
    /* alternatives: the photo's runners-up when the caller has them, else every rock type.
       Minerals never enter the pool, so they must not dilute the confirmation either. */
    confirm: function (survivor, asked, alts) {
      var list = (alts && alts.length) ? alts
        : (S.types || []).filter(function (t) { return S.props && S.props[t] && S.props[t].kind === 'rock'; });
      return I.confirmQuestion(survivor, S.qprops || S.props, asked, list);
    },
    ready: function () { return !!S.session; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
