/* Encyclopedia/data validation: sources, AR/EN parity, photo credits/files,
   species-index honesty. Run: node test/data.test.js (no network). */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let passed = 0;
function ok(name, fn) { fn(); passed++; console.log('ok -', name); }
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data.json'), 'utf8'));
const EN = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/en_text.json'), 'utf8'));
const species = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/mineral_index.json'), 'utf8'));
const mins = D.minerals.concat(D.tier2), rocks = D.rocks.concat(D.rocks2), all = mins.concat(rocks);
const SECS = ['made', 'hand', 'tell', 'where', 'use'];

ok('every long entry has a source list and paragraph refs resolve', () => {
  for (const [id, lg] of Object.entries(D.long)) {
    assert.ok(Array.isArray(lg.src) && lg.src.length, id + ' has no src');
    for (const [sec, marks] of Object.entries(lg.psrc || {})) {
      assert.ok(SECS.includes(sec), id + ' psrc section ' + sec);
      for (const para of marks) for (const k of para || []) {
        assert.ok((lg.refs || {})[k], id + ' psrc key ' + k + ' not in refs');
      }
    }
    for (const [k, rv] of Object.entries(lg.refs || {})) {
      assert.ok(rv[0] && /^https?:\/\//.test(rv[1] || ''), id + ' ref ' + k + ' needs label + URL');
    }
  }
});

ok('long-form AR/EN parity: same entries, same sections', () => {
  for (const id of Object.keys(D.long)) {
    assert.ok(EN[id], id + ' missing English long-form');
    for (const sec of SECS) {
      const ar = (D.long[id][sec] || []).length, en = (EN[id][sec] || []).length;
      assert.strictEqual(ar > 0, en > 0, id + ' section ' + sec + ' AR ' + ar + ' EN ' + en);
    }
  }
});

ok('short entries still carry a lead in both languages and a source', () => {
  for (const r of D.rocks2) {
    assert.ok(r.lead && r.leadEn, r.id + ' lead parity');
    assert.ok(r.wp || r.usgs || (r.refs && Object.keys(r.refs).length), r.id + ' has no source at all');
  }
  for (const m of D.tier2) assert.ok(m.src && m.src.length, m.id + ' tier2 src');
});

ok('gallery photos: credited, licensed, file present in enc/', () => {
  let total = 0;
  for (const coll of ['mmore', 'rmore']) {
    for (const [id, items] of Object.entries(D[coll])) {
      assert.ok(all.some(e => e.id === id), coll + ' unknown id ' + id);
      for (const m of items) {
        total++;
        assert.ok(m.author && m.licence && /^https:\/\//.test(m.source), id + ' gallery credit incomplete');
        assert.ok(/^(CC0|Public domain|CC BY|GFDL)/.test(m.licence), id + ' licence ' + m.licence);
        const fname = (m.local || '').split('/').pop();
        assert.ok(fname && fs.existsSync(path.join(ROOT, 'enc', fname)), 'missing enc/' + fname);
      }
    }
  }
  assert.ok(total >= 190, 'gallery shrank: ' + total);
});

ok('main photos: only granofels may lack one, and it is honestly hot-linked', () => {
  const noPhoto = rocks.filter(r => !D.rphotos[r.id]).map(r => r.id);
  assert.deepStrictEqual(noPhoto, ['granofels']);
  const hot = D.photoHot.granofels;
  assert.ok(hot && hot.licence && hot.author && hot.page, 'granofels hot photo credit');
  assert.strictEqual(Object.keys(D.rcredits).length, 201);
  assert.strictEqual(Object.keys(D.credits).length, 76);
});

ok('species index: count, QIDs unique, duplicates are the documented four', () => {
  assert.strictEqual(species.items.length, 6328);
  assert.strictEqual(new Set(species.items.map(s => s.q)).size, 6328);
  const byName = {};
  for (const s of species.items) (byName[s.en.toLowerCase()] = byName[s.en.toLowerCase()] || []).push(s.q);
  const dups = Object.entries(byName).filter(([, v]) => v.length > 1).map(([k]) => k).sort();
  // Duplicate Wikidata items; merging changes the advertised count, so this
  // list may only shrink together with every 6,328 string. See
  // docs/encyclopedia-data-audit.md.
  assert.deepStrictEqual(dups, ['greenwoodite', 'nixonite', 'wakefieldite-']);
  assert.ok(/not verified/.test(species.note), 'Arabic labels must stay flagged unverified');
});

ok('counts block matches data', () => {
  assert.strictEqual(D.counts.entries, all.length);
  assert.strictEqual(D.counts.species, species.items.length);
  assert.strictEqual(D.counts.rocks_with_photo, Object.keys(D.rphotos).length);
  assert.strictEqual(D.counts.minerals_with_photo, Object.keys(D.photos).length);
});

console.log(passed + ' data tests passed');
