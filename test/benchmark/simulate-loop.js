/* Simulate the full user-facing loop on benchmark predictions: rocks-only
   top-6 pool (app.js startRock), then narrowing questions answered truthfully
   from props.json for the true type ('any'/missing = "I don't know" = skip),
   including the confirmation question. This is the outcome a user who answers
   every field test correctly would get; real answers are noisier.
   Usage: node test/benchmark/simulate-loop.js [manifest] [predictions] */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const I = require(path.join(ROOT, 'app/identify.js'));
const props = require(path.join(ROOT, 'app/model/props.json'));
const questions = require(path.join(ROOT, 'app/model/questions.json'));
const manifest = JSON.parse(fs.readFileSync(process.argv[2] || path.join(__dirname, 'library-manifest.json'), 'utf8'));
const pred = JSON.parse(fs.readFileSync(process.argv[3] || path.join(__dirname, 'predictions-library-2026-12-18.json'), 'utf8'));
const byId = {}; pred.results.forEach(r => { byId[r.id] = r; });
// rock.js restricts question properties to those with question text
const QK = Object.keys(questions).filter(k => questions[k] && questions[k].vals);
const qprops = {};
Object.keys(props).forEach(t => { const o = {}; QK.forEach(k => { if (props[t][k] !== undefined) o[k] = props[t][k]; }); qprops[t] = o; });

function simulate(item) {
  const ranked = byId[item.id].ranked;
  let pool = ranked.filter(t => props[t].kind === 'rock').slice(0, 6)
    .map(t => ({ type: t, score: byId[item.id].scores[t] }));
  const top3 = ranked.slice(0, 3);
  const asked = [];
  let confSkipped = false;
  for (let guard = 0; guard < 20; guard++) {
    if (pool.length === 1) {
      const cf = I.confirmQuestion(pool[0].type, qprops, asked, top3);
      if (!cf) return { outcome: 'answer', type: pool[0].type, questions: asked.length, confSkipped };
      const truth = props[item.type][cf.prop];
      if (truth === undefined || truth === 'any') { confSkipped = true; return { outcome: 'answer', type: pool[0].type, questions: asked.length + 1, confSkipped }; }
      return truth === cf.expected
        ? { outcome: 'answer', type: pool[0].type, questions: asked.length + 1, confSkipped }
        : { outcome: 'decline', type: null, questions: asked.length + 1, confSkipped, pool: [pool[0].type] };
    }
    if (!pool.length) return { outcome: 'decline', type: null, questions: asked.length, confSkipped, pool: [] };
    const prop = asked.length < 6 ? I.nextQuestion(pool, qprops, asked) : null;
    if (!prop) return { outcome: 'decline', type: null, questions: asked.length, confSkipped, pool: pool.map(c => c.type) };
    const truth = props[item.type][prop];
    asked.push(prop);
    if (truth === undefined || truth === 'any') continue;   // rockSkip
    pool = I.applyAnswer(pool, props, prop, truth) || [];
  }
  return { outcome: 'decline', type: null, questions: asked.length, confSkipped, pool: pool.map(c => c.type) };
}

const rocks = manifest.items.filter(i => props[i.type].kind === 'rock');
const res = rocks.map(i => Object.assign({ id: i.id, truth: i.type, subset: i.subset }, simulate(i)));
const correct = res.filter(r => r.outcome === 'answer' && r.type === r.truth);
const wrong = res.filter(r => r.outcome === 'answer' && r.type !== r.truth);
const declined = res.filter(r => r.outcome === 'decline');
console.log('rock photos n=' + rocks.length +
  '  correct answer ' + correct.length + ' (' + (100 * correct.length / rocks.length).toFixed(1) + '%)' +
  '  WRONG answer ' + wrong.length + '  declined ' + declined.length +
  '  mean questions ' + (res.reduce((a, r) => a + r.questions, 0) / res.length).toFixed(2));
for (const s of ['primary', 'gallery', 'specimen']) {
  const sub = res.filter(r => r.subset === s);
  if (sub.length) console.log(' ', s, 'n=' + sub.length,
    'correct', sub.filter(r => r.outcome === 'answer' && r.type === r.truth).length,
    'wrong', sub.filter(r => r.outcome === 'answer' && r.type !== r.truth).length,
    'declined', sub.filter(r => r.outcome === 'decline').length);
}
console.log('wrong answers:', wrong.map(r => r.id + ' true=' + r.truth + ' said=' + r.type).join('; ') || 'none');
console.log('declined with truth still in pool:',
  declined.filter(r => (r.pool || []).includes(r.truth)).length, '/', declined.length);
