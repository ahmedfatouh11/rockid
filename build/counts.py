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
def ar(n): return '{:,}'.format(n)
def en(n): return '{:,}'.format(n)
c = d['counts']
N_ALL, N_MIN, N_ROCK, N_SP = c['entries'], c['minerals'], c['rocks_encyclopedia'], c['species']
if os.path.exists('index.html'):
    s2 = open('index.html', encoding='utf-8').read()
    s2 = s2.translate(str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789'))
    s2 = re.sub(r'\b\d[\d,]* entries with its sources', '%s entries with its sources' % en(N_ALL), s2)
    for old_ar, old_en, val in (('157', '157', N_ALL), ('81', '81', N_ROCK), ('76', '76', N_MIN), ('6,328', '6328', N_SP)):
        s2 = s2.replace('data-ar="%s" data-en="%s">%s<' % (old_ar, old_en, old_ar),
                        'data-ar="%s" data-en="%s">%s<' % (ar(val), en(val), ar(val)))
    s2 = re.sub(r'data-ar="6,?328(?=[," ])', 'data-ar="%s' % ar(N_SP), s2)
    s2 = re.sub(r'data-en="6,?328(?=[," ])', 'data-en="%s' % en(N_SP), s2)
    s2 = s2.replace('271 مادة · 76 معدناً · 195 صخراً · 6,328 نوعاً',
                    '%s مادة · %s معدناً · %s صخراً · %s نوعاً' % (ar(N_ALL), ar(N_MIN), ar(N_ROCK), ar(N_SP)))
    s2 = s2.replace('271 entries · 76 minerals · 195 rocks · 6,328 species',
                    '%s entries · %s minerals · %s rocks · %s species' % (en(N_ALL), en(N_MIN), en(N_ROCK), en(N_SP)))
    open('index.html', 'w', encoding='utf-8').write(s2)
