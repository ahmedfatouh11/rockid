# -*- coding: utf-8 -*-
"""The one credit writer. Builds the credit maps inside app/data.json from photo_licences.json.

photo_licences.json is the only file anyone edits for photo rights. The app and the
encyclopedia read the credit maps in app/data.json, so those maps are generated here on
every build instead of being hand-written. A credit cannot appear in the app that the
manifest does not hold, and it cannot go stale either, because the next build overwrites it.

Run before build/counts.py. The whole chain, in order:

    python3 build/credits.py && python3 build/counts.py && python3 build/enc_from_data.py && python3 build/enc_en.py && python3 build/stamp.py && python3 build/guide_en.py

guide_en.py is last because it builds guide/en/index.html from the Arabic guide, which must
already carry the current wording and the current build stamp.
"""
import json

d = json.load(open('app/data.json'))
man = json.load(open('photo_licences.json'))
rocks = [e['id'] for e in d['rocks']] + [e['id'] for e in d.get('rocks2', [])]
mins = [e['id'] for e in d['minerals']] + [e['id'] for e in d.get('tier2', [])]

def row(rec):
    """[author, licence, source page] - the three things a caption prints."""
    return [rec.get('author') or '', rec.get('licence') or '', rec.get('source') or '']

rcredits, credits, rmore, mmore, skipped = {}, {}, {}, {}, []
for rid in rocks:
    rec = man.get(rid)
    if rec and rec.get('source'):
        rcredits[rid] = row(rec)
        if rec.get('more'): rmore[rid] = rec['more']
    elif rec:
        skipped.append(rid)
for mid in mins:
    rec = man.get(mid)
    if rec and rec.get('source'):
        credits[mid] = row(rec)
        if rec.get('more'): mmore[mid] = rec['more']
    elif rec:
        skipped.append(mid)

d['rcredits'] = rcredits
d['credits'] = credits
# the extra photos of an entry's gallery, straight from the manifest: local file, thumb, credit
d['rmore'] = rmore
d['mmore'] = mmore
json.dump(d, open('app/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('credits', {'rocks': len(rcredits), 'minerals': len(credits), 'no_source_skipped': skipped,
                  'gallery_entries': len(rmore) + len(mmore),
                  'gallery_photos': sum(len(v) for v in rmore.values()) + sum(len(v) for v in mmore.values())})
