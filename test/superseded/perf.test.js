/* Performance budgets: byte ceilings with headroom over the d206f5b baseline, precache
   limits, route-render timing sanity, and large-list incremental rendering.
   A failure here means bloat crept in — raise a budget only deliberately, in the same
   commit that justifies the growth, and update docs/QA.md. Run: node test/perf.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { ROOT, loadApp, ROUTES, runner } = require('./harness');
const { ok, finish } = runner('perf');
const size = f => fs.statSync(path.join(ROOT, f)).size;
const gz = f => zlib.gzipSync(fs.readFileSync(path.join(ROOT, f))).length;
const KB = 1024;

/* baseline (d206f5b) -> budget. ~15-25% headroom: catches bloat, tolerates features. */
const BUDGETS = {
  'index.html':            [78005,  96 * KB],   // landing
  'app/index.html':        [16722,  24 * KB],   // app shell
  'app/app.js':            [270075, 310 * KB],
  'app/features.js':       [150745, 170 * KB], // lazy-loaded after first paint (see BOOT_JS)
  'app/ui.js':             [36277,  45 * KB],
  'app/app.css':           [125713, 145 * KB],
  'app/data.json':         [645544, 750 * KB],
  'app/mineral_index.json':[992203, 1150 * KB], // lazy-loaded by search only
  'app/species_photos.json':[553286, 650 * KB],
};
const BOOT_JS = ['app/app.js', 'app/ui.js', 'app/identify.js', // features.js is lazy after first paint
  'app/rock.js', 'app/auth.js', 'app/db.js', 'app/bg.js'];

(async () => {
  await ok('file-size budgets (raw bytes, baseline + headroom)', () => {
    for (const [f, [base, budget]] of Object.entries(BUDGETS)) {
      const s = size(f);
      console.log('   ', f, s, 'baseline', base, 'budget', budget);
      assert.ok(s <= budget, `${f} is ${s} bytes, budget ${budget} (baseline ${base})`);
    }
  });
  await ok('boot payload: JS+CSS gzip stays light for low-end phones / weak networks', () => {
    const jsRaw = BOOT_JS.reduce((n, f) => n + size(f), 0);
    const jsGz = BOOT_JS.reduce((n, f) => n + gz(f), 0);
    const cssGz = gz('app/app.css'), dataGz = gz('app/data.json');
    console.log('    boot JS raw', jsRaw, 'gzip', jsGz, '| css gzip', cssGz, '| data gzip', dataGz);
    assert.ok(jsRaw <= 470 * KB, 'boot JS raw ' + jsRaw);
    assert.ok(jsGz <= 150 * KB, 'boot JS gzip ' + jsGz);       // baseline 126420
    assert.ok(cssGz <= 34 * KB, 'css gzip ' + cssGz);           // baseline 26889
    assert.ok(jsGz + cssGz + dataGz <= 360 * KB, 'first-load gzip ' + (jsGz + cssGz + dataGz)); // baseline ~310677
  });
  await ok('mineral_index (992KB) is lazy: not in the boot script list, fetched by search', () => {
    const shell = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
    assert.ok(!shell.includes('mineral_index'), 'shell must not preload mineral_index');
    assert.ok(!/'app\.js','features\.js'/.test(shell) && shell.includes('lithos:features'), 'features.js must lazy-load after boot, not block first paint');
    const feat = fs.readFileSync(path.join(ROOT, 'app/features.js'), 'utf8');
    assert.ok(/fetch\('mineral_index\.json'\)/.test(feat), 'search lazy-fetch missing');
  });
  await ok('precache budgets: entries + total bytes, no model/photos wholesale', () => {
    const cases = [
      // file, base dir, baseline entries, entry budget, baseline bytes, byte budget
      ['sw.js', '.', 298, 340, 7.84e6, 9.0e6],
      ['app/sw.js', 'app', 117, 140, 4.30e6, 5.0e6],
    ];
    for (const [f, base, baseN, maxN, baseB, maxB] of cases) {
      const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const list = [...t.match(/var PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
      let total = 0;
      for (const e of list) {
        const p = path.join(ROOT, base, e.split('?')[0]);
        assert.ok(fs.existsSync(p), f + ' precaches missing ' + e);
        total += fs.statSync(p).size;
      }
      console.log('   ', f, list.length, 'entries,', (total / 1e6).toFixed(2), 'MB (baseline', baseN, '/', (baseB / 1e6).toFixed(2), 'MB)');
      assert.ok(list.length <= maxN, f + ' precache entries ' + list.length + ' > ' + maxN);
      assert.ok(total <= maxB, f + ' precache bytes ' + total + ' > ' + maxB);
      assert.strictEqual(new Set(list).size, list.length, f + ' has duplicate precache entries');
      assert.ok(!list.some(e => /\.(onnx|wasm)$/.test(e)), f + ' must not precache the model');
      const imgs = list.filter(e => /\.(jpe?g|webp)$/.test(e));
      assert.ok(imgs.length <= 100, f + ' precaches ' + imgs.length + ' photos (app baseline 91 thumbs)');
    }
  });
  await ok('route render timing sanity: every route, both languages, median of 5', () => {
    const a = loadApp();
    let worst = [0, ''];
    const t0 = Date.now();
    for (const lang of ['ar', 'en']) {
      a.run(`S.lang='${lang}';S.menu=true`);
      for (const r of ROUTES) {
        a.run(`S.route='${r}'`);
        const times = [];
        for (let i = 0; i < 5; i++) { const s = performance.now(); a.run('render()'); times.push(performance.now() - s); }
        times.sort((x, y) => x - y);
        if (times[2] > worst[0]) worst = [times[2], lang + '/' + r];
        /* generous ceiling: this catches pathological (quadratic / full-list) renders,
           not CI noise. Baseline worst median is well under 50ms on this machine. */
        assert.ok(times[2] < 400, `${lang}/${r} median render ${times[2].toFixed(1)}ms`);
        assert.ok(a.html().length < 60000, `${lang}/${r} renders ${a.html().length} chars of HTML`);
      }
    }
    console.log('    worst median render', worst[1], worst[0].toFixed(1) + 'ms; all routes x2 langs in', Date.now() - t0, 'ms');
  });
  await ok('large lists render incrementally (library 60 + Show more; search caps)', async () => {
    const a = loadApp({ fetch: async () => ({ ok: true, json: async () => ({ items:
      Array.from({ length: 500 }, (_, i) => ({ en: 'granite-' + i, ar: '', f: ['SiO2'] })) }) }) });
    a.run("S.lang='en';S.route='enc';S.libLimit=10;render()");
    const rows = (a.html().match(/openMineral|openRock/g) || []).length;
    assert.ok(rows <= 20, 'library renders ' + rows + ' rows at once (cap is 60 + chrome)');
    assert.ok(/Show more \(\d+ of \d+\)/.test(a.html()), 'Show more control missing');
    const before = a.html().length;
    a.run('App.libMore()');
    assert.ok(a.html().length > before, 'libMore did not grow the list');
    /* universal search over a 500-hit species index + all types stays capped */
    a.run("S.route='search';render();App.uSearch('granite')");
    await new Promise(r => setTimeout(r, 40));
    const speciesHits = (a.html().match(/granite-\d+/g) || []).length;
    assert.ok(speciesHits <= 8, 'species results not capped: ' + speciesHits);
    assert.ok(a.html().length < 30000, 'search HTML bloat: ' + a.html().length);
  });
  await ok('data.json parse + index shapes stay cheap', () => {
    const t0 = performance.now();
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data.json'), 'utf8'));
    const ms = performance.now() - t0;
    console.log('    data.json parse', ms.toFixed(1) + 'ms');
    assert.ok(ms < 1000, 'data.json parse ' + ms + 'ms');
    assert.ok(d.minerals && d.rocks, 'data shape changed');
  });
  finish();
})();
