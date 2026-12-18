/* Link/asset crawl as a repeatable test + tool.
   Crawls every shipped HTML file (landing, app, encyclopedia AR/EN, guide),
   resolves internal href/src/poster + CSS url() references against the file
   tree, and checks manifest icons/shortcuts and both service-worker precaches.
   JS template-string fragments (containing quotes / concatenation) are skipped
   and counted, never silently treated as links.
   Run: node test/links.test.js          (assert mode)
        node test/links.test.js --report (print counts + any broken refs) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ROOT, runner } = require('./harness');
const { ok, finish } = runner('links');
const REPORT = process.argv.includes('--report');
const SKIP_DIRS = new Set(['.git', 'build', 'test', 'source', 'provenance', 'supabase', 'node_modules']);
const DEV_HARNESS = new Set(); // stale app/render.html was deleted in the integrated pass

function walk(dir, ext, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), ext, out); }
    else if (e.name.endsWith(ext)) out.push(path.join(dir, e.name));
  }
  return out;
}
function resolveRef(fromFile, ref) {
  const clean = ref.split('#')[0].split('?')[0];
  if (!clean) return null;                                   // pure fragment/query
  let p;
  try { p = decodeURIComponent(clean); } catch (e) { p = clean; }
  const abs = p.startsWith('/') ? path.join(ROOT, p) : path.resolve(path.dirname(fromFile), p);
  if (fs.existsSync(abs) && fs.statSync(abs).isDirectory())
    return fs.existsSync(path.join(abs, 'index.html')) ? null : abs + ' (dir without index.html)';
  return fs.existsSync(abs) ? null : abs;
}
function crawl() {
  const htmlFiles = walk(ROOT, '.html', []);
  const broken = []; let refs = 0, skipped = 0;
  for (const f of htmlFiles) {
    if (DEV_HARNESS.has(path.relative(ROOT, f))) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(/\b(?:href|src|poster)\s*=\s*"([^"]*)"|\b(?:href|src|poster)\s*=\s*'([^']*)'/g)) {
      const ref = m[1] != null ? m[1] : m[2];
      if (!ref || /^(https?:)?\/\//.test(ref) || /^(mailto:|tel:|data:|javascript:|blob:)/.test(ref)) continue;
      if (/['"+]|\$\{/.test(ref)) { skipped++; continue; }   // JS template fragment, not a shipped link
      refs++;
      const bad = resolveRef(f, ref);
      if (bad) broken.push(path.relative(ROOT, f) + ' -> ' + ref);
    }
    for (const m of text.matchAll(/url\(([^)]+)\)/g)) {      // inline CSS / hero image-set
      const ref = m[1].trim().replace(/^['"]|['"]$/g, '');
      if (!ref || /^(https?:)?\/\//.test(ref) || ref.startsWith('data:') || /['"+]/.test(ref)) continue;
      refs++;
      const bad = resolveRef(f, ref);
      if (bad) broken.push(path.relative(ROOT, f) + ' -> url(' + ref + ')');
    }
  }
  return { htmlFiles, refs, skipped, broken };
}

(async () => {
  const { htmlFiles, refs, skipped, broken } = crawl();
  console.log('    crawled', htmlFiles.length, 'HTML files,', refs, 'internal refs,',
    skipped, 'template fragments skipped,', broken.length, 'broken');
  if (REPORT) broken.forEach(b => console.log('    BROKEN', b));
  await ok('internal link/asset crawl: zero broken references in shipped HTML', () => {
    assert.ok(htmlFiles.length - DEV_HARNESS.size >= 560, 'crawl shrank: ' + htmlFiles.length + ' HTML files');
    assert.ok(refs >= 9000, 'crawl shrank: ' + refs + ' refs');
    assert.deepStrictEqual(broken.slice(0, 20), [], broken.length + ' broken refs');
  });
  await ok('stale dev harness app/render.html is gone and unreferenced', () => {
    assert.ok(!fs.existsSync(path.join(ROOT, 'app/render.html')), 'app/render.html should be deleted');
    for (const f of ['index.html', 'app/index.html', 'sw.js', 'app/sw.js'])
      assert.ok(!fs.readFileSync(path.join(ROOT, f), 'utf8').includes('render.html'), f + ' references render.html');
  });
  await ok('CSS url() references resolve (fonts, backgrounds)', () => {
    const cssFiles = walk(ROOT, '.css', []);
    let n = 0; const bad = [];
    for (const f of cssFiles) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/url\(([^)]+)\)/g)) {
        const ref = m[1].trim().replace(/^['"]|['"]$/g, '');
        if (!ref || /^(https?:)?\/\//.test(ref) || ref.startsWith('data:')) continue;
        n++;
        if (resolveRef(f, ref)) bad.push(path.relative(ROOT, f) + ' -> ' + ref);
      }
    }
    console.log('   ', cssFiles.length, 'CSS files,', n, 'url() refs');
    assert.deepStrictEqual(bad, []);
  });
  await ok('manifests: icons + shortcuts resolve, install metadata complete', () => {
    for (const mf of ['manifest.webmanifest', 'app/manifest.webmanifest']) {
      const m = JSON.parse(fs.readFileSync(path.join(ROOT, mf), 'utf8'));
      const base = path.join(ROOT, path.dirname(mf));
      for (const k of ['name', 'short_name', 'start_url', 'scope', 'display', 'icons'])
        assert.ok(m[k], mf + ' missing ' + k);
      assert.ok(m.icons.some(i => /192x192/.test(i.sizes)) && m.icons.some(i => /512x512/.test(i.sizes)),
        mf + ' needs 192+512 icons for installability');
      assert.ok(m.icons.some(i => i.purpose === 'maskable'), mf + ' maskable icon');
      for (const i of m.icons)
        assert.ok(fs.existsSync(path.join(base, i.src)), mf + ' icon missing: ' + i.src);
      for (const s of m.shortcuts || []) {
        assert.ok(s.name && s.url, mf + ' shortcut shape');
        const target = s.url.split('#')[0].split('?')[0];
        assert.ok(fs.existsSync(path.join(base, target, 'index.html')) || fs.existsSync(path.join(base, target)),
          mf + ' shortcut target missing: ' + s.url);
      }
    }
  });
  await ok('service-worker precaches: every entry exists, no duplicates, boot scripts covered', () => {
    for (const [f, base] of [['sw.js', '.'], ['app/sw.js', 'app']]) {
      const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
      assert.ok(!/^(<{7}|={7}|>{7})/m.test(t), f + ' contains merge-conflict markers');
      const list = [...t.match(/var PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
      assert.strictEqual(new Set(list).size, list.length, f + ' duplicate precache entries');
      for (const e of list)
        assert.ok(fs.existsSync(path.join(ROOT, base, e.split('?')[0])), f + ' precaches missing ' + e);
    }
    const appList = fs.readFileSync(path.join(ROOT, 'app/sw.js'), 'utf8');
    for (const boot of ['index.html', 'app.css', 'ui.js', 'identify.js', 'rock.js', 'db.js',
                        'auth.js', 'app.js', 'features.js', 'data.json', 'manifest.webmanifest'])
      assert.ok(appList.includes('"' + boot + '"'), 'app precache missing boot file ' + boot);
  });
  await ok('encyclopedia images referenced by data exist in both trees', () => {
    const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data.json'), 'utf8'));
    let n = 0;
    for (const dict of [D.photos, D.rphotos, D.thumbs])
      for (const id in dict) { n++; assert.ok(fs.existsSync(path.join(ROOT, 'app', dict[id])), dict[id]); }
    console.log('   ', n, 'data photo refs exist');
  });
  finish();
})();
