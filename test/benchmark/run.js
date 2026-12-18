#!/usr/bin/env node
/* Labelled-photo benchmark runner. See README.md.
 *
 * Synthetic / unit mode (no browser, no photos needed):
 *   node test/benchmark/run.js --manifest test/benchmark/manifest.example.json \
 *        --predictions test/benchmark/predictions.example.json
 * Before/after comparison:
 *   node test/benchmark/run.js --manifest bench/manifest.json \
 *        --compare predictions-before.json predictions-after.json
 * Browser mode (drives the real app in headless Chrome via CDP, one photo at a time):
 *   node test/benchmark/run.js --manifest bench/manifest.json --browser --out predictions.json
 * Unlabelled photos (the old nine_check.py behaviour, deprecated):
 *   node test/benchmark/run.js --photos a.jpg b.jpg
 *
 * Browser mode needs google-chrome/chromium on PATH (CHROME env to override) and
 * serves the repo itself. It uses the app's ?bench=1 hook (window.__lithosBench),
 * which runs the real setPhoto -> model -> narrowing pipeline and reports the
 * ranked candidates; it never answers the narrowing questions, so outcome is the
 * photo stage only ('answer' when a pool remains, 'decline' when it empties). */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { validateManifest, scoreRun, compareRuns, formatScore } = require('./score.js');
const I = require('../../app/identify.js');
const props = require('../../app/model/props.json');
const ROOT = path.join(__dirname, '..', '..');
const familyOfType = t => I.familyOf(props[t]);

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}
function loadJSON(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }

function scoreManifest(manifestPath, predictionsPath, label) {
  const manifest = loadJSON(manifestPath);
  const v = validateManifest(manifest, new Set(Object.keys(props)));
  v.warnings.forEach(w => console.error('warning: ' + w));
  if (v.errors.length) { v.errors.forEach(e => console.error('error: ' + e)); process.exit(2); }
  const predictions = loadJSON(predictionsPath);
  const s = scoreRun(manifest, predictions, familyOfType);
  console.log(formatScore(label || predictionsPath, s));
  return s;
}

/* ---------- browser mode ---------- */
function serve(port) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
    '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm',
    '.onnx': 'application/octet-stream', '.f32': 'application/octet-stream', '.mjs': 'text/javascript' };
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => srv.listen(port, '127.0.0.1', () => resolve(srv)));
}
async function browserRun(items, manifestDir) {
  const port = Number(process.env.PORT || 8772);
  const cdpPort = Number(process.env.CDP || (9300 + process.pid % 400));
  const chromeBin = process.env.CHROME || 'google-chrome';
  const srv = await serve(port);
  const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + cdpPort, '--window-size=390,1400', 'about:blank'],
    { stdio: 'ignore' });
  try {
    let wsUrl = null;
    for (let i = 0; i < 50 && !wsUrl; i++) {
      try {
        const list = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/list')).json();
        const page = list.find(t => t.type === 'page');
        if (page) wsUrl = page.webSocketDebuggerUrl;
      } catch (e) {}
      if (!wsUrl) await new Promise(r => setTimeout(r, 400));
    }
    if (!wsUrl) throw new Error('Chrome CDP did not come up (is ' + chromeBin + ' installed?)');
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let seq = 0;
    const pending = new Map();
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); }
    };
    const cmd = (method, params) => new Promise(res => {
      const id = ++seq; pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
    const evaluate = async expr => {
      const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
      return r.result && r.result.value;
    };
    await cmd('Page.enable'); await cmd('Runtime.enable');
    const results = [];
    for (const it of items) {
      const file = path.resolve(manifestDir || '.', it.file);
      const t0 = Date.now();
      try {
        await cmd('Page.navigate', { url: 'http://127.0.0.1:' + port + '/app/?bench=1#/capture' });
        for (let i = 0; i < 60; i++) {
          if (await evaluate('!!(window.__lithosBench && window.__lithosBench.ready)')) break;
          await new Promise(r => setTimeout(r, 500));
        }
        const dataUrl = 'data:image/jpeg;base64,' + fs.readFileSync(file).toString('base64');
        const out = await evaluate('window.__lithosBench.identify(' + JSON.stringify(dataUrl) + ')');
        results.push({ id: it.id, ranked: out.ranked || [], outcome: out.outcome || 'decline',
                       pool: out.pool || [], ms: Date.now() - t0 });
        console.log(it.id, it.type || '', '->', (out.ranked || []).join(', '), out.outcome);
      } catch (e) {
        results.push({ id: it.id, ranked: [], outcome: 'error', error: String(e && e.message || e), ms: Date.now() - t0 });
        console.error(it.id, 'ERROR', e && e.message);
      }
    }
    ws.close();
    return { run: { at: new Date().toISOString(), mode: 'browser', photos: items.length }, results };
  } finally {
    chrome.kill();
    srv.close();
  }
}

async function main() {
  const manifestPath = arg('--manifest');
  const predictionsPath = arg('--predictions');
  const compareAt = process.argv.indexOf('--compare');
  const photosAt = process.argv.indexOf('--photos');

  if (compareAt >= 0) {
    if (!manifestPath) { console.error('--compare needs --manifest'); process.exit(2); }
    const before = scoreManifest(manifestPath, process.argv[compareAt + 1], 'before');
    const after = scoreManifest(manifestPath, process.argv[compareAt + 2], 'after');
    console.log(JSON.stringify(compareRuns(before, after), null, 2));
    return;
  }
  if (photosAt >= 0) {
    const files = process.argv.slice(photosAt + 1).filter(f => !f.startsWith('--'));
    const items = files.map((f, i) => ({ id: path.basename(f) || ('photo' + i), file: f }));
    const pred = await browserRun(items, '.');
    console.log(JSON.stringify(pred, null, 2));
    return;
  }
  if (!manifestPath) {
    console.error('usage: run.js --manifest M (--predictions P | --compare A B | --browser [--out P]) | --photos IMG...');
    process.exit(2);
  }
  if (process.argv.includes('--browser')) {
    const manifest = loadJSON(manifestPath);
    const v = validateManifest(manifest, new Set(Object.keys(props)));
    v.warnings.forEach(w => console.error('warning: ' + w));
    if (v.errors.length) { v.errors.forEach(e => console.error('error: ' + e)); process.exit(2); }
    const pred = await browserRun(manifest.items, path.dirname(path.resolve(manifestPath)));
    const out = arg('--out');
    if (out) fs.writeFileSync(out, JSON.stringify(pred, null, 2));
    console.log(formatScore('browser run', scoreRun(manifest, pred, familyOfType)));
    return;
  }
  if (predictionsPath) { scoreManifest(manifestPath, predictionsPath); return; }
  console.error('nothing to do: pass --predictions, --compare or --browser');
  process.exit(2);
}
main().catch(e => { console.error(e && e.message || e); process.exit(1); });
