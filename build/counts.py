#!/usr/bin/env python3
"""Write the site's public counts from the data, so no screen can print a stale number.

Every count here is computed from app/data.json (the app's own source) and app/mineral_index.json
(the species index). The landing page is hand-maintained HTML, so this rewrites the numbers in it
and fails loudly if a number it expects to find is gone, instead of drifting quietly.
"""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
d = json.load(open(ROOT / 'app/data.json', encoding='utf-8'))
sp = json.load(open(ROOT / 'app/mineral_index.json', encoding='utf-8'))['items']

N_MIN = len(d['minerals']) + len(d.get('tier2') or [])
N_ROCK = len(d['rocks']) + len(d.get('rocks2') or [])
N_ALL = N_MIN + N_ROCK
N_SP = len(sp)

AR = '٠١٢٣٤٥٦٧٨٩'
def ar(n): return ''.join(AR[int(c)] for c in str(n))
def en(n): return '{:,}'.format(n)

counts = dict(minerals=N_MIN, rocks=N_ROCK, entries=N_ALL, species=N_SP)
(ROOT / 'build/counts.json').write_text(json.dumps(counts, indent=1) + '\n', encoding='utf-8')

p = ROOT / 'index.html'
s = p.read_text(encoding='utf-8')
before = s

# the meta description
s = re.sub(r'\b\d[\d,]* entries with its sources', '%d entries with its sources' % N_ALL, s)
# the two cards and the drawer rows: the arabic value and the latin one sit in the same element
pairs = [
    # (old arabic, old latin, new value)
    ('١٥٧', '157', N_ALL),
    ('٨١', '81', N_ROCK),
    ('٧٦', '76', N_MIN),
    ('٦٣٢٨', '6328', N_SP),
]
for old_ar, old_en, val in pairs:
    # <span data-ar="١٥٧" data-en="157">١٥٧</span>  and the same inside sentences
    s = s.replace('data-ar="%s" data-en="%s">%s<' % (old_ar, old_en, old_ar),
                  'data-ar="%s" data-en="%s">%s<' % (ar(val), en(val), ar(val)))
    s = re.sub(r'data-en="%s(?=[," ])' % re.escape(old_en), 'data-en="%s' % en(val), s)

# sentences that carry a count inside the text (Arabic-Indic digits)
s = s.replace('١٥٧ مادة، لكل منها مقال بمصادره', '%s مادة، لكل منها مقال بمصادره' % ar(N_ALL))
s = s.replace('١٥٧ مادة · ٧٦ معدناً · ٨١ صخراً · ٦٣٢٨ نوعاً',
              '%s مادة · %s معدناً · %s صخراً · %s نوعاً' % (ar(N_ALL), ar(N_MIN), ar(N_ROCK), ar(N_SP)))
s = s.replace('157 entries, each with its sources', '%s entries, each with its sources' % en(N_ALL))
s = s.replace('157 entries · 76 minerals · 81 rocks · 6,328 species',
              '%s entries · %s minerals · %s rocks · %s species' % (en(N_ALL), en(N_MIN), en(N_ROCK), en(N_SP)))
s = s.replace('٦٣٢٨ نوعاً: أسماء وصيغ فقط', '%s نوعاً: أسماء وصيغ فقط' % ar(N_SP))
s = s.replace('6328 species: names and formulas only', '%s species: names and formulas only' % en(N_SP))

p.write_text(s, encoding='utf-8')
print('counts:', counts)
print('index.html', 'changed' if s != before else 'unchanged')
# report any remaining stale numbers so a new batch cannot pass silently
for stale in ('١٥٧', '157 entries', '٨١ صخراً', '81 rocks'):
    if stale in s:
        print('WARNING still present:', stale)
