/* Lithos feature layer: compare, share/report, learn, workspace (local-first),
   field tests, tools, privacy dashboard, correction queue.
   Everything here runs on-device. The workspace is local-first until the backend
   schema in docs/workspace-schema.sql is approved and deployed by Ahmed. */
(function () {
  'use strict';
  var LS = { ws: 'lithos.workspace.v1', learn: 'lithos.learn.v1', corr: 'lithos.corrections.v1', prefs: 'lithos.prefs.v1', drafts: 'lithos.drafts.v1', recent: 'lithos.recent.v1' };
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
      '<label class="f" for="cmp-a">' + esc(L('النوع الأول', 'First type')) + '</label><select id="cmp-a" onchange="App.cmpSet(\'A\',this.value)">' + typeOptions(S.cmpA) + '</select>' +
      '<label class="f" for="cmp-b">' + esc(L('النوع الثاني', 'Second type')) + '</label><select id="cmp-b" onchange="App.cmpSet(\'B\',this.value)">' + typeOptions(S.cmpB) + '</select>' +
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
      '<p class="small">' + esc(t('result_honest')) + '</p>' + nextActions(a.o.id) + glossaryHTML() + '</section></div>';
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
    g.fillStyle = '#FFF7E8'; g.fillRect(0, 0, 1080, 1350);
    g.fillStyle = '#C62F24'; g.font = '700 44px system-ui'; g.fillText('Lithos', 64, 96);
    g.fillStyle = '#191410'; g.font = '800 84px system-ui';
    g.fillText(r.name.slice(0, 26), 64, 300);
    g.font = '400 40px system-ui'; g.fillStyle = '#57493A';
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
      (S.photo ? '<img src="' + esc(S.photo) + '" style="max-width:100%;border-radius:12px">' : '') +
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
      '<label class="f" for="corr-type">' + esc(L('النوع الصحيح', 'Correct type')) + '</label><select id="corr-type">' + typeOptions('') + '</select>' +
      '<label class="f" for="corr-note">' + esc(L('ملاحظة (اختياري)', 'Note (optional)')) + '</label>' +
      '<textarea id="corr-note" rows="3" oninput="App.wsDraft(\'corrNote\',this.value)" style="width:100%">' + esc(load(LS.drafts,{}).corrNote||'') + '</textarea>' +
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
    var h = '<div class="grid"><section class="panel"><h2>' + esc(L('تدريب حر', 'Free practice')) + '</h2>' +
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
    h += '<p class="small">' + esc(L('تحدي اليوم ومسارات المستوى في الأعلى؛ هذا تدريب حر إضافي.',
      'Daily challenge and level paths are above; this is extra free practice.')) + '</p></section></div>';
    return h;
  }

  /* ---------- guided field tests ---------- */
  function fieldTestsView() {
    var tests = [
      [L('الصلابة', 'Hardness'), L('ظفرك ≈ 2.5، عملة نحاسية ≈ 3، نصل سكين/زجاج ≈ 5.5. اخدش في مكان غير ظاهر وبضغط خفيف.',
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
      '<p class="small">' + esc(L('ضع بطاقة بنكية (عرضها 85.6 مم) بجانب العينة في الصورة كمقياس. أدخل حجم أكبر حبيبة بالمليمتر:',
        'Put a bank card (85.6 mm wide) beside the specimen as scale. Enter the largest grain size in mm:')) + '</p>' +
      '<input aria-label="' + esc(L('حجم أكبر حبيبة بالمليمتر','Largest grain size in mm')) + '" id="grain-mm" type="number" step="0.1" min="0" inputmode="decimal" style="width:140px"> ' +
      '<button class="btn ghost sm" onclick="App.grainClass()">' + esc(L('صنّف', 'Classify')) + '</button>' +
      '<p id="grain-out" role="status"></p>' +
      '<h3>' + esc(L('السياق الجيولوجي (اختياري)', 'Geological context (optional)')) + '</h3>' +
      '<p class="small">' + esc(L('اختيار المنطقة تلميح فقط ولا يغيّر النتيجة تلقائيًا؛ الاحتمالات تظل كما هي حتى يتوفر نموذج مُعاير بالمنطقة.',
        'Region is a hint only and does not change results automatically, until a region-calibrated model exists.')) + '</p>' +
      '<select aria-label="' + esc(L('المنطقة','Region')) + '" onchange="App.regionSet(this.value)">' +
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
      '<h3>' + esc(L('أدوات مرتبطة', 'Related tools')) + '</h3><div class="chips">' +
      [['smartcapture','تصوير ذكي موجّه','Guided smart capture'],['labels','ملصقات QR','QR labels'],
       ['classroom','الفصل الدراسي','Classroom'],['modes','أوضاع متخصصة وحزم مناطق','Specialist modes & region packs'],
       ['learn','تعلّم وتحدي اليوم','Learn & daily challenge'],['search','بحث شامل وصوتي','Universal & voice search']]
      .map(function (x) { return '<button class="chip" onclick="App.go(\'' + x[0] + '\')">' + esc(L(x[1], x[2])) + '</button>'; }).join('') +
      '</div></section></div>';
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
      h += '<label class="f" for="ws-name">' + esc(L('اسم المساحة / المقرر', 'Workspace / course name')) + '</label>' +
        '<input id="ws-name" style="width:100%" placeholder="' + esc(L('مثال: صخور نارية — الفرقة الثانية', 'e.g. Igneous rocks — year 2')) + '">' +
        '<label class="f" for="ws-role">' + esc(L('دورك', 'Your role')) + '</label><select id="ws-role">' +
        '<option value="professor">' + esc(L('دكتور', 'Professor')) + '</option>' +
        '<option value="ta">' + esc(L('معيد', 'Teaching assistant')) + '</option>' +
        '<option value="student">' + esc(L('طالب', 'Student')) + '</option></select>' +
        '<div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap">' +
        '<button class="btn" onclick="App.wsCreate()">' + esc(L('إنشاء مساحة', 'Create workspace')) + '</button></div>' +
        '<label class="f" for="ws-code">' + esc(L('أو انضم بكود دعوة', 'Or join with an invite code')) + '</label>' +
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
      '<input id="ws-title" value="' + esc(load(LS.drafts,{}).wsTitle||'') + '" oninput="App.wsDraft(\'wsTitle\',this.value)" style="width:100%" placeholder="' + esc(L('العنوان', 'Title')) + '">' +
      '<textarea id="ws-body" rows="3" oninput="App.wsDraft(\'wsBody\',this.value)" style="width:100%" placeholder="' +
      esc(L('سؤال أو ملاحظة… يمكنك ذكر نوع الصخر أو إرفاق نتيجة تعرّف من شاشة النتيجة لاحقًا', 'A question or note…')) + '">' + esc(load(LS.drafts,{}).wsBody||'') + '</textarea>' +
      '<input id="ws-tags" value="' + esc(load(LS.drafts,{}).wsTags||'') + '" oninput="App.wsDraft(\'wsTags\',this.value)" style="width:100%" placeholder="' + esc(L('وسوم مفصولة بفواصل', 'Tags, comma separated')) + '">' +
      '<label class="f" for="ws-entry">' + esc(L('أرفق مادة من الموسوعة (اختياري)', 'Attach an encyclopedia entry (optional)')) + '</label>' +
      '<select id="ws-entry"><option value="">' + esc(L('بدون إرفاق', 'No attachment')) + '</option>' +
      typeOptions(load(LS.drafts,{}).wsEntry || '') + '</select>' +
      '<label class="small" style="display:block"><input type="checkbox" id="ws-attach-result"> ' +
      esc(L('أرفق نتيجة التعرّف الحالية', 'Attach my current identification result')) + '</label>' +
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
        (p.entryId && findType(p.entryId) ? '<p><button class="chip" onclick="App.' +
          (findType(p.entryId).kind === 'r' ? 'openRock' : 'openMineral') + '(\'' + p.entryId + '\')">' +
          esc(L('المادة المرفقة: ', 'Attached entry: ') + nm(findType(p.entryId).o)) + '</button> ' +
          '<button class="chip" onclick="App.cmpSet(\'A\',\'' + p.entryId + '\');App.go(\'compare\')">' +
          esc(L('قارنها', 'Compare it')) + '</button></p>' : '') +
        (p.identification ? '<p class="small">' + esc(L('نتيجة تعرّف مرفقة: ', 'Attached identification: ') +
          p.identification.name + ' · ' + (p.identification.alts || []).join(' / ') + ' · ' +
          p.identification.date) + '</p>' : '') +
        (p.comments || []).map(function (c, ci) {
          return '<p class="small" style="border-inline-start:3px solid var(--line);padding-inline-start:10px">' +
            (p.accepted === ci ? '✅ ' : '') + esc(c.body) +
            ((active.role !== 'student' || p.mine) && p.accepted !== ci
              ? ' <button class="btn ghost sm" onclick="App.wsAccept(\'' + p.id + '\',' + ci + ')">' +
                esc(L('أفضل إجابة', 'Best answer')) + '</button>' : '') + '</p>';
        }).join('') +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
        '<input id="ws-c-' + p.id + '" value="' + esc(load(LS.drafts,{})['c_'+p.id]||'') + '" oninput="App.wsDraft(\'c_' + p.id + '\',this.value)" style="flex:1;min-width:160px" placeholder="' + esc(L('رد…', 'Reply…')) + '">' +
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
    ['professor', 'دكتور / معيد', 'Professor / TA', 'classroom'],
    ['geologist', 'جيولوجي محترف', 'Professional geologist', 'compare'],
    ['exploration', 'استكشاف ميداني', 'Field exploration', 'smartcapture'],
    ['researcher', 'باحث / مختبر', 'Researcher / lab', 'modes'],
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
      [L('الموسوعة والفهرس', 'Encyclopedia and index'), L('277 مادة بمصادرها، وفهرس 6324 نوعًا معدنيًا بالأسماء والصيغ. ابحث بالعربي أو الإنجليزي.', '277 sourced entries and a 6,324-species index of names and formulas. Search in Arabic or English.')],
      [L('المقارنة والاختبارات', 'Compare and tests'), L('قارن نوعين لترى الفرق الحاسم، واتبع الاختبارات الموجّهة بأمان.', 'Compare two types for the decisive difference, and follow the guided tests safely.')],
      [L('مساحة النقاش', 'Discussion workspace'), L('للطالب والدكتور والمعيد وأي مجموعة: منشورات وأسئلة وإجابة أفضل. تعمل على جهازك الآن؛ المزامنة تحتاج تفعيل الخادم.', 'For students, professors, TAs and any group: posts, questions, best answers. Works on your device now; sync needs backend activation.')],
      [L('تصوير ذكي وملصقات QR', 'Smart capture and QR labels'), L('إرشاد زاوية ثانية ومقياس قبل التعرّف، وملصقات QR للعينات تُولَّد وتُمسح دون اتصال.', 'Second-angle and scale guidance before identifying, plus QR specimen labels generated and scanned offline.')],
      [L('الفصل الدراسي', 'Classroom'), L('مهام وأوراق عمل قابلة للطباعة ومراجعة امتحان ووضع طالب آمن، على مساحة النقاش المحلية.', 'Assignments, printable worksheets, exam revision and student-safe mode, on the local discussion workspace.')],
      [L('تعلّم وتحدي يومي', 'Learn and daily challenge'), L('مسارات مستوى مفتوحة للجميع وتحدي يومي حتمي وسلسلة أيام، وبحث صوتي حيث يدعمه المتصفح.', 'Level paths open to everyone, a deterministic daily challenge with day streaks, and voice search where the browser supports it.')],
      [L('أحافير وأحجار كريمة وشرائح', 'Fossils, gems and thin sections'), L('قوائم ملاحظة موجّهة مع تحذيرات تأكيد معملي صريحة؛ الصورة لا تحسم هذه الأمور.', 'Guided observation checklists with explicit lab-confirmation warnings; a photo cannot settle these.')],
      [L('ملاحظات وتصحيحات', 'Feedback and corrections'), L('لا يوجد عنوان بريد عام للملاحظات بعد. استخدم «تصحيح النتيجة» لحفظ تصحيح على جهازك وتصديره، أو ناقشه في مساحة مقررك.', 'There is no public feedback address yet. Use Correct this result to save a correction on your device and export it, or raise it in your course workspace.')],
      [L('عن Lithos والمصادر والدقة', 'About, sources and accuracy'), L('راجع صفحة «عن» لمصادر الصور وتراخيصها وحدود الدقة، و«الخصوصية وبياناتي» لما يُحفظ على جهازك.', 'See About for photo sources, licences and accuracy limits, and Privacy & my data for what is stored on your device.')],
      [L('الخصوصية', 'Privacy'), L('كل شيء على جهازك افتراضيًا. Gemini والحساب اختياريان. راجع «الخصوصية وبياناتي».', 'Everything is on your device by default. Gemini and accounts are optional. See Privacy & my data.')]
    ];
    return '<div class="grid"><section class="panel"><h1>' + esc(L('مساعدة', 'Help')) + '</h1>' +
      items.map(function (x) { return '<h3>' + esc(x[0]) + '</h3><p>' + esc(x[1]) + '</p>'; }).join('') +
      glossaryHTML() + '<h3>' + esc(L('تثبيت اختصارات في الرئيسية','Pin shortcuts on Home')) + '</h3><div class="chips">' +
      TOOLS.map(function(x){ var on=(prefs().pins||[]).indexOf(x[0])>=0;
        return '<button class="chip'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="App.pinToggle(\''+x[0]+'\')">'+(on?'📌 ':'')+esc(L(x[1],x[2]))+'</button>'; }).join('') + '</div>' +
      '<button class="btn" onclick="App.go(\'start\')">' + esc(L('إعادة الجولة واختيار الهدف', 'Replay tour and goal choice')) + '</button>' +
      '</section></div>';
  }

  /* ---------- UX: universal search, continue, glossary, detail, pins ---------- */
  var TOOLS = [
    ['capture','تصوير وتعرّف','Photograph & identify'],['enc','الموسوعة','Encyclopedia'],
    ['compare','مقارنة نوعين','Compare two types'],['fieldtests','اختبارات ميدانية','Field tests'],
    ['tools','أدوات الحقل','Field tools'],['learn','تعلّم وكويز','Learn & quiz'],
    ['workspace','مساحة النقاش','Discussion workspace'],['notebook','عيناتي والدفتر','My samples & notebook'],
    ['identify','تعريف بالخصائص','Identify by properties'],['help','مساعدة ومصطلحات','Help & glossary'],
    ['privacy','الخصوصية وبياناتي','Privacy & my data'],['start','الجولة واختيار الهدف','Tour & goal choice'],
    ['smartcapture','تصوير ذكي موجّه','Guided smart capture'],['labels','ملصقات QR للعينات','QR specimen labels'],
    ['classroom','الفصل الدراسي والمهام','Classroom & assignments'],
    ['modes','أحافير وأحجار كريمة وشرائح وحزم مناطق','Fossils, gems, thin sections & region packs'],
    ['capture','تصوير عينة','Photograph a specimen'],['enc','تصفح الموسوعة','Browse encyclopedia'],
    ['about','عن Lithos والمصادر والدقة','About, sources & accuracy'],['correct','تصحيح نتيجة / ملاحظات','Correct a result / feedback']
  ];
  var GLOSSARY = [
    ['الصلابة','Hardness','مقاومة الخدش على مقياس موس من 1 إلى 10.','Resistance to scratching, Mohs scale 1–10.'],
    ['المخدش','Streak','لون مسحوق المعدن على لوح خزف غير مصقول.','Colour of the mineral powder on unglazed porcelain.'],
    ['الانفصام','Cleavage','انكسار المعدن على مستويات بلورية منتظمة.','Breaking along regular crystal planes.'],
    ['اللمعان','Lustre','كيف يعكس السطح الضوء: معدني أو زجاجي أو باهت مثلًا.','How the surface reflects light: metallic, vitreous, dull…'],
    ['الوزن النوعي','Specific gravity','كثافة العينة مقارنة بالماء.','Density compared with water.'],
    ['حجم الحبيبات','Grain size','حجم البلورات أو الحبيبات الظاهرة في الصخر.','Size of visible crystals or grains in the rock.'],
    ['درجة الثقة','Confidence','قوة ترجيح النتيجة، لا ضمانًا أنها صحيحة.','Strength of the ranking, not a guarantee of correctness.']
  ];
  function prefs() { return load(LS.prefs, {}); }
  function detailPro() { return prefs().detail === 'pro'; }
  function glossaryHTML() {
    return '<h3>' + esc(L('مصطلحات بلمسة','Tap-a-term glossary')) + '</h3><div class="chips">' +
      GLOSSARY.map(function (g,i) {
        return '<button class="chip" aria-pressed="' + (S.term === i) + '" onclick="App.term(' + i + ')">' + esc(L(g[0],g[1])) + '</button>';
      }).join('') + '</div>' +
      (S.term != null && GLOSSARY[S.term] ? '<p role="status"><b>' + esc(L(GLOSSARY[S.term][0],GLOSSARY[S.term][1])) +
        ':</b> ' + esc(L(GLOSSARY[S.term][2],GLOSSARY[S.term][3])) + '</p>' : '');
  }
  /* Contextual next actions: every result/entry/sample can reach every
     other part of Lithos. Student-safe mode hides AI + external sharing. */
  function nextActions(id) {
    var x = id ? findType(id) : null;
    var safe = studentSafe();
    var btn = function (act, ar, en) {
      return '<button class="btn ghost sm" onclick="' + act + '">' + esc(L(ar, en)) + '</button>';
    };
    var h = '<nav class="row lithos-next" aria-label="' +
      esc(L('خطوات تالية', 'Next steps')) + '" style="gap:8px;flex-wrap:wrap;margin-top:12px">';
    if (x) {
      h += btn('App.' + (x.kind === 'r' ? 'openRock' : 'openMineral') + '(\'' + x.o.id + '\')',
               'في الموسوعة', 'In the encyclopedia');
      h += btn('App.cmpSet(\'A\',\'' + x.o.id + '\');App.go(\'compare\')', 'قارن', 'Compare');
      h += btn('App.discussType(\'' + x.o.id + '\')', 'ناقش في المساحة', 'Discuss in workspace');
      h += btn('App.labelForType(\'' + x.o.id + '\');App.go(\'labels\')', 'ملصق QR', 'QR label');
      if (!safe) h += btn('App.chat({kind:\'' + x.kind + '\',id:\'' + x.o.id + '\'})',
                          'اسأل الذكاء عن هذه العينة', 'Ask AI about this specimen');
    }
    h += btn('App.go(\'smartcapture\')', 'صوّر عينة', 'Photograph a specimen');
    h += btn('App.go(\'fieldtests\')', 'اختبار ميداني', 'Field test');
    h += btn('App.go(\'learn\')', 'تعلّم وتحدي اليوم', 'Learn & daily challenge');
    h += btn('App.go(\'notebook\')', 'عيناتي', 'My specimens');
    if (!safe) h += btn('App.shareCard()', 'مشاركة النتيجة', 'Share result');
    h += btn('App.pdfReport()', 'تقرير للطباعة', 'Printable report');
    h += btn('App.go(\'correct\')', 'صحّح النتيجة', 'Correct this result');
    return h + '</nav>';
  }
  function recordRecent(kind,id) {
    var r = load(LS.recent, []).filter(function (x) { return !(x.kind===kind && x.id===id); });
    r.unshift({kind:kind,id:id,ts:Date.now()}); save(LS.recent, r.slice(0,8));
  }
  ['openMineral','openRock'].forEach(function (fn) {
    var orig = App[fn];
    if (typeof orig === 'function') App[fn] = function (id) { recordRecent(fn==='openRock'?'r':'m', id); return orig.call(App,id); };
  });
  function searchView() {
    var q = (S.uq || '').trim().toLowerCase();
    var p = prefs(), rec = p.recentSearches || [];
    var h = '<div class="grid"><section class="panel"><h1>' + esc(L('بحث شامل','Universal search')) + '</h1>' +
      '<p class="small">' + esc(L('الموسوعة وفهرس الأنواع وعيناتك والأدوات والمساعدة والمساحة، من مكان واحد.',
        'Encyclopedia, species index, your samples, tools, help and workspace, in one place.')) + '</p>' +
      '<input type="search" id="uq" aria-label="' + esc(L('ابحث في كل Lithos','Search all of Lithos')) +
      '" placeholder="' + esc(L('جرانيت، كوارتز، صلابة، مساحة…','granite, quartz, hardness, workspace…')) +
      '" value="' + esc(S.uq || '') + '" oninput="App.uSearch(this.value)" style="width:100%">' +
      (voiceSupport(window)
        ? '<button class="btn ghost sm" onclick="App.voiceSearch()">' +
          esc(L('ابحث بصوتك', 'Search by voice')) + '</button>'
        : '<p class="small">' + esc(L('البحث الصوتي غير متاح في هذا المتصفح؛ الكتابة تعمل دائمًا.',
            'Voice search is unavailable in this browser; typing always works.')) + '</p>') +
      (S.flash ? '<p class="small" role="status">' + esc(S.flash) + '</p>' : '');
    if (!q && rec.length) h += '<h3>' + esc(L('عمليات بحث أخيرة','Recent searches')) + '</h3><div class="chips">' +
      rec.map(function (r) { return '<button class="chip" onclick="App.uSearch(\'' + esc(r).replace(/'/g,'') + '\')">' + esc(r) + '</button>'; }).join('') + '</div>';
    if (!q) {
      h += '<h3>' + esc(L('اقتراحات','Suggestions')) + '</h3><div class="chips">' +
        TOOLS.map(function (x) { return '<button class="chip" onclick="App.go(\'' + x[0] + '\')">' + esc(L(x[1],x[2])) + '</button>'; }).join('') + '</div>' +
        glossaryHTML();
      return h + '</section></div>';
    }
    var types = allTypes().filter(function (x) {
      return (x.o.ar+' '+x.o.en+' '+(x.o.formula||'')+' '+x.o.id).toLowerCase().indexOf(q) >= 0;
    }).slice(0,12);
    if (types.length) h += '<h3>' + esc(L('الموسوعة','Encyclopedia')) + '</h3>' + types.map(function (x) {
      return '<button class="item" onclick="App.' + (x.kind==='r'?'openRock':'openMineral') + '(\'' + x.o.id + '\')"><span><b>' +
        esc(nm(x.o)) + '</b> <span class="small">' + esc(ar()?x.o.en:x.o.ar) + ' ' + esc(x.o.formula||'') + '</span></span></button>';
    }).join('');
    if (!S.speciesIdx && !S.speciesLoading && typeof fetch === 'function') {
      S.speciesLoading = true;
      fetch('mineral_index.json').then(function(r){return r.json()}).then(function(j){
        S.speciesIdx = j.items || []; S.speciesLoading = false; if (S.route==='search') render();
      }).catch(function(){ S.speciesLoading=false; });
    }
    var species = (S.speciesIdx || []).filter(function (s) {
      return (s.en+' '+(s.ar||'')+' '+((s.f||[]).join(' '))).toLowerCase().indexOf(q) >= 0;
    }).slice(0,8);
    if (species.length) h += '<h3>' + esc(L('فهرس الأنواع المعدنية','Mineral species index')) + '</h3>' +
      species.map(function(s){ return '<p><b dir="ltr">' + esc(s.en) + '</b> <span class="small">' + esc((s.f||[]).join(' · ')) + '</span></p>'; }).join('') +
      '<p><a href="../enc/' + (ar()?'':'en/') + 'species/">' + esc(L('افتح الفهرس الكامل','Open the full index')) + '</a></p>';
    var samples = (S.specimens || []).filter(function (s) {
      return JSON.stringify(s).toLowerCase().indexOf(q) >= 0;
    }).slice(0,6);
    if (samples.length) h += '<h3>' + esc(L('عيناتي','My samples')) + '</h3>' +
      '<button class="item" onclick="App.go(\'notebook\')"><span>' + samples.length + ' ' + esc(L('عينة مطابقة','matching samples')) + '</span></button>';
    var tools = TOOLS.filter(function (x) { return (x[1]+' '+x[2]+' '+x[0]).toLowerCase().indexOf(q) >= 0; });
    if (tools.length) h += '<h3>' + esc(L('أدوات ومساعدة','Tools & help')) + '</h3><div class="chips">' +
      tools.map(function (x) { return '<button class="chip" onclick="App.go(\'' + x[0] + '\')">' + esc(L(x[1],x[2])) + '</button>'; }).join('') + '</div>';
    var ws = wsState(), posts = [];
    ws.spaces.forEach(function (sp) { (sp.posts||[]).forEach(function (po) {
      if ((po.title+' '+po.body).toLowerCase().indexOf(q) >= 0) posts.push(po.title);
    }); });
    if (posts.length) h += '<h3>' + esc(L('مساحة النقاش','Discussion workspace')) + '</h3>' +
      posts.slice(0,6).map(function (x) { return '<button class="item" onclick="App.go(\'workspace\')"><span>' + esc(x) + '</span></button>'; }).join('');
    var asg = [];
    var cl = load(LS.classroom, { spaces: {} });
    Object.keys(cl.spaces || {}).forEach(function (k) {
      (cl.spaces[k].assignments || []).forEach(function (a) {
        if ((a.title + ' ' + a.instructions).toLowerCase().indexOf(q) >= 0) asg.push(a.title);
      });
    });
    if (asg.length) h += '<h3>' + esc(L('مهام الفصل الدراسي','Classroom assignments')) + '</h3>' +
      asg.slice(0,6).map(function (x) { return '<button class="item" onclick="App.go(\'classroom\')"><span>' + esc(x) + '</span></button>'; }).join('');
    if (!types.length && !species.length && !samples.length && !tools.length && !posts.length && !asg.length)
      h += '<p role="status">' + esc(L('لا نتائج بعد. جرّب الاسم بالإنجليزية أو الصيغة أو مصطلحًا أبسط.',
        'No results yet. Try the English name, a formula, or a simpler term.')) + '</p>';
    return h + glossaryHTML() + '</section></div>';
  }
  function continueHTML() {
    var rows = [], rec = load(LS.recent, []);
    if (S.rock && S.rock.pool && S.rock.outcome !== 'answer')
      rows.push(['rock', L('أكمل التعرف غير المنتهي','Continue unfinished identification')]);
    var drafts = load(LS.drafts, {});
    if (drafts.wsTitle || drafts.wsBody) rows.push(['workspace', L('مسودة منشور في المساحة','Workspace post draft')]);
    if (S.specimens && S.specimens.length) rows.push(['notebook', L('آخر عينة محفوظة','Latest saved sample')]);
    var lst = learnState2(), today = dayKey();
    var dAns = ((lst.daily[today] || {}).answers || {});
    if (Object.keys(dAns).length < 5)
      rows.push(['learn', L('تحدي اليوم: ' + Object.keys(dAns).length + ' من 5',
        'Daily challenge: ' + Object.keys(dAns).length + ' of 5')]);
    var clb = classroomBucket();
    var openAs = clb.bucket.assignments.filter(function (a) {
      return !(clb.bucket.submissions[a.id] || {}).done; })[0];
    if (openAs) rows.push(['classroom', L('مهمة مفتوحة: ', 'Open assignment: ') + openAs.title]);
    var capMeta = load(LS.capture, null);
    if (capMeta && Date.now() - capMeta.ts < 86400000)
      rows.push(['smartcapture', L('أكمل التصوير الموجّه', 'Continue guided capture')]);
    rec.slice(0,3).forEach(function (r) {
      var x = findType(r.id); if (x) rows.push([r.kind+':'+r.id, L('أكمل: ','Continue: ') + nm(x.o)]);
    });
    if (!rows.length) return '';
    return '<section class="howto dest"><h2 style="margin:8px 4px">' + esc(L('أكمل من حيث وقفت','Continue where you left off')) + '</h2>' +
      rows.map(function (r) {
        var act = r[0].indexOf(':') > 0
          ? 'App.' + (r[0][0]==='r'?'openRock':'openMineral') + '(\'' + r[0].slice(2) + '\')'
          : 'App.go(\'' + r[0] + '\')';
        return '<button class="drow" onclick="' + act + '"><span class="tmain"><b>' + esc(r[1]) + '</b></span><span class="chev">›</span></button>';
      }).join('') + '</section>';
  }

  function homeExtras() {
    var p = load(LS.prefs, {});
    var h = '';
    if (!p.onboarded) h += '<section class="howto dest"><button class="drow" onclick="App.go(\'start\')">' +
      '<span class="tmain"><b>' + esc(L('ابدأ من هنا: جولة قصيرة واختيار هدف', 'Start here: short tour and goal choice')) + '</b>' +
      '<span class="tsub">' + esc(L('دقيقة واحدة، ويمكن تخطيها', 'One minute, skippable')) + '</span></span>' +
      '<span class="chev">›</span></button></section>';
    h += '<section class="howto dest"><button class="drow" onclick="App.go(\'search\')">' +
      '<span class="tmain"><b>' + esc(L('بحث شامل في كل Lithos','Search all of Lithos')) + '</b>' +
      '<span class="tsub">' + esc(L('موسوعة وفهرس وعينات وأدوات ومساحة','Encyclopedia, index, samples, tools, workspace')) + '</span></span>' +
      '<span class="chev">›</span></button></section>' + continueHTML();
    var pins = p.pins || [];
    if (pins.length) h += '<section class="howto dest"><h3 style="margin:8px 4px">' + esc(L('اختصاراتك المثبتة','Your pinned shortcuts')) + '</h2><div class="chips">' +
      pins.map(function (r) { var x = TOOLS.filter(function(z){return z[0]===r})[0];
        return x ? '<button class="chip" onclick="App.go(\'' + r + '\')">' + esc(L(x[1],x[2])) + '</button>' : ''; }).join('') + '</div></section>';
    h += '<section class="howto dest"><div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="chip' + (!detailPro()?' on':'') + '" aria-pressed="' + !detailPro() + '" onclick="App.detailSet(\'simple\')">' + esc(L('بسيط','Simple')) + '</button>' +
      '<button class="chip' + (detailPro()?' on':'') + '" aria-pressed="' + detailPro() + '" onclick="App.detailSet(\'pro\')">' + esc(L('احترافي','Professional')) + '</button>' +
      '<button class="chip' + (p.field?' on':'') + '" aria-pressed="' + !!p.field + '" onclick="App.prefToggle(\'field\')">' + esc(L('وضع الميدان الداكن','Dark field mode')) + '</button>' +
      '</div><p class="small">' + esc(detailPro()
        ? L('الاحترافي: الخصائص والمصادر وعدم اليقين أولًا. كل الميزات متاحة دائمًا.','Professional: properties, sources and uncertainty first. Every feature stays open.')
        : L('البسيط: شرح بلغة سهلة أولًا، والتفاصيل العلمية بعدها. كل الميزات متاحة دائمًا.','Simple: plain language first, scientific detail after. Every feature stays open.')) + '</p></section>';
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
      esc(L('تحدي اليوم ومسارات التعلم', 'Daily challenge and learn paths')) + '</b>' +
      '<span class="tsub">' + esc(L('سلسلة أيامك: ' + learnState2().streakDays,
        'Your day streak: ' + learnState2().streakDays)) + '</span></span><span class="chev">›</span></button>' +
      '<button class="drow" onclick="App.go(\'smartcapture\')"><span class="tmain"><b>' +
      esc(L('تصوير ذكي: زاوية ثانية ومقياس', 'Smart capture: second angle and scale')) + '</b></span><span class="chev">›</span></button>' +
      '<button class="drow" onclick="App.go(\'classroom\')"><span class="tmain"><b>' +
      esc(L('الفصل الدراسي والمهام', 'Classroom and assignments')) + '</b></span><span class="chev">›</span></button>' +
      '</section>';
    return h;
  }

  /* =====================================================================
     Feature wave 2 (functional, redesign-ready: semantic markup + lithos-*
     classes only, no theme investment). Smart capture, QR labels,
     classroom, learn paths + daily challenge, voice search, fossil /
     gemstone / thin-section modes, offline region packs, and the
     workspace backend client behind a config flag (off by default).
     Pure helpers are exported as LithosFeatures._test for test/features.test.js.
     ===================================================================== */
  LS.classroom = 'lithos.classroom.v1'; LS.modes = 'lithos.modes.v1';
  LS.packs = 'lithos.regionpacks.v1'; LS.capture = 'lithos.capture.v1';

  /* ---------- deterministic RNG / dates (daily challenge, exam sets) ---------- */
  function hashStr(s) { var h = 2166136261; s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0; }
  function rng(seed) { var a = seed >>> 0; return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffled(arr, rand) { var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function dayKey(d) { d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0'); }
  function addDays(key, n) { var p = key.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] + n); return dayKey(d); }
  /* Streak of consecutive days with a completed daily challenge. Pure. */
  function streakAfter(state, today, completed) {
    var st = { streakDays: state.streakDays || 0, lastDay: state.lastDay || '' };
    if (!completed || st.lastDay === today) return st;
    st.streakDays = (st.lastDay === addDays(today, -1)) ? st.streakDays + 1 : 1;
    st.lastDay = today; return st;
  }

  /* ---------- learn: question factory, paths, daily challenge ---------- */
  var QKINDS = ['hardness', 'formula', 'sg', 'streak'];
  function qLabel(o, kind) {
    if (kind === 'hardness') return o.hMin + (o.hMax !== o.hMin ? '–' + o.hMax : '');
    if (kind === 'formula') return o.formula || '—';
    if (kind === 'sg') return o.sgMin + (o.sgMax !== o.sgMin ? '–' + o.sgMax : '');
    return (o.streak || []).join(' / ') || '—';
  }
  function qPool(minerals, kind) {
    return minerals.filter(function (m) {
      if (kind === 'hardness') return m.hMin != null;
      if (kind === 'formula') return !!m.formula;
      if (kind === 'sg') return m.sgMin != null;
      return (m.streak || []).length > 0;
    });
  }
  /* One question with 4 distinct-answer options, fully determined by seed. */
  function makeQuestion(minerals, seed, kind) {
    kind = kind || QKINDS[seed % QKINDS.length];
    var pool = qPool(minerals, kind); if (pool.length < 4) return null;
    var rand = rng(seed), m = pool[Math.floor(rand() * pool.length)];
    var seen = {}, opts = [m]; seen[qLabel(m, kind)] = 1;
    var guard = 0;
    while (opts.length < 4 && guard++ < 500) {
      var c = pool[Math.floor(rand() * pool.length)], lab = qLabel(c, kind);
      if (!seen[lab]) { seen[lab] = 1; opts.push(c); }
    }
    if (opts.length < 4) return null;
    return { id: m.id, kind: kind, opts: shuffled(opts, rand).map(function (o) { return o.id; }) };
  }
  /* Same 5 questions for everyone on a given calendar day; no server needed. */
  function dailyChallenge(minerals, key) {
    var base = hashStr('lithos-daily-' + key), out = [], used = {};
    for (var i = 0; out.length < 5 && i < 60; i++) {
      var q = makeQuestion(minerals, base + i * 7919, QKINDS[(base + i) % QKINDS.length]);
      if (q && !used[q.id]) { used[q.id] = 1; out.push(q); }
    }
    return out;
  }
  /* Level paths: ordered units, each a short deterministic quiz on one skill.
     Open to everyone; finishing a unit only records progress, locks nothing. */
  var LEARN_PATHS = [
    { id: 'starter', level: 1, ar: 'البداية: أول عينة', en: 'Starter: your first specimen',
      units: [['hardness', 'الصلابة بمقياس موس', 'Mohs hardness'],
              ['formula', 'قراءة الصيغ', 'Reading formulas'],
              ['streak', 'المخدش', 'Streak']] },
    { id: 'field', level: 2, ar: 'مهارات الحقل', en: 'Field skills',
      units: [['sg', 'الوزن النوعي والإحساس بالثقل', 'Specific gravity and heft'],
              ['hardness', 'اختبارات الخدش الآمنة', 'Safe scratch tests'],
              ['streak', 'المخدش مقابل اللون', 'Streak versus colour']] },
    { id: 'lab', level: 3, ar: 'المعمل والامتحان', en: 'Lab and exam',
      units: [['formula', 'الصيغ والتصنيف', 'Formulas and classification'],
              ['sg', 'الوزن النوعي بدقة', 'Specific gravity in detail'],
              ['hardness', 'الصلابة المقارنة', 'Comparative hardness']] },
    { id: 'pro', level: 4, ar: 'احترافي', en: 'Professional',
      units: [['streak', 'تشخيص المخدش', 'Streak diagnostics'],
              ['formula', 'صيغ متقدمة', 'Advanced formulas'],
              ['sg', 'الكثافة والتركيب', 'Density and composition']] }
  ];
  function pathProgress(state, path) {
    var done = ((state.paths || {})[path.id] || []).length;
    return { done: done, total: path.units.length,
             pct: path.units.length ? Math.round(100 * done / path.units.length) : 0 };
  }

  /* ---------- smart capture: quality gates (uncalibrated, never blocking) ---------- */
  /* quality = RockIDIdentify.imageQuality() output (or null). meta describes
     the guided flow. Every gate is advisory: `blocking` is always false and
     thresholds are labelled uncalibrated until a labelled photo set exists. */
  function assessCapture(quality, meta) {
    meta = meta || {};
    var gates = [];
    function gate(id, status, ar, en) {
      gates.push({ id: id, status: status, blocking: false, calibrated: false,
                   msg: L(ar, en) });
    }
    if (!quality) gate('photo', 'unknown', 'لا صورة بعد — التقط أو اختر صورة.',
      'No photo yet — take or pick one.');
    else {
      var f = quality.flags || [];
      gate('light', f.indexOf('dark') >= 0 || f.indexOf('bright') >= 0 ? 'warn' : 'pass',
        f.indexOf('dark') >= 0 ? 'إضاءة ضعيفة؛ ضوء نهار غير مباشر أفضل.'
          : f.indexOf('bright') >= 0 ? 'سطوع زائد؛ تجنّب الشمس المباشرة والفلاش.'
          : 'الإضاءة تبدو مناسبة.',
        f.indexOf('dark') >= 0 ? 'Low light; indirect daylight is better.'
          : f.indexOf('bright') >= 0 ? 'Overexposed; avoid direct sun and flash.'
          : 'Lighting looks usable.');
      gate('sharpness', f.indexOf('soft') >= 0 ? 'warn' : 'pass',
        f.indexOf('soft') >= 0 ? 'تفاصيل حادة قليلة؛ اقترب وثبّت يدك.'
          : 'حدة التفاصيل تبدو كافية.',
        f.indexOf('soft') >= 0 ? 'Little sharp detail; move closer and hold steady.'
          : 'Sharpness looks sufficient.');
      gate('framing', meta.fillPct == null ? 'unknown'
          : (meta.fillPct >= 35 && meta.fillPct <= 92 ? 'pass' : 'warn'),
        meta.fillPct == null ? 'اجعل العينة تملأ معظم الإطار دون قصّ حوافها.'
          : meta.fillPct < 35 ? 'العينة صغيرة في الإطار؛ اقترب أكثر.'
          : meta.fillPct > 92 ? 'العينة مقصوصة الحواف؛ ابتعد قليلًا.'
          : 'حجم العينة في الإطار جيد.',
        meta.fillPct == null ? 'Fill most of the frame without cropping the edges.'
          : meta.fillPct < 35 ? 'Specimen is small in frame; move closer.'
          : meta.fillPct > 92 ? 'Edges are cropped; step back a little.'
          : 'Framing looks good.');
    }
    gate('angle2', meta.angle2 ? 'pass' : 'warn',
      meta.angle2 ? 'أضفت زاوية ثانية — ممتاز للمقارنة.'
        : 'زاوية ثانية (اقلب العينة أو صوّر من الجانب) تساعد كثيرًا، وهي اختيارية.',
      meta.angle2 ? 'Second angle added — great for comparison.'
        : 'A second angle (flip it, or shoot from the side) helps a lot, and is optional.');
    gate('scale', meta.scaleMm ? 'pass' : 'warn',
      meta.scaleMm ? 'مرجع مقياس مسجّل (' + meta.scaleMm + ' مم).'
        : 'ضع مرجع مقياس بجانب العينة: بطاقة بنكية (85.6 مم) أو عملة أو مسطرة.',
      meta.scaleMm ? 'Scale reference recorded (' + meta.scaleMm + ' mm).'
        : 'Put a scale reference beside it: bank card (85.6 mm), a coin, or a ruler.');
    return { gates: gates, blocking: false, calibrated: false,
             ready: gates.every(function (g) { return g.status !== 'unknown'; }) };
  }
  /* Estimate specimen size from frame fractions. Returns null on bad input;
     result is an estimate, labelled as such in the UI. */
  function scaleEstimate(refMm, refFrac, specFrac) {
    refMm = +refMm; refFrac = +refFrac; specFrac = +specFrac;
    if (!(refMm > 0) || !(refFrac > 0 && refFrac <= 1) || !(specFrac > 0 && specFrac <= 1)) return null;
    return Math.round(refMm * specFrac / refFrac * 10) / 10;
  }

  /* ---------- QR encoder: byte mode, EC level M, versions 1–10, local only ----------
     Written in-repo (no CDN, works offline). Standard QR construction:
     GF(256) Reed–Solomon, block interleaving, mask penalty evaluation. */
  var QR_EC_M = { /* version: [ecCodewordsPerBlock, numBlocks] */
    1: [10, 1], 2: [16, 1], 3: [26, 1], 4: [18, 2], 5: [24, 2],
    6: [16, 4], 7: [18, 4], 8: [22, 4], 9: [22, 5], 10: [26, 5] };
  var QR_ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
  var QR_REMAINDER = { 1: 0, 2: 7, 3: 7, 4: 7, 5: 7, 6: 7, 7: 0, 8: 0, 9: 0, 10: 0 };
  function qrTotalCodewords(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return Math.floor(r / 8);
  }
  function qrDataCodewords(v) { var e = QR_EC_M[v]; return qrTotalCodewords(v) - e[0] * e[1]; }
  function gfMul(x, y) { var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D);
      if (((y >>> i) & 1) !== 0) z ^= x; } return z; }
  function rsDivisor(deg) { var r = []; for (var i = 0; i < deg - 1; i++) r.push(0); r.push(1);
    var root = 1;
    for (var i = 0; i < deg; i++) {
      for (var j = 0; j < r.length; j++) {
        r[j] = gfMul(r[j], root);
        if (j + 1 < r.length) r[j] ^= r[j + 1];
      }
      root = gfMul(root, 0x02);
    } return r; }
  function rsRemainder(data, div) { var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0);
      div.forEach(function (c, i) { r[i] ^= gfMul(c, f); }); });
    return r; }
  function utf8Bytes(s) { var out = [];
    for (var i = 0; i < s.length; i++) { var c = s.codePointAt(i);
      if (c > 0xFFFF) i++;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | c >> 6, 0x80 | (c & 0x3F));
      else if (c < 0x10000) out.push(0xE0 | c >> 12, 0x80 | (c >> 6 & 0x3F), 0x80 | (c & 0x3F));
      else out.push(0xF0 | c >> 18, 0x80 | (c >> 12 & 0x3F), 0x80 | (c >> 6 & 0x3F), 0x80 | (c & 0x3F));
    } return out; }
  function qrEncode(text) {
    var bytes = utf8Bytes(String(text)), v = 0, i;
    for (i = 1; i <= 10; i++) {
      var capBits = qrDataCodewords(i) * 8, need = 4 + (i <= 9 ? 8 : 16) + bytes.length * 8;
      if (need <= capBits) { v = i; break; }
    }
    if (!v) return null; /* too long for v10-M: caller shortens the payload */
    var bits = [];
    function push(val, len) { for (var k = len - 1; k >= 0; k--) bits.push((val >>> k) & 1); }
    push(0x4, 4); push(bytes.length, v <= 9 ? 8 : 16);
    bytes.forEach(function (b) { push(b, 8); });
    var cap = qrDataCodewords(v) * 8;
    push(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) push(pad, 8);
    var data = [];
    for (i = 0; i < bits.length; i += 8)
      data.push(bits.slice(i, i + 8).reduce(function (a, b) { return a << 1 | b; }, 0));
    /* split into blocks, add EC, interleave */
    var ecLen = QR_EC_M[v][0], nBlocks = QR_EC_M[v][1], total = qrTotalCodewords(v);
    var shortLen = Math.floor(total / nBlocks), nLong = total % nBlocks;
    var div = rsDivisor(ecLen), blocks = [], k = 0;
    for (i = 0; i < nBlocks; i++) {
      var datLen = shortLen - ecLen + (i >= nBlocks - nLong ? 1 : 0);
      var blk = data.slice(k, k + datLen); k += datLen;
      blocks.push(blk.concat(rsRemainder(blk, div)));
    }
    var out = [];
    for (i = 0; i < blocks[blocks.length - 1].length; i++)
      blocks.forEach(function (b) { if (i < b.length) out.push(b[i]); });
    return qrDraw(v, out);
  }
  function qrDraw(v, codewords) {
    var size = v * 4 + 17, m = [], fn = [], x, y, i;
    for (y = 0; y < size; y++) { m.push(new Array(size).fill(0)); fn.push(new Array(size).fill(false)); }
    function set(x, y, val) { if (0 <= x && x < size && 0 <= y && y < size) { m[y][x] = val ? 1 : 0; fn[y][x] = true; } }
    for (i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      } }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var align = QR_ALIGN[v];
    align.forEach(function (cy) { align.forEach(function (cx) {
      if ((cx === align[0] && cy === align[0]) || (cx === align[0] && cy === align[align.length - 1]) ||
          (cx === align[align.length - 1] && cy === align[0])) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++)
        set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    /* reserve format bits */
    for (i = 0; i < 6; i++) set(8, i, 0);
    set(8, 7, 0); set(8, 8, 0); set(7, 8, 0);
    for (i = 9; i < 15; i++) set(14 - i, 8, 0);
    for (i = 0; i < 8; i++) set(size - 1 - i, 8, 0);
    for (i = 8; i < 15; i++) set(8, size - 15 + i, 0);
    set(8, size - 8, 1); /* dark module */
    if (v >= 7) { /* version info */
      var rem = v; for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vbits = v << 12 | rem;
      for (i = 0; i < 18; i++) { var bit = (vbits >>> i) & 1;
        set(size - 11 + i % 3, Math.floor(i / 3), bit);
        set(Math.floor(i / 3), size - 11 + i % 3, bit); }
    }
    /* place data bits in the zigzag, trying every mask */
    var dataBits = [];
    codewords.forEach(function (b) { for (var k = 7; k >= 0; k--) dataBits.push((b >>> k) & 1); });
    for (i = 0; i < QR_REMAINDER[v]; i++) dataBits.push(0);
    var best = null, bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var trial = m.map(function (r) { return r.slice(); }), idx = 0;
      for (var right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
          x = right - j;
          var upward = ((right + 1) & 2) === 0;
          y = upward ? size - 1 - vert : vert;
          if (!fn[y][x] && idx < dataBits.length) {
            var bit = dataBits[idx++];
            var inv;
            switch (mask) {
              case 0: inv = (x + y) % 2 === 0; break;
              case 1: inv = y % 2 === 0; break;
              case 2: inv = x % 3 === 0; break;
              case 3: inv = (x + y) % 3 === 0; break;
              case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
              case 5: inv = (x * y) % 2 + (x * y) % 3 === 0; break;
              case 6: inv = ((x * y) % 2 + (x * y) % 3) % 2 === 0; break;
              default: inv = ((x + y) % 2 + (x * y) % 3) % 2 === 0;
            }
            trial[y][x] = bit ^ (inv ? 1 : 0);
          }
        }
      }
      qrFormat(trial, size, mask);
      var score = qrPenalty(trial, size);
      if (score < bestScore) { bestScore = score; best = { version: v, size: size, mask: mask, modules: trial }; }
    }
    return best;
  }
  function qrFormat(m, size, mask) {
    var data = mask; /* EC level M indicator = 00 */
    var rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var bits = (data << 10 | rem) ^ 0x5412;
    function get(i) { return (bits >>> i) & 1; }
    for (i = 0; i <= 5; i++) m[i][8] = get(i);
    m[7][8] = get(6); m[8][8] = get(7); m[8][7] = get(8);
    for (i = 9; i < 15; i++) m[8][14 - i] = get(i);
    for (i = 0; i < 8; i++) m[8][size - 1 - i] = get(i);
    for (i = 8; i < 15; i++) m[size - 15 + i][8] = get(i);
    m[size - 8][8] = 1;
  }
  function qrPenalty(m, size) {
    var score = 0, x, y, run, color;
    for (y = 0; y < size; y++) { run = 0; color = -1;
      for (x = 0; x < size; x++) {
        if (m[y][x] === color) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
        else { color = m[y][x]; run = 1; } } }
    for (x = 0; x < size; x++) { run = 0; color = -1;
      for (y = 0; y < size; y++) {
        if (m[y][x] === color) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
        else { color = m[y][x]; run = 1; } } }
    for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++)
      if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
    function finderLike(get, n) { var s = 0;
      for (var i = 0; i + 7 <= n; i++) {
        var pat = 0; for (var k = 0; k < 7; k++) pat = pat << 1 | get(i + k);
        if (pat !== 0x5D) continue;
        var before = i >= 4 && [1, 2, 3, 4].every(function (k) { return get(i - k) === 0; });
        var after = i + 11 <= n && [7, 8, 9, 10].every(function (k) { return get(i + k) === 0; });
        if (before || after) s += 40;
      } return s; }
    for (y = 0; y < size; y++) score += finderLike(function (i) { return m[y][i]; }, size);
    for (x = 0; x < size; x++) (function (xx) {
      score += finderLike(function (i) { return m[i][xx]; }, size); })(x);
    var dark = 0; m.forEach(function (r) { r.forEach(function (c) { dark += c; }); });
    var total = size * size, k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    return score + Math.max(0, k) * 10;
  }
  function qrSVG(text, px) {
    var qr = qrEncode(text); if (!qr) return '';
    var n = qr.size, q = 4, d = '';
    qr.modules.forEach(function (row, y) { row.forEach(function (c, x) {
      if (c) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z'; }); });
    return '<svg class="lithos-qr" role="img" aria-label="QR" width="' + (px || 180) +
      '" height="' + (px || 180) + '" viewBox="0 0 ' + (n + 2 * q) + ' ' + (n + 2 * q) +
      '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/>' +
      '<path d="' + d + '" fill="#000"/></svg>';
  }
  /* Specimen label payload + scan parsing (deep links the app understands). */
  var SITE = 'https://ahmedfatouh11.github.io/rockid/app/';
  function specimenPayload(id) { return SITE + '#specimen:' + encodeURIComponent(id); }
  function entryPayload(kind, id) { return SITE + '#entry:' + kind + ':' + encodeURIComponent(id); }
  function workspacePayload(code) { return SITE + '#workspace:' + encodeURIComponent(code); }
  function parseScanPayload(text) {
    var s = String(text || '').trim(), m;
    if ((m = /#specimen:([^&\s]+)/.exec(s)) || (m = /^lithos:specimen:(.+)$/.exec(s)))
      return { kind: 'specimen', id: decodeURIComponent(m[1]) };
    if ((m = /#entry:([mr]):([^&\s]+)/.exec(s)))
      return { kind: 'entry', entryKind: m[1], id: decodeURIComponent(m[2]) };
    if ((m = /#workspace:([^&\s]+)/.exec(s)))
      return { kind: 'workspace', code: decodeURIComponent(m[1]).toUpperCase() };
    if (/^[A-Za-z0-9_-]{3,64}$/.test(s)) return { kind: 'code', id: s };
    return null;
  }
  function barcodeSupport(win) {
    return !!(win && 'BarcodeDetector' in win && win.navigator &&
      win.navigator.mediaDevices && win.navigator.mediaDevices.getUserMedia);
  }
  function voiceSupport(win) {
    return !!(win && (win.SpeechRecognition || win.webkitSpeechRecognition));
  }

  /* ---------- offline region packs: manifest format, NO invented priors ---------- */
  /* A pack is metadata + entry/photo lists a curator supplies. Geological
     priors are rejected unless they carry a source and a calibration note,
     and even then the app does not apply them (no calibrated model yet). */
  function validateRegionPack(o) {
    var errors = [];
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, errors: ['not an object'] };
    if (o.format !== 'lithos-region-pack') errors.push('format must be lithos-region-pack');
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(String(o.id || ''))) errors.push('id: lowercase slug required');
    if (!o.name || typeof o.name !== 'string') errors.push('name required');
    if (!Number.isInteger(o.version) || o.version < 1) errors.push('version: positive integer required');
    if (!Array.isArray(o.entries) || o.entries.some(function (e) { return typeof e !== 'string'; }))
      errors.push('entries: array of entry ids required');
    if (o.photos != null && !Array.isArray(o.photos)) errors.push('photos: array required');
    if (o.priors != null) {
      var p = o.priors;
      if (!p || typeof p !== 'object' || !p.source || !p.calibration)
        errors.push('priors rejected: source and calibration are required, and priors are never applied without a calibrated model');
    }
    if (o.source != null && typeof o.source !== 'string') errors.push('source: string required');
    return { ok: errors.length === 0, errors: errors,
             pack: errors.length ? null : { format: o.format, id: o.id, name: o.name,
               version: o.version, entries: o.entries.slice(),
               photos: (o.photos || []).slice(), source: o.source || '',
               priorsApplied: false } };
  }
  function regionPackTemplate() {
    return { format: 'lithos-region-pack', id: 'example-region', name: 'Example region',
      version: 1, source: 'Curator name / institution and reference (required for real packs)',
      entries: [], photos: [] };
  }

  /* ---------- classroom: assignments, worksheets, exam revision (pure parts) ---------- */
  function makeAssignment(input, role) {
    input = input || {};
    var title = String(input.title || '').trim().slice(0, 140);
    if (!title) return null;
    return { id: 'as' + hashStr(title + '|' + (input.due || '') + '|' + Date.now()).toString(36),
      title: title, instructions: String(input.instructions || '').slice(0, 2000),
      due: /^\d{4}-\d{2}-\d{2}$/.test(input.due || '') ? input.due : '',
      typeIds: (input.typeIds || []).filter(function (x) { return typeof x === 'string'; }).slice(0, 30),
      createdByRole: role || 'student', practice: role === 'student',
      createdAt: Date.now() };
  }
  /* Printable worksheet questions from real entry data only. */
  function worksheetQuestions(types, seed, count) {
    var rand = rng(seed || 1), pool = shuffled(types, rand), out = [];
    var kinds = ['hardness', 'formula', 'identify'];
    pool.slice(0, count || 8).forEach(function (x, i) {
      var kind = kinds[i % kinds.length], o = x.o || x;
      if (kind === 'formula' && !o.formula) kind = 'identify';
      if (kind === 'hardness' && o.hMin == null) kind = 'identify';
      out.push({ typeId: o.id, kind: kind,
        answer: kind === 'hardness' ? qLabel(o, 'hardness')
          : kind === 'formula' ? o.formula : (o.en + ' / ' + o.ar) });
    });
    return out;
  }
  /* Deterministic exam revision set: same seed -> same set, for a whole class. */
  function examSet(minerals, seedText, count) {
    var base = hashStr('lithos-exam-' + seedText), out = [], used = {};
    for (var i = 0; out.length < (count || 10) && i < 200; i++) {
      var q = makeQuestion(minerals, base + i * 104729, QKINDS[(base + i) % QKINDS.length]);
      if (q && !used[q.id + q.kind]) { used[q.id + q.kind] = 1; out.push(q); }
    }
    return out;
  }

  /* ---------- workspace backend client (config-flagged, mockable) ---------- */
  /* Activation is Ahmed's decision: enabled defaults false and no network
     call is made while disabled. Deployment sets window.LITHOS_WS_BACKEND
     = {enabled:true, url, anonKey} before features.js loads, after the
     schema in docs/workspace-schema.sql is applied and RLS is verified.
     The anon/publishable key is public by design; RLS is the guard. */
  var WS_BACKEND = Object.assign({ enabled: false, url: '', anonKey: '' },
    (typeof window !== 'undefined' && window.LITHOS_WS_BACKEND) || {});
  function wsRequest(cfg, token, method, path, body, extraHeaders) {
    var headers = { apikey: cfg.anonKey, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    Object.assign(headers, extraHeaders || {});
    return { url: cfg.url.replace(/\/$/, '') + '/rest/v1/' + path,
             method: method, headers: headers,
             body: body == null ? undefined : JSON.stringify(body) };
  }
  function createWsClient(cfg, deps) {
    deps = deps || {};
    var doFetch = deps.fetch || (typeof fetch !== 'undefined' ? fetch : null);
    var getToken = deps.getToken || function () {
      var u = window.RockAuth && RockAuth.user(); return u && u.access; };
    function call(method, path, body, headers) {
      if (!cfg.enabled) return Promise.resolve({ disabled: true, data: null });
      if (!cfg.url || !cfg.anonKey || !doFetch)
        return Promise.resolve({ error: 'backend not configured', data: null });
      var req = wsRequest(cfg, getToken(), method, path, body, headers);
      return doFetch(req.url, { method: req.method, headers: req.headers, body: req.body })
        .then(function (r) {
          return r.text().then(function (t) {
            var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
            return r.ok ? { data: j, status: r.status }
                        : { error: (j && (j.message || j.hint)) || ('HTTP ' + r.status), status: r.status, data: null };
          });
        })
        .catch(function () { return { error: 'offline', data: null }; });
    }
    var rep = { Prefer: 'return=representation' };
    return {
      enabled: !!cfg.enabled,
      listWorkspaces: function () {
        return call('GET', 'workspaces?select=id,name,invite_code,created_by,created_at&order=created_at.desc'); },
      createWorkspace: function (name, role) {
        return call('POST', 'rpc/create_workspace', { p_name: name, p_role: role || 'professor' }, rep); },
      joinByCode: function (code, role) {
        return call('POST', 'rpc/join_workspace',
          { p_code: String(code || '').trim().toUpperCase(), p_role: role || 'student' }, rep); },
      listMembers: function (wsId) {
        return call('GET', 'workspace_members?workspace_id=eq.' + encodeURIComponent(wsId) +
          '&select=user_id,role,status,joined_at'); },
      setMemberStatus: function (wsId, userId, status) {
        return call('PATCH', 'workspace_members?workspace_id=eq.' + encodeURIComponent(wsId) +
          '&user_id=eq.' + encodeURIComponent(userId), { status: status }, rep); },
      listPosts: function (wsId) {
        return call('GET', 'workspace_posts?workspace_id=eq.' + encodeURIComponent(wsId) +
          '&select=*&order=pinned.desc,created_at.desc&limit=100'); },
      createPost: function (wsId, post) {
        return call('POST', 'workspace_posts', { workspace_id: wsId, title: post.title,
          body: post.body, tags: post.tags || [], enc_entry_id: post.encEntryId || null,
          identification: post.identification || null }, rep); },
      listComments: function (postId) {
        return call('GET', 'workspace_comments?post_id=eq.' + encodeURIComponent(postId) +
          '&select=*&order=created_at.asc'); },
      createComment: function (postId, body) {
        return call('POST', 'workspace_comments', { post_id: postId, body: body }, rep); },
      acceptComment: function (postId, commentId) {
        return call('POST', 'rpc/accept_comment', { p_post: postId, p_comment: commentId }, rep); },
      reportPost: function (postId, reason) {
        return call('POST', 'workspace_reports', { post_id: postId, reason: reason || '' }, rep); },
      moderatePost: function (postId, hidden) {
        return call('PATCH', 'workspace_posts?id=eq.' + encodeURIComponent(postId),
          { hidden: !!hidden }, rep); },
      listAssignments: function (wsId) {
        return call('GET', 'workspace_assignments?workspace_id=eq.' + encodeURIComponent(wsId) +
          '&select=*&order=due.asc.nullslast,created_at.desc'); },
      createAssignment: function (wsId, a) {
        return call('POST', 'workspace_assignments', { workspace_id: wsId, title: a.title,
          instructions: a.instructions || '', due: a.due || null,
          type_ids: a.typeIds || [] }, rep); }
    };
  }
  var wsClient = createWsClient(WS_BACKEND, {});

  /* ---------- shared feature-wave helpers ---------- */
  function studentSafe() { return !!prefs().studentSafe; }
  function learnState2() {
    var st = learnState();
    st.xp = st.xp || 0; st.paths = st.paths || {}; st.daily = st.daily || {};
    st.streakDays = st.streakDays || 0; st.lastDay = st.lastDay || '';
    return st;
  }
  function questionHTML(q, answered, pick, action) {
    var m = MIN.filter(function (x) { return x.id === q.id; })[0]; if (!m) return '';
    var what = { hardness: L('ما صلابة ', 'What is the hardness of '),
                 formula: L('ما صيغة ', 'What is the formula of '),
                 sg: L('ما الوزن النوعي لـ', 'What is the specific gravity of '),
                 streak: L('ما لون مخدش ', 'What is the streak of ') }[q.kind];
    var h = '<p class="lithos-q"><b>' + esc(what + nm(m) + ' (' + (ar() ? m.en : m.ar) + ')؟') +
      '</b></p><div class="chips" role="group">';
    q.opts.forEach(function (id) {
      var o = MIN.filter(function (x) { return x.id === id; })[0];
      var cls = 'chip' + (answered && id === q.id ? ' on' : '');
      h += '<button class="' + cls + '"' + (answered ? ' disabled' : '') +
        ' onclick="' + action + '(\'' + id + '\')">' + esc(qLabel(o, q.kind)) + '</button>';
    });
    h += '</div>';
    if (answered) h += '<p role="status">' + esc(pick === q.id
      ? L('صحيح. ', 'Correct. ') + nm(m) + ': ' + qLabel(m, q.kind)
      : L('ليس تمامًا. الصحيح: ', 'Not quite. Correct: ') + nm(m) + ': ' + qLabel(m, q.kind)) +
      ' <button class="btn ghost sm" onclick="App.openMineral(\'' + m.id + '\')">' +
      esc(L('اقرأ عنه', 'Read about it')) + '</button></p>';
    return h;
  }
  function printDoc(title, bodyHTML, dir) {
    var w = window.open('', '_blank'); if (!w) return false;
    w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(title) + '</title>' +
      '<body style="font:16px/1.7 system-ui;max-width:760px;margin:32px auto;padding:0 20px" dir="' +
      (dir || (ar() ? 'rtl' : 'ltr')) + '">' + bodyHTML +
      '<script>onload=function(){setTimeout(function(){print()},300)}<\/script></body>');
    w.document.close(); return true;
  }

  /* ---------- smart capture v2 ---------- */
  function capState() {
    if (!S.cap) S.cap = { photo1: null, q1: null, photo2: null, q2: null,
      scaleMm: null, fillPct: null, specMm: null };
    return S.cap;
  }
  function smartCaptureView() {
    var c = capState();
    var a = assessCapture(c.q1, { angle2: !!c.photo2, scaleMm: c.scaleMm, fillPct: c.fillPct });
    var h = '<div class="grid"><section class="panel lithos-capture"><h1>' +
      esc(L('تصوير ذكي موجّه', 'Guided smart capture')) + '</h1>' +
      '<p class="small">' + esc(L('ثلاث خطوات اختيارية تحسّن التعرّف: صورة واضحة، زاوية ثانية، ومرجع مقياس. الفحوصات إرشادية وغير مُعايرة بعد، ولا تمنعك أبدًا من المتابعة.',
        'Three optional steps that improve identification: a clear photo, a second angle, and a scale reference. The checks are guidance only, not yet calibrated, and never block you.')) + '</p>' +
      '<ol class="lithos-steps">' +
      '<li><h2>' + esc(L('الصورة الأساسية', 'Main photo')) + '</h2>' +
      (c.photo1 ? '<img class="shot" src="' + esc(c.photo1) + '" alt="' +
        esc(L('صورتك الأساسية', 'Your main photo')) + '">' : '') +
      '<label class="btn"><input type="file" accept="image/*" capture="environment" class="vh" onchange="App.capPhoto(this,1)">' +
      esc(L('صوّر أو اختر', 'Photograph or pick')) + '</label></li>' +
      '<li><h2>' + esc(L('زاوية ثانية', 'Second angle')) + '</h2>' +
      '<p class="small">' + esc(L('اقلب العينة أو صوّرها من الجانب؛ الأسطح المختلفة تكشف معادن وملمسًا لا يظهر من زاوية واحدة.',
        'Flip the specimen or shoot from the side; different faces reveal minerals and texture one angle hides.')) + '</p>' +
      (c.photo2 ? '<img class="shot" src="' + esc(c.photo2) + '" alt="' +
        esc(L('الزاوية الثانية', 'Second angle')) + '">' : '') +
      '<label class="btn ghost"><input type="file" accept="image/*" capture="environment" class="vh" onchange="App.capPhoto(this,2)">' +
      esc(L('أضف زاوية ثانية', 'Add a second angle')) + '</label></li>' +
      '<li><h2>' + esc(L('مرجع مقياس', 'Scale reference')) + '</h2>' +
      '<p class="small">' + esc(L('ضع بجانب العينة بطاقة بنكية (عرضها 85.6 مم) أو مسطرة أو عملة تعرف قطرها، في نفس مستوى العينة.',
        'Place a bank card (85.6 mm wide), a ruler, or a coin whose diameter you know beside the specimen, in the same plane.')) + '</p>' +
      '<label class="f" for="cap-ref">' + esc(L('المرجع', 'Reference')) + '</label>' +
      '<select id="cap-ref"><option value="85.6">' + esc(L('بطاقة بنكية — 85.6 مم', 'Bank card — 85.6 mm')) + '</option>' +
      '<option value="100">' + esc(L('مسطرة — 100 مم', 'Ruler — 100 mm')) + '</option>' +
      '<option value="custom">' + esc(L('عملة / أخرى (أدخل مم)', 'Coin / other (enter mm)')) + '</option></select> ' +
      '<input id="cap-refmm" type="number" min="1" step="0.1" inputmode="decimal" style="width:110px" aria-label="' +
      esc(L('قطر المرجع بالمليمتر', 'Reference size in mm')) + '">' +
      '<label class="f" for="cap-fill">' + esc(L('كم تملأ العينة من عرض الإطار؟ %', 'How much of the frame width does the specimen fill? %')) + '</label>' +
      '<input id="cap-fill" type="range" min="5" max="100" value="' + (c.fillPct || 60) + '">' +
      '<label class="f" for="cap-reffrac">' + esc(L('وكم يملأ المرجع من عرض الإطار؟ %', 'And the reference? %')) + '</label>' +
      '<input id="cap-reffrac" type="range" min="5" max="100" value="40"> ' +
      '<button class="btn ghost sm" onclick="App.capScale()">' + esc(L('احسب الحجم التقريبي', 'Estimate size')) + '</button>' +
      (c.specMm ? '<p role="status">' + esc(L('حجم العينة التقريبي: ' + c.specMm + ' مم (تقدير من الصورة، لا قياس مخبري).',
        'Approximate specimen size: ' + c.specMm + ' mm (a photo estimate, not a lab measurement).')) + '</p>' : '') +
      '</li></ol>' +
      '<section class="lithos-gates" aria-label="' + esc(L('فحوصات جودة إرشادية', 'Advisory quality checks')) + '">' +
      '<h2>' + esc(L('فحوصات جودة إرشادية (غير مُعايرة)', 'Advisory quality checks (uncalibrated)')) + '</h2><ul>' +
      a.gates.map(function (g) {
        return '<li data-gate="' + g.id + '" data-status="' + g.status + '">' +
          esc(g.status === 'pass' ? '✓ ' : g.status === 'warn' ? '• ' : '○ ') + esc(g.msg) + '</li>';
      }).join('') + '</ul></section>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.capIdentify()">' +
      esc(L('تابع للتعرّف الآن', 'Continue to identification')) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'identify\')">' +
      esc(L('عرّف بالخصائص بدلًا من ذلك', 'Identify by properties instead')) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'fieldtests\')">' +
      esc(L('اختبارات ميدانية', 'Field tests')) + '</button></div>' +
      '<p class="small">' + esc(L('المتابعة متاحة دائمًا حتى مع التحذيرات؛ الصورة الأفضل تعطي نتيجة أرجح، لا نتيجة مضمونة.',
        'Continuing is always available, warnings or not; a better photo gives a likelier result, never a guaranteed one.')) + '</p>' +
      '</section></div>';
    return h;
  }

  /* ---------- QR specimen labels + scan-to-open ---------- */
  function labelTarget() {
    if (S.labelSel) return S.labelSel;
    if (S.specimens && S.specimens.length)
      return { kind: 'specimen', id: String(S.specimens[0].id) };
    return { kind: 'entry', entryKind: 'm', id: 'quartz' };
  }
  function labelsView() {
    var t = labelTarget();
    var payload = t.kind === 'specimen' ? specimenPayload(t.id)
      : entryPayload(t.entryKind || 'm', t.id);
    var name = '';
    if (t.kind === 'specimen') {
      var sp = (S.specimens || []).filter(function (x) { return String(x.id) === String(t.id); })[0];
      name = sp ? (sp.result || sp.resultEn || t.id) : t.id;
    } else { var f = findType(t.id); name = f ? nm(f.o) : t.id; }
    var canScan = barcodeSupport(window);
    var h = '<div class="grid"><section class="panel lithos-labels"><h1>' +
      esc(L('ملصقات عينات برمز QR', 'QR specimen labels')) + '</h1>' +
      '<p class="small">' + esc(L('اطبع الملصق والصقه على العينة أو علبتها؛ مسحه لاحقًا يفتح العينة في Lithos. الرمز يُولَّد على جهازك ويعمل دون اتصال.',
        'Print the label for the specimen or its box; scanning it later opens the specimen in Lithos. The code is generated on your device and works offline.')) + '</p>' +
      '<label class="f" for="label-type">' + esc(L('نوع من الموسوعة', 'Encyclopedia type')) + '</label>' +
      '<select id="label-type" onchange="App.labelForType(this.value)">' +
      typeOptions(t.kind === 'entry' ? t.id : '') + '</select>';
    if (S.specimens && S.specimens.length)
      h += '<label class="f" for="label-specimen">' + esc(L('أو عينة محفوظة', 'Or a saved specimen')) + '</label>' +
        '<select id="label-specimen" onchange="App.labelForSpecimen(this.value)">' +
        S.specimens.map(function (x) {
          return '<option value="' + esc(String(x.id)) + '"' +
            (t.kind === 'specimen' && String(t.id) === String(x.id) ? ' selected' : '') + '>' +
            esc(x.result || x.resultEn || String(x.id)) + '</option>';
        }).join('') + '</select>';
    h += '<figure class="lithos-label">' + qrSVG(payload, 200) +
      '<figcaption><b>' + esc(name) + '</b><br><span dir="ltr">' + esc(payload) + '</span></figcaption></figure>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.labelPrintCurrent()">' + esc(L('اطبع الملصق', 'Print label')) + '</button>' +
      (t.kind === 'entry'
        ? '<button class="btn ghost" onclick="App.' + (t.entryKind === 'r' ? 'openRock' : 'openMineral') +
          '(\'' + esc(t.id) + '\')">' + esc(L('افتح في الموسوعة', 'Open in encyclopedia')) + '</button>'
        : '<button class="btn ghost" onclick="App.go(\'notebook\')">' +
          esc(L('افتح دفتر العينات', 'Open specimen notebook')) + '</button>') +
      '</div>' +
      '<h2>' + esc(L('امسح ملصقًا لفتحه', 'Scan a label to open it')) + '</h2>' +
      (canScan
        ? '<button class="btn" onclick="App.labelScan()">' + esc(L('افتح الكاميرا للمسح', 'Open camera to scan')) + '</button>' +
          '<div id="label-scan" aria-live="polite"></div>'
        : '<p class="small">' + esc(L('المسح بالكاميرا غير متاح في هذا المتصفح؛ الصق رابط الملصق أو كوده هنا بدلًا من ذلك.',
            'Camera scanning is not available in this browser; paste the label link or code here instead.')) + '</p>') +
      '<label class="f" for="label-code">' + esc(L('رابط أو كود الملصق', 'Label link or code')) + '</label>' +
      '<input id="label-code" style="width:100%" autocomplete="off" placeholder="https://…#specimen:…"> ' +
      '<button class="btn ghost sm" onclick="App.labelOpenCode()">' + esc(L('افتح', 'Open')) + '</button>' +
      (S.flash ? '<p class="small" role="status">' + esc(S.flash) + '</p>' : '') +
      '</section></div>';
    return h;
  }
  function openScanTarget(p) {
    if (!p) { S.flash = L('لم أتعرف على هذا الكود.', 'That code was not recognised.'); render(); return; }
    if (p.kind === 'entry') {
      var f = findType(p.id);
      if (f) { if (f.kind === 'r') App.openRock(p.id); else App.openMineral(p.id); return; }
    }
    if (p.kind === 'specimen') {
      var sp = (S.specimens || []).filter(function (x) { return String(x.id) === String(p.id); })[0];
      if (sp) { S.labelSel = { kind: 'specimen', id: String(p.id) }; App.go('notebook'); return; }
      S.labelSel = { kind: 'specimen', id: String(p.id) };
      S.flash = L('هذه العينة ليست على هذا الجهاز؛ الملصق نفسه صالح، والعينة تُفتح على جهاز صاحبها أو بعد المزامنة.',
        'That specimen is not on this device; the label is valid, and the specimen opens on its owner\'s device or after sync.');
      App.go('labels'); return;
    }
    if (p.kind === 'workspace') {
      var st = wsState(), sp2 = st.spaces.filter(function (x) { return x.code === p.code; })[0];
      if (sp2) { st.active = sp2.id; wsSave(st); App.go('workspace'); return; }
      S.flash = L('كود المساحة هذا ليس على جهازك؛ الانضمام من جهاز آخر يحتاج تفعيل الخادم.',
        'That workspace code is not on your device; joining from another device needs the backend activated.');
      App.go('workspace'); return;
    }
    var f2 = findType(p.id);
    if (f2) { if (f2.kind === 'r') App.openRock(p.id); else App.openMineral(p.id); return; }
    S.flash = L('لم أتعرف على هذا الكود.', 'That code was not recognised.'); render();
  }

  /* ---------- classroom on the local workspace ---------- */
  function classroomState() { return load(LS.classroom, { spaces: {} }); }
  function activeSpace() {
    var st = wsState();
    return st.spaces.filter(function (x) { return x.id === st.active; })[0] || null;
  }
  function classroomBucket() {
    var sp = activeSpace(), key = sp ? sp.id : 'personal';
    var all = classroomState();
    all.spaces[key] = all.spaces[key] || { assignments: [], submissions: {} };
    return { all: all, key: key, bucket: all.spaces[key], space: sp };
  }
  function classroomView() {
    var ctx = classroomBucket(), sp = ctx.space;
    var role = sp ? sp.role : 'student';
    var h = '<div class="grid"><section class="panel lithos-classroom"><h1>' +
      esc(L('الفصل الدراسي', 'Classroom')) + '</h1>' +
      '<p class="small">' + esc(sp
        ? L('مساحة «' + sp.name + '» · دورك: ' + role + '. المهام وأوراق العمل والمراجعة تعمل على هذا الجهاز الآن؛ المزامنة بين الأجهزة تنتظر تفعيل الخادم.',
            'Workspace "' + sp.name + '" · your role: ' + role + '. Assignments, worksheets and revision work on this device now; cross-device sync awaits backend activation.')
        : L('لا مساحة نشطة: هذه مهام تدريب شخصية. أنشئ مساحة نقاش أو انضم إليها لمهام مقرر كامل.',
            'No active workspace: these are personal practice assignments. Create or join a discussion workspace for full course assignments.')) + '</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn ghost sm" onclick="App.go(\'workspace\')">' + esc(L('مساحة النقاش', 'Discussion workspace')) + '</button>' +
      '<button class="btn ghost sm" aria-pressed="' + studentSafe() + '" onclick="App.prefToggle(\'studentSafe\')">' +
      esc(L('وضع الطالب الآمن', 'Student-safe mode')) + (studentSafe() ? ' ✓' : '') + '</button></div>' +
      '<p class="small">' + esc(L('وضع الطالب الآمن: يخفي روابط الذكاء الاصطناعي والمشاركة الخارجية من إجراءات Lithos، ويبقي التعرّف والموسوعة والتعلم. لا يقفل أي محتوى تعليمي.',
        'Student-safe mode hides AI and external-sharing actions inside Lithos and keeps identification, encyclopedia and learning. It locks no learning content.')) + '</p>' +
      '<h2>' + esc(L('المهام', 'Assignments')) + '</h2>';
    if (!ctx.bucket.assignments.length)
      h += '<p class="small" role="status">' + esc(L('لا مهام بعد. أنشئ أول مهمة بالأسفل.',
        'No assignments yet. Create the first one below.')) + '</p>';
    ctx.bucket.assignments.forEach(function (a) {
      var sub = ctx.bucket.submissions[a.id] || {};
      h += '<article class="panel lithos-assignment"><h3>' + esc(a.title) +
        (a.practice ? ' <span class="small">(' + esc(L('تدريب شخصي', 'personal practice')) + ')</span>' : '') + '</h3>' +
        (a.due ? '<p class="small">' + esc(L('التسليم: ', 'Due: ')) + esc(a.due) + '</p>' : '') +
        (a.instructions ? '<p>' + esc(a.instructions) + '</p>' : '') +
        ((a.typeIds || []).length ? '<div class="chips">' + a.typeIds.map(function (id) {
          var f = findType(id); return f ? '<button class="chip" onclick="App.' +
            (f.kind === 'r' ? 'openRock' : 'openMineral') + '(\'' + id + '\')">' + esc(nm(f.o)) + '</button>' : '';
        }).join('') + '</div>' : '') +
        '<label class="small"><input type="checkbox"' + (sub.done ? ' checked' : '') +
        ' onchange="App.asDone(\'' + a.id + '\',this.checked)"> ' +
        esc(L('أنجزتها', 'I completed this')) + '</label> ' +
        '<button class="btn ghost sm" onclick="App.asWorksheet(\'' + a.id + '\',false)">' +
        esc(L('ورقة عمل للطباعة', 'Printable worksheet')) + '</button> ' +
        (role !== 'student'
          ? '<button class="btn ghost sm" onclick="App.asWorksheet(\'' + a.id + '\',true)">' +
            esc(L('مع مفتاح الإجابة', 'With answer key')) + '</button>' : '') +
        '</article>';
    });
    h += '<h2>' + esc(role === 'student'
        ? L('مهمة تدريب جديدة', 'New practice assignment')
        : L('مهمة جديدة للمقرر', 'New course assignment')) + '</h2>' +
      '<label class="f" for="as-title">' + esc(L('العنوان', 'Title')) + '</label>' +
      '<input id="as-title" style="width:100%" placeholder="' +
      esc(L('مثال: تعرّف على 5 معادن من علبة المعمل', 'e.g. Identify 5 minerals from the lab tray')) + '">' +
      '<label class="f" for="as-inst">' + esc(L('التعليمات', 'Instructions')) + '</label>' +
      '<textarea id="as-inst" rows="3" style="width:100%"></textarea>' +
      '<label class="f" for="as-due">' + esc(L('تاريخ التسليم (اختياري)', 'Due date (optional)')) + '</label>' +
      '<input id="as-due" type="date"> ' +
      '<label class="f" for="as-type">' + esc(L('أضف أنواعًا للمهمة', 'Add types to the assignment')) + '</label>' +
      '<select id="as-type">' + typeOptions('') + '</select> ' +
      '<button class="btn ghost sm" onclick="App.asAddType()">' + esc(L('أضف النوع', 'Add type')) + '</button>' +
      '<div class="chips">' + (S.asTypes || []).map(function (id) {
        var f = findType(id); return f ? '<span class="chip on">' + esc(nm(f.o)) + '</span>' : '';
      }).join('') + '</div>' +
      '<button class="btn" onclick="App.asCreate()">' + esc(L('أنشئ المهمة', 'Create assignment')) + '</button>' +
      '<h2>' + esc(L('مراجعة امتحان', 'Exam revision')) + '</h2>' +
      '<p class="small">' + esc(L('مجموعة أسئلة حتمية: نفس البذرة تعطي نفس المجموعة للفصل كله، دون خادم.',
        'A deterministic question set: the same seed gives the whole class the same set, no server needed.')) + '</p>' +
      '<label class="f" for="exam-seed">' + esc(L('بذرة المجموعة (اسم المقرر مثلًا)', 'Set seed (e.g. course name)')) + '</label>' +
      '<input id="exam-seed" value="' + esc(sp ? sp.name : 'Lithos') + '"> ' +
      '<button class="btn ghost sm" onclick="App.examStart()">' + esc(L('ابدأ المراجعة', 'Start revision')) + '</button> ' +
      '<button class="btn ghost sm" onclick="App.examPrint()">' + esc(L('اطبع مجموعة المراجعة', 'Print revision set')) + '</button>';
    if (S.exam) {
      var q = S.exam.qs[S.exam.idx];
      h += '<section class="lithos-exam"><h3>' + esc(L('سؤال ' + (S.exam.idx + 1) + ' من ' + S.exam.qs.length +
        ' · صحيح: ' + S.exam.correct, 'Question ' + (S.exam.idx + 1) + ' of ' + S.exam.qs.length +
        ' · correct: ' + S.exam.correct)) + '</h3>' +
        (q ? questionHTML(q, S.exam.answered, S.exam.pick, 'App.examPick') : '') +
        (S.exam.answered && S.exam.idx + 1 < S.exam.qs.length
          ? '<button class="btn" onclick="App.examNext()">' + esc(L('التالي', 'Next')) + '</button>' : '') +
        (S.exam.answered && S.exam.idx + 1 >= S.exam.qs.length
          ? '<p role="status"><b>' + esc(L('انتهت المراجعة: ' + S.exam.correct + ' من ' + S.exam.qs.length,
              'Revision complete: ' + S.exam.correct + ' of ' + S.exam.qs.length)) + '</b></p>' : '') +
        '</section>';
    }
    return h + '</section></div>';
  }
  function worksheetHTML(a, withKey) {
    var types = (a.typeIds || []).map(findType).filter(Boolean);
    if (!types.length) types = allTypes().slice(0, 8);
    var qs = worksheetQuestions(types, hashStr(a.id), Math.min(10, types.length));
    var body = '<h1>Lithos — ' + esc(a.title) + '</h1>' +
      '<p>' + esc(L('الاسم: ____________   التاريخ: ____________   المقرر: ____________',
        'Name: ____________   Date: ____________   Course: ____________')) + '</p>' +
      (a.instructions ? '<p>' + esc(a.instructions) + '</p>' : '') + '<ol>' +
      qs.map(function (q) {
        var f = findType(q.typeId), name = f ? nm(f.o) + ' (' + (ar() ? f.o.en : f.o.ar) + ')' : q.typeId;
        var prompt = q.kind === 'hardness'
          ? L('ما صلابة ' + name + '؟ وكيف تختبرها بأمان؟', 'What is the hardness of ' + name + ', and how do you test it safely?')
          : q.kind === 'formula'
          ? L('اكتب صيغة ' + name + ' واشرح رمزًا واحدًا فيها.', 'Write the formula of ' + name + ' and explain one symbol in it.')
          : L('صف ' + name + ' بثلاث خصائص قابلة للملاحظة، واذكر اختبار تأكيد واحدًا.',
              'Describe ' + name + ' with three observable properties and one confirmation test.');
        return '<li><p>' + esc(prompt) + '</p><p>________________________________________</p></li>';
      }).join('') + '</ol>' +
      '<p class="small">' + esc(L('تذكير: نتيجة الصورة تقدير، والاختبار الميداني أو المعملي يؤكد.',
        'Reminder: a photo result is an estimate; a field or lab test confirms.')) + '</p>';
    if (withKey) body += '<h2 style="page-break-before:always">' +
      esc(L('مفتاح الإجابة (للمعلم)', 'Answer key (teacher)')) + '</h2><ol>' +
      qs.map(function (q) { var f = findType(q.typeId);
        return '<li>' + esc((f ? nm(f.o) : q.typeId) + ': ' + q.answer) + '</li>'; }).join('') + '</ol>';
    return body;
  }

  /* ---------- learn paths + daily challenge (wraps the free quiz) ---------- */
  function learnViewNew() {
    var st = learnState2(), today = dayKey();
    var daily = dailyChallenge(MIN, today);
    var dState = st.daily[today] || { answers: {} };
    var dDone = Object.keys(dState.answers).length;
    var h = '<div class="grid"><section class="panel lithos-learn"><h1>' +
      esc(L('تعلّم واكتشف', 'Learn and discover')) + '</h1>' +
      '<p class="small" role="status">' + esc(L(
        'نقاط الخبرة: ' + st.xp + ' · أيام متتالية: ' + st.streakDays +
        ' · إجابات صحيحة: ' + st.score + ' من ' + st.total,
        'XP: ' + st.xp + ' · day streak: ' + st.streakDays +
        ' · correct: ' + st.score + ' of ' + st.total)) + '</p>' +
      '<h2>' + esc(L('تحدي اليوم', 'Daily challenge')) + '</h2>' +
      '<p class="small">' + esc(L('خمسة أسئلة، نفسها للجميع اليوم (' + today + '). أنجزت ' + dDone + ' من 5.',
        'Five questions, the same for everyone today (' + today + '). You have done ' + dDone + ' of 5.')) + '</p>' +
      '<progress max="5" value="' + dDone + '" aria-label="' +
      esc(L('تقدم تحدي اليوم', 'Daily challenge progress')) + '"></progress>';
    daily.forEach(function (q, i) {
      var ans = dState.answers[i];
      h += '<section class="lithos-daily-q"><h3>' + esc(L('سؤال ' + (i + 1), 'Question ' + (i + 1))) + '</h3>' +
        questionHTML(q, !!ans, ans && ans.pick, 'App.dailyPick.bind(null,' + i + ')') + '</section>';
    });
    if (dDone >= 5) h += '<p role="status"><b>' + esc(L(
      'أكملت تحدي اليوم. سلسلتك: ' + st.streakDays + ' يوم.',
      'Daily challenge complete. Your streak: ' + st.streakDays + ' day(s).')) + '</b></p>';
    h += '<h2>' + esc(L('مسارات المستوى', 'Level paths')) + '</h2>' +
      '<p class="small">' + esc(L('كل المسارات مفتوحة للجميع؛ المستوى يرتّب التعلم ولا يقفل شيئًا.',
        'Every path is open to everyone; levels order learning and lock nothing.')) + '</p>';
    LEARN_PATHS.forEach(function (p) {
      var prog = pathProgress(st, p);
      h += '<section class="lithos-path"><h3>' + esc(L('المستوى ' + p.level + ': ' + p.ar,
        'Level ' + p.level + ': ' + p.en)) + '</h3>' +
        '<progress max="' + prog.total + '" value="' + prog.done + '" aria-label="' +
        esc(L(p.ar, p.en)) + '"></progress> <span class="small">' + prog.done + '/' + prog.total + '</span>' +
        '<div class="chips">' + p.units.map(function (u, i) {
          var done = ((st.paths[p.id] || []).indexOf(i) >= 0);
          return '<button class="chip' + (done ? ' on' : '') + '" onclick="App.pathStart(\'' +
            p.id + '\',' + i + ')">' + (done ? '✓ ' : '') + esc(L(u[1], u[2])) + '</button>';
        }).join('') + '</div></section>';
    });
    if (S.pathQuiz) {
      var pq = S.pathQuiz, q = pq.qs[pq.idx];
      h += '<section class="lithos-pathquiz"><h3>' + esc(L(
        'وحدة: سؤال ' + (pq.idx + 1) + ' من ' + pq.qs.length + ' · صحيح: ' + pq.correct,
        'Unit: question ' + (pq.idx + 1) + ' of ' + pq.qs.length + ' · correct: ' + pq.correct)) + '</h3>' +
        (q ? questionHTML(q, pq.answered, pq.pick, 'App.pathPick') : '') +
        (pq.answered && pq.idx + 1 < pq.qs.length
          ? '<button class="btn" onclick="App.pathNext()">' + esc(L('التالي', 'Next')) + '</button>' : '') +
        (pq.finished ? '<p role="status"><b>' + esc(pq.passed
          ? L('أكملت الوحدة. أحسنت!', 'Unit complete. Well done!')
          : L('أعد المحاولة متى شئت؛ الوحدة تبقى مفتوحة.', 'Retry whenever you like; the unit stays open.')) +
          '</b></p>' : '') + '</section>';
    }
    h += '</section></div>';
    return h + learnView();
  }

  /* ---------- fossil / gemstone / thin-section modes + region packs ---------- */
  var MODES = {
    fossil: { ar: 'الأحافير', en: 'Fossils',
      warnAr: 'الصورة وحدها لا تحسم نوع الأحفورة ولا عمرها. لا تجمع من مواقع محمية، ولا تنظّف بحمض، والتأكيد عند متخصص أو متحف.',
      warnEn: 'A photo alone cannot settle a fossil\'s species or age. Do not collect from protected sites, do not clean with acid, and get confirmation from a specialist or museum.',
      checks: [['شكل عام وتناظر', 'Overall shape and symmetry'],
               ['ملمس السطح والتفاصيل الدقيقة', 'Surface texture and fine detail'],
               ['الصخر المحيط وطبقته إن عُرفت', 'Host rock and layer, if known'],
               ['مقياس في الصورة ومكان عام دون إحداثيات دقيقة', 'Scale in photo; general locality, no precise coordinates']] },
    gem: { ar: 'الأحجار الكريمة', en: 'Gemstones',
      warnAr: 'لا تُقيَّم الأحجار الكريمة ولا تُؤكَّد هويتها من صورة. لا تشترِ ولا تبع بناءً على نتيجة التطبيق؛ التأكيد في معمل أحجار كريمة معتمد بأدوات قياس.',
      warnEn: 'Gemstones cannot be valued or confirmed from a photo. Do not buy or sell on an app result; confirmation belongs in an accredited gem lab with instruments.',
      checks: [['اللون وشفافيته في ضوء النهار', 'Colour and transparency in daylight'],
               ['شكل القطع وحالة الحواف', 'Cut shape and edge condition'],
               ['شوائب ظاهرة دون ادعاء تفسيرها', 'Visible inclusions, without claiming to interpret them'],
               ['لا اختبار خدش على حجر مصقول', 'No scratch test on a polished stone']] },
    thin: { ar: 'الشرائح الرقيقة', en: 'Thin sections',
      warnAr: 'إعداد الشرائح عمل معملي بمعدات ومواد خاصة؛ لا تحاوله في المنزل. هذه إرشادات ملاحظة فقط، والتعرف المعدني الدقيق يحتاج ميكروسكوبًا مستقطبًا وتدريبًا.',
      warnEn: 'Preparing thin sections is lab work with specialist equipment and materials; do not attempt it at home. This is observation guidance only; precise mineral identification needs a polarising microscope and training.',
      checks: [['ملاحظة دون محلل (PPL): اللون والتعدد اللوني', 'Plane-polarised (PPL): colour and pleochroism'],
               ['ملاحظة بالمحللين المتقاطعين (XPL): ألوان التداخل', 'Crossed polars (XPL): interference colours'],
               ['حدود الحبيبات ونسيجها', 'Grain boundaries and texture'],
               ['سجّل زاوية المسرح عند الانطفاء إن توفرت', 'Record extinction position if available']] }
  };
  function modesState() { return load(LS.modes, { checks: {}, notes: {} }); }
  function modesView() {
    var tab = S.modeTab || 'fossil', st = modesState();
    var h = '<div class="grid"><section class="panel lithos-modes"><h1>' +
      esc(L('أوضاع متخصصة وحزم مناطق', 'Specialist modes and region packs')) + '</h1>' +
      '<div class="chips" role="tablist">' +
      Object.keys(MODES).map(function (k) {
        return '<button class="chip' + (tab === k ? ' on' : '') + '" role="tab" aria-selected="' +
          (tab === k) + '" onclick="App.modeTab(\'' + k + '\')">' + esc(L(MODES[k].ar, MODES[k].en)) + '</button>';
      }).join('') +
      '<button class="chip' + (tab === 'packs' ? ' on' : '') + '" role="tab" aria-selected="' +
      (tab === 'packs') + '" onclick="App.modeTab(\'packs\')">' +
      esc(L('حزم مناطق أوفلاين', 'Offline region packs')) + '</button></div>';
    if (tab === 'packs') {
      var packs = load(LS.packs, []);
      h += '<h2>' + esc(L('حزم المناطق دون اتصال', 'Offline region packs')) + '</h2>' +
        '<p class="small">' + esc(L('حزمة المنطقة ملف بيان (manifest) يجهّزه أمين أو جامعة: قائمة مواد وصور ومصدرها. لا تُطبَّق أي احتمالات جيولوجية مسبقة — لا نموذج مُعاير بالمنطقة بعد، ولن نخترع أرقامًا.',
          'A region pack is a manifest a curator or university prepares: entry and photo lists with their source. No geological priors are applied — there is no region-calibrated model yet, and we will not invent numbers.')) + '</p>' +
        (packs.length ? packs.map(function (p) {
          return '<article class="panel"><h3>' + esc(p.name) + ' <span class="small">v' + p.version +
            ' · ' + p.entries.length + ' ' + esc(L('مادة', 'entries')) + '</span></h3>' +
            (p.source ? '<p class="small">' + esc(L('المصدر: ', 'Source: ')) + esc(p.source) + '</p>' : '') +
            '<div class="chips">' + p.entries.slice(0, 12).map(function (id) {
              var f = findType(id); return f ? '<button class="chip" onclick="App.' +
                (f.kind === 'r' ? 'openRock' : 'openMineral') + '(\'' + id + '\')">' + esc(nm(f.o)) + '</button>' : '';
            }).join('') + '</div></article>';
        }).join('') : '<p class="small" role="status">' + esc(L(
          'لا حزم مستوردة بعد. استورد ملف بيان من جامعتك أو أمين مجموعة، أو نزّل القالب.',
          'No packs imported yet. Import a manifest from your university or a collection curator, or download the template.')) + '</p>') +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
        '<label class="btn ghost sm"><input type="file" accept="application/json" class="vh" onchange="App.packImport(this)">' +
        esc(L('استيراد بيان حزمة', 'Import pack manifest')) + '</label>' +
        '<button class="btn ghost sm" onclick="App.packTemplate()">' +
        esc(L('تنزيل قالب البيان', 'Download manifest template')) + '</button></div>' +
        (S.flash ? '<p class="small" role="status">' + esc(S.flash) + '</p>' : '');
      return h + '</section></div>';
    }
    var mode = MODES[tab];
    h += '<h2>' + esc(L(mode.ar, mode.en)) + '</h2>' +
      '<p role="alert" class="lithos-warn"><b>' + esc(L('تحذير تأكيد معملي: ', 'Lab-confirmation warning: ')) +
      '</b>' + esc(L(mode.warnAr, mode.warnEn)) + '</p>' +
      '<h3>' + esc(L('قائمة ملاحظة موجّهة', 'Guided observation checklist')) + '</h3>' +
      mode.checks.map(function (c, i) {
        var key = tab + ':' + i, on = !!st.checks[key];
        return '<label class="small" style="display:block"><input type="checkbox"' +
          (on ? ' checked' : '') + ' onchange="App.modeCheck(\'' + key + '\',this.checked)"> ' +
          esc(L(c[0], c[1])) + '</label>';
      }).join('') +
      '<label class="f" for="mode-note">' + esc(L('ملاحظاتك (على جهازك)', 'Your notes (on your device)')) + '</label>' +
      '<textarea id="mode-note" rows="3" style="width:100%" oninput="App.modeNote(\'' + tab +
      '\',this.value)">' + esc(st.notes[tab] || '') + '</textarea>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.go(\'smartcapture\')">' + esc(L('صوّر بإرشاد', 'Guided capture')) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'compare\')">' + esc(L('قارن مرشحين', 'Compare candidates')) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'workspace\')">' + esc(L('ناقش مع مختصين', 'Discuss with specialists')) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'search\')">' + esc(L('ابحث في الموسوعة', 'Search the encyclopedia')) + '</button></div>' +
      '</section></div>';
    return h;
  }

  /* ---------- workspace backend status panel (appended to workspace) ---------- */
  function workspaceBackendHTML() {
    var sp = activeSpace();
    var signedIn = !!(window.RockAuth && RockAuth.user());
    var h = '<div class="grid"><section class="panel lithos-wsbackend"><h2>' +
      esc(L('مزامنة المساحة بين الأجهزة', 'Cross-device workspace sync')) + '</h2>';
    if (!WS_BACKEND.enabled) {
      h += '<p class="small" role="status">' + esc(L(
        'وضع محلي: كل شيء على هذا الجهاز. كود العميل جاهز ومختبَر بمحاكاة، لكن التفعيل قرار أحمد بعد تطبيق مخطط قاعدة البيانات ومراجعة سياسة الإشراف (docs/workspace-activation.md). لا تُرسل أي بيانات الآن.',
        'Local mode: everything is on this device. The client code is ready and mock-tested, but activation is Ahmed\'s decision after the database schema is applied and the moderation policy reviewed (docs/workspace-activation.md). Nothing is sent now.')) + '</p>';
    } else {
      h += '<p class="small" role="status">' + esc(signedIn
        ? L('الخادم مفعّل وأنت مسجّل الدخول.', 'Backend enabled and you are signed in.')
        : L('الخادم مفعّل؛ سجّل الدخول للمزامنة. التعرّف والموسوعة يعملان دون حساب.',
            'Backend enabled; sign in to sync. Identification and the encyclopedia work without an account.')) + '</p>' +
        '<button class="btn ghost sm" onclick="App.wsSync()"' + (signedIn ? '' : ' disabled') + '>' +
        esc(L('مزامنة الآن', 'Sync now')) + '</button>';
    }
    if (sp) h += '<figure class="lithos-label">' + qrSVG(workspacePayload(sp.code), 140) +
      '<figcaption>' + esc(L('دعوة بالمسح — كود: ', 'Scan to join — code: ')) +
      '<b dir="ltr">' + esc(sp.code) + '</b></figcaption></figure>';
    h += '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button class="btn ghost sm" onclick="App.go(\'classroom\')">' +
      esc(L('الفصل الدراسي والمهام', 'Classroom and assignments')) + '</button>' +
      '<button class="btn ghost sm" onclick="App.go(\'labels\')">' +
      esc(L('ملصقات QR للعينات', 'QR specimen labels')) + '</button></div>' +
      (S.wsSyncMsg ? '<p class="small" role="status">' + esc(S.wsSyncMsg) + '</p>' : '') +
      '</section></div>';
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
      save(LS.corr, q); var d=load(LS.drafts,{}); delete d.corrNote; save(LS.drafts,d);
      S.flash = L('حُفظ التصحيح على جهازك. شكرًا.', 'Correction saved on your device. Thank you.');
      render();
    },
    corrExport: function () { download('lithos-corrections.json', JSON.stringify(load(LS.corr, []), null, 2), 'application/json'); },
    quizPick: function (id) {
      var q = S.quiz; if (!q || q.answered) return;
      q.answered = true; q.pick = id;
      var st = learnState2(); st.total++; if (id === q.id) { st.score++; st.streak++; st.xp += 5; } else st.streak = 0;
      save(LS.learn, st); render();
    },
    quizNext: function () { S.quiz = null; render(); },
    grainClass: function () {
      var v = parseFloat(document.getElementById('grain-mm').value);
      var out = document.getElementById('grain-out');
      if (!out || isNaN(v)) return;
      out.textContent = v < 0.1 ? L('ناعم جدًا (أقل من 0.1 مم) — لا يُرى بالعين غالبًا', 'Very fine (<0.1 mm) — usually not visible')
        : v < 1 ? L('ناعم (0.1–1 مم)', 'Fine (0.1–1 mm)')
        : v <= 5 ? L('متوسط (1–5 مم)', 'Medium (1–5 mm)')
        : L('خشن (أكبر من 5 مم)', 'Coarse (>5 mm)');
    },
    regionSet: function (r) { var p = load(LS.prefs, {}); p.region = r; save(LS.prefs, p); },
    prefToggle: function (k) {
      var p = load(LS.prefs, {}); p[k] = !p[k]; save(LS.prefs, p); applyPrefs();
      if (k === 'field' && App.setTheme) { App.setTheme(p.field ? 'dark' : 'light'); return; }
      render();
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
          if (!o || o.app !== 'Lithos' || !o.data || typeof o.data !== 'object' || Array.isArray(o.data)) throw new Error('bad backup');
          Object.keys(o.data).forEach(function (k) {
            if (/^(rockid|lithos)\./.test(k) && !/auth|key|session|token/i.test(k) && typeof o.data[k] === 'string')
              localStorage.setItem(k, o.data[k]);
          });
          S.flash = L('استُعيدت النسخة. أعد فتح التطبيق.', 'Backup restored. Reopen the app.');
        } catch (e) { S.flash = L('ملف نسخة غير صالح.', 'Invalid backup file.'); }
        render();
      };
      fr.readAsText(f);
    },
    deleteLocal: function () {
      if (!confirm(L('حذف كل بيانات Lithos على هذا الجهاز؟ لا يمكن التراجع.', 'Delete all Lithos data on this device? This cannot be undone.'))) return;
      try { var ks = []; for (var i = 0; i < localStorage.length; i++) ks.push(localStorage.key(i)); ks.forEach(function (k) { if (k && /^(rockid|lithos)\./.test(k)) localStorage.removeItem(k); }); } catch (e) {}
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
      sp.posts.push({ id: 'p' + Date.now(), title: title, body: body, pinned: !!pinned && (sp.role === 'professor' || sp.role === 'ta'), mine: true,
        tags: document.getElementById('ws-tags').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean),
        entryId: (document.getElementById('ws-entry') || {}).value || '',
        identification: (document.getElementById('ws-attach-result') || {}).checked ? resultSummary() : null,
        comments: [], accepted: -1, hidden: false, reports: 0, ts: Date.now() });
      wsSave(st); var d=load(LS.drafts,{}); delete d.wsTitle; delete d.wsBody; delete d.wsTags; delete d.wsEntry; save(LS.drafts,d); render();
    },
    wsComment: function (pid) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      var el = document.getElementById('ws-c-' + pid);
      if (!sp || !el || !el.value.trim()) return;
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      if (!p) return;
      p.comments = p.comments || [];
      p.comments.push({ body: el.value.trim(), ts: Date.now() });
      wsSave(st); var d=load(LS.drafts,{}); delete d['c_'+pid]; save(LS.drafts,d); render();
    },
    wsAccept: function (pid, ci) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      if (!sp) return;
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      if (!p || !(sp.role !== 'student' || p.mine) || !(p.comments || [])[ci]) return;
      p.accepted = ci; wsSave(st); render();
    },
    wsReport: function (pid) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      if (!sp) return;
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      if (!p) return;
      p.reports = (p.reports || 0) + 1; wsSave(st);
      S.flash = L('سُجّل البلاغ للمشرف.', 'Report recorded for the moderator.'); render();
    },
    wsHide: function (pid) {
      var st = wsState(), sp = st.spaces.filter(function (x) { return x.id === st.active; })[0];
      if (!sp) return;
      var p = sp.posts.filter(function (x) { return x.id === pid; })[0];
      if (!p || sp.role === 'student') return;
      p.hidden = true; wsSave(st); render();
    },
    goalSet: function (goal) { var p = load(LS.prefs, {}); p.goal = goal; save(LS.prefs, p); render(); },
    onboardDone: function (route) {
      var p = load(LS.prefs, {}); p.onboarded = true; save(LS.prefs, p);
      if (route === 'enc') App.tab('enc'); else App.go(route);
    },

    uSearch: function (v) {
      S.uq = v;
      var q = String(v||'').trim();
      if (q.length > 2) { var p = prefs(); p.recentSearches = [q].concat((p.recentSearches||[]).filter(function(x){return x!==q})).slice(0,6); save(LS.prefs,p); }
      render();
      var el = document.getElementById('uq'); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch(e){} }
    },
    term: function (i) { S.term = (S.term === i ? null : i); render(); },
    detailSet: function (v) { var p = prefs(); p.detail = v; save(LS.prefs,p); render(); },
    pinToggle: function (r) { var p = prefs(); p.pins = p.pins || [];
      p.pins = p.pins.indexOf(r) >= 0 ? p.pins.filter(function(x){return x!==r}) : p.pins.concat([r]).slice(0,6);
      save(LS.prefs,p); render(); },
    wsDraft: function (k,v) { var d = load(LS.drafts,{}); d[k] = String(v||'').slice(0,4000); save(LS.drafts,d); },
    labelPrint: function (id) {
      var e = ULIB.entries.filter(function (x) { return x.id === id; })[0];
      printDoc('Lithos label',
        '<div style="border:2px solid #111;border-radius:12px;padding:20px;display:inline-block;text-align:center">' +
        '<b style="font-size:22px">Lithos</b><br>' + qrSVG(specimenPayload(id), 220) +
        '<br><b>' + esc(e ? ulibName(e) : id) + '</b><br><span dir="ltr">' +
        esc(specimenPayload(id)) + '</span></div>', 'ltr');
    }
  });

  /* ---------- feature-wave actions ---------- */
  Object.assign(App, {
    /* smart capture */
    capPhoto: function (input, which) {
      var f = input && input.files && input.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var url = String(fr.result), c = capState();
        var img = new Image();
        img.onload = function () {
          var q = null;
          try {
            var cv = document.createElement('canvas');
            var sc = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
            cv.width = Math.max(2, Math.round(img.naturalWidth * sc));
            cv.height = Math.max(2, Math.round(img.naturalHeight * sc));
            var g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
            if (window.RockIDIdentify)
              q = RockIDIdentify.imageQuality(
                g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          } catch (e) { q = null; }
          if (which === 2) { c.photo2 = url; c.q2 = q; } else { c.photo1 = url; c.q1 = q; }
          save(LS.capture, { angle2: !!c.photo2, scaleMm: c.scaleMm, ts: Date.now() });
          render();
        };
        img.onerror = function () {
          S.flash = L('تعذّرت قراءة الصورة؛ جرّب صورة أخرى.', 'That photo could not be read; try another.');
          render();
        };
        img.src = url;
      };
      fr.readAsDataURL(f);
    },
    capScale: function () {
      var c = capState();
      var ref = document.getElementById('cap-ref').value;
      var refMm = ref === 'custom'
        ? parseFloat(document.getElementById('cap-refmm').value) : parseFloat(ref);
      var fill = parseFloat(document.getElementById('cap-fill').value);
      var refFrac = parseFloat(document.getElementById('cap-reffrac').value) / 100;
      c.fillPct = fill; c.scaleMm = refMm > 0 ? refMm : null;
      c.specMm = scaleEstimate(refMm, refFrac, fill / 100);
      save(LS.capture, { angle2: !!c.photo2, scaleMm: c.scaleMm, specMm: c.specMm, ts: Date.now() });
      render();
    },
    capIdentify: function () {
      var c = capState();
      if (c.photo1 && App.setPhoto) { App.setPhoto(c.photo1); return; }
      App.go('capture'); /* never blocked: fall back to the normal capture screen */
    },
    /* QR labels */
    labelForType: function (id) {
      var f = findType(id);
      S.labelSel = { kind: 'entry', entryKind: f ? f.kind : 'm', id: id }; render();
    },
    labelForSpecimen: function (id) {
      S.labelSel = { kind: 'specimen', id: String(id) }; App.go('labels');
    },
    labelPrintCurrent: function () {
      var t = labelTarget();
      var payload = t.kind === 'specimen' ? specimenPayload(t.id)
        : entryPayload(t.entryKind || 'm', t.id);
      var name = t.kind === 'entry' && findType(t.id) ? nm(findType(t.id).o) : String(t.id);
      printDoc('Lithos label',
        '<div style="border:2px solid #111;border-radius:12px;padding:20px;display:inline-block;text-align:center">' +
        '<b style="font-size:22px">Lithos</b><br>' + qrSVG(payload, 220) +
        '<br><b>' + esc(name) + '</b><br><span dir="ltr">' + esc(payload) + '</span></div>', 'ltr');
    },
    labelOpenCode: function () {
      var el = document.getElementById('label-code');
      openScanTarget(parseScanPayload(el && el.value));
    },
    labelScan: function () {
      if (!barcodeSupport(window)) {
        S.flash = L('المسح غير متاح هنا؛ الصق الكود بدلًا من ذلك.',
          'Scanning is unavailable here; paste the code instead.'); render(); return;
      }
      var host = document.getElementById('label-scan');
      var video = document.createElement('video');
      video.setAttribute('playsinline', ''); video.style.maxWidth = '100%';
      if (host) { host.innerHTML = ''; host.appendChild(video); }
      var detector;
      try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); }
      catch (e) { detector = new window.BarcodeDetector(); }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(function (stream) {
          video.srcObject = stream; video.play();
          var stopped = false;
          var stop = function () { stopped = true;
            stream.getTracks().forEach(function (t) { t.stop(); }); };
          var deadline = Date.now() + 30000;
          (function tick() {
            if (stopped) return;
            if (Date.now() > deadline) { stop();
              S.flash = L('انتهت مهلة المسح؛ جرّب مجددًا أو الصق الكود.',
                'Scan timed out; try again or paste the code.'); render(); return; }
            detector.detect(video).then(function (codes) {
              if (codes && codes.length) { stop(); openScanTarget(parseScanPayload(codes[0].rawValue)); }
              else setTimeout(tick, 250);
            }).catch(function () { setTimeout(tick, 400); });
          })();
        })
        .catch(function () {
          S.flash = L('تعذّر فتح الكاميرا؛ الصق الكود بدلًا من ذلك.',
            'Camera could not be opened; paste the code instead.'); render();
        });
    },
    /* classroom */
    asAddType: function () {
      var id = document.getElementById('as-type').value;
      S.asTypes = S.asTypes || [];
      if (id && S.asTypes.indexOf(id) < 0) S.asTypes.push(id);
      render();
    },
    asCreate: function () {
      var ctx = classroomBucket();
      var a = makeAssignment({
        title: document.getElementById('as-title').value,
        instructions: document.getElementById('as-inst').value,
        due: document.getElementById('as-due').value,
        typeIds: S.asTypes || []
      }, ctx.space ? ctx.space.role : 'student');
      if (!a) { S.flash = L('اكتب عنوانًا للمهمة.', 'Give the assignment a title.'); render(); return; }
      ctx.bucket.assignments.unshift(a);
      save(LS.classroom, ctx.all); S.asTypes = []; render();
    },
    asDone: function (id, done) {
      var ctx = classroomBucket();
      ctx.bucket.submissions[id] = { done: !!done, ts: Date.now() };
      save(LS.classroom, ctx.all); render();
    },
    asWorksheet: function (id, withKey) {
      var ctx = classroomBucket();
      var a = ctx.bucket.assignments.filter(function (x) { return x.id === id; })[0];
      if (a) printDoc('Lithos worksheet', worksheetHTML(a, !!withKey));
    },
    examStart: function () {
      var seed = document.getElementById('exam-seed').value || 'Lithos';
      S.exam = { qs: examSet(MIN, seed, 10), idx: 0, correct: 0, answered: false, pick: null };
      render();
    },
    examPick: function (id) {
      var e = S.exam; if (!e || e.answered) return;
      e.answered = true; e.pick = id;
      if (id === e.qs[e.idx].id) e.correct++;
      render();
    },
    examNext: function () {
      var e = S.exam; if (!e) return;
      e.idx++; e.answered = false; e.pick = null; render();
    },
    examPrint: function () {
      var seed = (document.getElementById('exam-seed') || {}).value || 'Lithos';
      var qs = examSet(MIN, seed, 10);
      var body = '<h1>Lithos — ' + esc(L('مراجعة امتحان', 'Exam revision')) + ' (' + esc(seed) + ')</h1><ol>' +
        qs.map(function (q) {
          var m = MIN.filter(function (x) { return x.id === q.id; })[0];
          return '<li><p>' + esc(nm(m) + ' (' + (ar() ? m.en : m.ar) + ') — ' + q.kind) + '</p><p>' +
            q.opts.map(function (id) {
              var o = MIN.filter(function (x) { return x.id === id; })[0];
              return esc(qLabel(o, q.kind));
            }).join(' · ') + '</p></li>';
        }).join('') + '</ol>';
      printDoc('Lithos exam revision', body);
    },
    /* learn paths + daily */
    dailyPick: function (i, id) {
      var st = learnState2(), today = dayKey();
      var q = dailyChallenge(MIN, today)[i]; if (!q) return;
      st.daily[today] = st.daily[today] || { answers: {} };
      if (st.daily[today].answers[i]) return;
      var right = id === q.id;
      st.daily[today].answers[i] = { pick: id, right: right };
      st.total++; if (right) { st.score++; st.xp += 10; }
      if (Object.keys(st.daily[today].answers).length >= 5) {
        var s = streakAfter(st, today, true);
        st.streakDays = s.streakDays; st.lastDay = s.lastDay; st.xp += 25;
      }
      save(LS.learn, st); render();
    },
    pathStart: function (pathId, unitIdx) {
      var p = LEARN_PATHS.filter(function (x) { return x.id === pathId; })[0];
      if (!p || !p.units[unitIdx]) return;
      var kind = p.units[unitIdx][0], base = hashStr('lithos-path-' + pathId + '-' + unitIdx);
      var qs = [], used = {};
      for (var i = 0; qs.length < 3 && i < 60; i++) {
        var q = makeQuestion(MIN, base + i * 31337, kind);
        if (q && !used[q.id]) { used[q.id] = 1; qs.push(q); }
      }
      S.pathQuiz = { pathId: pathId, unitIdx: unitIdx, qs: qs, idx: 0,
                     correct: 0, answered: false, pick: null, finished: false, passed: false };
      render();
    },
    pathPick: function (id) {
      var pq = S.pathQuiz; if (!pq || pq.answered || pq.finished) return;
      pq.answered = true; pq.pick = id;
      var st = learnState2(); st.total++;
      if (id === pq.qs[pq.idx].id) { pq.correct++; st.score++; st.xp += 5; }
      if (pq.idx + 1 >= pq.qs.length) {
        pq.finished = true; pq.passed = pq.correct >= 2;
        if (pq.passed) {
          st.paths[pq.pathId] = st.paths[pq.pathId] || [];
          if (st.paths[pq.pathId].indexOf(pq.unitIdx) < 0) {
            st.paths[pq.pathId].push(pq.unitIdx); st.xp += 20;
          }
        }
      }
      save(LS.learn, st); render();
    },
    pathNext: function () {
      var pq = S.pathQuiz; if (!pq) return;
      pq.idx++; pq.answered = false; pq.pick = null; render();
    },
    /* modes + region packs */
    modeTab: function (tab) { S.modeTab = tab; S.flash = ''; render(); },
    modeCheck: function (key, on) {
      var st = modesState(); st.checks[key] = !!on; save(LS.modes, st);
    },
    modeNote: function (tab, v) {
      var st = modesState(); st.notes[tab] = String(v || '').slice(0, 4000);
      save(LS.modes, st);
    },
    packTemplate: function () {
      download('lithos-region-pack-template.json',
        JSON.stringify(regionPackTemplate(), null, 2), 'application/json');
    },
    packImport: function (input) {
      var f = input.files && input.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var r = validateRegionPack(JSON.parse(String(fr.result)));
          if (!r.ok) {
            S.flash = L('بيان حزمة غير صالح: ', 'Invalid pack manifest: ') + r.errors.join('; ');
          } else {
            var packs = load(LS.packs, []).filter(function (p) { return p.id !== r.pack.id; });
            packs.push(r.pack); save(LS.packs, packs);
            S.flash = L('استُوردت الحزمة «' + r.pack.name + '». لا احتمالات مسبقة تُطبَّق.',
              'Pack "' + r.pack.name + '" imported. No priors are applied.');
          }
        } catch (e) {
          S.flash = L('ملف بيان غير صالح.', 'Invalid manifest file.');
        }
        render();
      };
      fr.readAsText(f);
    },
    /* voice search (fallback: typing, always available) */
    voiceSearch: function () {
      if (!voiceSupport(window)) {
        S.flash = L('البحث الصوتي غير متاح في هذا المتصفح؛ اكتب بحثك بدلًا من ذلك.',
          'Voice search is unavailable in this browser; type your search instead.');
        render(); return;
      }
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      var rec = new SR();
      rec.lang = ar() ? 'ar-EG' : 'en-GB'; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = function (ev) {
        var text = ev.results[0][0].transcript;
        App.uSearch(text);
      };
      rec.onerror = function () {
        S.flash = L('تعذّر سماعك؛ اكتب بحثك بدلًا من ذلك.',
          'Could not hear you; type your search instead.'); render();
      };
      try { rec.start(); } catch (e) { rec.onerror(); }
    },
    /* integration: discuss a type in the workspace, with the entry attached */
    discussType: function (id) {
      var f = findType(id); if (!f) { App.go('workspace'); return; }
      var d = load(LS.drafts, {});
      d.wsTitle = L('نقاش: ', 'Discuss: ') + nm(f.o);
      d.wsBody = L('ما رأيكم في هذه العينة؟ ', 'What do you think of this specimen? ') +
        nm(f.o) + ' (' + (ar() ? f.o.en : f.o.ar) + ')';
      d.wsEntry = id; save(LS.drafts, d);
      App.go('workspace');
    },
    /* workspace sync (only ever runs when the config flag is on) */
    wsSync: function () {
      if (!WS_BACKEND.enabled) {
        S.wsSyncMsg = L('المزامنة غير مفعّلة؛ التفعيل قرار أحمد.',
          'Sync is not enabled; activation is Ahmed\'s decision.'); render(); return;
      }
      S.wsSyncMsg = L('جارٍ المزامنة…', 'Syncing…'); render();
      wsClient.listWorkspaces().then(function (r) {
        if (r.error || r.disabled) {
          S.wsSyncMsg = L('تعذّرت المزامنة: ', 'Sync failed: ') + (r.error || 'disabled');
          render(); return;
        }
        var st = wsState(), added = 0;
        (r.data || []).forEach(function (remote) {
          var local = st.spaces.filter(function (x) { return x.code === remote.invite_code; })[0];
          if (!local) {
            st.spaces.push({ id: 'ws' + remote.id, name: remote.name, code: remote.invite_code,
              role: 'student', members: [], posts: [], remoteId: remote.id });
            added++;
          } else local.remoteId = remote.id;
        });
        wsSave(st);
        S.wsSyncMsg = L('اكتملت المزامنة. مساحات جديدة: ' + added,
          'Sync complete. New workspaces: ' + added);
        render();
      });
    }
  });

  /* Student-safe mode is enforced at the action layer too, so the AI
     capsule and any share button respect it, not only next-actions. */
  ['chat', 'shareCard'].forEach(function (fn) {
    var orig = App[fn];
    if (typeof orig !== 'function') return;
    App[fn] = function () {
      if (studentSafe()) {
        S.flash = L('وضع الطالب الآمن مفعّل: الذكاء الاصطناعي والمشاركة الخارجية متوقفان. أوقفه من الفصل الدراسي.',
          'Student-safe mode is on: AI and external sharing are paused. Turn it off in Classroom.');
        App.go('classroom'); return;
      }
      return orig.apply(App, arguments);
    };
  });

  function applyPrefs() {
    var p = load(LS.prefs, {});
    document.documentElement.style.fontSize = (p.bigText || p.field) ? '118%' : '';
    document.documentElement.classList.toggle('cvd', !!p.cvd);
    document.documentElement.classList.toggle('fieldmode', !!p.field);
  }
  applyPrefs();

  window.LithosFeatures = {
    homeExtras: homeExtras,
    nextActions: nextActions,
    wsBackend: WS_BACKEND,
    _test: { qrEncode: qrEncode, qrSVG: qrSVG, parseScanPayload: parseScanPayload,
      specimenPayload: specimenPayload, entryPayload: entryPayload,
      workspacePayload: workspacePayload, barcodeSupport: barcodeSupport,
      voiceSupport: voiceSupport, assessCapture: assessCapture,
      scaleEstimate: scaleEstimate, dailyChallenge: dailyChallenge,
      makeQuestion: makeQuestion, streakAfter: streakAfter, dayKey: dayKey,
      addDays: addDays, LEARN_PATHS: LEARN_PATHS, pathProgress: pathProgress,
      validateRegionPack: validateRegionPack, regionPackTemplate: regionPackTemplate,
      makeAssignment: makeAssignment, worksheetQuestions: worksheetQuestions,
      examSet: examSet, createWsClient: createWsClient, wsRequest: wsRequest,
      hashStr: hashStr },
    view: function (route) {
      if (route === 'search') return searchView();
      if (route === 'compare') return compareView();
      if (route === 'learn') return learnViewNew();
      if (route === 'workspace') return workspaceView() + workspaceBackendHTML();
      if (route === 'smartcapture') return smartCaptureView();
      if (route === 'labels') return labelsView();
      if (route === 'classroom') return classroomView();
      if (route === 'modes') return modesView();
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
