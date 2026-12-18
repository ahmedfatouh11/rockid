#!/usr/bin/env python3
"""Keeps the English original of each short rock entry's lead beside the Arabic translation, so an English pass renders the
source sentence rather than a back-translation. Reads the saved Wikipedia plaintext and stores the article's opening paragraph.
Usage: python3 build/rocks2_en.py"""
import json, os, re
p = '/tmp/rockid/app/data.json'; d = json.load(open(p)); n = 0
for r in d['rocks2']:
    f = '/tmp/r2/wp/%s.txt' % r['id']
    if not os.path.exists(f): continue
    lead = re.split(r'\n==+', open(f).read())[0]
    lead = re.sub(r'\s+', ' ', lead).strip()
    if not lead: continue
    r['leadEn'] = ' '.join(re.split(r'(?<=[.!?])\s+', lead)[:3]).strip()
    n += 1
json.dump(d, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
print('leadEn', n)
