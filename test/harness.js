/* Shared DOM-simulated harness for the QA suites (perf / i18n / a11y / flows / integration).
   Extracted from qa.test.js's loadApp so new suites share one fake DOM; qa.test.js keeps its
   own copy untouched. No network, no real key: fetch is a mock supplied by each test.
   opts: { storage, languages, fetch, hash, search, onLine } */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data.json'), 'utf8'));

function makeEl(id) {
  return { id: id || '', children: [], style: { setProperty() {} }, dataset: {}, value: '', textContent: '',
    innerHTML: '', scrollHeight: 1000, scrollTop: 0, clientHeight: 500, selectionStart: null,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); this[k] = v; },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : this[k]; },
    removeAttribute(k) { delete this.attrs[k]; delete this[k]; },
    appendChild(c) { this.children.push(c); return c; }, remove() {}, focus() {}, click() {}, select() {},
    setSelectionRange() {},
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ height: 52, top: 0 }) };
}

function loadApp(opts) {
  opts = opts || {};
  const store = new Map(Object.entries(opts.storage || {}));
  const els = new Map();
  const document = { body: makeEl('body'), hidden: false, readyState: 'complete', activeElement: null,
    documentElement: Object.assign(makeEl('html'), { scrollHeight: 2000, scrollTop: 0 }),
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement(tag) { const e = makeEl(''); if (tag === 'canvas') { e.getContext = () => ({ fillRect() {}, fillText() {}, drawImage() {} }); e.toBlob = cb => cb(new Blob(['x'])); e.toDataURL = () => 'data:image/jpeg;base64,x'; } return e; },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
    execCommand: () => true };
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k),
    key: i => [...store.keys()][i] || null, get length() { return store.size; } };
  const hist = [];
  const ctx = { console, performance, URL, Blob, File, AbortController, setTimeout, clearTimeout, setInterval, clearInterval,
    document, localStorage, sessionStorage: localStorage,
    navigator: { languages: opts.languages || ['en-US'], language: (opts.languages || ['en'])[0],
      onLine: opts.onLine !== false, clipboard: { writeText: async () => {} } },
    location: { hash: opts.hash || '', search: opts.search || '', href: 'http://localhost/app/' + (opts.search || '') + (opts.hash || ''),
      reload() {}, replace(u) { this.replaced = u; } },
    history: { length: 1, pushState(s, t, u) { hist.push(u); }, replaceState() {}, back() { hist.push('__back__'); } },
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
  return { ctx, store, els, hist, document,
    run: s => vm.runInContext(s, ctx),
    html: () => els.get('app').innerHTML,
    render(route, lang) {
      if (lang) vm.runInContext(`S.lang='${lang}'`, ctx);
      if (route) vm.runInContext(`S.route='${route}'`, ctx);
      vm.runInContext('render()', ctx);
      return els.get('app').innerHTML;
    } };
}

/* Every route routeView() can dispatch (app.js) + features routes. Contextual routes
   (result/rock/save/regions) need state; suites seed it or assert the fallback. */
const ROUTES = ['home','capture','enc','rocks','identify','guided','kit','map','notebook','settings','about',
  'profile','signin','signup','describe','chat','tree','compare','learn','workspace','privacy','tools',
  'fieldtests','correct','start','help','search','mylib','save'];
const FEATURE_ROUTES = ['search','compare','learn','workspace','privacy','tools','fieldtests','correct','start','help'];

/* tiny runner: ok(name, fn) supports async; finish(suite) prints + exits non-zero on failure */
function runner(suite) {
  let passed = 0; const failures = [];
  async function ok(name, fn) {
    try { await fn(); passed++; console.log('ok -', name); }
    catch (e) { failures.push(name + ': ' + (e && e.message)); console.log('FAIL -', name, '-', e && e.message); }
  }
  function finish() {
    console.log(passed + ' ' + suite + ' tests passed' + (failures.length ? ', ' + failures.length + ' FAILED' : ''));
    if (failures.length) process.exitCode = 1;
    return failures;
  }
  return { ok, finish, get passed() { return passed; }, failures };
}

module.exports = { ROOT, D, loadApp, ROUTES, FEATURE_ROUTES, runner };
