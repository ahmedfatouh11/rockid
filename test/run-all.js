/* Run every QA suite in order; exit non-zero if any suite fails.
   Usage: node test/run-all.js */
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const SUITES = ['identify.test.js', 'qa.test.js', 'perf.test.js', 'i18n.test.js',
  'a11y.test.js', 'links.test.js', 'flows.test.js', 'integration.test.js',
  'features.test.js', 'eng.test.js', 'data.test.js', 'design.test.js'];
let failed = 0;
for (const s of SUITES) {
  console.log('\n=== test/' + s + ' ===');
  const r = spawnSync(process.execPath, [path.join(__dirname, s)], { stdio: 'inherit' });
  if (r.status !== 0) { failed++; console.log('SUITE FAILED:', s); }
}
console.log('\n' + (failed ? failed + ' suite(s) FAILED' : 'all ' + SUITES.length + ' suites passed'));
process.exitCode = failed ? 1 : 0;
