/* Lithos feature layer: compare, share/report, learn, workspace (local-first),
   field tests, tools, privacy dashboard, correction queue.
   Everything here runs on-device. The workspace is local-first until the backend
   schema in docs/workspace-schema.sql is approved and deployed by Ahmed. */
(function () {
  'use strict';
  var LS = { ws: 'lithos.workspace.v1', learn: 'lithos.learn.v1', corr: 'lithos.corrections.v1', prefs: 'lithos.prefs.v1' };
  function load(k, d) { try { var o = JSON.parse(localStorage.getItem(k) || 'null'); return o == null ? d : o; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function allTypes() { return MIN.map(function (o) { return { kind: 'm', o: o }; })
    .concat(ROCKS_ALL.map(function (o) { return { kind: 'r', o: o }; })); }
  function findType(id) { var t = allTypes().filter(function (x) { return x.o.id === id; })[0]; return t || null; }
  function typeOptions(sel) {
    return allTypes().slice().sort(function (a, b) { return nm(a.o).localeCompare(nm(b.o), ar() ? 'ar' : 'en'); })
      .map(function (x) { return '<option value="' + esc(x.o.id) + '"' + (x.o.id === sel ? ' selected' : '') + '>' +
        esc(nm(x.o)) + ' · ' + esc(ar() ? x.o.en : x.o.ar) + '</option>'; }).join('');
  }
  function speak(text, lang) {
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = lang || (ar() ? 'ar-EG' : 'en-GB');
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ---------- side-by-side comparison ---------- */
  function compareView() {
    var a = findType(S.cmpA) || allTypes()[0], b = findType(S.cmpB) || allTypes()[1];
    S.cmpA = a.o.id; S.cmpB = b.o.id;
    var rows = [
      [L('الصيغة', 'Formula'), a.o.formula, b.o.formula],
      [L('الصلابة', 'Hardness'), a.o.hMin != null ? a.o.hMin + '–' + a.o.hMax : '', b.o.hMin != null ? b.o.hMin + '–' + b.o.hMax : ''],
      [L('الوزن النوعي', 'Specific gravity'), a.o.sgMin != null ? a.o.sgMin + '–' + a.o.sgMax : '', b.o.sgMin != null ? b.o.sgMin + '–' + b.o.sgMax : ''],
      [L('المخدش', 'Streak'), (a.o.streak || []).join(' / '), (b.o.streak || []).join(' / ')],
      [L('اللمعان', 'Lustre'), (a.o.lustre || []).join(' / '), (b.o.lustre || []).join(' / ')],
      [L('البنية', 'Structure'), a.o.structure || '', b.o.structure || ''],
      [L('حجم الحبيبات', 'Grain'), a.o.grain || '', b.o.grain || ''],
      [L('الحمض', 'Acid'), a.o.acid || '', b.o.acid || ''],
      [L('الظل', 'Shade'), a.o.shade || '', b.o.shade || '']
    ].filter(function (r) { return r[1] || r[2]; });
    var decisive = rows.filter(function (r) { return r[1] && r[2] && String(r[1]) !== String(r[2]); });
    var test = decisive.length
      ? L('الاختبار الفاصل أولًا: ', 'Decisive test first: ') + decisive[0][0] + ' (' + decisive[0][1] + ' / ' + decisive[0][2] + ')'
      : L('لا فرق حاسم في البيانات المسجلة؛ يلزم اختبار ميداني أو مخبري.', 'No decisive difference in the recorded data; a field or lab test is needed.');
    var h = '<div class="grid"><section class="panel"><h1>' + esc(L('مقارنة جنبًا إلى جنب', 'Side-by-side comparison')) + '</h1>' +
      '<p class="small">' + esc(L('اختر نوعين لترى الفروق الحاسمة والاختبار الذي يفصل بينهما.', 'Pick two types to see the decisive differences and the test that separates them.')) + '</p>' +
      '<label class="f">' + esc(L('النوع الأول', 'First type')) + '</label><select onchange="App.cmpSet(\'A\',this.value)">' + typeOptions(S.cmpA) + '</select>' +
      '<label class="f">' + esc(L('النوع الثاني', 'Second type')) + '</label><select onchange="App.cmpSet(\'B\',this.value)">' + typeOptions(S.cmpB) + '</select>' +
      '<div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">' +
      '<button class="btn ghost sm" onclick="App.speakName(\'' + esc(a.o.id) + '\')">🔊 ' + esc(nm(a.o)) + '</button>' +
      '<button class="btn ghost sm" onclick="App.speakName(\'' + esc(b.o.id) + '\')">🔊 ' + esc(nm(b.o)) + '</button></div>' +
      '<table class="chattable" style="width:100%"><tr><td></td><td><b>' + esc(nm(a.o)) + '</b></td><td><b>' + esc(nm(b.o)) + '</b></td></tr>' +
      rows.map(function (r) {
        var diff = r[1] && r[2] && String(r[1]) !== String(r[2]);
        return '<tr' + (diff ? ' style="background:rgba(167,139,250,.14)"' : '') + '><td>' + esc(r[0]) + '</td><td>' +
          esc(r[1] || '—') + '</td><td>' + esc(r[2] || '—') + '</td></tr>';
      }).join('') + '</table>' +
      '<p><b>' + esc(test) + '</b></p>' +
      '<p class="small">' + esc(t('result_honest')) + '</p></section></div>';
    return h;
  }

  /* ---------- share card + PDF report ---------- */
  function resultSummary() {
    var R = S.rock || {}, name = '', alts = [];
    if (R.outcome === 'answer' && R.pool && R.pool[0]) name = rkName(R.pool[0].type);
    alts = (R.top3 || []).map(function (x) { return rkName(x); });
    if (!name && S.match && S.match.rocks && S.match.rocks[0]) {
      var o = ROCKS_ALL.filter(function (z) { return z.id === S.match.rocks[0].id; })[0];
      name = o ? nm(o) : S.match.rocks[0].id;
      alts = S.match.rocks.map(function (c) { var q = ROCKS_ALL.filter(function (z) { return z.id === c.id; })[0]; return q ? nm(q) : c.id; });
    }
    return { name: name || L('نتيجة تعرّف', 'Identification result'), alts: alts,
             date: new Date().toLocaleDateString(ar() ? 'ar-EG' : 'en-GB') };
  }
  function shareCard() {
    var r = resultSummary(), cv = document.createElement('canvas');
    cv.width = 1080; cv.height = 1350;
    var g = cv.getContext('2d');
    g.fillStyle = '#0E0B18'; g.fillRect(0, 0, 1080, 1350);
    g.fillStyle = '#A78BFA'; g.font = '700 44px system-ui'; g.fillText('Lithos', 64, 96);
    g.fillStyle = '#F2F2F5'; g.font = '800 84px system-ui';
    g.fillText(r.name.slice(0, 26), 64, 300);
    g.font = '400 40px system-ui'; g.fillStyle = '#C9C9D4';
    g.fillText(L('أقرب الاحتمالات: ', 'Closest candidates: ') + r.alts.join(' · '), 64, 400);
    g.fillText(r.date, 64, 480);
    g.font = '400 34px system-ui';
    g.fillText(L('تقدير من صورة، لا نتيجة مخبرية. أكّده بالاختبارات الميدانية.',
                 'An estimate from a photo, not a lab result. Confirm with field tests.'), 64, 1240);
    var done = function (blob) {
      var file = new File([blob], 'lithos-result.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Lithos: ' + r.name }).catch(function () {});
      } else {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'lithos-result.png'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      }
    };
    var draw = function () { cv.toBlob(done, 'image/png'); };
    if (S.photo) {
      var img = new Image();
      img.onload = function () { g.drawImage(img, 64, 540, 952, 560); draw(); };
      img.onerror = draw; img.src = S.photo;
    } else draw();
  }
  function pdfReport() {
    var r = resultSummary();
    var w = window.open('', '_blank');
    if (!w) return;
    w.document.write('<!doctype html><meta charset="utf-8"><title>Lithos report</title>' +
      '<body style="font:16px/1.7 system-ui;max-width:720px;margin:40px auto;padding:0 20px" dir="' + (ar() ? 'rtl' : 'ltr') + '">' +
      '<h1>Lithos: ' + esc(r.name) + '</h1><p>' + esc(r.date) + '</p>' +
      (S.photo ? '<img src="' + S.photo + '" style="max-width:100%;border-radius:12px">' : '') +
      '<p><b>' + esc(L('أقرب الاحتمالات', 'Closest candidates')) + ':</b> ' + esc(r.alts.join(' · ')) + '</p>' +
      '<p>' + esc(t('result_honest')) + '</p>' +
      '<p>' + esc(L('الاختبارات المقترحة للتأكيد: الصلابة، المخدش، المغناطيس، والحمض فقط عند الأمان والحاجة.',
                    'Suggested confirmation tests: hardness, streak, magnet, and acid only where safe and needed.')) + '</p>' +
      '<script>onload=function(){setTimeout(function(){print()},300)}<\/script></body>');
    w.document.close();
  }

  /* ---------- correction queue (opt-in, local until a backend endpoint exists) ---------- */
  function correctionView() {
    var q = load(LS.corr, []);
    return '<div class="grid"><section class="panel"><h1>' + esc(L('تصحيح النتيجة', 'Correct this result')) + '</h1>' +
      '<p class="small">' + esc(L('اختياري تمامًا. يُحفظ التصحيح على جهازك في قائمة انتظار، ولا يُرسل إلى أي مكان حتى يتوفر خادم وتوافق على الإرسال. لا تُرفع صورتك.',
        'Fully optional. The correction is queued on your device and sent nowhere until a server exists and you agree to send it. Your photo is not uploaded.')) + '</p>' +
      '<label class="f">' + esc(L('النوع الصحيح', 'Correct type')) + '</label><select id="corr-type">' + typeOptions('') + '</select>' +
      '<label class="f">' + esc(L('ملاحظة (اختياري)', 'Note (optional)')) + '</label>' +
      '<textarea id="corr-note" rows="3" style="width:100%"></textarea>' +
      '<label class="small"><input type="checkbox" id="corr-consent"> ' +
      esc(L('أوافق على حفظ هذا التصحيح لتحسين النموذج لاحقًا', 'I agree to keep this correction to improve the model later')) + '</label>' +
      '<div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.corrSave()">' + esc(L('احفظ التصحيح', 'Save correction')) + '</button>' +
      (q.length ? '<button class="btn ghost" onclick="App.corrExport()">' +
        esc(L('تصدير القائمة (' + q.length + ')', 'Export queue (' + q.length + ')')) + '</button>' : '') +
      '</div>' + (S.flash ? '<p class="small" role="status">' + esc(S.flash) + '</p>' : '') +
      '</section></div>';
  }

  /* ---------- learn mode ---------- */
  function learnState() { return load(LS.learn, { score: 0, total: 0, streak: 0, day: '', dailyDone: false }); }
  function quizQuestion() {
    if (S.quiz && !S.quiz.answered) return S.quiz;
    var pool = MIN.filter(function (m) { return m.hMin != null; });
    var seed = Math.floor(Math.random() * pool.length);
    var m = pool[seed];
    var kind = Math.random() < 0.5 ? 'hardness' : 'formula';
    var opts = [m];
    while (opts.length < 4) { var c = pool[Math.floor(Math.random() * pool.length)]; if (opts.indexOf(c) < 0) opts.push(c); }
    opts.sort(function () { return Math.random() - 0.5; });
    S.quiz = { id: m.id, kind: kind, opts: opts.map(function (o) { return o.id; }), answered: false, pick: null };
    return S.quiz;
  }
  function learnView() {
    var st = learnState(), q = quizQuestion();
    var m = MIN.filter(function (x) { return x.id === q.id; })[0];
    var prompt = q.kind === 'hardness'
      ? L('ما صلابة ', 'What is the hardness of ') + nm(m) + ' (' + (ar() ? m.en : m.ar) + ')؟'
      : L('ما صيغة ', 'What is the formula of ') + nm(m) + ' (' + (ar() ? m.en : m.ar) + ')؟';
    var label = function (o) { return q.kind === 'hardness' ? (o.hMin + (o.hMax !== o.hMin ? '–' + o.hMax : '')) : (o.formula || '—'); };
    var h = '<div class="grid"><section class="panel"><h1>' + esc(L('تعلّم واختبر نفسك', 'Learn and test yourself')) + '</h1>' +
      '<p class="small">' + esc(L('النتيجة: ' + st.score + ' من ' + st.total + ' · سلسلة صحيحة: ' + st.streak,
        'Score: ' + st.score + ' of ' + st.total + ' · streak: ' + st.streak)) + '</p>' +
      '<h2>' + esc(prompt) + '</h2><div class="chips">';
    q.opts.forEach(function (id) {
      var o = MIN.filter(function (x) { return x.id === id; })[0];
      var cls = 'chip' + (q.answered && id === q.id ? ' on' : '');
      h += '<button class="' + cls + '" onclick="App.quizPick(\'' + id + '\')">' + esc(label(o)) + '</button>';
    });
    h += '</div>';
    if (q.answered) {
      h += '<p role="status">' + esc(q.pick === q.id
        ? L('صحيح. ', 'Correct. ') + nm(m) + ': ' + label(m)
        : L('ليس تمامًا. الصحيح: ', 'Not quite. Correct: ') + nm(m) + ': ' + label(m)) + '</p>' +
        '<button class="btn" onclick="App.quizNext()">' + esc(L('السؤال التالي', 'Next question')) + '</button>';
    }
    h += '<p class="small">' + esc(L('تحدي اليوم: أكمل ٥ أسئلة. المسارات والمستويات الكاملة في خطة التطوير.',
      'Daily challenge: finish 5 questions. Full level paths are on the roadmap.')) + '</p></section></div>';
    return h;
  }

  /* ---------- guided field tests ---------- */
  function fieldTestsView() {
    var tests = [
      [L('الصلابة', 'Hardness'), L('ظفرك ≈ ٢٫٥، عملة نحاسية ≈ ٣، نصل سكين/زجاج ≈ ٥٫٥. اخدش في مكان غير ظاهر وبضغط خفيف.',
        'Fingernail ≈ 2.5, copper coin ≈ 3, knife blade/glass ≈ 5.5. Scratch an inconspicuous spot, lightly.')],
      [L('المخدش', 'Streak'), L('مرّر العينة على بورسلين غير مزجج ولاحظ لون المسحوق، لا لون العينة.',
        'Rub on unglazed porcelain; note the powder colour, not the specimen colour.')],
      [L('المغناطيس', 'Magnet'), L('قرّب مغناطيسًا صغيرًا: الانجذاب القوي يدل غالبًا على الماجنيتيت.',
        'Bring a small magnet close: strong attraction usually means magnetite.')],
      [L('الحمض — بحذر', 'Acid — with care'), L('فقط بحمض مخفف، قفازات ونظارة، قطرة واحدة، ولا تجرّبه على عينات مجهولة أو في مكان مغلق. الفوران يدل على كربونات.',
        'Dilute acid only, gloves and eye protection, one drop, never on unknown samples or indoors. Fizzing means carbonate.')],
      [L('السلامة أولًا', 'Safety first'), L('لا تتذوق أي عينة، واغسل يديك بعد التعامل مع معادن مجهولة، وتجنب استنشاق الغبار عند الخدش.',
        'Never taste a sample, wash hands after unknown minerals, avoid breathing dust when scratching.')]
    ];
    return '<div class="grid"><section class="panel"><h1>' + esc(L('اختبارات ميدانية موجّهة', 'Guided field tests')) + '</h1>' +
      tests.map(function (x) { return '<h3>' + esc(x[0]) + '</h3><p>' + esc(x[1]) + '</p>'; }).join('') +
      '<button class="btn" onclick="App.go(\'identify\')">' + esc(L('سجّل اختباراتك وقارن', 'Record your tests and compare')) + '</button>' +
      '</section></div>';
  }

  /* ---------- tools: scale/grain, labels, backup, region, accessibility ---------- */
  function toolsView() {
    var p = load(LS.prefs, {});
    return '<div class="grid"><section class="panel"><h1>' + esc(L('أدوات الحقل والمعمل', 'Field and lab tools')) + '</h1>' +
      '<h3>' + esc(L('مقياس وحجم الحبيبات', 'Scale and grain size')) + '</h3>' +
      '<p class="small">' + esc(L('ضع بطاقة بنكية (عرضها ٨٥٫٦ مم) بجانب العينة في الصورة كمقياس. أدخل حجم أكبر حبيبة بالمليمتر:',
        'Put a bank card (85.6 mm wide) beside the specimen as scale. Enter the largest grain size in mm:')) + '</p>' +
      '<input id="grain-mm" type="number" step="0.1" min="0" inputmode="decimal" style="width:140px"> ' +
      '<button class="btn ghost sm" onclick="App.grainClass()">' + esc(L('صنّف', 'Classify')) + '</button>' +
      '<p id="grain-out" role="status"></p>' +
      '<h3>' + esc(L('السياق الجيولوجي (اختياري)', 'Geological context (optional)')) + '</h3>' +
      '<p class="small">' + esc(L('اختيار المنطقة تلميح فقط ولا يغيّر النتيجة تلقائيًا؛ الاحتمالات تظل كما هي حتى يتوفر نموذج مُعاير بالمنطقة.',
        'Region is a hint only and does not change results automatically, until a region-calibrated model exists.')) + '</p>' +
      '<select onchange="App.regionSet(this.value)">' +
      ['', 'Egypt', 'Arabian Peninsula', 'North Africa', 'Europe', 'Other'].map(function (r) {
        return '<option value="' + r + '"' + (p.region === r ? ' selected' : '') + '>' + esc(r || L('بدون منطقة', 'No region')) + '</option>';
      }).join('') + '</select>' +
      '<h3>' + esc(L('نسخ احتياطي واستعادة', 'Backup and restore')) + '</h3>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn ghost sm" onclick="App.backupExport()">' + esc(L('تصدير نسخة', 'Export backup')) + '</button>' +
      '<label class="btn ghost sm"><input type="file" accept="application/json" class="vh" onchange="App.backupImport(this)">' +
      esc(L('استعادة نسخة', 'Restore backup')) + '</label></div>' +
      '<h3>' + esc(L('إمكانية الوصول في الحقل', 'Field accessibility')) + '</h3>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn ghost sm" aria-pressed="' + !!p.bigText + '" onclick="App.prefToggle(\'bigText\')">' + esc(L('نص أكبر', 'Large text')) + '</button>' +
      '<button class="btn ghost sm" aria-pressed="' + !!p.cvd + '" onclick="App.prefToggle(\'cvd\')">' + esc(L('ألوان آمنة لعمى الألوان', 'Colour-vision-safe')) + '</button>' +
      '<button class="btn ghost sm" onclick="App.speakName(\'granite\')">' + esc(L('نطق مثال', 'Pronunciation example')) + '</button></div>' +
      '<p class="small">' + esc(L('الأحافير والأحجار الكريمة: الصورة وحدها لا تحسم؛ يلزم تأكيد مخبري متخصص.',
        'Fossils and gemstones: a photo alone cannot settle them; specialist lab confirmation is required.')) + '</p>' +
      '</section></div>';
  }

  /* ---------- privacy dashboard ---------- */
  function privacyView() {
    var keys = [];
    try { for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); } catch (e) {}
    var rows = keys.filter(function (k) { return /rockid|lithos/.test(k); }).map(function (k) {
      var v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) {}
      return '<tr><td>' + esc(k) + '</td><td>' + Math.round(v.length / 102.4) / 10 + ' KB</td></tr>';
    }).join('');
    return '<div class="grid"><section class="panel"><h1>' + esc(L('الخصوصية وبياناتي', 'Privacy and my data')) + '</h1>' +
      '<p>' + esc(t('settings_privacy')) + '</p>' +
      '<table class="chattable" style="width:100%">' + (rows || '<tr><td>—</td></tr>') + '</table>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn ghost sm" onclick="App.backupExport()">' + esc(L('تصدير بياناتي', 'Export my data')) + '</button>' +
      '<button class="btn ghost sm" onclick="App.deleteLocal()">' + esc(L('حذف بيانات هذا الجهاز', 'Delete this device\'s data')) + '</button></div>' +
      '<p class="small">' + esc(L('الحذف هنا يمسح ما على هذا الجهاز فقط؛ حذف الحساب من الخادم يحتاج تسجيل الدخول وطلبًا منفصلًا.',
        'Delete here clears this device only; server account deletion needs sign-in and a separate request.')) + '</p>' +
      (S.flash ? '<p class="small" role="status">' + esc(S.flash) + '</p>' : '') +
      '</section></div>';
  }

  /* ---------- workspace (local-first) ---------- */
  function wsState() { return load(LS.ws, { spaces: [], active: null }); }
  function wsSave(st) { save(LS.ws, st); }
  function workspaceView() {
    var st = wsState();
    var active = st.spaces.filter(function (x) { return x.id === st.active; })[0];
    var h = '<div class="grid"><section class="panel"><h1>' + esc(L('مساحة النقاش', 'Discussion workspace')) + '</h1>' +
      '<p class="small">' + esc(L('للطلاب والدكاترة والمعيدين — ولأي مجموعة تتعلم معًا. هذه النسخة تعمل على جهازك الآن؛ المزامنة بين الأجهزة تحتاج تفعيل الخادم (انظر CHANGES.md).',
        'For students, professors and TAs — and any group learning together. This version works on your device now; cross-device sync needs the backend activated (see CHANGES.md).')) + '</p>';
    if (!active) {
      h += '<label class="f">' + esc(L('اسم المساحة / المقرر', 'Workspace / course name')) + '</label>' +
        '<input id="ws-name" style="width:100%" placeholder="' + esc(L('مثال: صخور نارية — الفرقة الثانية', 'e.g. Igneous rocks — year 2')) + '">' +
        '<label class="f">' + esc(L('دورك', 'Your role')) + '</label><select id="ws-role">' +
        '<option value="professor">' + esc(L('دكتور', 'Professor')) + '</option>' +
        '<option value="ta">' + esc(L('معيد', 'Teaching assistant')) + '</option>' +
        '<option value="student">' + esc(L('طالب', 'Student')) + '</option></select>' +
        '<div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap">' +
        '<button class="btn" onclick="App.wsCreate()">' + esc(L('إنشاء مساحة', 'Create workspace')) + '</button></div>' +
        '<label class="f">' + esc(L('أو انضم بكود دعوة', 'Or join with an invite code')) + '</label>' +
        '<input id="ws-code" style="width:180px" autocomplete="off"> ' +
        '<button class="btn ghost sm" onclick="App.wsJoin()">' + esc(L('انضم', 'Join')) + '</button>';
      if (st.spaces.length) h += '<h3>' + esc(L('مساحاتك', 'Your workspaces')) + '</h3><div class="chips">' +
        st.spaces.map(function (x) { return '<button class="chip" onclick="App.wsOpen(\'' + x.id + '\')">' + esc(x.name) + '</button>'; }).join('') + '</div>';
      return h + '</section></div>';
    }
    var q = (S.wsQ || '').toLowerCase();
    var posts = active.posts.filter(function (p) {
      return !p.hidden && (!q || (p.title + ' ' + p.body + ' ' + (p.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { return (b.pinned - a.pinned) || (b.ts - a.ts); });
    h += '<h2>' + esc(active.name) + '</h2>' +
      '<p class="small">' + esc(L('كود الدعوة: ', 'Invite code: ')) + '<b dir="ltr">' + esc(active.code) + '</b> · ' +
      esc(L('دورك: ', 'Your role: ')) + esc(active.role) + ' · ' +
      esc(L('الأعضاء: ', 'Members: ')) + active.members.length + '</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn ghost sm" onclick="App.wsShare()">' + esc(L('مشاركة الدعوة', 'Share invite')) + '</button>' +
      '<button class="btn ghost sm" onclick="App.wsLeave()">' + esc(L('كل المساحات', 'All workspaces')) + '</button></div>' +
      '<input type="search" aria-label="' + esc(L('ابحث في النقاشات', 'Search discussions')) + '" placeholder="' +
      esc(L('ابحث بموضوع أو نوع صخر…', 'Search by topic or rock type…')) + '" value="' + esc(S.wsQ || '') +
      '" oninput="App.wsSearch(this.value)" style="width:100%;margin-top:12px">' +
      '<label class="f">' + esc(L('منشور جديد', 'New post')) + '</label>' +
      '<input id="ws-title" style="width:100%" placeholder="' + esc(L('العنوان', 'Title')) + '">' +
      '<textarea id="ws-body" rows="3" style="width:100%" placeholder="' +
      esc(L('سؤال أو ملاحظة… يمكنك ذكر نوع الصخر أو إرفاق نتيجة تعرّف من شاشة النتيجة لاحقًا', 'A question or note…')) + '"></textarea>' +
      '<input id="ws-tags" style="width:100%" placeholder="' + esc(L('وسوم مفصولة بفواصل', 'Tags, comma separated')) + '">' +
      '<div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.wsPost(false)">' + esc(L('نشر', 'Post')) + '</button>' +
      ((active.role === 'professor' || active.role === 'ta')
        ? '<button class="btn ghost" onclick="App.wsPost(true)">' + esc(L('إعلان مثبّت', 'Pinned announcement')) + '</button>' : '') +
      '</div>';
    if (!posts.length) h += '<p class="small" role="status">' + esc(L('لا منشورات بعد. ابدأ بسؤال.', 'No posts yet. Start with a question.')) + '</p>';
    posts.forEach(function (p) {
      h += '<article class="panel" style="margin-top:12px"><h3>' + (p.pinned ? '📌 ' : '') + esc(p.title) + '</h3>' +
        '<p>' + esc(p.body) + '</p>' +
        ((p.tags || []).length ? '<p class="small">' + p.tags.map(function (t) { return '#' + esc(t); }).join(' ') + '</p>' : '') +
        (p.comments || []).map(function (c, ci) {
          return '<p class="small" style="border-inline-start:3px solid var(--line);padding-inline-start:10px">' +
            (p.accepted === ci ? '✅ ' : '') + esc(c.body) +
            ((active.role !== 'student' || p.mine) && p.accepted !== ci
              ? ' <button class="btn ghost sm" onclick="App.wsAccept(\'' + p.id + '\',' + ci + ')">' +
                esc(L('أفضل إجابة', 'Best answer')) + '</button>' : '') + '</p>';
        }).join('') +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
        '<input id="ws-c-' + p.id + '" style="flex:1;min-width:160px" placeholder="' + esc(L('رد…', 'Reply…')) + '">' +
        '<button class="btn ghost sm" onclick="App.wsComment(\'' + p.id + '\')">' + esc(L('رد', 'Reply')) + '</button>' +
        '<button class="btn ghost sm" onclick="App.wsReport(\'' + p.id + '\')">' + esc(L('إبلاغ', 'Report')) + '</button>' +
        (active.role !== 'student' ? '<button class="btn ghost sm" onclick="App.wsHide(\'' + p.id + '\')">' +
          esc(L('إخفاء', 'Hide')) + '</button>' : '') +
        '</div></article>';
    });
    h += '<p class="small">' + esc(L('قواعد المساحة: احترام، لا بيانات شخصية، صور العينات فقط بموافقة صاحبها، والمشرف يستطيع الإخفاء والحذف.',
      'Workspace rules: be respectful, no personal data, specimen photos only with the owner\'s consent; moderators can hide and remove.')) + '</p>';
    return h + '</section></div>';
  }

  /* ---------- onboarding, goals, help, discovery ---------- */
  var GOALS = [
    ['student', 'طالب جامعي', 'University student', 'learn'],
    ['professor', 'دكتور / معيد', 'Professor / TA', 'workspace'],
    ['geologist', 'جيولوجي محترف', 'Professional geologist', 'compare'],
    ['exploration', 'استكشاف ميداني', 'Field exploration', 'tools'],
    ['researcher', 'باحث / مختبر', 'Researcher / lab', 'compare'],
    ['hobbyist', 'هاوي / جامع عينات', 'Hobbyist / collector', 'learn'],
    ['public', 'فضول عام', 'Just curious', 'capture']
  ];
  function startView() {
    var p = load(LS.prefs, {});
    var demo = (typeof RPHOTOS !== 'undefined' && RPHOTOS.gabbro) || '';
    var h = '<div class="grid"><section class="panel"><h1>' +
      esc(L('أهلًا بك في Lithos', 'Welcome to Lithos')) + '</h1>' +
      '<p>' + esc(L('صوّر صخرة أو معدنًا، وسيقارن التطبيق صورتك بالمكتبة على جهازك، ويعطيك أقرب الاحتمالات واختبار التأكيد التالي. كل الميزات متاحة للجميع؛ اختيار هدفك يرتّب الاختصارات فقط.',
        'Photograph a rock or mineral; the app compares it with the library on your device and gives the closest candidates plus the next confirmation test. Every feature is open to everyone; your goal only orders shortcuts.')) + '</p>' +
      '<ol class="homesteps" style="justify-content:flex-start">' +
      '<li><b>1</b><span>' + esc(L('صوّر في ضوء النهار', 'Photograph in daylight')) + '</span></li>' +
      '<li><b>2</b><span>' + esc(L('أجب عن أسئلة قصيرة', 'Answer short questions')) + '</span></li>' +
      '<li><b>3</b><span>' + esc(L('أكّد باختبار ميداني', 'Confirm with a field test')) + '</span></li></ol>' +
      '<h3>' + esc(L('ما هدفك؟ (يمكن تغييره أي وقت)', 'What is your goal? (change anytime)')) + '</h3><div class="chips">' +
      GOALS.map(function (g) {
        return '<button class="chip' + (p.goal === g[0] ? ' on' : '') + '" aria-pressed="' + (p.goal === g[0]) +
          '" onclick="App.goalSet(\'' + g[0] + '\')">' + esc(L(g[1], g[2])) + '</button>';
      }).join('') + '</div>' +
      (demo ? '<h3>' + esc(L('مثال تجريبي', 'Try a demo')) + '</h3>' +
        '<img class="shot" src="' + esc(demo) + '" alt="' + esc(L('عينة جابرو من المكتبة', 'A gabbro sample from the library')) + '">' +
        '<p class="small">' + esc(L('هذه عينة جابرو (gabbro): صخر ناري خشن الحبيبات. جرّب التعرّف على صورتك أنت الآن.',
          'This is gabbro: a coarse-grained igneous rock. Now try identifying your own photo.')) + '</p>' : '') +
      '<div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.onboardDone(\'capture\')">' + esc(L('ابدأ بصورة', 'Start with a photo')) + '</button>' +
      '<button class="btn ghost" onclick="App.onboardDone(\'enc\')">' + esc(L('تصفح الموسوعة', 'Browse the encyclopedia')) + '</button>' +
      '<button class="btn ghost" onclick="App.onboardDone(\'home\')">' + esc(L('تخطي', 'Skip')) + '</button></div>' +
      '</section></div>';
    return h;
  }
  function helpView() {
    var items = [
      [L('التعرّف من صورة', 'Identify from a photo'), L('من الرئيسية: صوّر أو اختر من المعرض، ثم أجب عن الأسئلة. النتيجة تقدير مع بدائل، والاختبار الميداني يؤكد.', 'From Home: photograph or pick from gallery, then answer the questions. The result is an estimate with alternatives; the field test confirms.')],
      [L('الموسوعة والفهرس', 'Encyclopedia and index'), L('٢٧٧ مادة بمصادرها، وفهرس ٦٣٢٨ نوعًا معدنيًا بالأسماء والصيغ. ابحث بالعربي أو الإنجليزي.', '277 sourced entries and a 6,328-species index of names and formulas. Search in Arabic or English.')],
      [L('المقارنة والاختبارات', 'Compare and tests'), L('قارن نوعين لترى الفرق الحاسم، واتبع الاختبارات الموجّهة بأمان.', 'Compare two types for the decisive difference, and follow the guided tests safely.')],
      [L('مساحة النقاش', 'Discussion workspace'), L('للطالب والدكتور والمعيد وأي مجموعة: منشورات وأسئلة وإجابة أفضل. تعمل على جهازك الآن؛ المزامنة تحتاج تفعيل الخادم.', 'For students, professors, TAs and any group: posts, questions, best answers. Works on your device now; sync needs backend activation.')],
      [L('الخصوصية', 'Privacy'), L('كل شيء على جهازك افتراضيًا. Gemini والحساب اختياريان. راجع «الخصوصية وبياناتي».', 'Everything is on your device by default. Gemini and accounts are optional. See Privacy & my data.')]
    ];
    return '<div class="grid"><section class="panel"><h1>' + esc(L('مساعدة', 'Help')) + '</h1>' +
      items.map(function (x) { return '<h3>' + esc(x[0]) + '</h3><p>' + esc(x[1]) + '</p>'; }).join('') +
      '<button class="btn" onclick="App.go(\'start\')">' + esc(L('إعادة الجولة واختيار الهدف', 'Replay tour and goal choice')) + '</button>' +
      '</section></div>';
  }
  function homeExtras() {
    var p = load(LS.prefs, {});
    var h = '';
    if (!p.onboarded) h += '<section class="howto dest"><button class="drow" onclick="App.go(\'start\')">' +
      '<span class="tmain"><b>' + esc(L('ابدأ من هنا: جولة قصيرة واختيار هدف', 'Start here: short tour and goal choice')) + '</b>' +
      '<span class="tsub">' + esc(L('دقيقة واحدة، ويمكن تخطيها', 'One minute, skippable')) + '</span></span>' +
      '<span class="chev">›</span></button></section>';
    var g = GOALS.filter(function (x) { return x[0] === p.goal; })[0];
    var day = Math.floor(Date.now() / 86400000);
    var disc = MIN[day % MIN.length];
    h += '<section class="howto dest">' +
      (g ? '<button class="drow" onclick="App.go(\'' + g[3] + '\')"><span class="tmain"><b>' +
        esc(L('اختصار هدفك: ', 'Your goal shortcut: ')) + esc(L(g[1], g[2])) + '</b></span><span class="chev">›</span></button>' : '') +
      '<button class="drow" onclick="App.openMineral(\'' + disc.id + '\')"><span class="tmain"><b>' +
      esc(L('اكتشاف اليوم: ', 'Discovery of the day: ')) + esc(nm(disc)) + '</b>' +
      '<span class="tsub">' + esc(disc.formula || '') + '</span></span><span class="chev">›</span></button>' +
      '<button class="drow" onclick="App.go(\'learn\')"><span class="tmain"><b>' +
      esc(L('تحدي قصير: سؤال واحد', 'Short challenge: one question')) + '</b></span><span class="chev">›</span></button>' +
      '</section>';
    return h;
  }

  /* ---------- actions ---------- */
  Object.assign(App, {
    cmpSet: function (which, id) { if (which === 'A') S.cmpA = id; else S.cmpB = id; render(); },
    speakName: function (id) {
      var t = findType(id); if (!t) return;
      speak(ar() ? t.o.ar : t.o.en, ar() ? 'ar-EG' : 'en-GB');
    },
    shareCard: shareCard, pdfReport: pdfReport,
    corrSave: function () {
      var consent = document.getElementById('corr-consent');
      if (!consent || !consent.checked) { S.flash = L('يلزم الموافقة أولًا.', 'Consent is required first.'); render(); return; }
      var q = load(LS.corr, []);
      q.push({ ts: Date.now(), correctType: document.getElementById('corr-type').value,
               note: document.getElementById('corr-note').value.slice(0, 500),
               proposed: resultSummary().name, candidates: resultSummary().alts });
      save(LS.corr, q);
      S.flash = L('حُفظ التصحيح على جهازك. شكرًا.', 'Correction saved on your device. Thank you.');
      render();
    },
    corrExport: function () { download('lithos-corrections.json', JSON.stringify(load(LS.corr, []), null, 2), 'application/json'); },
    quizPick: function (id) {
      var q = S.quiz; if (!q || q.answered) return;
      q.answered = true; q.pick = id;
      var st = learnState(); st.total++; if (id === q.id) { st.score++; st.streak++; } else st.streak = 0;
      save(LS.learn, st); render();
    },
    quizNext: function () { S.quiz = null; render(); },
    grainClass: function () {
      var v = parseFloat(document.getElementById('grain-mm').value);
      var out = document.getElementById('grain-out');
      if (!out || isNaN(v)) return;
      out.textContent = v < 0.1 ? L('ناعم جدًا (أقل من ٠٫١ مم) — لا يُرى بالعين غالبًا', 'Very fine (<0.1 mm) — usually not visible')
        : v < 1 ? L('ناعم (٠٫١–١ مم)', 'Fine (0.1–1 mm)')
        : v <= 5 ? L('متوسط (١–٥ مم)', 'Medium (1–5 mm)')
        : L('خشن (أكبر من ٥ مم)', 'Coarse (>5 mm)');
    },
    regionSet: function (r) { var p = load(LS.prefs, {}); p.region = r; save(LS.prefs, p); },
    prefToggle: function (k) {
      var p = load(LS.prefs, {}); p[k] = !p[k]; save(LS.prefs, p); applyPrefs(); render();
    },
    backupExport: function () {
      var data = {};
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i);
        if (/rockid|lithos/.test(k) && !/auth|key/i.test(k)) data[k] = localStorage.getItem(k); } } catch (e) {}
      download('lithos-backup.json', JSON.stringify({ app: 'Lithos', exported: new Date().toISOString(), data: data }, null, 2), 'application/json');
    },
    backupImport: function (input) {
      var f = input.files && input.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var o = JSON.parse(String(fr.result));
          Object.keys(o.data || {}).forEach(function (k) {
            if (/rockid|lithos/.test(k) && !/auth|key/i.test(k)) localStorage.setItem(k, o.data[k]);
          });
          S.flash = L('استُعيدت النسخة. أعد فتح التطبيق.', 'Backup restored. Reopen the app.');
        } catch (e) { S.flash = L('ملف نسخة غير صالح.', 'Invalid backup file.'); }
        render();
      };
      fr.readAsText(f);
    },
    deleteLocal: function () {
      if (!confirm(L('حذف كل بيانات Lithos على هذا الجهاز؟ لا يمكن التراجع.', 'Delete all Lithos data on this device? This cannot be undone.'))) return;
      try { Object.keys(localStorage).forEach(function (k) { if (/rockid|lithos/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
      S.flash = L('حُذفت بيانات الجهاز.', 'Device data deleted.'); render();
    },
    wsCreate: function () {
      var name = document.getElementById('ws-name').value.trim();
      if (!name) return;
      var st = wsState();
      var code = Math.random().toString(36).slice(2, 8).toUpperCase();
      var sp = { id: 'ws' + Date.now(), name: name, code: code,
                 role: document.getElementById('ws-role').value,
                 members: [{ role: document.getElementById('ws-role').value, joined: Date.now() }],
                 posts: [] };
      st.spaces.push(sp); st.active = sp.id; wsSave(st); render();
    },
    wsJoin: function () {
      var code = document.getElementById('ws-code').value.trim().toUpperCase();
      var st = wsState();
      var sp = st.spaces.filter(function (x) { return x.code === code; })[0];
      if (sp) { st.active = sp.id; wsSave(st); render(); }
      else { S.flash = L('الكود غير موجود على هذا الجهاز؛ الانضمام من جهاز آخر يحتاج تفعيل الخادم.',
                          'That code is not on this device; joining from another device needs the backend activated.'); render(); }
    },
    wsOpen: function (id) { var st = wsState(); st.active = id; wsSave(st); render(); },
    wsLeave: function () { var st = wsState(); st.active = null; wsSave(st); render(); },
    wsShare: function () {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      if (!sp) return;
      var text = L('انضم إلى مساحة «' + sp.name + '» في Lithos. كود الدعوة: ' + sp.code,
                   'Join the "' + sp.name + '" workspace in Lithos. Invite code: ' + sp.code);
      if (navigator.share) navigator.share({ title: 'Lithos', text: text }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text);
    },
    wsSearch: function (v) { S.wsQ = v; render(); },
    wsPost: function (pinned) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      var title = document.getElementById('ws-title').value.trim();
      var body = document.getElementById('ws-body').value.trim();
      if (!sp || !title || !body) return;
      sp.posts.push({ id: 'p' + Date.now(), title: title, body: body, pinned: !!pinned, mine: true,
        tags: document.getElementById('ws-tags').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean),
        comments: [], accepted: -1, hidden: false, reports: 0, ts: Date.now() });
      wsSave(st); render();
    },
    wsComment: function (pid) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      var el = document.getElementById('ws-c-' + pid);
      if (!sp || !el || !el.value.trim()) return;
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      p.comments.push({ body: el.value.trim(), ts: Date.now() });
      wsSave(st); render();
    },
    wsAccept: function (pid, ci) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      p.accepted = ci; wsSave(st); render();
    },
    wsReport: function (pid) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      p.reports = (p.reports || 0) + 1; wsSave(st);
      S.flash = L('سُجّل البلاغ للمشرف.', 'Report recorded for the moderator.'); render();
    },
    wsHide: function (pid) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      p.hidden = true; wsSave(st); render();
    },
    goalSet: function (goal) { var p = load(LS.prefs, {}); p.goal = goal; save(LS.prefs, p); render(); },
    onboardDone: function (route) {
      var p = load(LS.prefs, {}); p.onboarded = true; save(LS.prefs, p);
      if (route === 'enc') App.tab('enc'); else App.go(route);
    },
    labelPrint: function (id) {
      var e = ULIB.entries.filter(function (x) { return x.id === id; })[0];
      var w = window.open('', '_blank'); if (!w) return;
      w.document.write('<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;text-align:center;padding:30px">' +
        '<div style="border:2px solid #111;border-radius:12px;padding:20px;display:inline-block;min-width:260px">' +
        '<b style="font-size:22px">Lithos</b><br>' + esc(e ? ulibName(e) : id) +
        '<br><span dir="ltr">' + esc(id) + '</span><br>ahmedfatouh11.github.io/rockid</div>' +
        '<script>onload=function(){setTimeout(function(){print()},300)}<\/script></body>');
      w.document.close();
    }
  });

  function applyPrefs() {
    var p = load(LS.prefs, {});
    document.documentElement.style.fontSize = p.bigText ? '118%' : '';
    document.documentElement.classList.toggle('cvd', !!p.cvd);
  }
  applyPrefs();

  window.LithosFeatures = {
    homeExtras: homeExtras,
    view: function (route) {
      if (route === 'compare') return compareView();
      if (route === 'learn') return learnView();
      if (route === 'workspace') return workspaceView();
      if (route === 'privacy') return privacyView();
      if (route === 'tools') return toolsView();
      if (route === 'fieldtests') return fieldTestsView();
      if (route === 'correct') return correctionView();
      if (route === 'start') return startView();
      if (route === 'help') return helpView();
      return '';
    }
  };
})();
