/* Feature-wave tests: smart capture, QR labels, classroom, learn paths +
   daily challenge, voice search fallback, specialist modes, region packs,
   workspace backend client (mocked; flag off by default), and contextual
   integration. Run: node test/features.test.js   (no network, no accounts) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let passed = 0;
async function ok(name, fn) { await fn(); passed++; console.log('ok -', name); }

const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data.json'), 'utf8'));
const MIN = D.minerals;

/* ---------- DOM-simulated app (same approach as test/qa.test.js) ---------- */
function makeEl(id) {
  return { id: id || '', children: [], style: { setProperty() {} }, dataset: {}, value: '',
    textContent: '', innerHTML: '', scrollHeight: 1000, scrollTop: 0, clientHeight: 500,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k]; },
    appendChild(c) { this.children.push(c); return c; }, remove() {}, focus() {}, click() {},
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
    removeEventListener() {}, getBoundingClientRect: () => ({ height: 52, top: 0 }) };
}
function loadApp(opts) {
  opts = opts || {};
  const store = new Map(Object.entries(opts.storage || {}));
  const els = new Map();
  const document = { body: makeEl('body'), hidden: false, readyState: 'complete',
    documentElement: Object.assign(makeEl('html'), { scrollHeight: 2000, scrollTop: 0 }),
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement(tag) { const e = makeEl('');
      if (tag === 'canvas') { e.getContext = () => ({ fillRect() {}, fillText() {}, drawImage() {},
        getImageData: () => ({ data: new Uint8ClampedArray(4) }) });
        e.toBlob = cb => cb(new Blob(['x'])); e.toDataURL = () => 'data:image/jpeg;base64,x'; }
      return e; },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
    removeEventListener() {} };
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k),
    key: i => [...store.keys()][i] || null, get length() { return store.size; } };
  const ctx = { console, performance, URL, Blob, File, AbortController, setTimeout,
    clearTimeout, setInterval, clearInterval, document, localStorage,
    sessionStorage: localStorage,
    navigator: { languages: ['en-US'], language: 'en', onLine: true,
      clipboard: { writeText: async () => {} } },
    location: { hash: opts.hash || '', href: 'http://localhost/app/', reload() {}, replace() {} },
    history: { pushState() {}, replaceState() {}, back() {} },
    fetch: opts.fetch || (async () => { throw new Error('offline mock'); }),
    confirm: () => true, alert() {},
    Image: class { constructor() { setTimeout(() => this.onerror && this.onerror(new Error('img')), 0); } },
    FileReader: class { readAsText(f) { this.result = f.__text;
        setTimeout(() => this.onload && this.onload(), 0); }
      readAsDataURL(f) { this.result = f.__url || 'data:image/png;base64,x';
        setTimeout(() => this.onload && this.onload(), 0); } },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    speechSynthesis: { cancel() {}, speak() {} },
    innerHeight: 800, innerWidth: 390, scrollY: 0, pageYOffset: 0, scrollTo() {},
    addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: cb => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: clearTimeout };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  ctx.__DATA__ = D;
  vm.createContext(ctx);
  for (const f of ['app/ui.js', 'app/identify.js', 'app/rock.js', 'app/db.js',
                   'app/auth.js', 'app/app.js', 'app/features.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return { ctx, store, els, run: s => vm.runInContext(s, ctx),
           html: () => els.get('app').innerHTML };
}

/* ---------- independent QR verification: extract + decode the matrix ---------- */
const QR_EC_M = { 1: [10, 1], 2: [16, 1], 3: [26, 1], 4: [18, 2], 5: [24, 2],
  6: [16, 4], 7: [18, 4], 8: [22, 4], 9: [22, 5], 10: [26, 5] };
const QR_ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
function gfMul(x, y) { let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D);
    if (((y >>> i) & 1) !== 0) z ^= x; } return z; }
function rsSyndromeZero(block, ecLen) {
  /* generator roots are 2^0..2^(ecLen-1); a valid block evaluates to 0 at each */
  let root = 1;
  for (let i = 0; i < ecLen; i++) {
    let acc = 0;
    for (const b of block) acc = gfMul(acc, root) ^ b;
    if (acc !== 0) return false;
    root = gfMul(root, 2);
  }
  return true;
}
function functionMap(v, size) {
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y) => { if (0 <= x && x < size && 0 <= y && y < size) fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i); set(i, 6); }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) set(cx + dx, cy + dy); };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const al = QR_ALIGN[v];
  al.forEach(cy => al.forEach(cx => {
    if ((cx === al[0] && cy === al[0]) || (cx === al[0] && cy === al[al.length - 1]) ||
        (cx === al[al.length - 1] && cy === al[0])) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy);
  }));
  for (let i = 0; i < 6; i++) set(8, i);
  set(8, 7); set(8, 8); set(7, 8);
  for (let i = 9; i < 15; i++) set(14 - i, 8);
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8);
  for (let i = 8; i < 15; i++) set(8, size - 15 + i);
  set(8, size - 8);
  if (v >= 7) for (let i = 0; i < 18; i++) {
    set(size - 11 + i % 3, Math.floor(i / 3)); set(Math.floor(i / 3), size - 11 + i % 3); }
  return fn;
}
function decodeQR(qr) {
  const { version: v, size, modules: m } = qr;
  /* format info: BCH-valid, EC level M (00), mask agrees with encoder choice */
  let fmt = 0;
  for (let i = 0; i <= 5; i++) fmt |= m[i][8] << i;
  fmt |= m[7][8] << 6; fmt |= m[8][8] << 7; fmt |= m[8][7] << 8;
  for (let i = 9; i < 15; i++) fmt |= m[8][14 - i] << i;
  const unmasked = fmt ^ 0x5412;
  let rem = unmasked;
  for (let i = 14; i >= 10; i--) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  assert.strictEqual(rem, 0, 'format BCH');
  assert.strictEqual(unmasked >>> 13, 0, 'EC level M indicator');
  assert.strictEqual((unmasked >>> 10) & 7, qr.mask, 'format mask');
  assert.strictEqual(m[size - 8][8], 1, 'dark module');
  /* extract data bits in zigzag order, undo mask */
  const fn = functionMap(v, size), bits = [];
  const maskBit = (x, y) => [ (x + y) % 2 === 0, y % 2 === 0, x % 3 === 0,
    (x + y) % 3 === 0, (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x * y) % 2 + (x * y) % 3 === 0, ((x * y) % 2 + (x * y) % 3) % 2 === 0,
    ((x + y) % 2 + (x * y) % 3) % 2 === 0 ][qr.mask] ? 1 : 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0;
      const y = up ? size - 1 - vert : vert;
      if (!fn[y][x]) bits.push(m[y][x] ^ maskBit(x, y));
    }
  }
  const codewords = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    codewords.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0));
  /* deinterleave blocks and verify Reed–Solomon syndrome of each */
  const [ecLen, nBlocks] = QR_EC_M[v];
  const total = codewords.length - (bits.length % 8 ? 0 : 0);
  const shortLen = Math.floor(total / nBlocks), nLong = total % nBlocks;
  const blocks = Array.from({ length: nBlocks }, (_, i) =>
    new Array(shortLen + (i >= nBlocks - nLong ? 1 : 0)));
  let idx = 0;
  const maxLen = Math.max(...blocks.map(b => b.length));
  for (let i = 0; i < maxLen; i++)
    for (let b = 0; b < nBlocks; b++)
      if (i < blocks[b].length) blocks[b][i] = codewords[idx++];
  const data = [];
  blocks.forEach(b => {
    assert.ok(rsSyndromeZero(b, ecLen), 'RS syndrome');
    data.push(...b.slice(0, b.length - ecLen));
  });
  /* parse byte-mode payload */
  const dbits = [];
  data.forEach(b => { for (let k = 7; k >= 0; k--) dbits.push((b >>> k) & 1); });
  const take = n => dbits.splice(0, n).reduce((a, b) => a << 1 | b, 0);
  assert.strictEqual(take(4), 0x4, 'byte mode');
  const len = take(v <= 9 ? 8 : 16), bytes = [];
  for (let i = 0; i < len; i++) bytes.push(take(8));
  return Buffer.from(bytes).toString('utf8');
}

async function main() {
  const a = loadApp();
  const T = a.run('LithosFeatures._test');

  await ok('QR: specimen/entry/workspace payloads round-trip through the matrix', () => {
    for (const payload of [T.specimenPayload('1720000000000'),
                           T.entryPayload('m', 'quartz'),
                           T.entryPayload('r', 'granite'),
                           T.workspacePayload('AB12CD'),
                           'HELLO WORLD', 'x'.repeat(200), 'كوارتز quartz']) {
      const qr = T.qrEncode(payload);
      assert.ok(qr, payload);
      assert.strictEqual(decodeQR(qr), payload);
      /* finder patterns present */
      assert.strictEqual(qr.modules[0][0], 1);
      assert.strictEqual(qr.modules[0][qr.size - 1], 1);
      assert.strictEqual(qr.modules[qr.size - 1][0], 1);
    }
    assert.strictEqual(T.qrEncode('x'.repeat(500)), null, 'too long -> null, no crash');
    assert.ok(T.qrSVG(T.specimenPayload('1'), 120).includes('<svg'));
  });

  await ok('scan payload parsing + support detection fallbacks', () => {
    assert.deepStrictEqual(
      JSON.parse(JSON.stringify(T.parseScanPayload(T.specimenPayload('42')))),
      { kind: 'specimen', id: '42' });
    assert.strictEqual(T.parseScanPayload(T.entryPayload('r', 'basalt')).entryKind, 'r');
    assert.strictEqual(T.parseScanPayload(T.workspacePayload('ab12')).code, 'AB12');
    assert.strictEqual(T.parseScanPayload('quartz').kind, 'code');
    assert.strictEqual(T.parseScanPayload('!!! not a code !!!'), null);
    assert.strictEqual(T.barcodeSupport({}), false);
    assert.strictEqual(T.voiceSupport({}), false);
    assert.strictEqual(T.voiceSupport({ webkitSpeechRecognition: function () {} }), true);
  });

  await ok('smart capture gates: advisory, uncalibrated, never blocking', () => {
    const none = T.assessCapture(null, {});
    assert.strictEqual(none.blocking, false);
    assert.strictEqual(none.calibrated, false);
    assert.ok(none.gates.every(g => g.blocking === false && g.calibrated === false));
    const dark = T.assessCapture({ flags: ['dark', 'soft'] }, { fillPct: 10 });
    const byId = Object.fromEntries(dark.gates.map(g => [g.id, g.status]));
    assert.deepStrictEqual(byId, { light: 'warn', sharpness: 'warn', framing: 'warn',
                                    angle2: 'warn', scale: 'warn' });
    const good = T.assessCapture({ flags: [] },
      { fillPct: 60, angle2: true, scaleMm: 85.6 });
    assert.ok(good.gates.every(g => g.status === 'pass') && good.ready);
    assert.strictEqual(T.scaleEstimate(85.6, 0.4, 0.6), 128.4);
    assert.strictEqual(T.scaleEstimate(0, 0.4, 0.6), null);
    assert.strictEqual(T.scaleEstimate(85.6, 0, 0.6), null);
  });

  await ok('daily challenge deterministic; streak across month boundary', () => {
    const d1 = T.dailyChallenge(MIN, '2026-12-18');
    const d2 = T.dailyChallenge(MIN, '2026-12-18');
    const d3 = T.dailyChallenge(MIN, '2026-12-19');
    assert.strictEqual(JSON.stringify(d1), JSON.stringify(d2));
    assert.notStrictEqual(JSON.stringify(d1), JSON.stringify(d3));
    assert.strictEqual(d1.length, 5);
    assert.strictEqual(new Set(d1.map(q => q.id)).size, 5);
    d1.forEach(q => assert.strictEqual(new Set(q.opts).size, 4));
    assert.deepStrictEqual(
      JSON.parse(JSON.stringify(T.streakAfter({ streakDays: 4, lastDay: '2026-01-31' },
        '2026-02-01', true))), { streakDays: 5, lastDay: '2026-02-01' });
    assert.strictEqual(T.streakAfter({ streakDays: 4, lastDay: '2026-01-30' },
      '2026-02-01', true).streakDays, 1, 'gap resets');
    assert.strictEqual(T.streakAfter({ streakDays: 4, lastDay: '2026-02-01' },
      '2026-02-01', true).streakDays, 4, 'same day idempotent');
    assert.strictEqual(T.addDays('2026-12-31', 1), '2027-01-01');
  });

  await ok('learn paths open to all; progress counts units', () => {
    assert.strictEqual(T.LEARN_PATHS.length, 4);
    const p = T.pathProgress({ paths: { starter: [0, 2] } }, T.LEARN_PATHS[0]);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(p)), { done: 2, total: 3, pct: 67 });
    const q = T.makeQuestion(MIN, 12345, 'formula');
    assert.strictEqual(q.opts.length, 4);
    assert.ok(q.opts.includes(q.id));
  });

  await ok('region packs: manifest validated, invented priors rejected', () => {
    const good = T.validateRegionPack({ format: 'lithos-region-pack', id: 'egypt-east',
      name: 'Eastern Desert (curated)', version: 1, source: 'University curator',
      entries: ['granite', 'quartz'] });
    assert.ok(good.ok && good.pack.priorsApplied === false);
    const priors = T.validateRegionPack({ format: 'lithos-region-pack', id: 'x1',
      name: 'X', version: 1, entries: [], priors: { granite: 0.9 } });
    assert.ok(!priors.ok && priors.errors.join(' ').includes('priors rejected'));
    assert.ok(!T.validateRegionPack({ format: 'nope' }).ok);
    assert.ok(T.validateRegionPack(T.regionPackTemplate()).ok);
  });

  await ok('classroom pure parts: assignment, worksheet, deterministic exam set', () => {
    const asg = T.makeAssignment({ title: ' Lab tray ', due: '2026-12-25',
      typeIds: ['quartz', 7] }, 'professor');
    assert.strictEqual(asg.title, 'Lab tray');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(asg.typeIds)), ['quartz']);
    assert.strictEqual(asg.practice, false);
    assert.strictEqual(T.makeAssignment({ title: '  ' }, 'student'), null);
    assert.strictEqual(T.makeAssignment({ title: 'x', due: 'soon' }, 'student').due, '');
    const types = MIN.slice(0, 8).map(o => ({ kind: 'm', o }));
    const ws = T.worksheetQuestions(types, 99, 8);
    assert.strictEqual(ws.length, 8);
    ws.forEach(q => assert.ok(q.answer, q.typeId));
    const e1 = T.examSet(MIN, 'Igneous 2026', 10), e2 = T.examSet(MIN, 'Igneous 2026', 10);
    assert.strictEqual(JSON.stringify(e1), JSON.stringify(e2));
    assert.strictEqual(e1.length, 10);
  });

  await ok('workspace client: disabled flag never fetches; enabled is RLS-shaped', async () => {
    let calls = 0;
    const off = T.createWsClient({ enabled: false, url: 'https://x.supabase.co', anonKey: 'k' },
      { fetch: async () => { calls++; throw new Error('must not fetch'); },
        getToken: () => 'tok' });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(await off.listPosts('w1'))),
      { disabled: true, data: null });
    assert.strictEqual(calls, 0);
    const seen = [];
    const on = T.createWsClient({ enabled: true, url: 'https://x.supabase.co/', anonKey: 'anon' },
      { fetch: async (url, init) => { seen.push({ url, init });
          return { ok: true, status: 200, text: async () => '[{"id":"1"}]' }; },
        getToken: () => 'user-jwt' });
    const r = await on.joinByCode(' ab12 ', 'student');
    assert.strictEqual(r.data[0].id, '1');
    assert.strictEqual(seen[0].url, 'https://x.supabase.co/rest/v1/rpc/join_workspace');
    assert.strictEqual(seen[0].init.headers.apikey, 'anon');
    assert.strictEqual(seen[0].init.headers.Authorization, 'Bearer user-jwt');
    assert.deepStrictEqual(JSON.parse(seen[0].init.body),
      { p_code: 'AB12', p_role: 'student' });
    await on.createPost('w 1', { title: 'Q', body: 'B', encEntryId: 'quartz' });
    assert.strictEqual(JSON.parse(seen[1].init.body).enc_entry_id, 'quartz');
    await on.listPosts('w 1');
    assert.ok(seen[2].url.includes('workspace_id=eq.w%201'));
    const bad = T.createWsClient({ enabled: true, url: 'https://x.supabase.co', anonKey: 'k' },
      { fetch: async () => ({ ok: false, status: 403,
          text: async () => '{"message":"row-level security"}' }), getToken: () => 't' });
    assert.strictEqual((await bad.moderatePost('p1', true)).error, 'row-level security');
    const offline = T.createWsClient({ enabled: true, url: 'https://x.supabase.co', anonKey: 'k' },
      { fetch: async () => { throw new Error('down'); }, getToken: () => 't' });
    assert.strictEqual((await offline.listWorkspaces()).error, 'offline');
    assert.strictEqual(a.run('LithosFeatures.wsBackend.enabled'), false,
      'shipped default: backend OFF until Ahmed activates');
  });

  await ok('new routes render in Arabic and English; labels show a real QR', () => {
    for (const lang of ['ar', 'en']) {
      a.run(`S.lang='${lang}'`);
      for (const r of ['smartcapture', 'labels', 'classroom', 'modes', 'learn', 'workspace']) {
        a.run(`S.route='${r}';S.menu=true;render()`);
        const h = a.html();
        assert.ok(h.length > 200, lang + ' ' + r);
        assert.ok(!h.includes('>undefined<'), lang + ' ' + r);
      }
    }
    a.run("S.lang='en';S.route='labels';render()");
    assert.ok(a.html().includes('<svg class="lithos-qr"'));
    assert.ok(a.html().includes('#entry:m:quartz'));
    assert.ok(a.html().includes('paste the label link'),
      'BarcodeDetector fallback is offered');
    a.run("S.route='smartcapture';render()");
    assert.ok(a.html().includes('uncalibrated') && a.html().includes('never block'));
    a.run("S.route='modes';render()");
    assert.ok(a.html().includes('Lab-confirmation warning'));
    a.run("App.modeTab('gem');render()");
    assert.ok(a.html().includes('Do not buy or sell'));
    a.run("App.modeTab('packs');render()");
    assert.ok(a.html().includes('No geological priors are applied'));
  });

  await ok('integration: next actions everywhere; student-safe hides AI/share', () => {
    const full = a.run("LithosFeatures.nextActions('quartz')");
    for (const frag of ['openMineral', 'compare', 'discussType', 'labels',
                        'smartcapture', 'fieldtests', 'learn', 'notebook',
                        'shareCard', 'pdfReport', 'correct', 'App.chat'])
      assert.ok(full.includes(frag), frag);
    a.run("App.prefToggle('studentSafe')");
    const safe = a.run("LithosFeatures.nextActions('quartz')");
    assert.ok(!safe.includes('App.chat') && !safe.includes('shareCard'));
    assert.ok(safe.includes('openMineral'), 'learning content stays open');
    a.run("App.prefToggle('studentSafe')");
    /* encyclopedia article and result screens carry the actions (app.js hooks) */
    a.run("S.lang='en';App.openMineral('quartz');render()");
    assert.ok(a.html().includes('lithos-next'));
    a.run("S.route='capture';render()");
    assert.ok(a.html().includes('smartcapture'));
    /* discuss prefills the workspace draft with the entry attached */
    a.run("App.discussType('quartz')");
    const drafts = JSON.parse(a.store.get('lithos.drafts.v1'));
    assert.strictEqual(drafts.wsEntry, 'quartz');
    assert.ok(drafts.wsTitle.includes('Quartz'));
  });

  await ok('classroom flow: create assignment, worksheet, search finds it', () => {
    const b = loadApp();
    b.run("S.lang='en';S.route='workspace';render()");
    b.ctx.document.getElementById('ws-name').value = 'Igneous rocks';
    b.ctx.document.getElementById('ws-role').value = 'professor';
    b.run('App.wsCreate()');
    b.run("S.route='classroom';render()");
    b.ctx.document.getElementById('as-title').value = 'Lab tray identification';
    b.ctx.document.getElementById('as-inst').value = 'Identify five specimens.';
    b.ctx.document.getElementById('as-due').value = '2026-12-25';
    b.ctx.document.getElementById('as-type').value = 'quartz';
    b.run('App.asAddType();App.asCreate()');
    const cl = JSON.parse(b.store.get('lithos.classroom.v1'));
    const bucket = Object.values(cl.spaces)[0];
    assert.strictEqual(bucket.assignments.length, 1);
    assert.strictEqual(bucket.assignments[0].practice, false);
    assert.ok(b.html().includes('Lab tray identification'));
    assert.ok(b.html().includes('Printable worksheet'));
    b.run("S.route='search';App.uSearch('Lab tray')");
    assert.ok(b.html().includes('Classroom assignments'), 'universal search reaches classroom');
    assert.ok(b.html().includes('Voice search is unavailable'),
      'voice fallback message when unsupported');
    /* workspace post with attached entry renders the entry link */
    b.run("S.route='workspace';render()");
    b.ctx.document.getElementById('ws-title').value = 'Quartz question';
    b.ctx.document.getElementById('ws-body').value = 'Is this quartz?';
    b.ctx.document.getElementById('ws-tags').value = 'quartz';
    b.ctx.document.getElementById('ws-entry').value = 'quartz';
    b.run('App.wsPost(false)');
    assert.ok(b.html().includes('Attached entry'));
    assert.ok(b.html().includes('lithos-wsbackend'), 'backend status panel present');
    assert.ok(b.html().includes('saved on this device'), 'honest on-device status, no dev copy');
  });

  await ok('learn flow: daily answers persist XP/streak; path unit completes', () => {
    const b = loadApp();
    b.run("S.lang='en';S.route='learn';render()");
    assert.ok(b.html().includes('Daily challenge'));
    assert.ok(b.html().includes('Level paths'));
    const T2 = b.run('LithosFeatures._test');
    const today = T2.dayKey(new Date());
    const qs = T2.dailyChallenge(MIN, today);
    qs.forEach((q, i) => b.run(`App.dailyPick(${i},'${q.id}')`));
    const st = JSON.parse(b.store.get('lithos.learn.v1'));
    assert.strictEqual(st.streakDays, 1);
    assert.strictEqual(st.xp, 5 * 10 + 25);
    assert.strictEqual(st.lastDay, today);
    b.run("App.pathStart('starter',0)");
    for (let i = 0; i < 3; i++) {
      const q = JSON.parse(b.run('JSON.stringify(S.pathQuiz.qs[S.pathQuiz.idx])'));
      b.run(`App.pathPick('${q.id}')`);
      if (i < 2) b.run('App.pathNext()');
    }
    const st2 = JSON.parse(b.store.get('lithos.learn.v1'));
    assert.deepStrictEqual(st2.paths.starter, [0]);
    assert.ok(b.html().includes('Unit complete'));
  });

  await ok('region pack import through the UI validates and stores metadata only', async () => {
    const b = loadApp();
    b.run("S.lang='en';S.route='modes';App.modeTab('packs')");
    const pack = { format: 'lithos-region-pack', id: 'test-region', name: 'Test region',
      version: 2, source: 'Test curator', entries: ['quartz'] };
    b.run(`App.packImport({files:[{__text:${JSON.stringify(JSON.stringify(pack))}}]})`);
    await new Promise(r => setTimeout(r, 20));
    const packs = JSON.parse(b.store.get('lithos.regionpacks.v1'));
    assert.strictEqual(packs[0].id, 'test-region');
    assert.strictEqual(packs[0].priorsApplied, false);
    assert.ok(b.html().includes('Test region'));
    const bad = { ...pack, id: 'bad-region', priors: { quartz: 0.5 } };
    b.run(`App.packImport({files:[{__text:${JSON.stringify(JSON.stringify(bad))}}]})`);
    await new Promise(r => setTimeout(r, 20));
    assert.strictEqual(JSON.parse(b.store.get('lithos.regionpacks.v1')).length, 1);
    assert.ok(b.html().includes('Invalid pack manifest'));
  });

  await ok('deep links: QR specimen/entry hashes open the right screen', () => {
    const b = loadApp({ hash: '#specimen:12345' });
    assert.strictEqual(b.run('S.route'), 'labels');
    assert.strictEqual(b.run('S.labelSel.id'), '12345');
    const c = loadApp({ hash: '#entry:m:quartz' });
    assert.strictEqual(c.run('S.route'), 'enc');
    assert.strictEqual(c.run('S.mineralId'), 'quartz');
    const d = loadApp({ hash: '#classroom' });
    assert.strictEqual(d.run('S.route'), 'classroom');
  });

  await ok('no orphan feature routes: menu, search tools and ROUTES agree', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'app/app.js'), 'utf8');
    const featJs = fs.readFileSync(path.join(ROOT, 'app/features.js'), 'utf8');
    for (const r of ['smartcapture', 'labels', 'classroom', 'modes']) {
      assert.ok(appJs.includes(`case "${r}"`) || appJs.includes(`"${r}"`), r + ' routed');
      assert.ok(appJs.includes(`["${r}", null]`), r + ' in menu');
      assert.ok(featJs.includes(`['${r}',`), r + ' in search tools');
      assert.ok(featJs.includes(`route === '${r}'`), r + ' dispatched');
    }
    assert.ok(!/cdn|https:\/\/[^"']*\.js/.test(featJs.replace(/ahmedfatouh11[^"']*/g, '')),
      'no external script/CDN in features');
  });

  console.log(passed + ' feature tests passed');
}
main().catch(e => { console.error(e); process.exit(1); });
