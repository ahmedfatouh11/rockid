/* RockID photo identifier: crops, embedding head, and the narrowing loop.
   Pure functions only, so the same code runs in the page and in node for tests. */
(function (root) {
  'use strict';
  var MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

  // nine crops: full, 0.8 and 0.6 centred, plus the four 0.6 corners
  function cropPlan(w, h) {
    var out = [];
    [1.0, 0.8, 0.6].forEach(function (f) {
      var cw = Math.round(w * f), ch = Math.round(h * f);
      var cx = Math.round((w - cw) / 2), cy = Math.round((h - ch) / 2);
      out.push([cx, cy, cw, ch]);
      if (f < 1) out.push([0, 0, cw, ch], [w - cw, 0, cw, ch], [0, h - ch, cw, ch], [w - cw, h - ch, cw, ch]);
    });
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

  // narrowing: pick the property that best splits the candidates, drop what the answer rules out
  var ORDER = ['kind', 'class', 'hardness', 'grain', 'streak', 'magnet', 'acid', 'lustre', 'shade'];
  function nextQuestion(cands, props) {
    var best = null;
    for (var i = 0; i < ORDER.length; i++) {
      var p = ORDER[i], groups = {}, n = 0;
      cands.forEach(function (c) {
        var v = props[c.type] && props[c.type][p];
        if (v === undefined || v === null) return;
        groups[v] = (groups[v] || 0) + c.score; n += c.score;
      });
      var keys = Object.keys(groups);
      if (keys.length < 2) continue;
      var ent = 0;
      keys.forEach(function (k) { var q = groups[k] / n; ent -= q * Math.log(q); });
      if (!best || ent < best.ent) best = { prop: p, ent: ent };
    }
    return best ? best.prop : null;
  }

  function applyAnswer(cands, props, prop, answer) {
    var kept = cands.filter(function (c) { return props[c.type] && props[c.type][prop] === answer; });
    return kept.length ? kept : null;
  }

  var API = {
    cropPlan: cropPlan, preprocess: preprocess, l2norm: l2norm, logits: logits,
    rankPerType: rankPerType, nextQuestion: nextQuestion, applyAnswer: applyAnswer
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.RockIDIdentify = API;
})(typeof module !== 'undefined' && module.exports ? module.exports : (typeof window !== 'undefined' ? window : globalThis));
