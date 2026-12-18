# Fetches the tier-one mineral index (name, formula, crystal system, IMA status, QID) from Wikidata (CC0) into app/mineral_index.json. Arabic labels are candidates only until a second source agrees.
import json, csv, io, urllib.request, urllib.parse
Q = """SELECT ?m ?en ?ar ?formula ?system ?status WHERE {
 ?m wdt:P31 wd:Q12089225 ; rdfs:label ?en . FILTER(LANG(?en)='en')
 OPTIONAL{?m rdfs:label ?ar . FILTER(LANG(?ar)='ar')}
 OPTIONAL{?m wdt:P274 ?formula}
 OPTIONAL{?m wdt:P556 ?s . ?s rdfs:label ?system . FILTER(LANG(?system)='en')}
 OPTIONAL{?m wdt:P579 ?st . ?st rdfs:label ?status . FILTER(LANG(?status)='en')}}"""
req = urllib.request.Request('https://query.wikidata.org/sparql?' + urllib.parse.urlencode({'query': Q}), headers={'Accept': 'text/csv', 'User-Agent': 'rockid-index/1.0'})
rows = list(csv.DictReader(io.StringIO(urllib.request.urlopen(req, timeout=110).read().decode('utf-8'))))
out = {}
for r in rows:
    q = r['m'].rsplit('/', 1)[-1]; e = out.setdefault(q, {'q': q, 'en': r['en'], 'ar': r['ar'] or '', 'f': set(), 'sys': set(), 'ima': set()})
    for k, c in (('f', 'formula'), ('sys', 'system'), ('ima', 'status')):
        if r[c]: e[k].add(r[c])
lst = sorted(({**v, 'f': sorted(v['f'])[:1], 'sys': sorted(v['sys']), 'ima': sorted(v['ima'])} for v in out.values()), key=lambda x: x['en'].lower())
json.dump({'source': 'Wikidata (query.wikidata.org), instance of mineral species (Q12089225)', 'licence': 'CC0 1.0', 'note': 'Arabic labels are community-entered candidates, not verified', 'items': lst}, open('app/mineral_index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(lst))
