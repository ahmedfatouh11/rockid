# -*- coding: utf-8 -*-
"""Targeted, fill-only refresh of app/mineral_index.json from Wikidata (CC0).

Run from the repo root:  python3 build/refresh_species_index.py

Why fill-only, and why only the QIDs already in the file:
- A full re-run of build/fetch_mineral_index.py would change the advertised
  species count (6,328) and every UI string that repeats it. That is a
  product decision, not a data refresh, so this script never adds or removes
  a species; it only fills empty formula / crystal-system / IMA-status /
  Arabic-label fields for QIDs already present.
- Existing values are never overwritten. A 2026-12-18 check found 14 formulas
  that differ on Wikidata today; 13 are notation-only (e.g. hydrate written
  (H2O)2 instead of .2H2O) and one is wrong there (martinite: Wikidata gives
  SrMn2(Si2O7)(OH)2(H2O), while the IMA/Mindat/Rruff formula is the one
  already in the index). Overwriting from Wikidata would import that error.
- Arabic labels filled this way are still community-entered candidates, not
  verified names; the note in the file says so and stays.

Known duplicates are NOT merged here (that would change the count). They are
duplicate Wikidata items for species already present under another QID:
  Greenwoodite  Q110127768 (empty)  = greenwoodite      Q19841397 (complete)
  Nixonite      Q107750255 (empty)  = nixonite          Q66477033 (complete)
  Wakefieldite- Q113484912 (empty)  = wakefieldite-(La) Q2540870  (complete;
                                      enwiki sitelink title is Wakefieldite-(La))
  Wakefieldite- Q113518060 (empty)  = wakefieldite-(Nd) Q19862048 (complete;
                                      enwiki sitelink title is Wakefieldite-(Nd))
Removing those four would make the honest count 6,324; every advertised
6,328 (landing, app strings, counts, QA tests) must change in the same commit.
See docs/encyclopedia-data-audit.md.
"""
import json, time, urllib.parse, urllib.request

UA = {'User-Agent': 'LithosEncAudit/1.0 (local research; fill-only species refresh)'}


def wbgetentities(ids, props, languages='en|ar'):
    params = {'action': 'wbgetentities', 'format': 'json', 'ids': '|'.join(ids),
              'props': props, 'languages': languages}
    req = urllib.request.Request('https://www.wikidata.org/w/api.php?' + urllib.parse.urlencode(params), headers=UA)
    return json.load(urllib.request.urlopen(req, timeout=60)).get('entities', {})


def main():
    idx = json.load(open('app/mineral_index.json', encoding='utf-8'))
    items = idx['items']
    before = {k: sum(1 for x in items if x.get(k)) for k in ('ar', 'f', 'sys', 'ima')}
    fresh = {}
    qids = [x['q'] for x in items]
    for i in range(0, len(qids), 50):
        for q, ent in wbgetentities(qids[i:i + 50], 'labels|claims').items():
            if 'missing' in ent:
                continue
            e = {'ar': ent.get('labels', {}).get('ar', {}).get('value', ''), 'f': [], 'sysQ': [], 'imaQ': []}
            for prop, key in (('P274', 'f'), ('P556', 'sysQ'), ('P579', 'imaQ')):
                for c in ent.get('claims', {}).get(prop, []):
                    v = c.get('mainsnak', {}).get('datavalue', {}).get('value')
                    if isinstance(v, str):
                        e[key].append(v)
                    elif isinstance(v, dict) and 'id' in v:
                        e[key].append(v['id'])
            fresh[q] = e
        time.sleep(0.05)
    need = sorted({q for e in fresh.values() for q in e['sysQ'] + e['imaQ']})
    labels = {}
    for i in range(0, len(need), 50):
        for q, ent in wbgetentities(need[i:i + 50], 'labels', 'en').items():
            labels[q] = ent.get('labels', {}).get('en', {}).get('value', '')
    filled = {'ar': 0, 'f': 0, 'sys': 0, 'ima': 0}
    for x in items:
        e = fresh.get(x['q'])
        if not e:
            continue
        if not x.get('ar') and e['ar']:
            x['ar'] = e['ar']; filled['ar'] += 1
        if not x.get('f') and e['f']:
            x['f'] = e['f'][:1]; filled['f'] += 1
        if not x.get('sys') and e['sysQ']:
            x['sys'] = [labels[q] for q in e['sysQ'] if labels.get(q)]; filled['sys'] += 1
        if not x.get('ima') and e['imaQ']:
            x['ima'] = [labels[q] for q in e['imaQ'] if labels.get(q)]; filled['ima'] += 1
    after = {k: sum(1 for x in items if x.get(k)) for k in ('ar', 'f', 'sys', 'ima')}
    json.dump(idx, open('app/mineral_index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('species', len(items), 'before', before, 'filled', filled, 'after', after)


if __name__ == '__main__':
    main()
