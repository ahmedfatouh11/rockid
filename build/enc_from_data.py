# -*- coding: utf-8 -*-
"""Regenerates the encyclopedia (build/enc_site.py), the landing drawer and counts, and the service-worker precache list from app/data.json.
Run from the repo root after any data change: python3 build/enc_from_data.py && python3 build/stamp.py. Idempotent."""
import json, re, hashlib, sys
sys.path.insert(0, 'build')
import enc_site
pages = enc_site.build()
d = json.load(open('app/data.json'))
# the drawer's numbers come from d['counts'], which build/counts.py writes, and they print in
# western digits like the rest of the Arabic copy (the user's rule). This is the only place the
# landing drawer markup is written, so a second patcher cannot put the old digits back.
AR = lambda n: '{:,}'.format(n)
_c = json.load(open('app/data.json', encoding='utf-8'))['counts']
nm, nr, nidx = _c['minerals'], _c['rocks_encyclopedia'], _c['species']
t = open('index.html', encoding='utf-8').read()
def drow(href, ar, en, n): return '<a class="drow big" href="%s"><span data-ar="%s" data-en="%s">%s</span><span class="hint" data-ar="%s" data-en="%s">%s</span></a>' % (href, ar, en, ar, AR(n), AR(n), AR(n))
i = t.index('<div class="dlabel"><span data-ar="الموسوعة"'); j = t.index('</aside>', i)
k = t.index('<div class="dhalf">', i)
t = t[:k] + '<div class="dhalf">' + drow('enc/minerals/', 'المعادن', 'Minerals', nm) + drow('enc/rocks/', 'الصخور', 'Rocks', nr) + drow('enc/species/', 'فهرس الأنواع المعدنية', 'Mineral species index', nidx) + '</div>' + t[j:]
tot = _c['entries']
t = re.sub(r'<span class="arrsub" data-ar="[^"]*مادة، لكل منها[^"]*" data-en="[^"]*">[^<]*</span>', '<span class="arrsub" data-ar="%s مادة، لكل منها مقال بمصادره" data-en="%s entries, each with its sources">%s مادة، لكل منها مقال بمصادره</span>' % (AR(tot), AR(tot), AR(tot)), t, count=1)
assert ('%d entries, each with its sources' % tot) in t, 'landing entry count did not take'
t = re.sub(r'(<a class="arrowrow" href="enc/species/">.*?<span class="arrsub" data-ar=")[^"]*(" data-en=")[^"]*(">)[^<]*(</span>)', lambda x: x.group(1) + AR(nidx) + ' نوعاً: أسماء وصيغ فقط، وليست مقالات' + x.group(2) + '%s species: names and formulas only, not articles' % AR(nidx) + x.group(3) + AR(nidx) + ' نوعاً: أسماء وصيغ فقط، وليست مقالات' + x.group(4), t, count=1, flags=re.S)
# GALLERY PATH FIX: an English article sits one directory deeper than the Arabic one, so a gallery
# photo stored with the Arabic relative path resolved a level short and 404ed.
import glob as _glob
_fixed = 0
for _f in _glob.glob('enc/en/**/index.html', recursive=True):
    _h = open(_f, encoding='utf-8').read()
    _n = _h.replace('src="../../m_', 'src="../../../m_').replace('src="../../r_', 'src="../../../r_')
    if _n != _h:
        open(_f, 'w', encoding='utf-8').write(_n); _fixed += 1
print('gallery paths fixed in', _fixed, 'english pages')
open('index.html', 'w', encoding='utf-8').write(t)
w = open('sw.js').read()
pre = ''.join(' "%s",\n' % p for p in pages)
w = re.sub(r' "enc/index\.html",\n(?: "enc/[^"]*/index\.html",\n)*', ' ' + '"enc/index.html",\n' + ''.join(' "%s",\n' % p for p in pages if p != 'enc/index.html') + ' "enc/species/index.html",\n', w, count=1)
h = hashlib.sha256(open('index.html', 'rb').read() + open('app/data.json', 'rb').read() + b''.join(open(p, 'rb').read() for p in pages)).hexdigest()[:10]
open('sw.js', 'w').write(re.sub(r"var CACHE = 'rockid-root-[0-9a-f]+';", "var CACHE = 'rockid-root-%s';" % h, w, 1))
print('enc regenerated', nm, nr, len(pages), 'pages')
