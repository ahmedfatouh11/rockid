/* Node tests for the pure identification logic: node test/identify.test.js
   No labelled photos ship in the repo (test/local-img/ is gitignored), so these tests
   cover logic behaviour and a props.json simulation, not field-photo accuracy. */
'use strict';
const assert = require('assert');
const I = require('../app/identify.js');
const propsAll = require('../app/model/props.json');
const questions = require('../app/model/questions.json');

let passed = 0;
function ok(name, fn) { fn(); passed++; console.log('ok -', name); }

/* ---- crop plan: exactly the nine measured crops, in order ---- */
ok('cropPlan returns the nine measured crops', () => {
  const plan = I.cropPlan(1000, 800);
  assert.strictEqual(plan.length, 9);
  assert.deepStrictEqual(plan[0], [0, 0, 1000, 800]);          // full
  assert.deepStrictEqual(plan[1], [100, 80, 800, 640]);        // 0.8 centre
  assert.deepStrictEqual(plan[2], [0, 0, 800, 640]);           // 0.8 TL
  assert.deepStrictEqual(plan[5], [200, 160, 800, 640]);       // 0.8 BR
  assert.deepStrictEqual(plan[6], [200, 160, 600, 480]);       // 0.6 centre
  assert.deepStrictEqual(plan[7], [0, 0, 600, 480]);           // 0.6 TL
  assert.deepStrictEqual(plan[8], [400, 0, 600, 480]);         // 0.6 TR (lower 0.6 corners absent, as measured)
});

/* ---- applyAnswer / confirmQuestion ---- */
ok('applyAnswer keeps any/missing and matching, drops ruled out', () => {
  const props = { a: { fizz: 'yes' }, b: { fizz: 'no' }, c: { fizz: 'any' }, d: {} };
  const cands = ['a', 'b', 'c', 'd'].map(type => ({ type, score: 1 }));
  assert.deepStrictEqual(I.applyAnswer(cands, props, 'fizz', 'yes').map(c => c.type), ['a', 'c', 'd']);
  assert.strictEqual(I.applyAnswer([{ type: 'b', score: 1 }], props, 'fizz', 'yes'), null);
});
ok('confirmQuestion skips asked and any, picks the most discriminating property', () => {
  const props = { a: { fizz: 'yes', magnet: 'no' }, b: { fizz: 'no', magnet: 'yes' } };
  assert.strictEqual(I.confirmQuestion('a', props, [], ['a', 'b']).prop, 'fizz');
  assert.strictEqual(I.confirmQuestion('a', props, ['fizz'], ['a', 'b']).prop, 'magnet');
  // fizz=no is predicted by almost everyone; crystal=light rules out far more rivals,
  // so it must win even though fizz comes first in ORDER (the old rule chose fizz)
  const p2 = { a: { fizz: 'no', crystal: 'light' }, b: { fizz: 'no', crystal: 'dark' },
               c: { fizz: 'yes', crystal: 'dark' }, d: { fizz: 'no', crystal: 'none' } };
  const cf = I.confirmQuestion('a', p2, [], ['b', 'c', 'd']);
  assert.strictEqual(cf.prop, 'crystal');
  assert.strictEqual(cf.share, 1);
  // weighted runners-up: the close rival counts more than the distant ones
  const cf2 = I.confirmQuestion('a', p2, [], [{ type: 'b', score: 3 }, { type: 'c', score: -3 }, { type: 'd', score: -3 }]);
  assert.strictEqual(cf2.prop, 'crystal');
  assert.strictEqual(I.confirmQuestion('a', p2, ['fizz', 'crystal'], ['b']), null);
});

/* ---- nextQuestion ---- */
ok('nextQuestion handles negative logits and excludes asked', () => {
  const props = { a: { fizz: 'yes', magnet: 'yes' }, b: { fizz: 'no', magnet: 'yes' }, c: { fizz: 'no', magnet: 'no' } };
  const cands = [{ type: 'a', score: -2 }, { type: 'b', score: -3 }, { type: 'c', score: -1 }];
  const q = I.nextQuestion(cands, props, []);
  assert.ok(q === 'fizz' || q === 'magnet', 'got ' + q);
  assert.strictEqual(I.nextQuestion(cands, props, ['fizz', 'magnet']), null);
  assert.strictEqual(I.nextQuestion([{ type: 'a', score: 1 }], props, []), null);
});
ok('nextQuestion prefers the split that leaves fewer candidates', () => {
  // fizz splits 2/2, shade splits 3/1: fizz must win even though shade is more "predictable"
  const props = {
    a: { fizz: 'yes', shade: 'dark' }, b: { fizz: 'yes', shade: 'dark' },
    c: { fizz: 'no', shade: 'dark' }, d: { fizz: 'no', shade: 'light' }
  };
  const cands = ['a', 'b', 'c', 'd'].map(type => ({ type, score: 0 }));
  assert.strictEqual(I.nextQuestion(cands, props, []), 'fizz');
});

/* ---- imageQuality ---- */
function frame(w, h, fn) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = fn(x, y), i = (y * w + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  return d;
}
ok('imageQuality flags dark, blown-out and flat frames only', () => {
  assert.ok(I.imageQuality(frame(40, 40, () => 8), 40, 40).flags.includes('dark'));
  assert.ok(I.imageQuality(frame(40, 40, () => 255), 40, 40).flags.includes('bright'));
  assert.ok(I.imageQuality(frame(40, 40, () => 128), 40, 40).flags.includes('soft'));
  const textured = I.imageQuality(frame(40, 40, (x, y) => ((x + y) % 2 ? 60 : 190)), 40, 40);
  assert.deepStrictEqual(textured.flags, []);
});

/* ---- simulation: old lowest-entropy rule vs expected-remaining, on real props ---- */
const QK = Object.keys(questions).filter(k => questions[k] && questions[k].vals);
const props = {};
for (const t in propsAll) { props[t] = {}; for (const k of QK) if (propsAll[t][k] !== undefined) props[t][k] = propsAll[t][k]; }
const rocks = Object.keys(propsAll).filter(t => propsAll[t].kind === 'rock');
const ORDER = ['fizz', 'magnet', 'hardness2', 'banding', 'crystal', 'feel', 'grainvis', 'shade', 'feldspar', 'quartz', 'mica', 'olivine', 'heft'];
function oldNext(cands) { // the pre-change rule, kept here as the baseline
  let best = null;
  for (const p of ORDER) {
    const groups = {}; let n = 0;
    cands.forEach(c => { const v = props[c.type][p]; if (v === undefined || v === null || v === 'any') return; groups[v] = (groups[v] || 0) + c.score; n += c.score; });
    const keys = Object.keys(groups);
    if (keys.length < 2) continue;
    let ent = 0; keys.forEach(k => { const q = groups[k] / n; ent -= q * Math.log(q); });
    if (!best || ent < best.ent) best = { prop: p, ent };
  }
  return best ? best.prop : null;
}
function simulate(strategy, trials, noise) {
  let seed = 1234;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let right = 0, wrong = 0, decl = 0, qs = 0;
  for (let t = 0; t < trials; t++) {
    const truth = rocks[Math.floor(rnd() * rocks.length)];
    const set = new Set([truth]);
    while (set.size < 6) set.add(rocks[Math.floor(rnd() * rocks.length)]);
    let pool = [...set].map(type => ({ type, score: (rnd() * 4 - 2) + (type === truth ? 1.2 : 0) }))
      .sort((a, b) => b.score - a.score);
    const asked = []; let outcome = null;
    for (let step = 0; step < 6; step++) {
      if (pool.length === 1) { outcome = pool[0].type === truth ? 'right' : 'wrong'; break; }
      if (!pool.length) { outcome = 'decl'; break; }
      const p = strategy === 'old' ? oldNext(pool) : I.nextQuestion(pool, props, asked);
      if (!p) { outcome = 'decl'; break; }
      asked.push(p); qs++;
      let ans = props[truth][p];
      const vals = questions[p].vals;
      if (ans === undefined || ans === null || ans === 'any') ans = vals[Math.floor(rnd() * vals.length)];
      if (noise && rnd() < noise) { const alt = vals.filter(v => v !== ans); if (alt.length) ans = alt[Math.floor(rnd() * alt.length)]; }
      pool = I.applyAnswer(pool, props, p, ans) || [];
    }
    if (!outcome) outcome = pool.length === 1 ? (pool[0].type === truth ? 'right' : 'wrong') : 'decl';
    if (outcome === 'right') right++; else if (outcome === 'wrong') wrong++; else decl++;
  }
  return { right, wrong, decl, avgQ: +(qs / trials).toFixed(2) };
}
ok('simulation: expected-remaining beats lowest-entropy (props.json, 4000 pools)', () => {
  for (const noise of [0, 0.15, 0.3]) {
    const o = simulate('old', 4000, noise), n = simulate('new', 4000, noise);
    console.log('  noise', noise, 'old', o, 'new', n);
    assert.ok(n.avgQ < o.avgQ, 'fewer questions');
    assert.ok(n.right >= o.right, 'at least as many right');
    assert.ok(n.wrong <= o.wrong, 'no more wrong');
  }
});

/* ---- confirmation discrimination + granite trio, on real props ---- */
ok('confirmation question discriminates far better than first-in-order (rocks)', () => {
  const ORDER_OLD = ['fizz', 'magnet', 'hardness2', 'banding', 'grainvis', 'crystal', 'feel', 'heft', 'quartz', 'olivine', 'hornblende', 'mica', 'feldspar', 'shade'];
  function oldConfirm(s) {
    for (const p of ORDER_OLD) {
      const v = props[s][p];
      if (v == null || v === 'any') continue;
      if (rocks.some(o => o !== s && props[o][p] != null && props[o][p] !== 'any' && props[o][p] !== v)) return { prop: p, expected: v };
    }
    return null;
  }
  const shareOf = (s, c) => rocks.filter(o => o !== s && props[o][c.prop] != null && props[o][c.prop] !== 'any' && props[o][c.prop] !== c.expected).length / (rocks.length - 1);
  let os = 0, ns = 0;
  for (const s of rocks) { os += shareOf(s, oldConfirm(s)); ns += shareOf(s, I.confirmQuestion(s, props, [], rocks)); }
  console.log('  confirm mean share of rivals ruled out: old', (os / rocks.length).toFixed(3), 'new', (ns / rocks.length).toFixed(3));
  assert.ok(ns / rocks.length > os / rocks.length + 0.4, 'new confirmation rules out far more rivals');
});
ok('granite trio: pegmatite settles on crystal size, granite/granodiorite stay an honest pair', () => {
  // crystalsize is set only where the library text is explicit; hornblende is 'any' for
  // granite (its long text says sometimes), so no answer can wrongly eliminate granite.
  assert.strictEqual(propsAll.pegmatite.crystalsize, 'very_large');
  assert.strictEqual(propsAll.granite.hornblende, 'any');
  function settle(truth, poolTypes, pr) {
    let pool = poolTypes.map(type => ({ type, score: 0 })); const asked = [];
    for (let i = 0; i < 6 && pool.length > 1; i++) {
      const p = I.nextQuestion(pool, pr, asked); if (!p) break; asked.push(p);
      const ans = pr[truth][p];
      if (ans == null || ans === 'any') continue;   // truth makes no prediction: answer cannot eliminate it
      pool = I.applyAnswer(pool, pr, p, ans) || [];
    }
    return pool.map(c => c.type);
  }
  const pool = ['granite', 'granodiorite', 'pegmatite', 'syenite'];
  const oldProps = JSON.parse(JSON.stringify(props));
  for (const t in oldProps) { delete oldProps[t].crystalsize; delete oldProps[t].hornblende; }
  assert.deepStrictEqual(settle('pegmatite', pool, oldProps), ['granite', 'granodiorite', 'pegmatite']);
  assert.deepStrictEqual(settle('pegmatite', pool, props), ['pegmatite']);
  // granite vs granodiorite differ only in feldspar ratio (library text: not decidable by
  // eye in most specimens), so the loop must decline with the pair, never guess one.
  assert.deepStrictEqual(settle('granite', pool, props), ['granite', 'granodiorite']);
  assert.deepStrictEqual(settle('granodiorite', pool, props), ['granite', 'granodiorite']);
  // asymmetric last resort: hornblende=no eliminates granodiorite, leaving granite
  assert.strictEqual(I.nextQuestion([{ type: 'granite', score: 0 }, { type: 'granodiorite', score: 0 }],
    props, ['quartz', 'crystalsize', 'feldspar', 'mica', 'crystal', 'shade', 'fizz', 'magnet', 'banding', 'grainvis', 'feel', 'heft', 'hardness2', 'olivine']), 'hornblende');
});

console.log(passed + ' tests passed');
