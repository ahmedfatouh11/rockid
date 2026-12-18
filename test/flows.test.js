/* Mocked AI + workspace flow expansion: timeout, offline, stop, regenerate,
   retry-without-duplication, no-key, and workspace role/moderation matrix
   (professor / TA / student x pin / hide / accept / report / comment),
   including hostile inputs (missing post, no workspace, empty fields).
   No network, no real key. Run: node test/flows.test.js */
'use strict';
const assert = require('assert');
const { loadApp, runner } = require('./harness');
const { ok, finish } = runner('flows');
const wait = ms => new Promise(r => setTimeout(r, ms));
const okReply = text => ({ ok: true, status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const msgs = a => JSON.parse(a.run('JSON.stringify(S.chat.msgs)'));

async function chatApp(fetch, opts) {
  const a = loadApp(Object.assign({ fetch }, opts || {}));
  a.run("S.lang='en';S.key='TEST';S.route='chat';render()");
  return a;
}

(async () => {
  await ok('AI timeout: AbortError surfaces the 60s message, question kept, retry offered', async () => {
    const a = await chatApp(async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; });
    a.run("App.chatChip('What is granite?')");
    await wait(60);
    assert.ok(/60 seconds/.test(a.run('S.chat.err')), a.run('S.chat.err'));
    assert.strictEqual(msgs(a).filter(m => m.role === 'me').length, 1);
    assert.strictEqual(a.run('S.chat.busy'), false);
    a.run('render()');
    assert.ok(a.html().includes('App.chatRetry()'), 'retry button after timeout');
  });
  await ok('AI offline: network failure while offline gives the offline message', async () => {
    const a = await chatApp(async () => { throw new Error('Failed to fetch'); }, { onLine: false });
    a.run("App.chatChip('What is granite?')");
    await wait(60);
    assert.ok(/No internet connection/.test(a.run('S.chat.err')), a.run('S.chat.err'));
    assert.strictEqual(msgs(a).length, 1, 'question kept, no phantom answer');
  });
  await ok('AI stop: Stop aborts the in-flight request and says so (not a timeout)', async () => {
    let signal = null;
    const a = await chatApp((url, opts) => new Promise((res, rej) => {
      signal = opts && opts.signal;
      if (signal) signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
    }));
    a.run("App.chatChip('Explain granite')");
    await wait(30);
    assert.strictEqual(a.run('S.chat.busy'), true);
    a.run('render()');
    assert.ok(a.html().includes('App.chatStop()'), 'Stop button while busy');
    a.run('App.chatStop()');
    await wait(60);
    assert.ok(/You stopped/.test(a.run('S.chat.err')), a.run('S.chat.err'));
    assert.strictEqual(a.run('S.chat.busy'), false);
  });
  await ok('AI regenerate: replaces the last answer, does not duplicate the question', async () => {
    let n = 0;
    const a = await chatApp(async url => /generativelanguage/.test(url) ? okReply('Answer ' + (++n)) : okReply('db')) ;
    a.run("App.chatChip('What is granite?')");
    await wait(60);
    assert.deepStrictEqual(msgs(a).map(m => m.text), ['What is granite?', 'Answer 1']);
    a.run('render()');
    assert.ok(a.html().includes('App.chatRegen()'), 'Regenerate button on last answer');
    a.run('App.chatRegen()');
    await wait(60);
    assert.deepStrictEqual(msgs(a).map(m => m.text), ['What is granite?', 'Answer 2']);
  });
  await ok('AI retry after error: same question sent once, answer appended once', async () => {
    let mode = 'fail';
    const a = await chatApp(async () => mode === 'fail'
      ? { ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid' } }) }
      : okReply('Recovered'));
    a.run("App.chatChip('What is granite?')");
    await wait(60);
    assert.ok(a.run('S.chat.err'));
    mode = 'ok';
    a.run('App.chatRetry()');
    await wait(60);
    assert.deepStrictEqual(msgs(a).map(m => m.text), ['What is granite?', 'Recovered']);
    assert.strictEqual(a.run('S.chat.err'), '');
  });
  await ok('AI no key: retry explains the missing key instead of calling the API', async () => {
    let calls = 0;
    const a = await chatApp(async url => { if (/generativelanguage/.test(url)) calls++; return okReply('x'); });
    a.run("S.key='';S.chat.msgs=[{role:'me',text:'Q',ts:1}];App.chatRetry()");
    await wait(30);
    assert.strictEqual(calls, 0);
    assert.ok(a.run('S.chat.err').length > 0);
  });

  /* ---------- workspace role / moderation matrix ---------- */
  function workspaceApp(role) {
    const a = loadApp();
    a.run("S.lang='en';S.route='workspace';render()");
    a.ctx.document.getElementById('ws-name').value = 'Course';
    a.ctx.document.getElementById('ws-role').value = role;
    a.run('App.wsCreate()');
    const set = (id, v) => { a.ctx.document.getElementById(id).value = v; };
    set('ws-title', 'Question'); set('ws-body', 'Body'); set('ws-tags', 'granite');
    a.run('App.wsPost(true)');
    const ws = () => JSON.parse(a.store.get('lithos.workspace.v1'));
    return { a, ws, pid: ws().spaces[0].posts[0].id, set };
  }
  await ok('workspace: professor and TA can pin + hide; student can do neither', () => {
    for (const role of ['professor', 'ta']) {
      const { a, ws, pid } = workspaceApp(role);
      assert.strictEqual(ws().spaces[0].posts[0].pinned, true, role + ' pin');
      a.run(`App.wsHide('${pid}')`);
      assert.strictEqual(ws().spaces[0].posts[0].hidden, true, role + ' hide');
    }
    const { a, ws, pid } = workspaceApp('student');
    assert.strictEqual(ws().spaces[0].posts[0].pinned, false, 'student pin must not stick');
    a.run(`App.wsHide('${pid}')`);
    assert.strictEqual(ws().spaces[0].posts[0].hidden, false, 'student hide must not stick');
  });
  await ok('workspace: accept rules — author or staff; report/comment open to all', () => {
    const { a, ws, pid, set } = workspaceApp('student');
    set('ws-c-' + pid, 'An answer');
    a.run(`App.wsComment('${pid}')`);
    a.run(`App.wsAccept('${pid}',0)`);              // own post: allowed
    assert.strictEqual(ws().spaces[0].posts[0].accepted, 0);
    a.run(`App.wsReport('${pid}')`);
    assert.strictEqual(ws().spaces[0].posts[0].reports, 1);
    /* a post that is not mine: student must not accept on it */
    const st = ws(); st.spaces[0].posts[0].mine = false; st.spaces[0].posts[0].accepted = -1;
    a.store.set('lithos.workspace.v1', JSON.stringify(st));
    a.run(`App.wsAccept('${pid}',0)`);
    assert.strictEqual(ws().spaces[0].posts[0].accepted, -1, 'student accepted on someone else\'s post');
  });
  await ok('workspace: hostile inputs are no-ops (missing post, bad index, empty fields, no workspace)', () => {
    const { a, ws, pid, set } = workspaceApp('professor');
    a.run("App.wsHide('nope');App.wsReport('nope');App.wsAccept('nope',0)");
    a.run(`App.wsAccept('${pid}',99);App.wsAccept('${pid}',-1)`);
    assert.strictEqual(ws().spaces[0].posts[0].accepted, -1);
    set('ws-title', '   '); set('ws-body', 'x'); a.run('App.wsPost(false)');
    set('ws-title', 'x'); set('ws-body', ''); a.run('App.wsPost(false)');
    assert.strictEqual(ws().spaces[0].posts.length, 1, 'empty post created');
    const bare = loadApp();
    bare.run("S.route='workspace';render();App.wsPost(true);App.wsHide('x');App.wsComment('x')");
    assert.ok(!bare.store.has('lithos.workspace.v1') ||
      JSON.parse(bare.store.get('lithos.workspace.v1')).spaces.length === 0);
  });
  await ok('workspace: join with unknown code explains what to do instead, does not crash', () => {
    const a = loadApp();
    a.run("S.lang='en';S.route='workspace';render()");
    a.ctx.document.getElementById('ws-code').value = 'ZZZZZZ';
    a.run('App.wsJoin()');
    assert.ok(/not on this device|ليس على جهازك/i.test(a.run('S.flash')), a.run('S.flash'));
  });
  finish();
})();
