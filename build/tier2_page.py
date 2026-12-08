#!/usr/bin/env python3
"""Generates enc/more/index.html (short mineral articles) from data.json['tier2']. Offline, no script needed except the theme/anchor."""
import json, re, html
def E(x): return html.escape(str(x), quote=True)
AR = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')
def an(t): return re.sub(r'\d+(?:\.\d+)?', lambda m: m.group(0).translate(AR).replace('.', '٫'), t)
def num(v): return an(('%g' % v))
def rng(a, b):
    if a is None or b is None: return None
    return num(a) if a == b else num(a) + ' إلى ' + num(b)
def build(d):
    T = d.get('tier2', [])
    arts = []
    for m in T:
        rows = [('الاسم اللاتيني', m['en']), ('المجموعة', m['group']), ('الصيغة', m['formula']), ('النظام البلوري', m['system']),
                ('الصلابة (موس)', rng(m['hMin'], m['hMax'])), ('الوزن النوعي', rng(m['sgMin'], m['sgMax'])), ('المخدش', m['streak']), ('اللمعان', m['lustre']),
                ('الانفصال', m['cleavage']), ('الكسر', m['fracture']), ('اللون', m['colours']), ('الهيئة', m['habit']), ('معرّف ويكيداتا', m['qid'])]
        dl = ''.join('<div class="pr"><dt>%s</dt><dd%s>%s</dd></div>' % (E(k), ' class="lt"' if k in ('الاسم اللاتيني', 'الصيغة', 'معرّف ويكيداتا') else '', E(v)) for k, v in rows if v)
        body = ''.join('<p>%s</p>' % E(an(p)) for p in m['desc'])
        if m.get('groupNote'): body += '<p class="gn">%s</p>' % E(an(m['groupNote']))
        if m.get('where'): body += '<h4>أين يوجد</h4><p>%s</p>' % E(an(m['where']))
        srcs = '؛ '.join('<a href="%s" rel="noopener">%s</a> (%s)' % (E(s['u']), E(s['n']), E(s['f'])) for s in m['src'])
        chk = ''.join('<li>%s</li>' % E(an(c)) for c in m.get('check', []))
        tr = '<span class="tg">اسم عربي بالتعريب الصوتي</span>' if m['arSrc'] == 'translit' else ''
        arts.append('<article class="ent" id="m-%s"><h3 class="nm">%s<span class="lat">%s</span></h3><span class="tg">مقال قصير</span>%s<dl class="props">%s</dl>%s<p class="src"><b>المصادر:</b> %s.</p>%s</article>' % (
            m['id'], E(m['ar']), E(m['en']), tr, dl, body, srcs, ('<details class="chk"><summary>مراجعة المصادر لهذا المعدن</summary><ul>%s</ul></details>' % chk) if chk else ''))
    chips = ''.join('<a href="#m-%s">%s</a>' % (m['id'], E(m['en'])) for m in T)
    return '''<!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<script>(function(){try{var r=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");var t=(r.theme==="light"||r.theme==="dark")?r.theme:((window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches)?"light":"dark");document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>المعادن الموسّعة: مقالات قصيرة</title>
<style>
:root{--bg:#0A0A0B;--ink:#F2F2F5;--muted:#9A9AA3;--line:rgba(255,255,255,.12);--panel:#141417;--acc:#8b5cf6}
[data-theme="light"]{--bg:#F6F6F7;--ink:#111113;--muted:#61616A;--line:rgba(16,16,20,.14);--panel:#fff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.8 system-ui,"Almarai",sans-serif}
.w{max-width:760px;margin:0 auto;padding:16px}a{color:var(--acc)}h1{font-size:24px;margin:8px 0}
.note{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:10px 0;color:var(--muted);font-size:14px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.chips a{border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:13px;text-decoration:none;direction:ltr}
.ent{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;margin:14px 0;scroll-margin-top:12px}
.nm{margin:0 0 4px;font-size:20px}.lat{display:block;direction:ltr;text-align:start;color:var(--muted);font-size:14px;font-weight:400}
.tg{display:inline-block;font-size:12px;border:1px solid var(--line);border-radius:8px;padding:0 8px;margin:2px 0 6px 6px;color:var(--muted)}
.props{margin:8px 0}.pr{display:flex;gap:10px;padding:5px 0;border-bottom:1px solid var(--line);font-size:14px}.pr dt{flex:0 0 7.5em;color:var(--muted)}.pr dd{margin:0;flex:1}.lt{direction:ltr;unicode-bidi:plaintext;text-align:start}
.ent p{margin:8px 0;font-size:15px;line-height:1.95}.ent h4{margin:14px 0 4px;font-size:15px}.gn{color:var(--muted)}.src,.chk{font-size:13px;color:var(--muted)}.chk summary{cursor:pointer}
</style>
</head>
<body><div class="w">
<p><a href="../">← الموسوعة</a></p>
<h1>المعادن الموسّعة</h1>
<div class="note"><b>مقالات قصيرة.</b> لكل معدن اسمه وصيغته ونظامه البلوري وخصائصه المقيسة وفقرة موجزة. ما لم يوجد له مصدر تُرك فارغًا ولم يُملأ. لا صور هنا، وهذه المعادن ليست في قاعدة بيانات التطبيق ولا يستعملها التعرف على الصور. كل خاصية منسوبة إلى مصدرها في آخر كل مقال، وحيث اختلف مصدران كُتب ذلك في «مراجعة المصادر». الأسماء العربية موافقة لعنوان المقال في ويكيبيديا العربية ولاسم ويكيداتا العربي، وما لم يوجد له اسم متفق عليه كُتب بالتعريب الصوتي وعُلّم بذلك.</div>
<p class="lead" style="margin:6px 0">%d معدنًا حتى الآن.</p>
<div class="chips">%s</div>
%s
</div></body></html>
''' % (len(T), chips, '\n'.join(arts))
if __name__ == '__main__':
    import os
    d = json.load(open('app/data.json'))
    os.makedirs('enc/more', exist_ok=True); open('enc/more/index.html', 'w', encoding='utf-8').write(build(d)); print('more', len(d.get('tier2', [])))
