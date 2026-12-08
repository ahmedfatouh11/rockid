#!/usr/bin/env python3
"""Fetch the facts for tier-two mineral entries: Wikidata (CC0) for formula, hardness, density, crystal system, English label;
the English Wikipedia mineral infobox (facts only) for streak, cleavage, fracture, lustre, colour. Caches to /tmp/t2/<id>.json.
usage: fetch_tier2.py id:QID ..."""
import json, sys, re, urllib.request, urllib.parse
import time
def get(u):
  for n in range(6):
    try:
      time.sleep(1.5)
      return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'rockid-t2/1.0 (educational)'}), timeout=60))
    except urllib.error.HTTPError as ex:
      if ex.code != 429 or n == 5: raise
      time.sleep(8)
for a in sys.argv[1:]:
    i, q = a.split(':')
    e = get('https://www.wikidata.org/wiki/Special:EntityData/%s.json' % q)['entities'][q]
    cl = e['claims']
    def vals(p):
        out = []
        for c in cl.get(p, []):
            v = c.get('mainsnak', {}).get('datavalue', {}).get('value')
            if isinstance(v, dict) and 'amount' in v: out.append(v['amount'] + ' ' + v.get('unit', '').rsplit('/', 1)[-1])
            elif isinstance(v, dict) and 'id' in v: out.append(v['id'])
            elif isinstance(v, dict) and 'text' in v: out.append(v['text'])
            elif v is not None: out.append(str(v))
        return out
    sl = e.get('sitelinks', {}).get('enwiki', {}).get('title')
    info = {}
    if sl:
        w = get('https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'titles': sl, 'format': 'json', 'redirects': 1}))
        txt = list(w['query']['pages'].values())[0]['revisions'][0]['slots']['main']['*']
        for k in ('formula', 'color', 'colour', 'habit', 'system', 'twinning', 'cleavage', 'fracture', 'tenacity', 'mohs', 'luster', 'lustre', 'streak', 'diaphaneity', 'gravity', 'density', 'polish', 'strunz', 'symmetry', 'class', 'group'):
            m = re.search(r'\|\s*%s\s*=\s*(.*)' % k, txt)
            if m: info[k] = re.sub(r'<ref.*?(</ref>|/>)|\[\[(?:[^|\]]*\|)?([^\]]*)\]\]|\{\{[^}]*\}\}', lambda x: x.group(2) or '', m.group(1))[:200]
    out = {'id': i, 'qid': q, 'en': e['labels'].get('en', {}).get('value'), 'wp': sl, 'formula': vals('P274'), 'hardness': vals('P1088'), 'density': vals('P2054'), 'system': vals('P556'), 'ima': vals('P1993'), 'instance': vals('P31'), 'subclass': vals('P279'), 'info': info}
    json.dump(out, open('/tmp/t2/%s.json' % i, 'w'), ensure_ascii=False, indent=1)
    print(i, q, out['en'], '| F', out['formula'][:2], '| H', out['hardness'], '| D', out['density'], '| sys', out['system'], '| inst', out['instance'][:3], out['subclass'][:2])
    print('   WP', sl, info)
