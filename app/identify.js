/* RockID photo identifier: crops, embedding head, and the narrowing loop.
   Pure functions only, so the same code runs in the page and in node for tests. */
(function (root) {
  'use strict';
  var MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

  /* The nine crops the shipped head was measured with (FROZEN.md, 2026-12-08), in order:
     full frame, 0.8 centre + its four corners, 0.6 centre, 0.6 top-left and top-right.
     This set is asymmetric (the two lower 0.6 corners are absent) because the old plan
     generated eleven crops and the runtime sliced the first nine. It is kept byte-for-byte
     as measured: changing the crop set changes the model input and must be re-benchmarked
     on the nine labelled photos before it ships, not assumed better because it is tidier. */
  function cropPlan(w, h) {
    var out = [];
    function add(f, fx, fy) {
      var cw = Math.round(w * f), ch = Math.round(h * f);
      out.push([Math.round((w - cw) * fx), Math.round((h - ch) * fy), cw, ch]);
    }
    add(1.0, 0.5, 0.5);
    add(0.8, 0.5, 0.5); add(0.8, 0, 0); add(0.8, 1, 0); add(0.8, 0, 1); add(0.8, 1, 1);
    add(0.6, 0.5, 0.5); add(0.6, 0, 0); add(0.6, 1, 0);
    return out;
  }

  // RGBA pixels -> CHW float tensor, shortest side 256 then centre crop 224
  function preprocess(data, w, h) {
    var s = 256 / Math.min(w, h);
    var sw = Math.max(224, Math.round(w * s)), sh = Math.max(224, Math.round(h * s));
    var sx = new Float32Array(sw * sh * 3);
    for (var y = 0; y < sh; y++) {
      var sy = Math.min(h - 1, Math.floor(y / s));
      for (var x = 0; x < sw; x++) {
        var px = Math.min(w - 1, Math.floor(x / s)), i = (sy * w + px) * 4, o = (y * sw + x) * 3;
        sx[o] = data[i] / 255; sx[o + 1] = data[i + 1] / 255; sx[o + 2] = data[i + 2] / 255;
      }
    }
    var ox = (sw - 224) >> 1, oy = (sh - 224) >> 1, out = new Float32Array(3 * 224 * 224);
    for (var c = 0; c < 3; c++) {
      for (var yy = 0; yy < 224; yy++) {
        for (var xx = 0; xx < 224; xx++) {
          var v = sx[((yy + oy) * sw + (xx + ox)) * 3 + c];
          out[c * 224 * 224 + yy * 224 + xx] = (v - MEAN[c]) / STD[c];
        }
      }
    }
    return out;
  }


  // browser path: scale with the canvas filter (matches the bicubic used in training), then crop 224
  function prepCanvas(img, w, h) {
    var s = 256 / Math.min(w, h);
    var sw = Math.max(224, Math.round(w * s)), sh = Math.max(224, Math.round(h * s));
    var c1 = document.createElement('canvas'); c1.width = sw; c1.height = sh;
    var g1 = c1.getContext('2d'); g1.imageSmoothingEnabled = true; g1.imageSmoothingQuality = 'high';
    g1.drawImage(img, 0, 0, sw, sh);
    var ox = (sw - 224) >> 1, oy = (sh - 224) >> 1;
    var c2 = document.createElement('canvas'); c2.width = 224; c2.height = 224;
    c2.getContext('2d').drawImage(c1, ox, oy, 224, 224, 0, 0, 224, 224);
    var d = c2.getContext('2d').getImageData(0, 0, 224, 224).data;
    var out = new Float32Array(3 * 224 * 224);
    for (var i = 0, p = 0; i < d.length; i += 4, p++) {
      out[p] = (d[i] / 255 - MEAN[0]) / STD[0];
      out[224 * 224 + p] = (d[i + 1] / 255 - MEAN[1]) / STD[1];
      out[2 * 224 * 224 + p] = (d[i + 2] / 255 - MEAN[2]) / STD[2];
    }
    return out;
  }

  function centre(v, mean) {
    var o = new Float32Array(v.length);
    for (var i = 0; i < v.length; i++) o[i] = v[i] - mean[i];
    return l2norm(o);
  }

  function l2norm(v) {
    var s = 0; for (var i = 0; i < v.length; i++) s += v[i] * v[i];
    s = Math.sqrt(s) || 1; var o = new Float32Array(v.length);
    for (var j = 0; j < v.length; j++) o[j] = v[j] / s;
    return o;
  }

  // head: W is dim x classes, row-major float32
  function logits(vec, head) {
    var dim = head.dim, K = head.types.length, out = new Float32Array(K);
    for (var k = 0; k < K; k++) {
      var s = head.b[k];
      for (var d = 0; d < dim; d++) s += vec[d] * head.W[d * K + k];
      out[k] = s;
    }
    return out;
  }

  function rankPerType(perCropLogits) {
    var K = perCropLogits[0].length, best = new Float32Array(K).fill(-1e9);
    perCropLogits.forEach(function (l) { for (var k = 0; k < K; k++) if (l[k] > best[k]) best[k] = l[k]; });
    return best;
  }


  // families: a photo can separate coarse from fine and mafic from felsic; it cannot separate
  // gabbro from diorite, so the candidate stage proposes a family and the questions pick siblings.
  var FAMILY_AR = {
    'igneous|coarse': 'نارية خشنة', 'igneous|medium': 'نارية متوسطة', 'igneous|fine': 'نارية ناعمة',
    'metamorphic|coarse': 'متحولة خشنة', 'metamorphic|medium': 'متحولة متوسطة', 'metamorphic|fine': 'متحولة ناعمة',
    'sedimentary|coarse': 'رسوبية خشنة', 'sedimentary|medium': 'رسوبية متوسطة', 'sedimentary|fine': 'رسوبية ناعمة',
    'mineral': 'معادن'
  };
  var CLS_EN = { 'نارية': 'igneous', 'متحولة': 'metamorphic', 'رسوبية': 'sedimentary' };
  function familyOf(props) {
    if (!props) return null;
    if (props.kind === 'mineral') return 'mineral';
    var c = CLS_EN[props['class']] || props['class'];
    return c + '|' + (props.grain || 'medium');
  }
  function familyScores(scores, types, props) {
    var out = {};
    for (var i = 0; i < types.length; i++) {
      var f = familyOf(props[types[i]]);
      if (!f) continue;
      if (out[f] === undefined || scores[i] > out[f]) out[f] = scores[i];
    }
    return out;
  }

  // narrowing: pick the property that best splits the candidates, drop what the answer rules out
  var ORDER = ['kind', 'class', 'fizz', 'magnet', 'hardness2', 'banding', 'grainvis', 'crystalsize', 'crystal', 'feel', 'streak', 'heft', 'hardness', 'grain', 'quartz', 'olivine', 'hornblende', 'mica', 'calcite', 'feldspar', 'structure', 'acid', 'lustre', 'shade'];
  /* Choose the question with the smallest expected number of candidates left after the answer.
     Candidate weights are softmax(logits): logits can be negative, so raw scores are not masses
     (the old lowest-entropy rule also preferred the most lopsided split, i.e. the question whose
     answer was most predictable, which is the opposite of narrowing). Candidates whose value is
     missing/'any' survive every answer, so they are counted in every branch. The answer
     distribution is estimated from the candidates with a known value, renormalised.
     Ties keep ORDER, so field-cheap tests (fizz, magnet) still come before mineralogy.
     Simulation on props.json (test/identify.test.js): fewer questions and more correct
     settlements under answer noise than the old rule; see CHANGES.md. */
  function nextQuestion(cands, props, asked) {
    if (!cands || cands.length < 2) return null;
    var done = asked || [];
    var mx = -Infinity;
    cands.forEach(function (c) { if (c.score > mx) mx = c.score; });
    var w = cands.map(function (c) { return Math.exp((c.score || 0) - mx); });
    var wsum = w.reduce(function (a, b) { return a + b; }, 0) || 1;
    w = w.map(function (x) { return x / wsum; });
    var best = null;
    for (var i = 0; i < ORDER.length; i++) {
      var p = ORDER[i];
      if (done.indexOf(p) >= 0) continue;
      var vals = [], seen = {};
      cands.forEach(function (c) {
        var v = props[c.type] && props[c.type][p];
        if (v === undefined || v === null || v === 'any' || seen[v]) return;
        seen[v] = 1; vals.push(v);
      });
      if (vals.length < 2) continue;
      var known = 0;
      cands.forEach(function (c, j) {
        var v = props[c.type] && props[c.type][p];
        if (v !== undefined && v !== null && v !== 'any') known += w[j];
      });
      if (!known) continue;
      var expected = 0;
      vals.forEach(function (v) {
        var pa = 0, kept = 0;
        cands.forEach(function (c, j) {
          var cv = props[c.type] && props[c.type][p];
          if (cv === v) pa += w[j];
          if (cv === undefined || cv === null || cv === 'any' || cv === v) kept++;
        });
        expected += (pa / known) * kept;
      });
      if (!best || expected < best.expected - 1e-9) best = { prop: p, expected: expected };
    }
    if (best) return best.prop;
    /* Last resort, asymmetric tests: one candidate predicts a value and the rest are
       'any'/missing (granite may or may not show hornblende; granodiorite does). No answer
       can settle it both ways, but the opposite answer eliminates the predicting type,
       which beats declining outright. Only asked when no symmetric split exists, and the
       user can always skip. Prefer the test whose predicting candidates carry most weight. */
    var asym = null;
    for (var j = 0; j < ORDER.length; j++) {
      var q = ORDER[j];
      if (done.indexOf(q) >= 0) continue;
      var knownW = 0, knownN = 0, vals2 = {};
      cands.forEach(function (c, k) {
        var v = props[c.type] && props[c.type][q];
        if (v === undefined || v === null || v === 'any') return;
        vals2[v] = 1; knownW += w[k]; knownN++;
      });
      if (Object.keys(vals2).length !== 1 || !knownN || knownN >= cands.length) continue;
      if (!asym || knownW > asym.knownW + 1e-9) asym = { prop: q, knownW: knownW };
    }
    return asym ? asym.prop : null;
  }

  /* Photo quality, measured on the downscaled copy the app already makes. Advisory only:
     it never blocks identification, it tells the user when a retake would help more than
     another question. Thresholds are deliberately conservative (only clearly dark, clearly
     blown-out, or very flat/blurred frames are flagged) because they are not calibrated on
     a labelled set. data is RGBA pixels, as from canvas getImageData. */
  function imageQuality(data, w, h) {
    var n = w * h, sum = 0, clipped = 0, dark = 0;
    var gray = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      var y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      gray[i] = y; sum += y;
      if (y > 248) clipped++;
      if (y < 12) dark++;
    }
    var mean = n ? sum / n : 0;
    // Laplacian variance: sharp texture scores high, a blurred or featureless frame near zero
    var lapSum = 0, lapSq = 0, lapN = 0;
    for (var yy = 1; yy < h - 1; yy++) {
      for (var xx = 1; xx < w - 1; xx++) {
        var k = yy * w + xx;
        var lap = 4 * gray[k] - gray[k - 1] - gray[k + 1] - gray[k - w] - gray[k + w];
        lapSum += lap; lapSq += lap * lap; lapN++;
      }
    }
    var lapMean = lapN ? lapSum / lapN : 0;
    var blur = lapN ? Math.max(0, lapSq / lapN - lapMean * lapMean) : 0;
    var flags = [];
    if (mean < 38) flags.push('dark');
    if (mean > 232 || clipped / Math.max(1, n) > 0.45) flags.push('bright');
    if (blur < 18 && mean >= 38 && mean <= 232) flags.push('soft');
    return { mean: mean, blur: blur, clipped: clipped / Math.max(1, n), darkShare: dark / Math.max(1, n), flags: flags };
  }

  /* One confirmation question: a property the survivor predicts that has not been asked.
     A contradiction means the answers are not self-consistent, so we decline rather than name.
     The old rule took the first property in ORDER that differed from anything at all, which
     in practice meant fizz=no or magnet=no — answers almost every type predicts, so a "yes,
     as expected" confirmed almost nothing (mean share of other rock types ruled out: 0.19).
     Now the question is the one whose expected answer rules out the largest weighted share
     of the alternatives. Alternatives may be type ids or {type, score} candidates (the
     photo's runners-up, weighted by softmax like nextQuestion); with no alternatives the
     caller passes the full type list. Unknown/'any' alternatives count as not ruled out,
     so a property known for one rival only cannot beat one known for all of them.
     Ties keep ORDER, so field-cheap tests still win. Measured in test/identify.test.js. */
  function confirmQuestion(survivor, props, asked, types) {
    var alts = [];
    (types || []).forEach(function (t) {
      var id = typeof t === 'string' ? t : (t && t.type);
      if (!id || id === survivor) return;
      alts.push({ type: id, score: (t && typeof t.score === 'number') ? t.score : 0 });
    });
    if (!alts.length) return null;
    var mx = -Infinity;
    alts.forEach(function (a) { if (a.score > mx) mx = a.score; });
    var total = 0;
    alts.forEach(function (a) { a.w = Math.exp(a.score - mx); total += a.w; });
    var best = null;
    for (var i = 0; i < ORDER.length; i++) {
      var p = ORDER[i];
      if ((asked || []).indexOf(p) >= 0) continue;
      var v = props[survivor] && props[survivor][p];
      if (v === undefined || v === null || v === 'any') continue;
      var diff = 0, diffN = 0;
      alts.forEach(function (a) {
        var o = props[a.type] && props[a.type][p];
        if (o !== undefined && o !== null && o !== 'any' && o !== v) { diff += a.w; diffN++; }
      });
      if (!diffN) continue;
      var share = diff / total;
      if (!best || share > best.share + 1e-9) {
        best = { prop: p, expected: v, share: share, discriminates: diffN, alternatives: alts.length };
      }
    }
    return best;
  }

  function applyAnswer(cands, props, prop, answer) {
    // 'any' means the question does not discriminate for that type, so it stays whatever the answer
    var kept = cands.filter(function (c) {
      var v = props[c.type] && props[c.type][prop];
      return v === undefined || v === null || v === 'any' || v === answer;
    });
    return kept.length ? kept : null;
  }

  var API = {
    cropPlan: cropPlan, preprocess: preprocess, prepCanvas: prepCanvas, l2norm: l2norm, logits: logits, centre: centre,
    rankPerType: rankPerType, nextQuestion: nextQuestion, applyAnswer: applyAnswer, confirmQuestion: confirmQuestion,
    imageQuality: imageQuality,
    familyOf: familyOf, familyScores: familyScores, FAMILY_AR: FAMILY_AR
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.RockIDIdentify = API;
})(typeof module !== 'undefined' && module.exports ? module.exports : (typeof window !== 'undefined' ? window : globalThis));
