/* Redesign contracts for "Living Strata" (final professional identity,
   prototypes/creative-leap), replacing the rejected museum A+B+C and bold
   colourful explorer looks: warm paper/ink, malachite/azurite/carnelian/
   sulfur mineral colours, soft shadows, many animated geological
   backgrounds (strata/aurora/crystal/lava/shimmer); dark = field mode;
   bottom nav of five with a prominent
   centre Identify, assistant in the layout (no floating capsule), top-bar
   search/language/account, at most two font families per language with
   @font-face files matching their family names, WCAG AA contrast computed
   from the design tokens, 44px touch targets, reduced-motion support.

   Written against the post-integration shell: exact hex choices inside a
   palette family are accepted (hue/lightness ranges), and token names may be
   the legacy set (--bg/--panel/--ink/--muted/--accent) or the prototype set
   (--bg/--surface/--ink/--muted/--primary/--on-primary). Strict where Ahmed's
   decision is strict: no #0E0B18 / #A231FD / purple gradients, light theme by
   default, no floating capsule element in the shell.
   On the pre-redesign baseline (b44387b) several suites below are EXPECTED to
   fail; they must pass after the coordinator's shell/nav integration.
   Run: node test/design.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ROOT, loadApp, runner } = require('./harness');
const { ok, finish } = runner('design');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const CSS = stripComments(read('app/app.css'));
const LANDING = stripComments(read('index.html'));
const APPHTML = stripComments(read('app/index.html'));
const APPJS = read('app/app.js');

/* ---------- colour helpers (hex / rgb() / hsl(), alpha ignored) ---------- */
function parseColor(v) {
  if (!v) return null;
  v = String(v).trim().toLowerCase();
  let m = v.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);
  if (m) return { r: +m[1], g: +m[2], b: +m[3] };
  m = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[ ,]+([\d.]+)%[ ,]+([\d.]+)%/);
  if (m) {
    const h = (+m[1] % 360) / 360, s = +m[2] / 100, l = +m[3] / 100;
    const f = n => { const k = (n + h * 12) % 12;
      return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return { r: f(0), g: f(8), b: f(4) };
  }
  if (v === 'white') return { r: 255, g: 255, b: 255 };
  if (v === 'black') return { r: 0, g: 0, b: 0 };
  return null;
}
function hsl(c) {
  const r = c.r / 255, g = c.g / 255, b = c.b / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}
function luminance(c) {
  const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const isPurple = c => { const x = hsl(c); return x.h >= 250 && x.h <= 320 && x.s >= 0.25; };

/* ---------- design tokens: :root merged under each [data-theme] block ---------- */
function tokenBlocks(css) {
  const blocks = { root: {}, light: {}, dark: {} };
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    if (!/:root|data-theme/.test(sel)) continue;
    /* only bare token blocks (:root / html[data-theme="x"]), not descendants */
    const bare = sel.split(',').every(part =>
      /^\s*(html|:root)?(\[data-theme=["']?(light|dark)["']?\])?\s*$/.test(part) && part.trim());
    if (!bare) continue;
    const theme = (sel.match(/data-theme=["']?(light|dark)/) || [])[1] || 'root';
    for (const decl of m[2].split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      const k = decl.slice(0, i).trim(), v = decl.slice(i + 1).trim();
      if (k.startsWith('--')) blocks[theme][k] = v;
    }
  }
  return blocks;
}
const BLOCKS = tokenBlocks(CSS);
function themeTokens(theme) {
  const merged = Object.assign({}, BLOCKS.root, BLOCKS[theme]);
  const resolve = (v, depth) => {
    if (v == null || depth > 8) return v;
    const m = String(v).match(/^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/);
    if (!m) return v;
    return resolve(m[1] in merged ? merged[m[1]] : (m[2] || '').trim(), depth + 1);
  };
  const out = {};
  for (const k of Object.keys(merged)) out[k] = resolve(merged[k], 0);
  return out;
}
const LIGHT = themeTokens('light');
const DARK = themeTokens('dark');
function pick(tokens, aliases, what, theme) {
  for (const a of aliases) if (a in tokens) {
    const c = parseColor(tokens[a]);
    assert.ok(c, theme + ' ' + what + ' token ' + a + ' is not a solid colour: ' + tokens[a]);
    return { name: a, value: tokens[a], color: c };
  }
  assert.fail(theme + ' theme has no ' + what + ' token (looked for ' + aliases.join(', ') + ')');
}
const ALIAS = {
  text: ['--ink', '--text', '--fg', '--foreground', '--on-bg', '--on-background', '--body-text'],
  muted: ['--muted', '--text-muted', '--muted-text', '--ink-muted', '--on-surface-variant'],
  bg: ['--bg', '--background', '--page', '--base'],
  surface: ['--surface', '--panel', '--card', '--panel2', '--surface2', '--surface-2', '--elevated'],
  primary: ['--primary', '--accent', '--brand', '--action'],
  onPrimary: ['--on-primary', '--on-accent', '--on-brand', '--primary-on']
};
function tokenColors(tokens) {
  return Object.entries(tokens).map(([k, v]) => ({ k, v, c: parseColor(v) })).filter(x => x.c);
}

(async () => {
  await ok('no purple: #0E0B18 / #A231FD / purple gradients absent from app.css, index.html, app/index.html', () => {
    for (const [name, src] of [['app/app.css', CSS], ['index.html', LANDING], ['app/index.html', APPHTML]]) {
      for (const hex of ['#0e0b18', '#a231fd'])
        assert.ok(!src.toLowerCase().includes(hex), name + ' still contains ' + hex.toUpperCase());
      for (const g of src.matchAll(/\b(?:linear|radial|conic)-gradient\(([^;{}]*)\)/gi)) {
        const stops = [...g[1].matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi)]
          .map(s => parseColor(s[0])).filter(Boolean);
        const bad = stops.filter(isPurple);
        assert.strictEqual(bad.length, 0,
          name + ' has a purple gradient stop in: ' + g[0].slice(0, 90));
      }
    }
  });

  await ok('default theme is light (living-strata paper) in app/index.html + index.html, no dark fallback in boot scripts', () => {
    for (const [name, src] of [['app/index.html', APPHTML], ['index.html', LANDING]]) {
      const html = src.match(/<html\b[^>]*>/i);
      assert.ok(html, name + ' has no <html> tag');
      assert.ok(/\bdata-theme=["']light["']/.test(html[0]),
        name + ' <html> must default to data-theme="light", got: ' + html[0]);
      for (const script of src.split(/<\/head>/i)[0].matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) { /* boot scripts only; body toggle legitimately names both themes */
        if (!/data-theme/.test(script[1])) continue;
        assert.ok(!/:\s*["']dark["']\s*[;)]/.test(script[1]) && !/\|\|\s*["']dark["']/.test(script[1]),
          name + ' boot script still falls back to dark: ' + script[1].slice(0, 140));
      }
    }
    const cur = APPJS.match(/function curTheme\(\)\s*\{([^}]*)\}/);
    if (cur) assert.ok(!/["']light["']\s*\?\s*["']light["']\s*:\s*["']dark["']/.test(cur[1]),
      'app.js curTheme() still defaults to dark: ' + cur[1].trim());
  });

  await ok('palette tokens: living-strata paper/ink/malachite/azurite/carnelian/sulfur, animated geological backgrounds, no rejected-design remnants', () => {
    const light = tokenColors(LIGHT), dark = tokenColors(DARK);
    const has = (list, pred) => list.some(x => pred(hsl(x.c)));
    assert.ok(has(light, x => x.l >= 0.85 && x.h >= 25 && x.h <= 60),
      'light theme has no warm paper token');
    assert.ok(has(light, x => x.h >= 140 && x.h <= 175 && x.s >= 0.45),
      'light theme has no malachite token');
    assert.ok(has(light, x => x.h >= 205 && x.h <= 235 && x.s >= 0.45),
      'light theme has no azurite token');
    assert.ok(has(light, x => x.h >= 8 && x.h <= 28 && x.s >= 0.45),
      'light theme has no carnelian token');
    assert.ok(has(light, x => x.h >= 36 && x.h <= 55 && x.s >= 0.7),
      'light theme has no sulfur token');
    assert.ok(has(dark, x => x.l <= 0.16), 'dark theme has no ink ground token');
    assert.ok(has(dark, x => x.h >= 140 && x.h <= 175 && x.s >= 0.45),
      'dark theme has no malachite token');
    for (const [name, src] of [['app/app.css', CSS], ['index.html', LANDING], ['app/index.html', APPHTML]])
      for (const hex of ['#0e5a52', '#9a521f', '#ffc531', '#ff8fb2'])
        assert.ok(!src.toLowerCase().includes(hex),
          name + ' still contains rejected-design ' + hex.toUpperCase());
    /* many live backgrounds: named keyframes + route variants + landing layers */
    for (const name of ['livingAurora', 'livingStrata', 'livingShimmer', 'livingPulse'])
      assert.ok(CSS.includes('@keyframes ' + name), 'app.css missing @keyframes ' + name);
    assert.ok(/body\[data-route="capture"\]/.test(CSS), 'identify route has no living-background variant');
    assert.ok(/body\[data-route="learn"\]/.test(CSS), 'learn route has no living-background variant');
    assert.ok(LANDING.includes('livingAurora') && LANDING.includes('livingStrata'),
      'landing has no animated geological background');
    const bg = read('app/bg.js');
    for (const cls of ['lbg-a', 'lbg-b', 'lbg-c'])
      assert.ok(bg.includes(cls) && CSS.includes('.' + cls),
        'living background layer ' + cls + ' not wired in bg.js + app.css');
    for (const [theme, tokens] of [['light', LIGHT], ['dark', DARK]]) {
      const p = pick(tokens, ALIAS.primary, 'primary', theme);
      assert.ok(!isPurple(p.color), theme + ' primary ' + p.name + ' is purple: ' + p.value);
      const bgc = pick(tokens, ALIAS.bg, 'background', theme);
      console.log('   ', theme, 'bg', bgc.value, 'primary', p.name, p.value);
    }
    const lbg = hsl(pick(LIGHT, ALIAS.bg, 'background', 'light').color);
    const dbg = hsl(pick(DARK, ALIAS.bg, 'background', 'dark').color);
    assert.ok(lbg.l > 0.85 && dbg.l < 0.2,
      'light bg must be paper-light and dark bg ink-dark (got L=' + lbg.l.toFixed(2) + ' / ' + dbg.l.toFixed(2) + ')');
  });

  await ok('bottom nav: exactly 5 items home/encyclopedia/centre-identify/workspace/my-samples', () => {
    const a = loadApp();
    const shell = a.document.body.innerHTML;
    const navs = [...shell.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g)].map(m => {
      const routes = [...m[1].matchAll(/data-route=["']([\w-]+)["']/g)].map(x => x[1]);
      return { html: m[1], routes: routes.length ? routes
        : [...m[1].matchAll(/App\.(?:tab|go)\(['"]([\w-]+)['"]\)/g)].map(x => x[1]) };
    });
    const bottom = navs.find(n => n.routes.includes('workspace') && n.routes.includes('mylib'));
    assert.ok(bottom, 'no nav contains workspace + mylib; navs found: ' +
      JSON.stringify(navs.map(n => n.routes)));
    assert.deepStrictEqual(bottom.routes, ['home', 'enc', 'capture', 'workspace', 'mylib'],
      'bottom nav order must be home, encyclopedia, identify (capture), workspace, my samples');
    const buttons = [...bottom.html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
    assert.strictEqual(buttons.length, 5, 'bottom nav must render 5 buttons, got ' + buttons.length);
    for (const b of buttons)
      assert.ok(b[2].replace(/<[^>]+>/g, '').trim() || /aria-label=["'][^"']+/.test(b[1]),
        'every bottom-nav item needs a visible or aria label: ' + b[0].slice(0, 90));
    assert.ok(/عرّف|تعريف|تعرّف|identify|capture/i.test(buttons[2][0]),
      'centre item must be labelled Identify: ' + buttons[2][0].slice(0, 120));
    /* prominent centre: a distinct class on the middle button, or CSS that
       singles out the third item / the capture route in the tab bar */
    const classes = buttons.map(b => ((b[1].match(/class=["']([^"']*)["']/) || [])[1] || '').split(/\s+/).filter(Boolean));
    const distinct = classes[2].some(c => classes.every((o, i) => i === 2 || !o.includes(c)));
    const cssProminent = /(nav\.tabs|\.tabs|\.bottomnav|\.tabbar)[^{]*(:nth-child\(\s*3\s*\)|\[data-route=["']?capture)/.test(CSS);
    assert.ok(distinct || cssProminent,
      'centre Identify must be prominent (distinct class or tab-bar CSS for item 3)');
  });

  await ok('shell: no floating capsule; assistant, universal search, language and account in the layout', () => {
    const a = loadApp();
    const shell = a.document.body.innerHTML;
    assert.ok(!/class=["'][^"']*\bcapsule\b/.test(shell),
      'shell still renders a capsule element (assistant must be in the layout, not floating)');
    assert.ok(!/\.capsule[^{]*\{[^}]*position:\s*fixed/.test(CSS),
      'app.css still styles .capsule as position:fixed');
    assert.ok(/App\.chat\(/.test(shell), 'shell has no assistant (App.chat) entry in the layout');
    assert.ok(/App\.(?:go|tab)\(['"]search['"]\)|data-route=["']search["']|aria-label=["'][^"']*(search|بحث)/i.test(shell),
      'shell has no universal-search entry in the top bar');
    assert.ok(/App\.lang\(/.test(shell), 'shell has no عربي/EN language toggle');
    assert.ok(/id=["']accbtn["']|['"](?:profile|signin)['"]|aria-label=["'][^"']*(account|sign in|الحساب|تسجيل الدخول)/i.test(shell),
      'shell has no account entry');
  });

  await ok('fonts: <=2 families per language in app.css, @font-face src matches the family name', () => {
    const faces = [...CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => {
      const fam = ((m[1].match(/font-family:\s*["']?([^;"']+)["']?/) || [])[1] || '').trim();
      const src = ((m[1].match(/url\(\s*["']?([^"')]+)["']?\s*\)/) || [])[1] || '').trim();
      return { fam, file: src.split('/').pop() || '' };
    });
    assert.ok(faces.length, 'no @font-face rules in app.css');
    const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const ARABIC = new Set(['almarai', 'elmessiri', 'plexarabic', 'ibmplexsansarabic', 'cairo',
      'tajawal', 'notokufiarabic', 'notonaskharabic', 'amiri', 'readexpro', 'rubikarabic']);
    const langOf = f => (ARABIC.has(norm(f.fam)) || /arabic|kufi|naskh/i.test(f.fam + ' ' + f.file))
      ? 'arabic' : 'latin';
    const byLang = { arabic: new Set(), latin: new Set() };
    for (const f of faces) byLang[langOf(f)].add(f.fam);
    for (const lang of ['arabic', 'latin']) {
      assert.ok(byLang[lang].size >= 1, 'no ' + lang + ' font family declared');
      assert.ok(byLang[lang].size <= 2,
        lang + ' uses ' + byLang[lang].size + ' families (max 2): ' + [...byLang[lang]].join(', '));
    }
    const ALIASES = { plexarabic: 'plex', ibmplexsansarabic: 'plex',
      alegreyasc: 'alegreya', alegreyasanssc: 'alegreya' };
    for (const f of faces) {
      let stem = ALIASES[norm(f.fam)] || norm(f.fam)
        .replace(/(arabic|sans|serif|display|text|sc)$/, '');
      assert.ok(stem && norm(f.file).includes(stem),
        '@font-face family "' + f.fam + '" is served by mismatched file ' + f.file);
    }
    console.log('    arabic:', [...byLang.arabic].join(', '), '| latin:', [...byLang.latin].join(', '));
  });

  await ok('contrast >= 4.5:1 for text/muted/primary token pairs in both themes', () => {
    for (const [theme, tokens] of [['light', LIGHT], ['dark', DARK]]) {
      const text = pick(tokens, ALIAS.text, 'main text', theme);
      const muted = pick(tokens, ALIAS.muted, 'muted text', theme);
      const bg = pick(tokens, ALIAS.bg, 'background', theme);
      const surface = pick(tokens, ALIAS.surface, 'surface', theme);
      const primary = pick(tokens, ALIAS.primary, 'primary', theme);
      const pairs = [
        ['text/bg', text, bg], ['text/surface', text, surface],
        ['muted/bg', muted, bg], ['muted/surface', muted, surface],
        ['primary/bg', primary, bg]
      ];
      const onName = ALIAS.onPrimary.find(a => a in tokens);
      if (onName) pairs.push(['on-primary/primary',
        { name: onName, value: tokens[onName], color: parseColor(tokens[onName]) }, primary]);
      for (const [label, fg, bgc] of pairs) {
        assert.ok(fg.color && bgc.color, theme + ' ' + label + ' is not a solid colour pair');
        const r = contrast(fg.color, bgc.color);
        assert.ok(r >= 4.5, theme + ' ' + label + ' (' + fg.name + ' ' + fg.value +
          ' on ' + bgc.name + ' ' + bgc.value + ') is ' + r.toFixed(2) + ':1 (< 4.5)');
      }
      console.log('   ', theme, pairs.map(([l, f, b]) =>
        l + ' ' + contrast(f.color, b.color).toFixed(2)).join(' · '));
    }
  });

  await ok('44px touch targets: tap token in use, or 44px rules for btn/chip/iconbtn/tab bar', () => {
    const tapName = ['--tap', '--tap-size', '--touch', '--touch-target', '--target-size']
      .find(n => n in LIGHT || n in DARK || n in BLOCKS.root);
    let tokenOK = false;
    if (tapName) {
      const v = parseFloat(LIGHT[tapName] || DARK[tapName] || BLOCKS.root[tapName]);
      tokenOK = v >= 44 && CSS.includes('var(' + tapName + ')');
    }
    const rules = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .map(m => ({ sel: m[1].trim(), body: m[2] }));
    const heightOK = body => {
      for (const m of body.matchAll(/(?:min-height|min-block-size|height)\s*:\s*([\d.]+)px/g))
        if (+m[1] >= 44) return true;
      const v = body.match(/(?:min-height|min-block-size|height)\s*:\s*var\((--[\w-]+)\)/);
      return !!(v && parseFloat(LIGHT[v[1]] || DARK[v[1]] || '') >= 44);
    };
    const needed = [
      ['.btn', s => /(^|[,\s])\.btn(?![\w-])/.test(s)],
      ['.chip', s => /(^|[,\s])\.chip(?![\w-])/.test(s)],
      ['.iconbtn', s => /(^|[,\s])\.iconbtn(?![\w-])/.test(s)],
      ['tab bar button', s => /(nav\.tabs|\.tabs|\.bottomnav|\.tabbar)[^{,]*\bbutton\b/.test(s)]
    ];
    const missing = needed.filter(([, test]) =>
      !rules.some(r => test(r.sel) && heightOK(r.body))).map(([n]) => n);
    assert.ok(tokenOK || missing.length === 0,
      'no 44px tap token in use and these lack a 44px rule: ' + missing.join(', '));
  });

  await ok('reduced motion: prefers-reduced-motion block stills animation/transition', () => {
    const idx = CSS.search(/@media[^{]*prefers-reduced-motion:\s*reduce/);
    assert.ok(idx >= 0, 'no @media (prefers-reduced-motion: reduce) rule in app.css');
    const chunk = CSS.slice(idx, idx + 3000);
    assert.ok(/(animation|transition)\s*:\s*none|animation-duration\s*:\s*0|transition-duration\s*:\s*0/.test(chunk),
      'reduced-motion block does not still animation/transition');
  });

  finish();
})();
