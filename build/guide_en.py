# -*- coding: utf-8 -*-
"""Builds the English twin of the guide: guide/en/index.html, from guide/index.html.

The Arabic guide is the one hand-maintained copy; every string in it already carries a data-en twin,
so the English page is generated from those twins rather than written twice. This script also puts the
language switch on both pages, and the same stored-choice redirect the encyclopedia uses, so someone
who chose English in the app lands on the English guide and someone who chose Arabic stays on the
Arabic one. Run after build/stamp.py: python3 build/guide_en.py
"""
import os, re, html

SRC = 'guide/index.html'
OUT = 'guide/en/index.html'
SW_CSS = ('.langsw{display:inline-flex;align-items:center;min-height:44px;font-size:13.5px;font-weight:700;text-decoration:none;'
          'color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:6px 13px;white-space:nowrap}')

def redirect(here):
    """the encyclopedia's stored-choice redirect, for the guide's two URLs"""
    return ('<script>(function(){try{var r=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");'
            'var m=/[?&]lang=(ar|en)/.exec(location.search);if(m){r.lang=m[1];r.langChosen=true;'
            'localStorage.setItem("rockid.web.v1",JSON.stringify(r));}'
            'var want=(r.langChosen===true&&r.lang==="en")?"en":((r.langChosen===true)?"ar":""),'
            'p=location.pathname,isEn=/\\/guide\\/en\\//.test(p);'
            'if(want==="en"&&!isEn)location.replace(p.replace("/guide/","/guide/en/")+location.hash);'
            'else if(want==="ar"&&isEn)location.replace(p.replace("/guide/en/","/guide/")+location.hash);}catch(e){}})();</script>')

def with_switch(t, href, label):
    """one language switch in the head row, idempotent"""
    if 'class="langsw"' in t:
        return t
    t = t.replace('</style>', '  ' + SW_CSS + '\n</style>', 1)
    return t.replace('</div>\n  <h1', '<a class="langsw" href="%s" hreflang="%s">%s</a></div>\n  <h1'
                     % (href, 'en' if href.startswith('en/') else 'ar', label), 1)

ar = open(SRC, encoding='utf-8').read()
# the Arabic page gets the switch to its twin and the redirect, nothing else
if '/guide/en/' not in ar.split('</head>')[0]:
    ar = ar.replace('<head>', '<head>\n' + redirect('ar'), 1)
ar = with_switch(ar, 'en/?lang=en', 'English')
open(SRC, 'w', encoding='utf-8').write(ar)

# the English twin: every element that carries a data-en twin prints it
en = ar
tag = re.compile(r'<([a-zA-Z][\w-]*)([^<>]*?)>([^<>]*)</\1>', re.S)
for _ in range(4):
    def swap(m):
        attrs = m.group(2)
        if 'data-en="' not in attrs:
            return m.group(0)
        val = re.search(r'data-en="([^"]*)"', attrs).group(1)
        return '<%s%s>%s</%s>' % (m.group(1), attrs, val, m.group(1))
    new = tag.sub(swap, en)
    if new == en:
        break
    en = new
en = en.replace('<html lang="ar" dir="rtl"', '<html lang="en" dir="ltr"', 1)
en = re.sub(r'<title>[^<]*</title>', '<title>How to use it &mdash; Rocks &amp; Minerals</title>', en, count=1)
en = en.replace('href="../app/', 'href="../../app/').replace('href="../"', 'href="../../"')
en = en.replace('url(../fonts/', 'url(../../fonts/')
# the twin's switch points back at the Arabic guide, and says so in Arabic
en = en.replace('<a class="langsw" href="en/?lang=en" hreflang="en">English</a>',
                '<a class="langsw" href="../?lang=ar" hreflang="ar" lang="ar">العربية</a>')
en = en.replace('<a class="back" href="../../" aria-label="رجوع">', '<a class="back" href="../../" aria-label="Back">', 1)
# the page is already English in its markup, so the language-detecting script comes out
en = re.sub(r'<script>\s*\(function\(\)\{\s*/\* the same stored choice.*?</script>', '', en, flags=re.S)
# the two labels the CSS writes as generated content are Arabic in the source; the English page needs English
en = en.replace('content:"كيف تعرفه · "', 'content:"How to tell · "')
en = en.replace('content:"أين يوجد · "', 'content:"Where it is found · "')
os.makedirs('guide/en', exist_ok=True)
open(OUT, 'w', encoding='utf-8').write(en)
print('guide/en written', len(en), 'bytes;', en.count('data-en="'), 'english strings;',
      'arabic left in text:', len(re.findall(r'[\u0600-\u06FF]{3,}', re.sub(r'<[^>]*>', '', en))))
