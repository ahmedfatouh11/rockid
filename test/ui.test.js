/* The restored interface: the four tabs, the landing, the no-zoom rule, the counts, and the phone
   fit rules. The pixel-level fit was checked with captures at 393px in both languages; this suite
   holds the parts a static read can prove, so a later change cannot quietly undo them. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let failed = 0;
async function ok(name, fn) {
  try { await fn(); console.log('ok - ' + name); }
  catch (e) { failed++; console.log('FAIL - ' + name + '\n   ' + e.message); }
}
(async () => {
  await ok('tabs: the four routes of the restored shell', () => {
    const js = read('app/app.js');
    for (const r of ['capture', 'enc', 'more', 'profile'])
      assert.ok(new RegExp('["\']' + r + '["\']').test(js), 'route missing: ' + r);
    assert.ok(/TAB_LABELS\s*=\s*\{/.test(js), 'TAB_LABELS missing');
    assert.ok(!/\/\/learn|\/workspace|\/notebook/.test(js), 'a Muse route is still wired');
  });
  await ok('landing: renders its own markup and links to the app, encyclopedia and guide', () => {
    const h = read('index.html');
    assert.ok(/<h1[^>]*>/.test(h), 'no h1');
    assert.ok(/href="app\/\?open=1"/.test(h), 'no way into the app');
    assert.ok(/href="enc\/"/.test(h), 'no way into the encyclopedia');
    assert.ok(/href="guide\/"/.test(h), 'no way into the guide');
  });
  await ok('no-zoom: the app keeps user-scalable=no and the iOS gesture guard', () => {
    const a = read('app/index.html');
    assert.ok(/user-scalable=no/.test(a), 'user-scalable=no missing');
    assert.ok(/maximum-scale=1/.test(a), 'maximum-scale=1 missing');
    assert.ok(/gesturestart/.test(a), 'iOS gesture guard missing');
  });
  await ok('fit: nothing may widen the page on a phone', () => {
    const css = read('app/app.css');
    assert.ok(/overflow-x:\s*hidden/.test(css), 'no horizontal-overflow guard in app.css');
    assert.ok(!/(^|[^-])width:\s*100vw/.test(css), 'a 100vw width rule can overflow a phone');
    const h = read('index.html');
    assert.ok(/overflow-x:\s*hidden/.test(h), 'no horizontal-overflow guard on the landing');
    assert.ok(!/(^|[^-])width:\s*100vw/.test(h), 'a 100vw width rule can overflow the landing');
  });
  await ok('counts: 277 entries and 6,324 species', () => {
    const d = JSON.parse(read('app/data.json'));
    assert.strictEqual(d.counts.entries, 277, 'entries');
    assert.strictEqual(d.counts.species, 6324, 'species');
  });
  console.log('\n' + (failed ? failed + ' ui test(s) FAILED' : 'ui suite passed'));
  process.exitCode = failed ? 1 : 0;
})();
