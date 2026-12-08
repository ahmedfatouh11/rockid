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
  var ORDER = ['kind', 'class', 'fizz', 'magnet', 'hardness2', 'banding', 'grainvis', 'crystal', 'feel', 'streak', 'heft', 'hardness', 'grain', 'quartz', 'olivine', 'hornblende', 'mica', 'calcite', 'feldspar', 'structure', 'acid', 'lustre', 'shade'];
  function nextQuestion(cands, props) {
    var best = null;
    for (var i = 0; i < ORDER.length; i++) {
      var p = ORDER[i], groups = {}, n = 0;
      cands.forEach(function (c) {
        var v = props[c.type] && props[c.type][p];
        if (v === undefined || v === null || v === 'any') return;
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

  // one confirmation question: a property the survivor predicts that has not been asked.
  // a contradiction means the answers are not self-consistent, so we decline rather than name.
  function confirmQuestion(survivor, props, asked, types) {
    for (var i = 0; i < ORDER.length; i++) {
      var p = ORDER[i];
      if (asked.indexOf(p) >= 0) continue;
      var v = props[survivor] && props[survivor][p];
      if (v === undefined || v === null || v === 'any') continue;
      var discriminates = false;
      for (var k = 0; k < types.length; k++) {
        var o = props[types[k]] && props[types[k]][p];
        if (o !== undefined && o !== null && o !== 'any' && o !== v) { discriminates = true; break; }
      }
      if (discriminates) return { prop: p, expected: v };
    }
    return null;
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
    familyOf: familyOf, familyScores: familyScores, FAMILY_AR: FAMILY_AR
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.RockIDIdentify = API;
})(typeof module !== 'undefined' && module.exports ? module.exports : (typeof window !== 'undefined' ? window : globalThis));
