/* Engineering tests: navigation stack, password-reset return, update flow,
   notebook/partitioning, Gemini honesty, benchmark scoring.
   Run: node test/eng.test.js   (mocked fetch/history; no network, no real tokens) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data.json'), 'utf8'));
let passed = 0;
async function ok(name, fn) { await fn(); passed++; console.log('ok -', name); }
const tick = (ms) => new Promise(r => setTimeout(r, ms || 20));

function makeEl(id) {
  return { id: id || '', children: [], style: { setProperty() {} }, dataset: {}, value: '', textContent: '',
    innerHTML: '', scrollHeight: 1000, scrollTop: 0, clientHeight: 500, disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k]; },
    appendChild(c) { this.children.push(c); return c; }, remove() {}, focus() {}, click() {},
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ height: 52, top: 0 }) };
}

/* A small but honest browser: history entries with state, back/forward firing popstate,
   location derived from the current entry, localStorage, captured window listeners. */
function loadApp(opts) {
  opts = opts || {};
  const store = new Map(Object.entries(opts.storage || {}));
  const els = new Map();
  const winListeners = {};
  const startUrl = opts.url || 'http://localhost/app/';
  const hist = { entries: [{ state: null, url: startUrl }], i: 0 };
  function firePop() {
    const ev = { state: hist.entries[hist.i].state };
    (winListeners.popstate || []).forEach(f => f(ev));
    (winListeners.hashchange || []).forEach(f => f(ev));
  }
  const location = {
    get href() { return hist.entries[hist.i].url; },
    get hash() { const u = new URL(hist.entries[hist.i].url); return u.hash; },
    set hash(v) { const u = new URL(hist.entries[hist.i].url); u.hash = v; hist.entries[hist.i].url = u.toString(); },
    get search() { return new URL(hist.entries[hist.i].url).search; },
    get pathname() { return new URL(hist.entries[hist.i].url).pathname; },
    get origin() { return new URL(hist.entries[hist.i].url).origin; },
    reload() { location.reloaded = (location.reloaded || 0) + 1; },
    replace(u) { hist.entries[hist.i].url = new URL(u, hist.entries[hist.i].url).toString(); }
  };
  const history = {
    get length() { return hist.entries.length; },
    get state() { return hist.entries[hist.i].state; },
    pushState(state, _t, url) {
      hist.entries = hist.entries.slice(0, hist.i + 1);
      hist.entries.push({ state: state, url: url ? new URL(url, hist.entries[hist.i].url).toString() : hist.entries[hist.i].url });
      hist.i++;
    },
    replaceState(state, _t, url) {
      hist.entries[hist.i] = { state: state, url: url ? new URL(url, hist.entries[hist.i].url).toString() : hist.entries[hist.i].url };
    },
    back() { if (hist.i > 0) { hist.i--; firePop(); } },
    forward() { if (hist.i < hist.entries.length - 1) { hist.i++; firePop(); } }
  };
  const document = { body: makeEl('body'), hidden: false, readyState: 'complete', title: '',
    documentElement: Object.assign(makeEl('html'), { scrollHeight: 2000, scrollTop: 0 }),
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement(tag) { const e = makeEl(''); if (tag === 'canvas') { e.getContext = () => ({ fillRect() {}, fillText() {}, drawImage() {} }); e.toBlob = cb => cb(new Blob(['x'])); } return e; },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k),
    key: i => [...store.keys()][i] || null, get length() { return store.size; } };
  const ctx = { console, performance, URL, Blob, File, AbortController, setTimeout, clearTimeout, setInterval, clearInterval,
    document, localStorage, sessionStorage: localStorage, location, history,
    navigator: { languages: opts.languages || ['en-US'], language: 'en', onLine: true,
      clipboard: { writeText: async () => {} } },
    fetch: opts.fetch || (async () => { throw new Error('offline mock'); }),
    confirm: () => true, alert() {},
    Image: class { constructor() { setTimeout(() => this.onerror && this.onerror(new Error('img')), 0); } },
    FileReader: class { readAsText(f) { this.result = f.__text; setTimeout(() => this.onload && this.onload(), 0); } },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    speechSynthesis: { cancel() {}, speak() {} },
    innerHeight: 800, innerWidth: 390, scrollY: 0, pageYOffset: 0,
    scrollTo(x, y) { ctx.scrollY = (typeof y === 'number' ? y : (x && x.top) || 0); ctx.pageYOffset = ctx.scrollY; },
    addEventListener(ev, f) { (winListeners[ev] = winListeners[ev] || []).push(f); },
    removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: cb => setTimeout(() => cb(Date.now()), 0), cancelAnimationFrame: clearTimeout };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  ctx.__DATA__ = D;
  vm.createContext(ctx);
  const files = opts.files || ['app/ui.js', 'app/identify.js', 'app/rock.js', 'app/db.js', 'app/auth.js', 'app/app.js', 'app/features.js'];
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return { ctx, store, els, hist, location, history, run: s => vm.runInContext(s, ctx),
           html: () => (els.get('app') || {}).innerHTML || '' };
}

async function main() {
  /* ---------- password-reset return ---------- */
  await ok('auth parseReturn: recovery, error, token_hash, unknown tokens', () => {
    const a = loadApp({ files: ['app/auth.js'] });
    const p = (h, s) => JSON.parse(a.run(`JSON.stringify(RockAuth._parseReturn(${JSON.stringify(h)}, ${JSON.stringify(s || '')}))`));
    const tok = 'x'.repeat(40);
    assert.strictEqual(p(`#access_token=${tok}&refresh_token=r1&type=recovery&expires_in=3600`).kind, 'recovery');
    assert.strictEqual(p('#error=access_denied&error_code=otp_expired').code, 'reset_expired');
    assert.strictEqual(p('', '?token_hash=abc&type=recovery').kind, 'token_hash');
    assert.strictEqual(p(`#access_token=${tok}&type=unknown`).kind, 'error');   // never adopt unknown-type tokens
    assert.strictEqual(p('#access_token=short&type=recovery').kind, 'error');
    assert.strictEqual(p('#home').kind, 'none');
    assert.strictEqual(p('', '?code=pkce123').kind, 'error');
  });

  await ok('recovery link: tokens scrubbed from URL, reset screen, password change signs in', async () => {
    const calls = [];
    const fetchMock = async (url, init) => {
      calls.push({ url: String(url), method: (init && init.method) || 'GET', body: init && init.body });
      if (String(url).includes('/auth/v1/user') && init.method === 'PUT') {
        assert.ok(init.headers.Authorization.startsWith('Bearer '));
        return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'u1', email: 'a@b.co', user_metadata: { first_name: 'A' } }) };
      }
      throw new Error('unexpected fetch ' + url);
    };
    const tok = 'y'.repeat(48);
    const a = loadApp({ fetch: fetchMock, url: `http://localhost/app/#access_token=${tok}&refresh_token=rr&type=recovery` });
    assert.ok(!a.location.href.includes(tok), 'token scrubbed: ' + a.location.href);
    assert.ok(![...a.store.values()].join(' ').includes(tok), 'token not persisted before use');
    assert.strictEqual(a.run('S.route'), 'reset');
    assert.ok(a.html().includes('Set a new password') || a.html().includes('كلمة مرور جديدة'));
    a.ctx.document.getElementById('rsPass').value = 'Newpass1';
    a.ctx.document.getElementById('rsPass2').value = 'Newpass1';
    a.run('App.authReset()');
    await tick(40);
    const authCalls = calls.filter(c => c.url.includes('/auth/v1/'));
    assert.strictEqual(authCalls.length, 1);
    assert.strictEqual(JSON.parse(authCalls[0].body).password, 'Newpass1');
    assert.strictEqual(a.run('S.route'), 'profile');
    assert.strictEqual(a.run('RockAuth.user().email'), 'a@b.co');
    assert.strictEqual(a.run('RockAuth.state().recovery'), false);
  });

  await ok('expired recovery link: honest error on sign-in, no session adopted', async () => {
    const a = loadApp({ url: 'http://localhost/app/#error=access_denied&error_code=otp_expired&error_description=expired' });
    assert.strictEqual(a.run('S.route'), 'signin');
    assert.strictEqual(a.run('RockAuth.user()'), null);
    assert.ok(/expired|انتهى/.test(a.html()), a.html().slice(0, 400));
    // direct visit to reset with no pending token: no dead form
    a.run("App.go('reset')");
    assert.ok(/expired|انتهى|not valid|غير صالح/.test(a.html()));
    assert.ok(!a.html().includes('rsPass'));
  });

  await ok('recover() sends redirect_to back to the app; weak/same password errors honest', async () => {
    const urls = [];
    let mode = 'recover';
    const fetchMock = async (url, init) => {
      urls.push(String(url));
      if (mode === 'recover') return { ok: true, status: 200, text: async () => '{}' };
      return { ok: false, status: 422, text: async () => JSON.stringify({ error_code: mode, msg: mode }) };
    };
    const tok = 'z'.repeat(48);
    const a = loadApp({ fetch: fetchMock, url: `http://localhost/app/#access_token=${tok}&refresh_token=rr&type=recovery` });
    await a.run("RockAuth.recover('a@b.co')");
    const rec = urls.find(u => u.includes('/auth/v1/recover'));
    assert.ok(rec && rec.includes('redirect_to=' + encodeURIComponent('http://localhost/app/')), rec);
    mode = 'same_password';
    const st = await a.run("RockAuth.updatePassword('Samepass1')");
    assert.strictEqual(st.err, 'same_pass');
    assert.strictEqual(a.run('RockAuth.state().recovery'), true, 'still able to retry after same-password');
    mode = 'weak_password';
    const st2 = await a.run("RockAuth.updatePassword('weak')");
    assert.strictEqual(st2.err, 'weak');
  });


  /* ---------- navigation stack ---------- */
  await ok('nav: back walks routes with params and scroll, forward returns', () => {
    const a = loadApp();
    assert.strictEqual(a.run('S.route'), 'home');
    a.run("App.go('enc'); App.openMineral('quartz'); App.openMineral('calcite')");
    assert.strictEqual(a.run('S.mineralId'), 'calcite');
    assert.strictEqual(a.location.hash, '#/enc/calcite');
    a.ctx.scrollY = 333;
    a.run("App.go('settings')");
    a.history.back();
    assert.strictEqual(a.run('S.route'), 'enc');
    assert.strictEqual(a.run('S.mineralId'), 'calcite');
    assert.strictEqual(a.ctx.scrollY, 333, 'scroll restored');
    a.history.back();
    assert.strictEqual(a.run('S.mineralId'), 'quartz');
    a.history.forward();
    assert.strictEqual(a.run('S.mineralId'), 'calcite');
    a.run('App.back()'); a.run('App.back()'); a.run('App.back()');
    assert.strictEqual(a.run('S.route'), 'home');
  });

  await ok('nav: deep links seed home beneath, legacy hash, transient and unknown handled', () => {
    const a = loadApp({ url: 'http://localhost/app/#/rocks/granite' });
    assert.strictEqual(a.run('S.route'), 'rocks');
    assert.strictEqual(a.run('S.rockId'), 'granite');
    a.history.back();
    assert.strictEqual(a.run('S.route'), 'home', 'back from deep link stays in app');
    const b = loadApp({ url: 'http://localhost/app/#notebook' });   // legacy; samples are device-local, no sign-in wall
    assert.strictEqual(b.run('S.route'), 'notebook');
    const c = loadApp({ url: 'http://localhost/app/#/result' });     // transient
    assert.strictEqual(c.run('S.route'), 'capture');
    assert.ok(c.run('S.flash').length > 0);
    const d = loadApp({ url: 'http://localhost/app/#/nope' });
    assert.strictEqual(d.run('S.route'), 'home');
    assert.ok(d.run('S.flash').length > 0);
    const e = loadApp({ url: 'http://localhost/app/#/search?q=granite' });
    assert.strictEqual(e.run('S.route'), 'search');
    assert.strictEqual(e.run('S.uq'), 'granite');
  });

  await ok('nav: overlay menu/prof back-close, drawer navigation replaces overlay', () => {
    const a = loadApp();
    a.run("App.go('enc'); App.tab('more')");
    assert.strictEqual(a.run('S.menu'), true);
    a.history.back();
    assert.strictEqual(a.run('S.menu'), false);
    assert.strictEqual(a.run('S.route'), 'enc');
    a.run("App.tab('more'); App.go('learn')");
    assert.strictEqual(a.run('S.route'), 'learn');
    a.history.back();
    assert.strictEqual(a.run('S.route'), 'enc', 'back skips the replaced drawer entry');
    assert.strictEqual(a.run('S.menu'), false);
    a.run("App.go('profile'); App.profToggle('x')");
    assert.strictEqual(a.run('S.profOpen'), 'x');
    a.run("App.profToggle('x')");
    assert.strictEqual(a.run('S.profOpen'), null);
    assert.strictEqual(a.run('S.route'), 'profile');
  });

  await ok('nav: continue state persisted and #/continue resolves it', () => {
    const a = loadApp();
    a.run("App.openRock('basalt')");
    const saved = JSON.parse(a.store.get('lithos.nav.v1'));
    assert.strictEqual(saved.route, 'rocks');
    assert.strictEqual(saved.params.id, 'basalt');
    const b = loadApp({ url: 'http://localhost/app/#/continue',
      storage: { 'lithos.nav.v1': a.store.get('lithos.nav.v1') } });
    assert.strictEqual(b.run('S.route'), 'rocks');
    assert.strictEqual(b.run('S.rockId'), 'basalt');
    const c = loadApp({ url: 'http://localhost/app/#/continue' });
    assert.strictEqual(c.run('S.route'), 'home');
  });

  await ok('nav: every route has a title and a deep link that round-trips', () => {
    const a = loadApp();
    const routes = JSON.parse(a.run('JSON.stringify(ROUTES)'));
    for (const r of routes) {
      const parsed = JSON.parse(a.run(`JSON.stringify(navParse('#/${r}'))`));
      assert.strictEqual(parsed.route, r, r);
    }
    a.run("S.lang='en'; App.go('workspace')");
    assert.strictEqual(a.ctx.document.title, 'Discussion workspace · Lithos');
    a.run("App.go('home')");
    assert.strictEqual(a.ctx.document.title, 'Lithos: Rock Identifier');
  });


  /* ---------- update flow ---------- */
  await ok('update: waiting worker prompts, reload only after acceptance', async () => {
    const listeners = {};
    const posted = [];
    const worker = { state: 'installed', postMessage: m => posted.push(m), addEventListener() {} };
    const reg = { waiting: worker, installing: null, update() {}, addEventListener() {} };
    let reloaded = 0;
    const els2 = [];
    const ctx = { console, setTimeout, clearTimeout,
      document: { currentScript: { getAttribute: () => 'sw.js' }, documentElement: { lang: 'en' },
        body: { appendChild: e => els2.push(e) },
        createElement: () => ({ style: {}, children: [], setAttribute() {},
          appendChild(c) { this.children.push(c); }, remove() { this.removed = true; } }),
        addEventListener() {} },
      navigator: { serviceWorker: { controller: {},
        register: async () => reg,
        addEventListener: (ev, f) => { listeners[ev] = f; } } },
      location: { reload: () => reloaded++ } };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'app/update.js'), 'utf8'), ctx);
    await tick(10);
    assert.strictEqual(els2.length, 1, 'prompt shown for waiting worker');
    /* the worker now takes over on its own, so the page follows it once. The
       acceptance path still posts skip and still reloads exactly once. */
    listeners.controllerchange();
    assert.strictEqual(reloaded, 1, 'a new worker taking over reloads the page once');
    const bar = els2[0];
    const updateBtn = bar.children[1];
    updateBtn.onclick();
    assert.deepStrictEqual(posted, ['skip']);
    listeners.controllerchange();
    assert.strictEqual(reloaded, 1, 'still once');
  });

  await ok('update: single mechanism, no competing reload/cache-nuke code', () => {
    const app = fs.readFileSync(path.join(ROOT, 'app/app.js'), 'utf8');
    assert.ok(!/function checkBuildOnce|function applyUpdate|getRegistrations|caches\.delete/.test(app));
    for (const f of ['app/sw.js', 'sw.js']) {
      const sw = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const install = sw.slice(sw.indexOf("addEventListener('install'"),
        Math.min(...["addEventListener('activate'", "addEventListener('message'"].map(x => sw.indexOf(x)).filter(i => i > 0)));
      /* both workers take over on install now, so a phone never keeps showing an old
         build; the skip message stays for the pages that still offer it */
      assert.ok(install.includes('self.skipWaiting()'), f + ' takes over on install');
      assert.ok(sw.includes("e.data === 'skip'"), f + ' accepts skip message');
      assert.ok(/rockid-(root-)?bright/.test(sw) || /var CACHE = '/.test(sw), f + ' carries a cache stamp');
    }
    assert.ok(fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8').includes('update.js'));
    assert.ok(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('app/update.js'));
  });


  /* ---------- notebook type id + Gemini honesty ---------- */
  await ok('notebook: legacy records migrate to type id, row opens type, delete works', () => {
    const legacy = { specimens: [
      { id: 111, date: '2026-12-01 10:00', result: 'Quartz', resultEn: 'Quartz', tests: {} },
      { id: 222, date: '2026-12-02 10:00', result: 'Granite', resultEn: 'Granite', tests: {} },
      { id: 333, date: '2026-12-03 10:00', result: 'Mystery', resultEn: 'Mystery', tests: {} } ] };
    const a = loadApp({ storage: { 'rockid.web.v1': JSON.stringify(legacy),
      'rockid.auth.v1': JSON.stringify({ access: 't', id: 'u1', email: 'a@b.co' }) } });
    const specs = JSON.parse(a.run('JSON.stringify(S.specimens)'));
    assert.strictEqual(specs[0].typeId, 'quartz'); assert.strictEqual(specs[0].typeKind, 'm');
    assert.strictEqual(specs[1].typeId, 'granite'); assert.strictEqual(specs[1].typeKind, 'r');
    assert.strictEqual(specs[2].typeId, null, 'unmatched stays null, never guessed');
    a.run("App.go('notebook')");
    assert.ok(a.html().includes("App.openMineral('quartz')"), a.html().slice(0, 600));
    assert.ok(a.html().includes("App.openRock('granite')"));
    a.run("App.delSpecimen('111')");
    assert.strictEqual(a.run('S.specimens.length'), 2, 'string id delete after restore');
  });

  await ok('gemini: enough/note/checks surface with ranked card; describe note surfaces', () => {
    const a = loadApp();
    a.run(`S.lang='en'; S.route='result'; S.busy=false; S.error=''; S.match=null; S.shot=null; S.rock=null;
      S.answer={ranked:[{name:'Granite',confidence:55,reason:'coarse'}],minerals:['quartz'],
        checks:['scratch glass'],enough:false,note:'grain size is not visible'};
      S.modelRank=[{id:'granite',kind:'r',pct:55,reason:'coarse'}]; render()`);
    const h = a.html();
    assert.ok(h.includes('not enough for a firm identification'), h.slice(0, 800));
    assert.ok(h.includes('What the photo cannot tell:') && h.includes('grain size is not visible'));
    assert.ok(h.includes('scratch glass'));
    assert.ok(!h.includes('ai_empty'));
    a.run(`S.desc={text:'pink coarse',ans:{attrs:[],ranked:[]},off:[],busy:false,err:'',
      gem:{enough:false,candidates:[{name:'Granite',reason:'pink feldspar'}],missing:['crystal size'],note:'no scale in the words'},
      weak:true,confident:false}; S.route='describe'; render()`);
    const h2 = a.html();
    assert.ok(h2.includes('crystal size'), h2.slice(0, 800));
    assert.ok(h2.includes('What the description cannot tell:') && h2.includes('no scale in the words'));
    assert.ok(a.run("descPrompt('x',[])").includes('"note"'), 'describe prompt asks for note');
    assert.ok(a.run("chatPrompt('what is this?')").includes('what is missing'), 'chat prompt requires explicit uncertainty');
  });


  /* ---------- partitioning + IndexedDB ---------- */
  await ok('partition: guest claimed on sign-in, accounts isolated, sign-out hides', async () => {
    const fetchMock = async (url) => {
      if (String(url).includes('grant_type=password')) {
        const who = fetchMock.who;
        return { ok: true, status: 200, text: async () => JSON.stringify({
          access_token: 'tok-' + who, refresh_token: 'r', expires_in: 3600,
          user: { id: who, email: who + '@b.co', user_metadata: {} } }) };
      }
      if (String(url).includes('/auth/v1/logout')) return { ok: true, status: 200, text: async () => '{}' };
      throw new Error('offline');
    };
    const a = loadApp({ fetch: fetchMock, storage: {
      'rockid.web.v1': JSON.stringify({ specimens: [{ id: 'g1', result: 'Quartz', resultEn: 'Quartz', tests: {} }], kit: { hammer: true } }) } });
    assert.strictEqual(a.run('PART.owner'), 'guest');
    assert.strictEqual(a.run('S.specimens.length'), 1);
    fetchMock.who = 'u1';
    await a.run("RockAuth.signIn('u1@b.co','Passw0rd')");
    assert.strictEqual(a.run('PART.owner'), 'u1');
    assert.strictEqual(a.run('S.specimens.length'), 1, 'guest specimen claimed');
    assert.strictEqual(a.run('S.specimens[0].ownerId'), 'u1');
    a.run("S.specimens.unshift({id:'a1',result:'Granite',resultEn:'Granite',typeId:'granite',typeKind:'r',tests:{}}); persist()");
    a.run('RockAuth.signOut()');
    assert.strictEqual(a.run('PART.owner'), 'guest');
    assert.strictEqual(a.run('S.specimens.length'), 0, 'signed out: account samples hidden');
    fetchMock.who = 'u2';
    await a.run("RockAuth.signIn('u2@b.co','Passw0rd')");
    assert.strictEqual(a.run('S.specimens.length'), 0, 'second account does not see first account samples');
    a.run('RockAuth.signOut()');
    fetchMock.who = 'u1';
    await a.run("RockAuth.signIn('u1@b.co','Passw0rd')");
    assert.strictEqual(a.run('S.specimens.length'), 2, 'first account samples intact');
    const stored = JSON.parse(a.store.get('rockid.web.v1'));
    assert.ok(stored.partitions.u1 && stored.partitions.guest, 'partitions persisted');
  });

  await ok('db: no seeding, owner-keyed rows, search deprecated to null', async () => {
    const db = fs.readFileSync(path.join(ROOT, 'app/db.js'), 'utf8');
    assert.ok(!/speciesRows|articleRows|db_version|fetchJSON/.test(db), 'dead seeding removed');
    assert.ok(db.includes('seedRemoved'), 'one-time clear of seeded stores');
    const a = loadApp({ files: ['app/db.js'] });
    const rows = JSON.parse(a.run("JSON.stringify(RockDB._specimenRows('u1',[{id:'x',updatedAt:'2026-01-01'}]))"));
    assert.strictEqual(rows[0].id, 'u1:x');
    assert.strictEqual(rows[0].owner, 'u1');
    assert.strictEqual(await a.run('RockDB.search("species","quartz")'), null);
  });


  /* ---------- benchmark harness (synthetic mode) ---------- */
  await ok('benchmark: validation, scoring, comparison on synthetic data', () => {
    const B = require('./benchmark/score.js');
    const I = require('../app/identify.js');
    const props = require('../app/model/props.json');
    const fam = t => I.familyOf(props[t]);
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/benchmark/manifest.example.json'), 'utf8'));
    const pred = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/benchmark/predictions.example.json'), 'utf8'));
    const v = B.validateManifest(manifest, new Set(Object.keys(props)));
    assert.deepStrictEqual(v.errors, []);
    const bad = B.validateManifest({ version: 1, items: [
      { id: 'x', file: 'a.jpg', type: 'unobtainium' }, { id: 'x', file: 'b.jpg', type: 'granite' }] },
      new Set(Object.keys(props)));
    assert.ok(bad.errors.some(e => e.includes('unobtainium')));
    assert.ok(bad.errors.some(e => e.includes('duplicate')));
    const s = B.scoreRun(manifest, pred, fam);
    assert.strictEqual(s.top1.pct, 50);
    assert.strictEqual(s.top3.pct, 100);
    assert.strictEqual(s.familyTop1.pct, 75);
    assert.strictEqual(s.declined, 1);
    assert.strictEqual(s.specimens, 3);
    const perfect = B.scoreRun(manifest, { results: manifest.items.map(it => ({ id: it.id, ranked: [it.type], outcome: 'answer' })) }, fam);
    const cmp = B.compareRuns(s, perfect);
    assert.strictEqual(cmp.top1Pct.delta, 50);
    const partial = B.scoreRun(manifest, { results: [] }, fam);
    assert.strictEqual(partial.top1.pct, 0, 'missing predictions score as wrong');
    assert.strictEqual(partial.missing, 4);
  });

  console.log(passed + ' eng tests passed');
}
main().catch(e => { console.error(e); process.exit(1); });
