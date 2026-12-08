#!/usr/bin/env python3
"""Per-mineral fact sheet for tier-two authoring: Wikidata + Wikipedia infobox (fetch_tier2.py), Handbook of Mineralogy key lines, Arabic label vs arwiki title.
usage: fetch_t2b.py id:QID ..."""
import sys, subprocess, json, re, urllib.request, time
ids = sys.argv[1:]
subprocess.run(['python3', 'build/fetch_tier2.py'] + ids, stdout=subprocess.DEVNULL)
qs = '|'.join(a.split(':')[1] for a in ids)
r = json.load(urllib.request.urlopen(urllib.request.Request('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks|labels&languages=ar&sitefilter=arwiki&ids=' + qs, headers={'User-Agent': 'rockid/1'})))
for a in ids:
    i, q = a.split(':'); c = json.load(open('/tmp/t2/%s.json' % i)); e = r['entities'][q]
    print('=====', i, q, c['en'], '| WD F', c['formula'][:2], 'H', c['hardness'], 'D', c['density'], 'sys', c['system'], 'sub', c['subclass'][:3])
    print('  AR label', e['labels'].get('ar', {}).get('value'), '| arwiki', e.get('sitelinks', {}).get('arwiki', {}).get('title'))
    print('  WP', {k: v[:110] for k, v in c['info'].items() if k in ('formula','color','habit','system','cleavage','fracture','mohs','luster','streak','gravity','group')})
    f = '/tmp/t2/%s.pdf' % i
    subprocess.run(['curl', '-sL', '-m', '30', '-o', f, 'https://www.handbookofmineralogy.org/pdfs/%s.pdf' % i]); time.sleep(.5)
    t = subprocess.run(['pdftotext', '-layout', f, '-'], capture_output=True, text=True).stdout
    if not t: print('  HB: none'); continue
    t = re.sub(r'\s+', ' ', t)
    for k in ('Crystal Systems?', 'Habit', 'Cleavage', 'Fracture', 'Hardness', 'D\\(meas', 'Streak', 'Luster', 'Color', 'Occurrence'):
        m = re.search(r'(%s[^A-Z]{0,2}.{0,170})' % k, t)
        if m: print('  HB', m.group(1)[:200])
