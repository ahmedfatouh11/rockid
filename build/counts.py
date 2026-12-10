# -*- coding: utf-8 -*-
"""The one count writer. Writes d['counts'] into app/data.json (the source every screen reads)
and mirrors the same numbers into build/counts.json for the landing build.
Run after build/credits.py and before the page generators: python3 build/credits.py && python3 build/counts.py && python3 build/enc_from_data.py && python3 build/enc_en.py && python3 build/stamp.py
Do not add a second script that computes counts: every number here is derived from app/data.json."""
import json, os
d = json.load(open('app/data.json'))
idx = json.load(open('app/mineral_index.json'))['items']
lic = json.load(open('photo_licences.json'))
rocks_id = len(d['rocks']); rocks2 = len(d.get('rocks2', [])); mins = len(d['minerals']) + len(d.get('tier2', []))
all_rocks = [e['id'] for e in d['rocks']] + [e['id'] for e in d.get('rocks2', [])]
rocks_with_photo = sum(1 for i in all_rocks if os.path.exists('app/photos/r_%s.jpg' % i))
d['counts'] = {
    'rocks_encyclopedia': rocks_id + rocks2,   # every rock with an article
    'rocks_identified': rocks_id,              # the ones the identifier can recognise
    'rocks_extra': rocks2,                     # browse-only entries
    'minerals': mins,
    'minerals_identified': len(d['minerals']),   # the ones the identifier can recognise
    'entries': rocks_id + rocks2 + mins,
    'species': len(idx),
    'rocks_with_photo': rocks_with_photo,
    'minerals_with_photo': sum(1 for m in d['minerals'] + d.get('tier2', []) if os.path.exists('app/photos/m_%s.jpg' % m['id']) or os.path.exists('app/photos/s_%s.jpg' % m['id'])),
}
json.dump(d, open('app/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
c = d['counts']
json.dump({'minerals': c['minerals'], 'rocks': c['rocks_encyclopedia'], 'entries': c['entries'], 'species': c['species'],
           'rocks_identified': c['rocks_identified'], 'rocks_with_photo': c['rocks_with_photo'],
           'minerals_with_photo': c['minerals_with_photo']},
          open('build/counts.json', 'w'), ensure_ascii=False, indent=1)
print('counts', c)

# ---------------------------------------------------------------- the landing page's numbers
# index.html is hand-maintained, so its numbers are rewritten here from the same object rather
# than by a second script. Western digits everywhere, Arabic body copy included (the user's rule).
import re
def fmt(n): return '{:,}'.format(n)
c = d['counts']
N_ALL, N_MIN, N_ROCK, N_SP = c['entries'], c['minerals'], c['rocks_encyclopedia'], c['species']
if os.path.exists('index.html'):
    s2 = open('index.html', encoding='utf-8').read()
    s2 = s2.translate(str.maketrans('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669', '0123456789'))

    def setrow(html, anchor, value, cls):
        """rewrite the leading number of one drawer row: data-ar, data-en and the visible text,
           leaving whatever words follow the number in place."""
        pat = re.compile(r'(href="' + re.escape(anchor) + r'"(?:(?!</a>).)*?class="' + cls +
                         r'" data-ar=")([0-9,]+)([^"]*)(" data-en=")([0-9,]+)([^"]*)(">)([0-9,]+)', re.S)
        def f(m):
            return (m.group(1) + fmt(value) + m.group(3) + m.group(4) + fmt(value) + m.group(6) +
                    m.group(7) + fmt(value))
        out, n = pat.subn(f, html, count=1)
        if not n: print('landing: no row found for', anchor, cls)
        return out

    s2 = setrow(s2, 'enc/', N_ALL, 'arrsub')
    s2 = setrow(s2, 'enc/minerals/', N_MIN, 'hint')
    s2 = setrow(s2, 'enc/rocks/', N_ROCK, 'hint')
    s2 = setrow(s2, 'enc/species/', N_SP, 'arrsub')
    # a row whose number sits outside the drawer link keeps the visible text equal to its data-ar value
    s2 = re.sub(r'(class="(?:arrsub|hint)" data-ar="([0-9,]+)[^"]*" data-en="[0-9,]+[^"]*">)([0-9,]+)',
                lambda m: m.group(1) + m.group(2), s2)
    open('index.html', 'w', encoding='utf-8').write(s2)
print('counts', c)
