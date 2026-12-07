# -*- coding: utf-8 -*-
"""The reading page at the site root: hero, then an encyclopedia of every type we have a photo for."""
import os, glob
from PIL import Image

AR_DIGITS = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')

# mineral groups are stored in Arabic only; the English name for each one
GROUP_EN = {
    'عنصر حر': 'native element', 'كبريتيد': 'sulfide', 'أكسيد': 'oxide',
    'هيدروكسيد': 'hydroxide', 'كربونات': 'carbonate', 'كبريتات': 'sulfate',
    'هاليد': 'halide', 'سيليكات': 'silicate', 'فوسفات': 'phosphate',
    'تنجستات': 'tungstate',
}

def num(s, ar=True):
    s = str(s)
    return s.translate(AR_DIGITS) if ar else s

def fmt(v):
    """2.5 -> '2.5', 3.0 -> '3'"""
    if v is None: return ''
    if abs(v - round(v)) < 0.05: return str(int(round(v)))
    return ('%.1f' % v).rstrip('0').rstrip('.')

def rng(a, b, ar):
    if a is None and b is None: return ''
    if a is None: return num(fmt(b), ar)
    if b is None: return num(fmt(a), ar)
    if abs(a - b) < 0.05: return num(fmt(a), ar)
    return num(fmt(a), ar) + '–' + num(fmt(b), ar)

def make_images(site, width=900):
    out = os.path.join(site, 'enc')
    os.makedirs(out, exist_ok=True)
    made = []
    for f in sorted(glob.glob(os.path.expanduser('~/rockid2/web/photos_hi/*.jpg'))):
        im = Image.open(f).convert('RGB')
        if im.width > width:
            h = int(round(im.height * width / im.width))
            im = im.resize((width, h), Image.LANCZOS)
        name = os.path.basename(f)
        im.save(os.path.join(out, name), 'JPEG', quality=82, optimize=True, progressive=True)
        made.append((name, im.size))
    return made

def esc(s):
    return (s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
             .replace('"', '&quot;'))

def leaf(tag, ar, en, cls=''):
    """A text element that carries both languages."""
    c = ' class="%s"' % cls if cls else ''
    return '<%s%s data-ar="%s" data-en="%s">%s</%s>' % (tag, c, esc(ar), esc(en), esc(ar), tag)

def build(data, ver, site):
    labels = data.get('labels') or {}
    minerals = data['minerals']
    rocks = data['rocks']
    have = {os.path.basename(p) for p in glob.glob(os.path.join(site, 'enc', '*.jpg'))}

    def lab(kind, key, lang):
        d = labels.get(kind, {}).get(key)
        if isinstance(d, dict): return d.get(lang) or key
        return key

    def prop(kind, key, arval, enval):
        dt = leaf('dt', lab('mine', 'x', 'ar') if False else kind, kind)  # replaced below
        return dt

    def row(ar_k, en_k, ar_v, en_v):
        return ('<div class="pr">%s%s</div>' %
                (leaf('dt', ar_k, en_k), leaf('dd', ar_v, en_v)))

    def mineral_entry(m):
        f = 'm_%s.jpg' % m['id']
        img = ''
        if f in have:
            img = ('<figure class="ph"><img loading="lazy" decoding="async" src="enc/%s" '
                   'alt="%s" width="900"></figure>' % (f, esc(m['en'])))
        streaks = '، '.join(lab('streak', s, 'ar') for s in (m.get('streak') or []))
        streaks_en = ', '.join(lab('streak', s, 'en') for s in (m.get('streak') or []))
        lust = '، '.join(lab('lustre', s, 'ar') for s in (m.get('lustre') or []))
        lust_en = ', '.join(lab('lustre', s, 'en') for s in (m.get('lustre') or []))
        rows = []
        rows.append(row('المجموعة', 'Group', m.get('group') or '—', GROUP_EN.get(m.get('group'), m.get('group') or '—')))
        rows.append(row('الصيغة', 'Formula', m.get('formula') or '—', m.get('formula') or '—'))
        rows.append(row('الصلابة', 'Hardness', rng(m.get('hMin'), m.get('hMax'), True), rng(m.get('hMin'), m.get('hMax'), False)))
        rows.append(row('الوزن النوعي', 'Specific gravity', rng(m.get('sgMin'), m.get('sgMax'), True), rng(m.get('sgMin'), m.get('sgMax'), False)))
        if m.get('coloursAr'): rows.append(row('اللون', 'Colour', m['coloursAr'], m.get('coloursEn') or ''))
        if streaks: rows.append(row('المخدش', 'Streak', streaks, streaks_en))
        if lust: rows.append(row('اللمعان', 'Lustre', lust, lust_en))
        if m.get('habitAr'): rows.append(row('الهيئة', 'Habit', m['habitAr'], m.get('habitEn') or ''))
        return ('<article class="ent" id="m-%s">%s<h3 class="nm">%s<span class="lat">%s</span></h3>'
                '<dl class="props">%s</dl>%s%s</article>' %
                (m['id'], img,
                 leaf('span', m['ar'], m['en']), esc(m['en']),
                 ''.join(rows),
                 leaf('p', m.get('descAr') or '', m.get('descEn') or '', 'body'),
                 leaf('p', (m.get('testsAr') or ''), (m.get('testsEn') or ''), 'how')))

    def rock_entry(r):
        f = 'r_%s.jpg' % r['id']
        img = ''
        if f in have:
            img = ('<figure class="ph"><img loading="lazy" decoding="async" src="enc/%s" '
                   'alt="%s" width="900"></figure>' % (f, esc(r['en'])))
        byid = {m['id']: m for m in minerals}
        km_ar = '، '.join(byid[k]['ar'] for k in (r.get('keyMinerals') or []) if k in byid)
        km_en = ', '.join(byid[k]['en'] for k in (r.get('keyMinerals') or []) if k in byid)
        rows = []
        rows.append(row('الصنف', 'Class', r.get('cls') or '—', lab('cls', r.get('cls'), 'en') if r.get('cls') else '—'))
        if r.get('structure'): rows.append(row('النسيج', 'Structure', lab('structure', r['structure'], 'ar'), lab('structure', r['structure'], 'en')))
        if r.get('grain'): rows.append(row('الحبيبات', 'Grain', lab('grain', r['grain'], 'ar'), lab('grain', r['grain'], 'en')))
        if km_ar: rows.append(row('المعادن الأساسية', 'Key minerals', km_ar, km_en))
        return ('<article class="ent" id="r-%s">%s<h3 class="nm">%s<span class="lat">%s</span></h3>'
                '<dl class="props">%s</dl>%s%s</article>' %
                (r['id'], img,
                 leaf('span', r['ar'], r['en']), esc(r['en']),
                 ''.join(rows),
                 leaf('p', r.get('descAr') or '', r.get('descEn') or '', 'body'),
                 leaf('p', r.get('whereAr') or '', r.get('whereEn') or '', 'where')))

    mentries = [mineral_entry(m) for m in minerals if ('m_%s.jpg' % m['id']) in have]
    rentries = [rock_entry(r) for r in rocks if ('r_%s.jpg' % r['id']) in have]
    mtoc = ''.join('<a href="#m-%s">%s</a>' % (m['id'], esc(m['ar'])) for m in minerals if ('m_%s.jpg' % m['id']) in have)
    rtoc = ''.join('<a href="#r-%s">%s</a>' % (r['id'], esc(r['ar'])) for r in rocks if ('r_%s.jpg' % r['id']) in have)
    nmin, nrock = len(mentries), len(rentries)

    HERO_H1_AR = 'حدّد نوع الصخر من صورة واحدة'
    HERO_H1_EN = 'Identify the rock type from a single photo'
    HERO_P_AR = ('صوّر العينة في ضوء النهار، فيقارنها التطبيق بصور المكتبة على جهازك، '
                 'ويعطيك أقرب الاحتمالات وما يجب اختباره في الحقل.')
    HERO_P_EN = ('Photograph the specimen in daylight; the app compares it with the library on your '
                 'device and gives the closest calls and what to test in the field.')
    hero_img = 'enc/m_azurite.jpg' if os.path.exists(os.path.join(site, 'enc', 'm_azurite.jpg')) else 'app/photos/m_azurite.jpg'

    html = LANDING_TMPL
    repl = {
        '__VER__': ver, '__HERO__': hero_img,
        '__H1AR__': esc(HERO_H1_AR), '__H1EN__': esc(HERO_H1_EN),
        '__PAR__': esc(HERO_P_AR), '__PEN__': esc(HERO_P_EN),
        '__MTOC__': mtoc, '__RTOC__': rtoc,
        '__MIN__': ''.join(mentries), '__ROCK__': ''.join(rentries),
        '__NMIN__': num(nmin, True), '__NMIN_EN__': num(nmin, False),
        '__NROCK__': num(nrock, True), '__NROCK_EN__': num(nrock, False),
        '__NTOT__': num(nmin + nrock, True), '__NTOT_EN__': num(nmin + nrock, False),
    }
    for k, v in repl.items():
        html = html.replace(k, v)
    return html


