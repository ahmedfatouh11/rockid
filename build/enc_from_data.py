# -*- coding: utf-8 -*-
"""Regenerate the library text in /enc/ and the landing counts from app/data.json (run from the repo root:
python3 build/enc_from_data.py). Idempotent: safe to run again. app/data.json is the single source of truth;
never edit these generated blocks by hand."""
import json, re, html, hashlib
d = json.load(open('app/data.json')); L = d['long']; SPEC = d['specimens']; SP = d['sphotos']; LAB = d['labels']
E = lambda x: html.escape(x, quote=True)
s = open('enc/index.html', encoding='utf-8').read()
SEC = [("made","مم يتكوّن","What it is made of"),("hand","كيف يبدو في اليد","How it looks in the hand"),("tell","كيف تميّزه","How to tell it apart"),("alabaster","عن اسم «الألباستر»","About the name alabaster"),("where","أين يوجد","Where it is found"),("use","فيمَ يُستعمل","What it is used for")]
def longblock(i):
    lg = L.get(i); out = ''
    if lg:
        out += '<div class="long" lang="ar" dir="rtl">'
        for k, a, e in SEC:
            if lg.get(k): out += '<h4>%s</h4>' % E(a) + ''.join('<p>%s</p>' % E(x) for x in lg[k])
        if lg.get('src'): out += '<p class="src"><b>المصادر</b>: %s</p>' % re.sub(r'Wikidata (Q\d+)', lambda x: '<a href="https://www.wikidata.org/wiki/%s">Wikidata %s</a>' % (x.group(1), x.group(1)), E('؛ '.join(lg['src'])))
        if lg.get('appnote'): out += '<p class="appnote"><b>ملاحظة عن التطبيق</b>: %s</p>' % E(lg['appnote'])
        out += '</div>'
    sp = [z for z in SPEC if z['rock'] == i]
    if sp:
        out += '<div class="spec"><h4 data-ar="عيّناتك" data-en="Your specimens">عيّناتك</h4>'
        for z in sp:
            out += '<h5><span data-ar="%s" data-en="%s">%s</span></h5>' % (E(z['ar']), E(z['en']), E(z['ar']))
            out += ''.join('<img loading="lazy" decoding="async" src="../app/photos/%s" alt="%s" width="800" height="800">' % (E(u.split('/')[-1]), E(z['en'])) for u in SP.get(z['id'], []) if not (u.split('/')[-1] == 's_%s.jpg' % i and i not in d['rphotos']))
            out += '<p data-ar="%s" data-en="%s">%s</p>' % (E(z['thisAr']), E(z['thisEn']), E(z['thisAr']))
        out += '</div>'
    return out
def strip_blocks(a): return re.sub(r'<div class="(?:long|spec)"[^>]*>.*?</div>', '', a, flags=re.S)
def num(x): return str(x).replace('.', '٫').translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))
def rng(a, b, ar): return (num(a) if a == b else (num(a) + ' إلى ' + num(b))) if ar else (str(a) if a == b else '%s–%s' % (a, b))
def lab(kind, k): return LAB.get(kind, {}).get(k, {'ar': k, 'en': k})
def mineral_article(m):
    pr = lambda a, ae, v, ve: '<div class="pr"><dt data-ar="%s" data-en="%s">%s</dt><dd data-ar="%s" data-en="%s">%s</dd></div>' % (E(a), E(ae), E(a), E(v), E(ve), E(v))
    streak = [lab('streak', k) for k in m['streak']]; lus = [lab('lustre', k) for k in m['lustre']]
    props = (pr('المجموعة','Group',m['group'],m['group']) + pr('الصيغة','Formula',m['formula'],m['formula']) +
      pr('الصلابة','Hardness',rng(m['hMin'],m['hMax'],True),rng(m['hMin'],m['hMax'],False)) + pr('الوزن النوعي','Specific gravity',rng(m['sgMin'],m['sgMax'],True),rng(m['sgMin'],m['sgMax'],False)) +
      pr('اللون','Colour',m['coloursAr'],m['coloursEn']) + pr('المخدش','Streak','، '.join(x['ar'] for x in streak),', '.join(x['en'] for x in streak)) +
      pr('اللمعان','Lustre','، '.join(x['ar'] for x in lus),', '.join(x['en'] for x in lus)) + pr('الهيئة','Habit',m['habitAr'],m['habitEn']))
    return ('<article class="ent" id="m-%s"><h3 class="nm"><span data-ar="%s" data-en="%s">%s</span><span class="lat" data-ar="%s" data-en="%s">%s</span></h3><dl class="props">%s</dl>'
      '<p class="body" data-ar="%s" data-en="%s">%s</p><p class="how" data-ar="%s" data-en="%s">%s</p></article>') % (m['id'],E(m['ar']),E(m['en']),E(m['ar']),E(m['en']),E(m['ar']),E(m['en']),props,E(m['descAr']),E(m['descEn']),E(m['descAr']),E(m['testsAr']),E(m['testsEn']),E(m['testsAr']))
# minerals
for m in d['minerals']:
    mm = re.search(r'<article class="ent" id="m-%s">.*?</article>' % m['id'], s, re.S)
    if not mm:
        r = re.search(r'<article class="ent" id="m-realgar">.*?</article>', s, re.S)
        s = s.replace(r.group(0), r.group(0) + mineral_article(m)); mm = re.search(r'<article class="ent" id="m-%s">.*?</article>' % m['id'], s, re.S)
    a = strip_blocks(mm.group(0))
    a2 = re.sub(r'(<p class="body" data-ar=")[^"]*(" data-en=")[^"]*(">)[^<]*(</p><p class="how" data-ar=")[^"]*(" data-en=")[^"]*(">)[^<]*(</p>)',
      lambda x: x.group(1)+E(m['descAr'])+x.group(2)+E(m['descEn'])+x.group(3)+E(m['descAr'])+x.group(4)+E(m['testsAr'])+x.group(5)+E(m['testsEn'])+x.group(6)+E(m['testsAr'])+x.group(7), a, flags=re.S)
    for lbl, v, ve in (('اللون', m['coloursAr'], m['coloursEn']), ('الهيئة', m['habitAr'], m['habitEn'])):
        a2 = re.sub(r'(<dt data-ar="%s" data-en="[^"]*">[^<]*</dt><dd data-ar=")[^"]*(" data-en=")[^"]*(">)[^<]*(</dd>)' % lbl, lambda x: x.group(1)+E(v)+x.group(2)+E(ve)+x.group(3)+E(v)+x.group(4), a2)
    a2 = a2.replace('</article>', longblock(m['id']) + '</article>')
    s = s.replace(mm.group(0), a2)
if 'href="#m-orpiment"' not in s:
    s = s.replace('<a href="#m-realgar">رهج أحمر</a>', '<a href="#m-realgar">رهج أحمر</a><a href="#m-orpiment">رهج أصفر</a>', 1)
# rocks
for r in d['rocks']:
    mm = re.search(r'<article class="ent" id="r-%s">.*?</article>' % r['id'], s, re.S)
    if not mm:
        _lab = lambda kind, k: LAB.get(kind, {}).get(k, {'ar': k, 'en': k})
        _mn = {m['id']: m for m in d['minerals']}
        _pr = lambda a_, ae, v, ve: '<div class="pr"><dt data-ar="%s" data-en="%s">%s</dt><dd data-ar="%s" data-en="%s">%s</dd></div>' % (E(a_), E(ae), E(a_), E(v), E(ve), E(v))
        _fig = ('../enc/r_%s.jpg' % r['id']) if r['id'] in d['rphotos'] else ('../app/photos/s_%s.jpg' % r['id'])
        _cls = _lab('cls', r['cls']); _st = _lab('structure', r['structure']); _gr = _lab('grain', r['grain']) if r['grain'] != 'any' else {'ar': 'متغيرة', 'en': 'variable'}
        _km = [_mn[k] for k in r['keyMinerals'] if k in _mn]
        art = ('<article class="ent" id="r-%s"><figure class="ph"><img loading="lazy" decoding="async" src="%s" alt="%s" width="900"></figure>' % (r['id'], E(_fig), E(r['en'])) +
          '<h3 class="nm"><span data-ar="%s" data-en="%s">%s</span><span class="lat" data-ar="%s" data-en="%s">%s</span></h3>' % (E(r['ar']), E(r['en']), E(r['ar']), E(r['en']), E(r['ar']), E(r['en'])) +
          '<dl class="props">' + _pr('الصنف', 'Class', _cls['ar'], _cls['en']) + _pr('النسيج', 'Structure', _st['ar'], _st['en']) + _pr('الحبيبات', 'Grain', _gr['ar'], _gr['en']) +
          _pr('المعادن الأساسية', 'Key minerals', '، '.join(m['ar'] for m in _km), ', '.join(m['en'] for m in _km)) + '</dl>' +
          '<p class="body" data-ar="" data-en=""></p><p class="where" data-ar="" data-en=""></p></article>')
        _i = d['rocks'].index(r); _prev = d['rocks'][_i - 1]['id'] if _i else None
        h = re.search(r'<article class="ent" id="r-%s">.*?</article>' % _prev, s, re.S)
        s = s.replace(h.group(0), h.group(0) + art)
        mm = re.search(r'<article class="ent" id="r-%s">.*?</article>' % r['id'], s, re.S)
    a = strip_blocks(mm.group(0))
    a2 = re.sub(r'(<p class="body" data-ar=")[^"]*(" data-en=")[^"]*(">)[^<]*(</p><p class="where" data-ar=")[^"]*(" data-en=")[^"]*(">)[^<]*(</p>)',
      lambda x: x.group(1)+E(r['descAr'])+x.group(2)+E(r['descEn'])+x.group(3)+E(r['descAr'])+x.group(4)+E(r.get('whereAr',''))+x.group(5)+E(r.get('whereEn',''))+x.group(6)+E(r.get('whereAr',''))+x.group(7), a, flags=re.S)
    a2 = a2.replace('</article>', longblock(r['id']) + '</article>')
    s = s.replace(mm.group(0), a2)
GEN = {'عنصر حر':'native element','كبريتيد':'sulfide','أكسيد':'oxide','هيدروكسيد':'hydroxide','كربونات':'carbonate','كبريتات':'sulfate','هاليد':'halide','سيليكات':'silicate','فوسفات':'phosphate','تنجستات':'tungstate'}
RGEN = [('نارية','صخور نارية','igneous rocks'),('رسوبية','صخور رسوبية','sedimentary rocks'),('متحولة','صخور متحولة','metamorphic rocks')]
def _ar(n): return str(n).translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))
def drawer_groups(prefix):
    out = ''
    def grp(ar_, en_, items):
        return '<details class="dgrp"><summary><span class="gl" data-ar="%s" data-en="%s">%s</span><span class="gc" data-ar="%s" data-en="%d">%s</span></summary><div class="dgrid">%s</div></details>' % (E(ar_), E(en_), E(ar_), _ar(len(items)), len(items), _ar(len(items)), ''.join('<a href="%s#%s-%s">%s</a>' % (prefix, k, i['id'], E(i['ar'])) for k, i in items))
    order = []
    for m in d['minerals']:
        if m['group'] not in order: order.append(m['group'])
    for g in order: out += grp(g, GEN.get(g, g), [('m', m) for m in d['minerals'] if m['group'] == g])
    for c, a_, e_ in RGEN: out += grp(a_, e_, [('r', r) for r in d['rocks'] if r['cls'] == c])
    return out
def fix_drawer(t, prefix):
    i = t.index('<aside id="drawer"'); j = t.index('</aside>', i); a = t[i:j]
    k = a.index('<details class="dgrp">'); return t[:i] + a[:k] + drawer_groups(prefix) + '</div>' + t[j:]
s = fix_drawer(s, '')
_n = ar(len(d['minerals']) + len(d['rocks'])) if False else _ar(len(d['minerals']) + len(d['rocks']))
_ln = len(d['minerals']) + len(d['rocks'])
_lead = '<p class="lead" data-ar="%s نوعاً، لكل نوع وصفه وخصائصه وكيف تعرفه في اليد. اقرأ قبل أن تصوّر، ثم افتح التطبيق ليقارن صورتك بالمكتبة على جهازك." data-en="%d types, each with its description, properties and how to recognise it in the hand. Read before you photograph, then open the app to compare your photo with the library on your device.">%s نوعاً، لكل نوع وصفه وخصائصه وكيف تعرفه في اليد.</p>' % (_n, _ln, _n)
s = re.sub(r'<p class="lead" data-ar="[^"]*نوعاً[^"]*"\s+data-en="[^"]*">[^<]*</p>', lambda x: _lead, s, count=1)
if 'href="species/"' not in s:
    s = re.sub(r'(<p class="lead"[^>]*>[^<]*</p>)', lambda x: x.group(1) + '<p class="lead"><a href="species/">فهرس الأنواع المعدنية: ' + _ar(len(json.load(open('app/mineral_index.json'))['items'])) + ' نوعًا (فهرس وليس مقالات)</a></p>', s, count=1)

if d.get('tier2'):
    _ml = '<p class="lead"><a href="more/">المعادن الموسّعة: %s معدنًا بمقالات قصيرة (خصائص مع مصدرها، دون صور)</a></p>' % _ar(len(d['tier2']))
    s = re.sub(r'<p class="lead"><a href="more/">.*?</a></p>', '', s, flags=re.S)
    s = re.sub(r'(<p class="lead"><a href="species/">.*?</a></p>)', lambda x: x.group(1) + _ml, s, count=1, flags=re.S)
    import subprocess; subprocess.run(['python3', 'build/tier2_page.py'], check=True)
# index entry points and the library overlap map for the species index page
_nidx = len(json.load(open('app/mineral_index.json'))['items'])
def _drow(href):
    return '<a class="drow big" href="%s"><span data-ar="فهرس الأنواع المعدنية" data-en="Mineral species index">فهرس الأنواع المعدنية</span><span class="hint" data-ar="%s" data-en="%d">%s</span></a>' % (href, _ar(_nidx), _nidx, _ar(_nidx))
def _put_drow(t, rocks_href, href):
    t = re.sub(r'<a class="drow big" href="[^"]*species/"[^>]*>.*?</a>', '', t, flags=re.S)
    m = re.search(r'<a class="drow big" href="%s">.*?</a>' % re.escape(rocks_href), t, re.S)
    return t.replace(m.group(0), m.group(0) + _drow(href), 1) if m else t
s = s.replace('href="../#minerals"', 'href="#minerals"').replace('href="../#rocks"', 'href="#rocks"')
s = _put_drow(s, '#rocks', 'species/')
_lib = {m['qid']: [m['id'], m['ar'], 0, d['thumbs'].get(m['id'], '')] for m in d['minerals'] if m.get('qid') and m['id'] not in ('garnet', 'tourmaline')}
for _m in d.get('tier2', []): _lib[_m['qid']] = [_m['id'], _m['ar'], 'more', d['thumbs'].get(_m['id'], '')]
_sp = open('enc/species/index.html', encoding='utf-8').read()
_note = 'لا وصف هنا. تظهر صورة مصغّرة لكل نوع له صورة في المكتبة، وتبقى الأسطر الأخرى نصًّا فقط. المقالات المكتوبة في الموسوعة: %s معدنًا و%s صخرًا، ومعها %s مقالًا قصيرًا للمعادن الموسّعة.' % (_ar(len(d['minerals'])), _ar(len(d['rocks'])), _ar(len(d.get('tier2', []))))
_sp = re.sub(r'لا وصف هنا[^<]*?(?:صخرًا|صخراً)[^<]*?</div>', lambda x: _note + '</div>', _sp, count=1)
_sp = re.sub(r'var LIB=.*?;/\*LIB\*/', lambda x: 'var LIB=' + json.dumps(_lib, ensure_ascii=False, separators=(',', ':')) + ';/*LIB*/', _sp, count=1, flags=re.S)
open('enc/species/index.html', 'w', encoding='utf-8').write(_sp)
nm_, nr_ = len(d['minerals']), len(d['rocks'])
ar = lambda n: str(n).translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))
def counts(t):
    t = re.sub(r'data-ar="[٠-٩]+ نوعاً" data-en="\d+ types">[٠-٩]+ نوعاً(</span></a>\s*<a href="#minerals"|)', lambda x: x.group(0), t)
    return t
for pg in ('enc/index.html', 'index.html'):
    t = s if pg == 'enc/index.html' else open(pg, encoding='utf-8').read()
    t = re.sub(r'(<a href="[^"]*#rocks"><b data-ar="الصخور" data-en="Rocks">الصخور</b><span data-ar=")[٠-٩]+( نوعاً" data-en=")\d+( types">)[٠-٩]+( نوعاً)', lambda x: x.group(1)+ar(nr_)+x.group(2)+str(nr_)+x.group(3)+ar(nr_)+x.group(4), t)
    t = re.sub(r'(href="[^"]*#rocks"><span data-ar="الصخور" data-en="Rocks">الصخور</span><span class="hint" data-ar=")[٠-٩]+(" data-en=")\d+(">)[٠-٩]+', lambda x: x.group(1)+ar(nr_)+x.group(2)+str(nr_)+x.group(3)+ar(nr_), t)
    t = re.sub(r'(href="[^"]*#minerals"><span data-ar="المعادن" data-en="Minerals">المعادن</span><span class="hint" data-ar=")[٠-٩]+(" data-en=")\d+(">)[٠-٩]+', lambda x: x.group(1)+ar(nm_)+x.group(2)+str(nm_)+x.group(3)+ar(nm_), t)
    t = re.sub(r'(<a href="#minerals"><b data-ar="المعادن" data-en="Minerals">المعادن</b><span data-ar=")[٠-٩]+( نوعاً" data-en=")\d+( types">)[٠-٩]+( نوعاً)', lambda x: x.group(1)+ar(nm_)+x.group(2)+str(nm_)+x.group(3)+ar(nm_)+x.group(4), t)
    if 'r-granofels' not in t.split('<aside id="drawer"')[-1] if pg == 'index.html' else False: pass
    if pg == 'index.html':
        t = fix_drawer(t, 'enc/')
        t = _put_drow(t, 'enc/#rocks', 'enc/species/')
        t = re.sub(r'<a class="arrowrow" href="enc/species/">.*?</a>\s*', '', t, flags=re.S)
        t = t.replace('  <div class="rows" id="rows">', '  <a class="arrowrow" href="enc/species/">\n    <span class="arrtxt">\n      <b data-ar="فهرس الأنواع المعدنية" data-en="Mineral species index">فهرس الأنواع المعدنية</b>\n      <span class="arrsub" data-ar="%s نوعاً: أسماء وصيغ فقط، وليست مقالات" data-en="%d species: names and formulas only, not articles">%s نوعاً: أسماء وصيغ فقط، وليست مقالات</span>\n    </span>\n    <span class="arrchev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"></path></svg></span>\n  </a>\n\n  <div class="rows" id="rows">' % (_ar(_nidx), _nidx, _ar(_nidx)), 1)
        t = re.sub(r'<span class="arrsub" data-ar="[^"]*" data-en="[^"]*">[^<]*</span>', '<span class="arrsub" data-ar="%s نوعاً، لكل نوع وصفه وخصائصه" data-en="%d types, each described and listed">%s نوعاً، لكل نوع وصفه وخصائصه</span>' % (ar(nm_+nr_), nm_+nr_, ar(nm_+nr_)), t, count=1)
    if pg == 'enc/index.html': s = t
    else: open(pg, 'w', encoding='utf-8').write(t)
if '.ent .long' not in s: s = s.replace('</style>', '  .ent .long,.ent .spec{margin-top:14px}\n  .ent .long h4,.ent .spec h4{margin:16px 0 6px;font-size:15px;font-weight:700}\n  .ent .long p,.ent .spec p{margin:0 0 10px;font-size:15px;line-height:1.95}\n  .ent .long .src,.ent .long .appnote{font-size:13px;color:var(--muted)}\n  .ent .spec h5{margin:12px 0 6px;font-size:15px}\n  .ent .spec img{width:100%;max-width:520px;height:auto;aspect-ratio:1/1;object-fit:cover;border-radius:12px;display:block;margin:0 0 8px}\n</style>', 1)
s = s.replace('  .drawer.on{transform:none;visibility:visible}', '  .drawer.on,html[dir] .drawer.on{transform:none;visibility:visible}', 1)
open('enc/index.html', 'w', encoding='utf-8').write(s)
w = open('sw.js').read(); w = w.replace(' "enc/index.html",\n', ' "enc/index.html",\n "enc/more/index.html",\n', 1) if 'enc/more/index.html' not in w else w; h = hashlib.sha256(open('index.html','rb').read()+open('enc/index.html','rb').read()+open('app/data.json','rb').read()).hexdigest()[:10]
open('sw.js','w').write(re.sub(r"var CACHE = 'rockid-root-[0-9a-f]+';", "var CACHE = 'rockid-root-%s';" % h, w, 1))
print('enc regenerated', nm_, nr_)
