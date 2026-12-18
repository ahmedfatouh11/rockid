#!/usr/bin/env python3
"""Cut the Egypt locality sentences that the citation map marks 'remove from the entry' out of data.json (text fields only).
Idempotent. Original wording stays in build/citations.json. Usage: python3 build/apply_citation_cuts.py"""
import json, re
d = json.load(open('app/data.json')); C = json.load(open('build/citations.json'))['entries']
rem = {k for k, v in C.items() if any(c['status'] == 'removed' for c in v['claims'])}
AR = re.compile('مصر|سيناء|الصحراء الشرقية|الصحراء الغربية|أسوان|هضاب|مصري')
EN = re.compile(r'Egypt|Sinai|Aswan|Eastern Desert|Western Desert|Egyptian', re.I)
def cut(t, pat):
    if not isinstance(t, str): return t
    return ' '.join(x for x in re.split(r'(?<=[.؟!])\s+', t.strip()) if x.strip() and not pat.search(x))
n = 0
def fix(o, k):
    global n
    for f in list(o):
        pat = AR if (f.endswith('Ar') or f in ('ar',)) else EN if f.endswith('En') else None
        if pat and isinstance(o[f], str):
            v = cut(o[f], pat)
            if v != o[f]: o[f] = v; n += 1
for coll in ('minerals', 'rocks'):
    for e in d[coll]:
        if e['id'] in rem: fix(e, e['id'])
for k in rem:
    lg = d['long'].get(k)
    if not lg: continue
    for sec, v in list(lg.items()):
        if isinstance(v, list) and all(isinstance(x, str) for x in v):
            nv = [x2 for x2 in (cut(x, AR) for x in v) if x2]
            if nv != v: lg[sec] = nv; n += 1
for z in d.get('specimens', []):
    if z.get('rock') in rem:
        for f in ('thisAr', 'thisEn'):
            if f in z:
                v = cut(z[f], AR if f.endswith('Ar') else EN)
                if v != z[f]: z[f] = v; n += 1
json.dump(d, open('app/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('fields changed', n, 'entries', len(rem))
