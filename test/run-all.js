/* Run every QA suite in order; exit non-zero if any suite fails.
   Usage: node test/run-all.js
   test/superseded/ holds the suites written for the Muse redesign. They describe an interface that is
   no longer the one shipped, so CI does not run them; they are kept for reference, not deleted. */
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const SUITES = ['data.test.js', 'ui.test.js'];
let failed = 0;
for (const s of SUITES) {
  console.log('\n=== test/' + s + ' ===');
  const r = spawnSync(process.execPath, [path.join(__dirname, s)], { stdio: 'inherit' });
  if (r.status !== 0) { failed++; console.log('SUITE FAILED:', s); }
}
console.log('\n' + (failed ? failed + ' suite(s) FAILED' : 'all ' + SUITES.length + ' suites passed'));
process.exitCode = failed ? 1 : 0;
