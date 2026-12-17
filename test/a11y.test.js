/* Accessibility automated checks: rendered-DOM scan of every route in AR+EN
   (duplicate IDs, img alt, button/link names, form labels, ARIA references,
   heading order) + CSS assertions (focus styles, 44px targets, reduced motion,
   zoom) + token-driven contrast for both themes.
   Contrast reads the --tokens from app.css, so a design replacement is judged on
   its own palette: text tokens must reach WCAG AA 4.5:1 on bg/panel/panel2;
   --accent is a non-text/large/focus colour and must reach 3:1.
   Known heading debt is pinned in KNOWN_HEADING_DEBT: fixing a route means
   removing it there; a NEW route violating heading order fails the suite.
   Run: node test/a11y.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ROOT, loadApp, ROUTES, runner } = require('./harness');
const { ok, finish } = runner('a11y');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* routes whose first heading is not h1, or that skip a level (baseline d206f5b).
   chat renders no heading at all. Design replacement should clear this list. */
const KNOWN_HEADING_DEBT = new Set(['enc','rocks','identify','guided','kit','map','notebook',
  'about','describe','chat','tree','mylib','save',           // no h1 (start at h2 / none)
  'settings','compare','tools','start','help','search','fieldtests']);    // h1 -> h3 skip

function scanRoute(h) {
  const ids = [...h.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  const dup = [...new Set(ids.filter((v, i) => ids.indexOf(v) !== i))];
  const noAlt = [...h.matchAll(/<img\b[^>]*>/g)].map(m => m[0]).filter(t => !/\balt=/.test(t));
  const namelessBtn = [...h.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)]
    .filter(b => !/\b(aria-label|title)=/.test(b[0]) && !b[1].replace(/<[^>]+>/g, '').trim())
    .map(b => b[0].slice(0, 100));
  const namelessLink = [...h.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)]
    .filter(b => !/\b(aria-label|title)=/.test(b[0]) && !b[1].replace(/<[^>]+>/g, '').trim() && !/<img[^>]*alt="[^"]+"/.test(b[1]))
    .map(b => b[0].slice(0, 100));
  /* a field is labelled by aria-label, a <label for=id>, or a wrapping <label> */
  const labelFors = new Set([...h.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map(m => m[1]));
  const wrapped = new Set([...h.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)]
    .flatMap(m => [...m[1].matchAll(/<(?:input|select|textarea)\b[^>]*\bid="([^"]+)"/g)].map(x => x[1])));
  const wrappedTags = new Set([...h.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)]
    .flatMap(m => [...m[1].matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].map(x => x[0])));
  const unlabelled = [...h.matchAll(/<(input|select|textarea)\b[^>]*>/g)].map(m => m[0])
    .filter(t => !/type="(hidden|file)"/.test(t))
    .filter(t => {
      if (/\baria-label=/.test(t)) return false;
      const id = (t.match(/\bid="([^"]+)"/) || [])[1];
      return !(id && (labelFors.has(id) || wrapped.has(id))) && !wrappedTags.has(t);
    });
  const idSet = new Set(ids);
  const badAriaRef = [...h.matchAll(/aria-(?:labelledby|describedby|controls)="([^"]+)"/g)]
    .flatMap(m => m[1].split(/\s+/)).filter(x => x && !idSet.has(x));
  const heads = [...h.matchAll(/<h([1-6])[\s>]/g)].map(m => +m[1]);
  let headingDebt = heads.length === 0 || heads[0] !== 1 || heads.filter(x => x === 1).length !== 1;
  for (let i = 1; i < heads.length; i++) if (heads[i] > heads[i - 1] + 1) headingDebt = true;
  return { dup, noAlt, namelessBtn, namelessLink, unlabelled, badAriaRef, heads, headingDebt };
}

(async () => {
  await ok('all routes AR+EN: no duplicate IDs, img alt present, named buttons/links, labelled fields, valid ARIA refs', () => {
    const a = loadApp();
    for (const lang of ['ar', 'en']) {
      a.run(`S.lang='${lang}';S.menu=true`);
      for (const r of ROUTES) {
        a.run(`S.route='${r}';render()`);
        const s = scanRoute(a.html());
        const where = lang + '/' + r + ': ';
        assert.deepStrictEqual(s.dup, [], where + 'duplicate ids ' + s.dup);
        assert.deepStrictEqual(s.noAlt, [], where + 'img without alt ' + s.noAlt[0]);
        assert.deepStrictEqual(s.namelessBtn, [], where + 'nameless button ' + s.namelessBtn[0]);
        assert.deepStrictEqual(s.namelessLink, [], where + 'nameless link ' + s.namelessLink[0]);
        assert.deepStrictEqual(s.unlabelled, [], where + 'unlabelled field ' + s.unlabelled[0]);
        assert.deepStrictEqual(s.badAriaRef, [], where + 'aria ref to missing id ' + s.badAriaRef);
      }
    }
  });
  await ok('heading order: exactly one h1, no skipped levels (known debt pinned, no new debt)', () => {
    const a = loadApp();
    const debt = new Set();
    for (const lang of ['ar', 'en']) {
      a.run(`S.lang='${lang}';S.menu=false`);
      for (const r of ROUTES) {
        a.run(`S.route='${r}';render()`);
        if (scanRoute(a.html()).headingDebt) debt.add(r);
      }
    }
    const fresh = [...debt].filter(r => !KNOWN_HEADING_DEBT.has(r));
    assert.deepStrictEqual(fresh, [], 'new heading-order debt on: ' + fresh.join(', '));
    const fixed = [...KNOWN_HEADING_DEBT].filter(r => !debt.has(r));
    if (fixed.length) console.log('    heading debt fixed (remove from KNOWN_HEADING_DEBT):', fixed.join(', '));
    console.log('    heading debt routes:', [...debt].sort().join(', ') || 'none');
  });
  await ok('CSS: visible focus, 44px touch targets, reduced motion, zoom not disabled', () => {
    const css = read('app/app.css');
    assert.ok(/:focus-visible\{[^}]*outline:/.test(css), 'global :focus-visible outline missing');
    for (const sel of ['.btn', '.chip', '.iconbtn', 'nav.tabs button'])
      assert.ok(new RegExp(sel.replace('.', '\\.') + '[^{]*\\{[^}]*min-height:\\s*44px').test(css) ||
                new RegExp(sel.replace('.', '\\.') + '[^{]*\\{[^}]*height:\\s*44px').test(css),
        sel + ' lacks a 44px target rule');
    assert.ok(/@media \(prefers-reduced-motion:\s*reduce\)/.test(css), 'reduced-motion rules missing');
    for (const f of ['index.html', 'app/index.html']) {
      const html = read(f);
      assert.ok(!/user-scalable\s*=\s*no/.test(html) && !/maximum-scale\s*=\s*1(\.0)?["\s,]/.test(html),
        f + ' disables zoom');
      assert.ok(/<meta name="viewport"[^>]*width=device-width/.test(html), f + ' viewport meta');
    }
  });
  await ok('contrast: theme tokens meet WCAG AA (text 4.5:1, accent 3:1) in dark + light', () => {
    const css = read('app/app.css');
    const tokens = sel => {
      const m = css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}'));
      assert.ok(m, 'token block not found: ' + sel);
      const o = {};
      for (const d of m[1].split(';')) { const [k, v] = d.split(':').map(s => s && s.trim()); if (k && k.startsWith('--')) o[k] = v; }
      return o;
    };
    const dark = tokens(':root');
    const light = Object.assign({}, dark, tokens('[data-theme="light"]'));
    const lum = hex => {
      assert.ok(/^#[0-9a-f]{6}$/i.test(hex), 'token is not a hex colour: ' + hex);
      const f = i => { const v = parseInt(hex.substr(i, 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5);
    };
    const ratio = (a, b) => { const x = lum(a), y = lum(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    for (const [name, t] of [['dark', dark], ['light', light]]) {
      for (const fg of ['--ink', '--muted', '--accent2', '--ok', '--warn', '--bad'])
        for (const bg of ['--bg', '--panel', '--panel2']) {
          const r = ratio(t[fg], t[bg]);
          assert.ok(r >= 4.5, `${name} ${fg} on ${bg} is ${r.toFixed(2)}:1 (< 4.5 AA)`);
        }
      for (const bg of ['--bg', '--panel', '--panel2']) {
        const r = ratio(t['--accent'], t[bg]);
        assert.ok(r >= 3, `${name} --accent on ${bg} is ${r.toFixed(2)}:1 (< 3 non-text)`);
      }
      console.log('   ', name, 'ink/bg', ratio(t['--ink'], t['--bg']).toFixed(2),
        'muted/panel', ratio(t['--muted'], t['--panel']).toFixed(2),
        'accent/panel', ratio(t['--accent'], t['--panel']).toFixed(2));
    }
  });
  await ok('live regions / roles present where async state changes (chat, search count)', () => {
    const a = loadApp();
    a.run("S.lang='en';S.route='chat';S.chat.busy=true;render()");
    assert.ok(/role="status"/.test(a.html()) && /aria-live/.test(a.html()), 'chat busy live region');
    a.run("S.chat.busy=false;S.chat.err='x';render()");
    assert.ok(/role="alert"/.test(a.html()), 'chat error alert role');
    a.run("S.chat.err='';S.route='enc';render()");
    assert.ok(/aria-live|role="status"/.test(a.html()), 'library result count live region');
  });
  finish();
})();
