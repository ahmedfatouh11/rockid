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
import re

d = json.load(open('app/data.json'))
man = json.load(open('photo_licences.json'))
rocks = [e['id'] for e in d['rocks']] + [e['id'] for e in d.get('rocks2', [])]
mins = [e['id'] for e in d['minerals']] + [e['id'] for e in d.get('tier2', [])]


# Author strings come out of the Commons wiki, so they arrive with wiki plumbing attached:
# "(talk)", bracketed URLs, bare www hosts, "Photo by and (c)2015" prefixes, "own work".
# Nobody reading a credit line should see any of that, so the name is cleaned here on every
# build as well as in the manifest, and the source page link stays the place for a website.
_BRACKET = re.compile(r'\s*\(([^()]*)\)')
_PLUMBING = ('http', 'www.', 'talk', 'transferred by', 'on flickr', 'uploader', 'original',
             'machine-readable', 'assumed', 'based on copyright')

# A bare domain is a source address, not part of a person's name: "Henk Smeets - tomeikminerals.com"
# and "Joan Rosell, from rosellminerals.com" both belong in the source link, not the credit.
# Only dotted hostnames ending in a real TLD match, so initials like "Robert M. Lavinsky" survive.
_TLDS = ('com|org|net|edu|gov|mil|info|biz|io|eu|co|uk|de|fr|nl|be|ch|at|it|es|pt|se|no|dk|fi|pl|cz|sk'
         '|hu|ro|bg|gr|tr|ru|ua|by|il|in|jp|cn|kr|tw|au|nz|ca|mx|br|ar|cl|za|us|tv|me|cc|xyz|online|site'
         '|art|museum|name|pro|shop|store')
_DOMAIN = re.compile(r'(?i)(?<![\w.])(?:[a-z0-9][a-z0-9\-]*\.)+(?:' + _TLDS + r')(?:/[^\s,;]*)?(?![\w])')
_CONNECTOR = re.compile(r'(?i)[,;]?\s*\b(?:from|via|at|courtesy of|photo by|photo)\b\s*$')

def _drop_bracket(inner):
    low = inner.lower()
    if any(k in low for k in _PLUMBING):
        return True
    t = inner.strip()
    if t.isupper() and t.isalpha() and 2 <= len(t) <= 6:   # USGS, NASA: keep the institution's abbreviation
        return False
    return ' ' not in t                      # a single token is a wiki username, not a name

def clean_author(a):
    s = (a or '').strip()
    if not s:
        return ''
    s = re.sub(r'(?i)^\s*no machine-readable author provided\.?\s*', '', s)
    # Whole Commons credit sentences, not names: "The original uploader was Tillman at English Wikipedia."
    s = re.sub(r'(?i)^\s*(the\s+)?original\s+uploader\s+(was|is)\s+', '', s)
    s = re.sub(r'(?i)^\s*uploader\s+(was|is)\s+', '', s)
    s = re.sub(r'(?i)^\s*uploaded\s+(with permission\s+)?(from\s+)?(user\s+)?\S+\s+by\s+', '', s)
    s = re.sub(r'(?i)^\s*uploaded\s+by\s+', '', s)
    s = re.sub(r'(?i)^\s*(photo by and|photo by|photograph by|picture by)\s*(\(c\)\s*\d{0,4})?\s*', '', s)
    s = re.sub(r'(?i)\s+(at|on)\s+(the\s+)?(english|german|french|spanish|italian|dutch|russian|japanese|polish|portuguese)?\s*'
               r'((de|en|fr|es|it|nl|ru|ja|pl|pt)\.)?wikipedia\.?\s*$', '', s)
    prev = None
    while prev != s:
        prev = s
        s = _BRACKET.sub(lambda m: '' if _drop_bracket(m.group(1)) else m.group(0), s)
    s = re.sub(r'\([^()]*$', '', s)          # an unclosed bracket from a truncated string
    s = re.sub(r'https?://\S+', '', s)
    s = re.sub(r'www\.\S+', '', s)
    s = _DOMAIN.sub(' ', s)                  # a bare hostname is the source's job, not the name's
    # A connector left holding nothing once the address is gone: "(upload on by)" or a trailing "from".
    s = re.sub(r'(?i)(?<=\()\s*(upload\w*\s+(on\s+)?by|uploaded by|uploader(\s+(was|is))?|courtesy of|from|via|source)\s+', '', s)
    s = re.sub(r'(?i)\s*[,;]?\s*(upload\w*\s+(on\s+)?by|uploaded by|uploader(\s+(was|is))?|courtesy of|from|via|source)\s*$', '', s)
    s = re.sub(r'\S+@\S+', '', s)
    s = re.sub(r'(?i)\b(own work|own photo|self-photographed|self photographed)\b', '', s)
    s = re.sub(r'(?i)\(c\)\s*\d{0,4}', '', s)
    s = re.sub(r'(?i)\s*assumed\.?\s*$', '', s)
    s = re.sub(r'(?i)[,;]?\s*credited as\b.*$', '', s)
    s = s.replace('\u00a9', '')
    s = re.sub(r'^\s*\d{4}\s+', '', s)
    s = re.sub(r'\(\s*[,;:/\-\s]*\)', '', s)   # a bracket the clean-up emptied
    s = re.sub(r'\s{2,}', ' ', s)
    s = re.sub(r'\s*[\-\u2013\u2014]\s*(?=$|[,;])', '', s)
    s = re.sub(r'\s*[,;]\s*(?=$|[,;])', '', s)
    s = re.sub(r'\s{2,}', ' ', s).strip(' ,;:-\u201c\u201d\"\'')
    if s.lower() in ('original', 'source', 'original source', 'unknown', 'n/a', 'na', 'none'):
        return ''                               # a placeholder is not an author
    return s

def row(rec):
    """[author, licence, source page] - the three things a caption prints."""
    return [clean_author(rec.get('author')), rec.get('licence') or '', rec.get('source') or '']

def _more(more):
    """The gallery list with its credit names cleaned the same way the main credit is."""
    out = []
    for m in more:
        m = dict(m)
        m['author'] = clean_author(m.get('author'))
        out.append(m)
    return out

rcredits, credits, rmore, mmore, skipped = {}, {}, {}, {}, []
for rid in rocks:
    rec = man.get(rid)
    if rec and rec.get('source'):
        rcredits[rid] = row(rec)
        if rec.get('more'): rmore[rid] = _more(rec['more'])
    elif rec:
        skipped.append(rid)
for mid in mins:
    rec = man.get(mid)
    if rec and rec.get('source'):
        credits[mid] = row(rec)
        if rec.get('more'): mmore[mid] = _more(rec['more'])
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

# The species map carries the same author strings from the same wiki, so it is cleaned by the
# same function here. Nothing else in the map changes; only a name that actually moved is written.
_species = 'app/species_photos.json'
sp = json.load(open(_species))
sp_changed = 0
for q, rec in sp.items():
    a = rec.get('author')
    if a:
        c = clean_author(a)
        if c != a:
            rec['author'] = c
            sp_changed += 1
if sp_changed:
    json.dump(sp, open(_species, 'w'), ensure_ascii=False, separators=(',', ':'))
print('species_authors_cleaned', sp_changed)
