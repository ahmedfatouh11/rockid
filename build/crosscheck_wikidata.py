# Cross-checks the 52 mineral entries against Wikidata (CC0): formula, Mohs hardness, density, crystal system. Writes /tmp/xcheck.json and prints mismatches. Run from the repo root.
import json, csv, io, urllib.request, urllib.parse
QID = {'gold':'Q898406','copper':'Q583353','sulfur':'Q1157552','limonite':'Q193565','barite':'Q184196','plagioclase':'Q714830','biotite':'Q105794','hornblende':'Q1057300','olivine':'Q22693','serpentine':'Q335249','chlorite':'Q427254','garnet':'Q273663','apatite':'Q178397','wolframite':'Q541128'}
d = json.load(open('app/data.json')); ix = json.load(open('app/mineral_index.json'))['items']; by = {x['en'].lower(): x['q'] for x in ix}
for m in d['minerals']:
    if m['id'] not in QID and m['en'].lower() in by: QID[m['id']] = by[m['en'].lower()]
QID.setdefault('tourmaline', None)
vals = ' '.join('wd:' + q for q in QID.values() if q)
Q = 'SELECT ?m ?f ?h ?den ?sys WHERE { VALUES ?m { %s } OPTIONAL{?m wdt:P274 ?f} OPTIONAL{?m wdt:P1088 ?h} OPTIONAL{?m wdt:P2054 ?den} OPTIONAL{?m wdt:P556 ?s . ?s rdfs:label ?sys FILTER(LANG(?sys)="en")} }' % vals
req = urllib.request.Request('https://query.wikidata.org/sparql?' + urllib.parse.urlencode({'query': Q}), headers={'Accept': 'text/csv', 'User-Agent': 'rockid-xcheck/1.0'})
rows = list(csv.DictReader(io.StringIO(urllib.request.urlopen(req, timeout=100).read().decode())))
W = {}
for r in rows:
    q = r['m'].rsplit('/', 1)[-1]; e = W.setdefault(q, {'f': set(), 'h': set(), 'den': set(), 'sys': set()})
    for k in ('f', 'h', 'den', 'sys'):
        if r[k]: e[k].add(r[k])
out = {}
for m in d['minerals']:
    q = QID.get(m['id']); w = W.get(q) if q else None
    out[m['id']] = {'qid': q, 'wd': {k: sorted(v) for k, v in (w or {}).items()}}
json.dump(out, open('/tmp/xcheck.json', 'w'), ensure_ascii=False, indent=1)
for m in d['minerals']:
    o = out[m['id']]; w = o['wd']; msg = []
    if not o['qid']: msg.append('no QID')
    if w.get('h'):
        hv = [float(x) for x in w['h']]
        if min(hv) > m['hMax'] + 0.51 or max(hv) < m['hMin'] - 0.51: msg.append('hardness lib %s-%s wd %s' % (m['hMin'], m['hMax'], w['h']))
    if w.get('den'):
        dv = [float(x) / 1000 if float(x) > 100 else float(x) for x in w['den']]
        if min(dv) > m['sgMax'] + 0.31 or max(dv) < m['sgMin'] - 0.31: msg.append('SG lib %s-%s wd %s' % (m['sgMin'], m['sgMax'], w['den']))
    if msg: print(m['id'], o['qid'], '; '.join(msg))
print('checked', len(out), 'with QID', sum(1 for o in out.values() if o['qid']))
