# -*- coding: utf-8 -*-
"""The one count writer. Writes d['counts'] into app/data.json (the source every screen reads)
and mirrors the same numbers into build/counts.json for the landing build.
Run after build/credits.py and before the page generators. The whole chain, in order:

    python3 build/credits.py && python3 build/counts.py && python3 build/enc_from_data.py && python3 build/enc_en.py && python3 build/stamp.py && python3 build/guide_en.py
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

print('counts', c)
