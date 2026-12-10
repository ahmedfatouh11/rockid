#!/usr/bin/env python3
"""The app's credit lines come from the licence manifest, not from a copy that can drift or be cut short.
Reads photo_licences.json (owned by the data side) and writes app/licences.json: id -> [author, licence, source].
Run before build/stamp.py so the query stamp covers it."""
import json
lic = json.load(open('photo_licences.json', encoding='utf-8'))
out = {'m': {}, 'r': {}}
for i, m in lic.items():
    k = 'r' if m.get('kind') == 'r' else 'm'
    out[k][i] = [m.get('author') or '', m.get('licence') or '', m.get('source') or '']
json.dump(out, open('app/licences.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('credits written:', len(out['m']), 'minerals,', len(out['r']), 'rocks')
