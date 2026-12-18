/* Integrated-product QA ("complete program/website"): route reachability graph,
   no orphan routes, no dead ends, contextual cross-links, deep links,
   landing/app nav+footer consistency, trust pages (about/sources/accuracy/
   privacy/help), responsive meta, PWA install metadata, offline/update/error
   states. Known gaps are pinned so they cannot silently grow; see docs/QA.md
   for the ranked gap list. Run: node test/integration.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ROOT, loadApp, ROUTES, runner } = require('./harness');
const { ok, finish } = runner('integration');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const goTargets = h => new Set([...h.matchAll(/App\.(?:go|tab)\('([a-z]+)'\)/g)].map(m => m[1]));

/* routes reached only with context/state, by design (not orphans) */
const CONTEXTUAL = new Set(['result', 'rock', 'regions', 'save', 'library', 'more', 'mylib', 'reset']); // reset: only via recovery email link; mylib: via save/profile
/* deep-link gaps at baseline: real routes the #hash allowlist does not open */
const KNOWN_DEEP_LINK_GAPS = new Set(['save', 'rock', 'more']); // transient/overlay by design; mylib+notebook deep-link directly (device-local)

function routerRoutes() {
  const app = read('app/app.js');
  const sw = app.match(/function routeView\(\) \{([\s\S]*?)\n\}/)[1];
  return new Set([...sw.matchAll(/case "([a-z]+)"/g)].map(m => m[1]).concat(['home']));
}

(async () => {
  await ok('every router route is reachable from nav/menu/home/search or is contextual-by-design', () => {
    const routes = routerRoutes();
    const a = loadApp();
    a.run("S.lang='en'");
    const reachable = new Set(['home', 'capture', 'enc', 'profile', 'chat', 'describe']); // tabs/header/capsule
    for (const [route, menu] of [['home', true], ['home', false], ['search', false], ['profile', false], ['help', false]]) {
      a.run(`S.route='${route}';S.menu=${menu};render()`);
      goTargets(a.html()).forEach(r => reachable.add(r));
    }
    /* static App.go/tab targets anywhere in shipped JS (contextual buttons etc.) */
    const src = read('app/app.js') + read('app/features.js');
    for (const m of src.matchAll(/App\.(?:go|tab)\(\\?'([a-z]+)\\?'\)/g)) reachable.add(m[1]);
    if (/App\.chat\(/.test(src)) reachable.add('chat');
    if (/App\.describe\(/.test(src)) reachable.add('describe');
    const orphans = [...routes].filter(r => !reachable.has(r) && !CONTEXTUAL.has(r));
    assert.deepStrictEqual(orphans, [], 'orphan routes (no nav/search/context path): ' + orphans.join(', '));
    console.log('   ', routes.size, 'router routes;', reachable.size, 'reachable;',
      [...CONTEXTUAL].filter(r => routes.has(r)).join('/'), 'contextual');
  });
  await ok('every navigation target in shipped JS is a real route (no dead buttons)', () => {
    const routes = routerRoutes();
    const src = read('app/app.js') + read('app/features.js');
    const targets = new Set([...src.matchAll(/App\.(?:go|tab)\(\\?'([a-z]+)\\?'\)/g)].map(m => m[1]));
    const dead = [...targets].filter(r => !routes.has(r));
    assert.deepStrictEqual(dead, [], 'go() targets with no route: ' + dead.join(', '));
  });
  await ok('no dead ends: every route view offers an onward action (shell chrome aside)', () => {
    const a = loadApp();
    a.run("S.lang='en';S.menu=false");
    const deadEnds = [];
    for (const r of ROUTES) {
      a.run(`S.route='${r}';render()`);
      if (!/onclick=|onchange=|href=/.test(a.html())) deadEnds.push(r);
    }
    /* pinned baseline: about/privacy are read-only trust pages reached via menu;
       the shell (tabs/header/back) still navigates. New dead ends fail here. */
    const fresh = deadEnds.filter(r => !['about', 'privacy'].includes(r));
    assert.deepStrictEqual(fresh, [], 'new dead-end routes: ' + fresh.join(', '));
    console.log('    view-level dead ends (shell chrome still present):', deadEnds.join(', ') || 'none');
  });
  await ok('contextual cross-links: compare/result next actions, search, chat name hits, continue', async () => {
    const a = loadApp({ fetch: async () => ({ ok: true, json: async () => ({ items: [] }) }) });
    a.run("S.lang='en';S.route='compare';render()");
    for (const s of ['App.chat(', "App.go('fieldtests')", 'App.shareCard()', 'App.discussType('])
      assert.ok(a.html().includes(s), 'compare next-action missing ' + s);
    a.run("S.route='search';render();App.uSearch('granite')");
    await new Promise(r => setTimeout(r, 30));
    assert.ok(a.html().includes('openRock') || a.html().includes('openMineral'), 'search -> encyclopedia entry');
    a.run("S.route='chat';S.chat.msgs=[{role:'ai',text:'This is Granite.',ts:1}];render()");
    assert.ok(/App\.open(Rock|Mineral)\(/.test(a.html()), 'chat answer -> encyclopedia entry');
    a.run("App.openMineral('quartz');S.route='home';render()");
    assert.ok(a.html().includes('Continue:'), 'home continue -> recent entry');
  });
  await ok('deep links: #route opens that route; unknown hash falls back home; gaps pinned', () => {
    const routes = routerRoutes();
    const gaps = [];
    for (const r of routes) {
      if (r === 'library' || r === 'regions' || r === 'result') continue; // redirect/state routes
      const a = loadApp({ hash: '#' + r });
      if (a.run('S.route') !== r) gaps.push(r);
    }
    const fresh = gaps.filter(r => !KNOWN_DEEP_LINK_GAPS.has(r));
    assert.deepStrictEqual(fresh, [], 'new deep-link gaps: ' + fresh.join(', '));
    assert.strictEqual(loadApp({ hash: '#bogus' }).run('S.route'), 'home');
    assert.strictEqual(loadApp({ hash: '#search' }).run('S.route'), 'search');
    console.log('    deep-link gaps (pinned):', gaps.join(', ') || 'none');
  });
  await ok('landing/app consistency: brand, encyclopedia, guide, app entry, language switch', () => {
    const landing = read('index.html'), shell = read('app/index.html');
    for (const s of ['href="enc/"', 'href="app/?open=1"', 'href="guide/"', 'manifest.webmanifest', 'id="langar"', 'id="langen"'])
      assert.ok(landing.includes(s), 'landing missing ' + s);
    assert.ok(landing.includes('Lithos'), 'landing brand');
    assert.ok(shell.includes('manifest.webmanifest') && shell.includes('Lithos'), 'app shell brand/manifest');
    /* footer: landing currently has none — pinned as a known gap, not asserted away.
       If a footer appears, this flips and docs/QA.md should be updated. */
    const hasFooter = /<footer/.test(landing);
    console.log('    landing <footer> present:', hasFooter, hasFooter ? '' : '(known gap: no footer nav/trust links)');
  });
  await ok('trust pages exist and say the honest thing (about/sources/accuracy/privacy/help)', () => {
    const a = loadApp();
    a.run("S.lang='en';S.route='about';render()");
    const about = a.html();
    assert.ok(/source/i.test(about), 'about mentions sources');
    assert.ok(/not laboratory|not a lab|estimate|probabilit/i.test(about), 'about accuracy honesty');
    a.run("S.route='privacy';render()");
    assert.ok(/device/i.test(a.html()), 'privacy explains on-device storage');
    a.run("S.route='help';render()");
    assert.ok(a.html().length > 1000, 'help/tour content');
    a.run("S.route='start';render()");
    assert.ok(a.html().length > 1000, 'start/tour content');
  });
  await ok('responsive + PWA metadata: viewport, theme, icons, shortcuts, standalone', () => {
    for (const f of ['index.html', 'app/index.html']) {
      const html = read(f);
      assert.ok(/<meta name="viewport"[^>]*width=device-width[^>]*initial-scale=1/.test(html), f + ' viewport');
      assert.ok(!/user-scalable\s*=\s*no/.test(html), f + ' zoom enabled');
    }
    assert.ok(/<meta name="theme-color"/.test(read('app/index.html')), 'theme-color');
    const m = JSON.parse(read('app/manifest.webmanifest'));
    assert.strictEqual(m.display, 'standalone');
    assert.ok(m.shortcuts && m.shortcuts.length >= 2, 'app shortcuts');
    assert.ok(m.icons.some(i => i.purpose === 'maskable'), 'maskable icon');
  });
  await ok('offline / update / error states are wired (SW, update offer, load failure, noscript)', () => {
    const shell = read('app/index.html');
    assert.ok(/update\.js/.test(shell) && /data-sw="sw\.js"/.test(shell), 'app SW registration via shared update.js');
    const upd = read('app/update.js');
    assert.ok(/serviceWorker\.register/.test(upd) && /updatefound/.test(upd), 'shared update mechanism registers + watches');
    assert.ok(/new version|version.*ready|تحديث/i.test(upd + shell), 'update-available offer');
    assert.ok(/did not finish loading/.test(shell) && /Try again/.test(shell), 'bilingual load-failure state');
    assert.ok(/<noscript>/.test(shell) && /<noscript>/.test(read('index.html')), 'noscript states');
    for (const f of ['sw.js', 'app/sw.js'])
      assert.ok(/offlinePage/.test(read(f)), f + ' offline fallback page');
    assert.ok(/app\/update\.js/.test(read('index.html')), 'landing SW registration via shared update.js');
  });
  finish();
})();
