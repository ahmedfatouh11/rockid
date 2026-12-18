/* Localization QA: AR/EN parity beyond key sets — placeholders, referenced keys,
   inline L(ar,en) pairs, raw-key leaks on every route, dir/lang, number/date formats,
   landing data-ar/data-en pairs, and data-label coverage floors.
   Run: node test/i18n.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, D, loadApp, ROUTES, runner } = require('./harness');
const { ok, finish } = runner('i18n');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('app/ui.js').replace('const UI', 'globalThis.UI'), ctx);
const UI = ctx.UI;
const placeholders = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');

(async () => {
  await ok('UI key parity, non-empty, placeholder parity, no untranslated copies', () => {
    assert.deepStrictEqual(Object.keys(UI.ar).sort(), Object.keys(UI.en).sort());
    const identical = [];
    for (const k of Object.keys(UI.en)) {
      assert.ok(UI.en[k].trim() && UI.ar[k].trim(), 'empty string: ' + k);
      assert.strictEqual(placeholders(UI.ar[k]), placeholders(UI.en[k]),
        'placeholder mismatch ' + k + ': ar {' + placeholders(UI.ar[k]) + '} en {' + placeholders(UI.en[k]) + '}');
      if (UI.ar[k] === UI.en[k]) identical.push(k);
    }
    /* only the brand + language names may be identical in both languages */
    assert.deepStrictEqual(identical.sort(), ['app', 'lang_ar', 'lang_en']);
    console.log('   ', Object.keys(UI.en).length, 'keys per language');
  });
  await ok('every t(key) referenced in app/features exists in both languages', () => {
    const src = read('app/app.js') + '\n' + read('app/features.js');
    const refs = new Set([...src.matchAll(/\bt\(\s*['"]([a-z][a-z0-9_]*)['"]/g)].map(m => m[1]));
    refs.delete('q_'); // dynamic t('q_' + prop): covered by the q_* keys existing below
    const missing = [...refs].filter(k => !(k in UI.en) || !(k in UI.ar));
    assert.deepStrictEqual(missing, [], 't() keys missing from UI: ' + missing.join(', '));
    for (const p of ['hardness','streak','lustre','acid','magnet','heft','fracture','sg','grain'])
      assert.ok(('q_' + p) in UI.en && ('q_' + p) in UI.ar, 'dynamic key q_' + p + ' missing');
    console.log('   ', refs.size, 'static t() keys referenced, all present');
  });
  await ok('inline L(ar, en) pairs: both sides present, Arabic side has Arabic, English side is not Arabic-only', () => {
    const src = read('app/app.js') + '\n' + read('app/features.js');
    /* string-literal pairs only; pairs built by concatenation are covered by route rendering */
    const pairs = [...src.matchAll(/\bL\(\s*(['"])((?:\\.|(?!\1).)*)\1\s*,\s*(['"])((?:\\.|(?!\3).)*)\3\s*\)/g)];
    assert.ok(pairs.length > 200, 'expected hundreds of L() pairs, found ' + pairs.length);
    const bad = []; let intentionalEmpty = 0;
    for (const m of pairs) {
      const arS = m[2], enS = m[4];
      if (!arS.trim() && /in Arabic for now/.test(enS)) intentionalEmpty++;
      else if (!arS.trim() || !enS.trim()) bad.push('empty side: ' + m[0].slice(0, 80));
      else if (!/[؀-ۿ]/.test(arS) && /[A-Za-z]{3,}/.test(arS) && arS !== enS)
        bad.push('Arabic side has no Arabic: ' + m[0].slice(0, 80));
      else if (/[؀-ۿ]/.test(enS) && !/[A-Za-z]/.test(enS))
        bad.push('English side is Arabic-only: ' + m[0].slice(0, 80));
    }
    assert.deepStrictEqual(bad.slice(0, 10), [], bad.length + ' bad L() pairs');
    assert.ok(intentionalEmpty <= 2, 'empty-side L() pairs grew: ' + intentionalEmpty);
    console.log('   ', pairs.length, 'literal L() pairs checked (' + intentionalEmpty + ' intentional Arabic-only notes)');
  });
  await ok('no raw keys / undefined / unfilled placeholders rendered on any route (AR+EN)', () => {
    const a = loadApp();
    const keys = new Set(Object.keys(UI.en));
    for (const lang of ['ar', 'en']) {
      a.run(`S.lang='${lang}';S.menu=true`);
      for (const r of ROUTES) {
        a.run(`S.route='${r}';render()`);
        const h = a.html();
        assert.ok(!h.includes('>undefined<') && !h.includes('[object Object]'), lang + '/' + r);
        assert.ok(!/\{[a-z]\}/.test(h), lang + '/' + r + ' unfilled placeholder');
        for (const m of h.matchAll(/>([a-z]+_[a-z0-9_]+)</g))
          assert.ok(!keys.has(m[1]), lang + '/' + r + ' renders raw key ' + m[1]);
      }
    }
  });
  await ok('dir/lang attributes follow the language on every route; chat textarea dir too', () => {
    const a = loadApp();
    for (const [lang, dir] of [['ar', 'rtl'], ['en', 'ltr']]) {
      a.run(`S.lang='${lang}'`);
      for (const r of ROUTES) {
        a.run(`S.route='${r}';render()`);
        assert.strictEqual(a.document.documentElement.lang, lang, r);
        assert.strictEqual(a.document.documentElement.dir, dir, r);
      }
      a.run("S.route='chat';render()");
      assert.ok(a.html().includes(`dir="${dir}"`), 'chat composer dir=' + dir);
    }
    /* shell + landing declare lang/dir before JS runs */
    assert.ok(/<html lang="ar" dir="rtl"/.test(read('app/index.html')), 'app shell lang/dir');
    assert.ok(/<html lang="(ar|en)" dir="(rtl|ltr)"/.test(read('index.html')), 'landing lang/dir');
  });
  await ok('number/date formatting sanity (fmt decimal separator, chatDay locale)', () => {
    const a = loadApp();
    a.run("S.lang='ar'");
    assert.strictEqual(a.run('fmt(6.5)'), '6٫5');
    a.run("S.lang='en'");
    assert.strictEqual(a.run('fmt(6.5)'), '6.5');
    const dayEn = a.run('chatDay(Date.UTC(2026,0,15))');
    assert.ok(/January/.test(dayEn), 'en date: ' + dayEn);
    a.run("S.lang='ar'");
    const dayAr = a.run('chatDay(Date.UTC(2026,0,15))');
    assert.ok(/[؀-ۿ]/.test(dayAr) && !/January/.test(dayAr), 'ar date: ' + dayAr);
  });
  await ok('landing data-ar/data-en pairs are complete and non-empty', () => {
    const html = read('index.html');
    const ars = [...html.matchAll(/data-ar="([^"]*)"/g)].map(m => m[1]);
    const ens = [...html.matchAll(/data-en="([^"]*)"/g)].map(m => m[1]);
    assert.strictEqual(ars.length, ens.length, 'data-ar ' + ars.length + ' vs data-en ' + ens.length);
    assert.ok(ars.length > 10, 'landing pairs found: ' + ars.length);
    assert.ok(ars.every(s => s.trim()) && ens.every(s => s.trim()), 'empty landing string');
    console.log('   ', ars.length, 'landing bilingual pairs');
  });
  await ok('data labels: every entry has AR+EN names; species Arabic-label floor holds', () => {
    const all = D.minerals.concat(D.tier2, D.rocks, D.rocks2);
    for (const e of all) assert.ok(e.ar && e.ar.trim() && e.en && e.en.trim(), 'missing name: ' + e.id);
    const species = JSON.parse(read('app/mineral_index.json')).items;
    const withAr = species.filter(s => s.ar && s.ar.trim()).length;
    console.log('    species with Arabic label:', withAr, '/', species.length);
    assert.ok(withAr >= 415, 'Arabic species labels regressed: ' + withAr + ' < 415 (baseline)');
  });
  finish();
})();
