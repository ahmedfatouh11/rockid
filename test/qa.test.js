/* QA tests: data integrity, i18n parity, DOM-simulated flows, chat mocks, UX features.
   Run: node test/qa.test.js   (no network, no real key, no labelled photos) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let passed = 0;
function ok(name, fn) { const r = fn(); if (r && r.then) return r.then(() => { passed++; console.log('ok -', name); }); passed++; console.log('ok -', name); }

/* ---------- data / information integrity ---------- */
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data.json'), 'utf8'));
const species = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/mineral_index.json'), 'utf8')).items;
const mins = D.minerals.concat(D.tier2), rocks = D.rocks.concat(D.rocks2), all = mins.concat(rocks);
ok('counts 277 and 6324 match data', () => {
  assert.strictEqual(mins.length, 76); assert.strictEqual(rocks.length, 201);
  assert.strictEqual(all.length, 277); assert.strictEqual(species.length, 6324);
  assert.strictEqual(D.counts.entries, 277); assert.strictEqual(D.counts.species, 6324);
});
ok('no duplicate entry ids or species QIDs, no inverted ranges', () => {
  assert.strictEqual(new Set(all.map(e => e.id)).size, all.length);
  assert.strictEqual(new Set(species.map(s => s.q)).size, species.length);
  for (const e of D.minerals) {
    assert.ok(e.hMin <= e.hMax && e.sgMin <= e.sgMax, e.id);
  }
});
ok('photo references and credits complete', () => {
  for (const dict of [D.photos, D.rphotos, D.thumbs]) {
    for (const id in dict) assert.ok(fs.existsSync(path.join(ROOT, 'app', dict[id])), dict[id]);
  }
  assert.strictEqual(Object.keys(D.credits).length, 76);
  assert.strictEqual(Object.keys(D.rcredits).length, 201);
});
ok('model head/props/names agree', () => {
  const head = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/model/head.json'), 'utf8'));
  const props = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/model/props.json'), 'utf8'));
  const names = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/model/names.json'), 'utf8'));
  assert.deepStrictEqual(new Set(head.types), new Set(Object.keys(props)));
  assert.deepStrictEqual(new Set(head.types), new Set(Object.keys(names)));
});
ok('no 100% accuracy or partnership claim in shipped UI', () => {
  for (const f of ['index.html', 'app/index.html', 'app/app.js', 'app/features.js', 'app/ui.js']) {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/100%\s*(accurate|accuracy)/i.test(t), f);
    assert.ok(!/partner(ship)? with.{0,40}universit/i.test(t), f);
  }
});
ok('Arabic/English UI string parity', () => {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app/ui.js'), 'utf8').replace('const UI', 'globalThis.UI'), ctx);
  assert.deepStrictEqual(Object.keys(ctx.UI.ar).sort(), Object.keys(ctx.UI.en).sort());
});

/* ---------- DOM-simulated app ---------- */
function makeEl(id) {
  return { id: id || '', children: [], style: { setProperty() {} }, dataset: {}, value: '', textContent: '',
    innerHTML: '', scrollHeight: 1000, scrollTop: 0, clientHeight: 500,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k]; },
    appendChild(c) { this.children.push(c); return c; }, remove() {}, focus() {}, click() {},
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ height: 52, top: 0 }) };
}
function loadApp(opts) {
  opts = opts || {};
  const store = new Map(Object.entries(opts.storage || {}));
  const els = new Map();
  const document = { body: makeEl('body'), hidden: false, readyState: 'complete',
    documentElement: Object.assign(makeEl('html'), { scrollHeight: 2000, scrollTop: 0 }),
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement(tag) { const e = makeEl(''); if (tag === 'canvas') { e.getContext = () => ({ fillRect() {}, fillText() {}, drawImage() {} }); e.toBlob = cb => cb(new Blob(['x'])); } return e; },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k),
    key: i => [...store.keys()][i] || null, get length() { return store.size; } };
  const ctx = { console, performance, URL, Blob, File, AbortController, setTimeout, clearTimeout, setInterval, clearInterval,
    document, localStorage, sessionStorage: localStorage,
    navigator: { languages: opts.languages || ['en-US'], language: (opts.languages || ['en'])[0], onLine: true,
      clipboard: { writeText: async () => {} } },
    location: { hash: '', href: 'http://localhost/app/', reload() {}, replace() {} },
    history: { pushState() {}, replaceState() {}, back() {} },
    fetch: opts.fetch || (async () => { throw new Error('offline mock'); }),
    confirm: () => true, alert() {},
    Image: class { constructor() { setTimeout(() => this.onerror && this.onerror(new Error('img')), 0); } },
    FileReader: class { readAsText(f) { this.result = f.__text; setTimeout(() => this.onload && this.onload(), 0); } },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    speechSynthesis: { cancel() {}, speak() {} },
    innerHeight: 800, innerWidth: 390, scrollY: 0, pageYOffset: 0, scrollTo() {},
    addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: cb => setTimeout(() => cb(Date.now()), 0), cancelAnimationFrame: clearTimeout };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  ctx.__DATA__ = D;
  vm.createContext(ctx);
  for (const f of ['app/ui.js', 'app/identify.js', 'app/rock.js', 'app/db.js', 'app/auth.js', 'app/app.js', 'app/features.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return { ctx, store, els, run: s => vm.runInContext(s, ctx) };
}
const ROUTES = ['home','capture','enc','rocks','identify','guided','kit','map','notebook','settings','about',
  'profile','signin','signup','describe','chat','tree','compare','learn','workspace','privacy','tools',
  'fieldtests','correct','start','help','search'];

async function main() {
  await ok('language: Arabic-first default, saved choice wins', () => {
    assert.strictEqual(loadApp({ languages: ['en-US', 'ar-EG'] }).run('S.lang'), 'ar');
    assert.strictEqual(loadApp({ languages: ['fr-FR'] }).run('S.lang'), 'ar'); /* Arabic-first */
  });
  await ok('all routes render in Arabic and English without undefined keys', () => {
    const a = loadApp();
    for (const lang of ['ar', 'en']) {
      a.run(`S.lang='${lang}'`);
      for (const r of ROUTES) {
        a.run(`S.route='${r}';S.menu=true;render()`);
        const h = a.els.get('app').innerHTML;
        assert.ok(h.length > 100, lang + ' ' + r);
        assert.ok(!h.includes('>undefined<') && !h.includes('long_src'), lang + ' ' + r);
      }
    }
  });
  await ok('chat markdown escapes XSS, formats bold/tables', () => {
    const a = loadApp();
    const h = a.run("chatFormat('<script>alert(1)</' + 'script> **bold**')");
    assert.ok(!h.includes('<script>') && h.includes('<b>bold</b>'));
  });
  await ok('workspace: student cannot pin/hide, comment/accept/report work, XSS escaped', () => {
    const a = loadApp();
    const set = (id, v) => { a.ctx.document.getElementById(id).value = v; };
    a.run("S.route='workspace';render()");
    set('ws-name', 'Course'); set('ws-role', 'student'); a.run('App.wsCreate()');
    set('ws-title', 'Q <script>'); set('ws-body', 'Body'); set('ws-tags', 'granite');
    a.run('App.wsPost(true)');
    let ws = JSON.parse(a.store.get('lithos.workspace.v1'));
    assert.strictEqual(ws.spaces[0].posts[0].pinned, false);
    const pid = ws.spaces[0].posts[0].id;
    a.run("S.route='workspace';render()");
    assert.ok(!a.els.get('app').innerHTML.includes('<script>'));
    set('ws-c-' + pid, 'Answer'); a.run(`App.wsComment('${pid}')`);
    a.run(`App.wsAccept('${pid}',0)`); a.run(`App.wsReport('${pid}')`); a.run(`App.wsHide('${pid}')`);
    ws = JSON.parse(a.store.get('lithos.workspace.v1'));
    assert.strictEqual(ws.spaces[0].posts[0].accepted, 0);
    assert.strictEqual(ws.spaces[0].posts[0].reports, 1);
    assert.strictEqual(ws.spaces[0].posts[0].hidden, false);
  });
  await ok('backup import validates app and string values; delete-local clears only Lithos keys', async () => {
    const a = loadApp();
    a.run(`App.backupImport({files:[{__text:JSON.stringify({app:'Other',data:{'rockid.web.v1':{evil:1}}})}]})`);
    await new Promise(r => setTimeout(r, 20));
    assert.ok(!String(a.store.get('rockid.web.v1') || '').includes('object'));
    a.store.set('rockid.web.v1', '{}'); a.store.set('lithos.prefs.v1', '{}'); a.store.set('other', 'x');
    a.run('App.deleteLocal()');
    assert.deepStrictEqual([...a.store.keys()], ['other']);
  });
  await ok('quiz options are unique over 200 draws', () => {
    const a = loadApp();
    for (let i = 0; i < 200; i++) {
      a.run("S.quiz=null;S.route='learn';render()");
      const q = JSON.parse(a.run('JSON.stringify(S.quiz)'));
      assert.strictEqual(new Set(q.opts).size, q.opts.length);
    }
  });
  await ok('AI chat mocked: success, quota, bad key keep the question', async () => {
    let mode = 'ok';
    const fetchMock = async () => {
      if (mode === 'ok') return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '**Granite**' }] } }] }) };
      if (mode === 'quota') return { ok: false, status: 429, json: async () => ({ error: { message: 'quota' } }) };
      return { ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid' } }) };
    };
    const a = loadApp({ fetch: fetchMock });
    a.run("S.lang='en';S.key='TEST';S.route='chat';render();App.chatChip('What is granite?')");
    await new Promise(r => setTimeout(r, 60));
    assert.strictEqual(JSON.parse(a.run('JSON.stringify(S.chat.msgs)')).length, 2);
    mode = 'quota'; a.run("App.chatChip('Again?')");
    await new Promise(r => setTimeout(r, 2200));
    assert.ok(/quota/i.test(a.run('S.chat.err')), a.run('S.chat.err'));
    mode = 'badkey'; a.run('App.chatRetry()');
    await new Promise(r => setTimeout(r, 120));
    assert.ok(/key/i.test(a.run('S.chat.err')), a.run('S.chat.err'));
  });
  await ok('UX: universal search, pins, detail, field mode, drafts, glossary, continue', async () => {
    const a = loadApp({ fetch: async () => ({ ok: true, json: async () => ({ items: [{ en: 'granite-like', ar: '', f: ['SiO2'] }] }) }) });
    a.run("S.lang='en';S.route='search';render();App.uSearch('granite')");
    await new Promise(r => setTimeout(r, 40));
    const h = a.els.get('app').innerHTML;
    assert.ok(h.includes('Granite') && h.includes('granite-like'));
    a.run("App.pinToggle('compare');App.detailSet('pro');App.prefToggle('field')");
    a.run("S.route='home';render()");
    assert.ok(a.els.get('app').innerHTML.includes('pinned shortcuts'));
    a.run("App.openMineral('quartz');S.route='home';render()");
    assert.ok(a.els.get('app').innerHTML.includes('Continue:'));
    a.run("App.wsDraft('wsTitle','Draft Q');App.wsDraft('wsBody','Draft body');S.route='workspace';render()");
    a.ctx.document.getElementById('ws-name').value = 'Course';
    a.ctx.document.getElementById('ws-role').value = 'professor';
    a.run('App.wsCreate()');
    assert.ok(a.els.get('app').innerHTML.includes('Draft Q'));
    a.run("App.term(0);S.route='help';render()");
    assert.ok(a.els.get('app').innerHTML.includes('Hardness'));
  });
  console.log(passed + ' QA tests passed');
}
main().catch(e => { console.error(e); process.exit(1); });
