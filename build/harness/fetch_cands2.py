import json, os, subprocess, urllib.parse, re
from PIL import Image, ImageDraw

UA = "RockID-personal-app/3.3 (educational mineral identifier)"
OUT = '/downloads/cand2'
os.makedirs(OUT, exist_ok=True)
TYPES = json.load(open('/tmp/cand_types.json'))

def clean(v):
    v = re.sub(r'<[^>]+>', '', v or '')
    return ' '.join(v.split())[:90]

def api(params):
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params)
    r = subprocess.run(['curl', '-sS', '-A', UA, '--max-time', '45', url], capture_output=True, text=True)
    try:
        return json.loads(r.stdout)
    except Exception:
        return {}

rows = []
for t in TYPES:
    d = api({'action': 'query', 'format': 'json', 'generator': 'search',
             'gsrsearch': 'filetype:bitmap ' + t['q'], 'gsrnamespace': '6', 'gsrlimit': '25',
             'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size', 'iiurlwidth': '420'})
    pages = list((d.get('query') or {}).get('pages', {}).values())
    got = 0
    for p in pages:
        ii = (p.get('imageinfo') or [{}])[0]
        md = ii.get('extmetadata') or {}
        lic = clean((md.get('LicenseShortName') or {}).get('value'))
        author = clean((md.get('Artist') or {}).get('value'))
        title = p.get('title', '')
        w, h = ii.get('width') or 0, ii.get('height') or 0
        url = ii.get('thumburl') or ''
        if not url or not lic or w < 1000 or h < 800:
            continue
        if not re.search(t['id'][:5], title, re.I):
            continue
        if not re.search(r'CC0|Public domain|CC BY', lic, re.I):
            continue
        rows.append({'id': t['id'], 'kind': t['kind'], 'title': title, 'lic': lic,
                     'author': author, 'thumb': url, 'w': w, 'h': h,
                     'page': 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(title.replace(' ', '_'))})
        got += 1
        if got >= 8:
            break

json.dump(rows, open('/tmp/cand2_rows.json', 'w'), ensure_ascii=False, indent=1)
for i, r in enumerate(rows):
    f = os.path.join(OUT, '%03d.jpg' % i)
    if not os.path.exists(f):
        subprocess.run(['curl', '-sSL', '-A', UA, '-o', f, r['thumb'], '--max-time', '45'], capture_output=True)

byid = {}
for i, r in enumerate(rows):
    byid.setdefault(r['id'], []).append((i, r))
order = [t['id'] for t in TYPES]
T = 150; cols = 8
def sheet(ids, name):
    ids = [t for t in ids]
    sh = Image.new('RGB', (cols * T + 96, max(1, len(ids)) * (T + 16)), (250, 250, 252))
    d = ImageDraw.Draw(sh)
    for ri, tid in enumerate(ids):
        y = ri * (T + 16)
        d.text((4, y + T // 2), tid, fill=(0, 0, 0))
        for k, (i, r) in enumerate(byid.get(tid, [])):
            p = os.path.join(OUT, '%03d.jpg' % i)
            try:
                im = Image.open(p).convert('RGB')
            except Exception:
                continue
            im.thumbnail((T, T))
            sh.paste(im, (96 + k * T + (T - im.width) // 2, y + (T - im.height) // 2))
            d.text((96 + k * T + 3, y + T + 2), '%d %dp' % (i, min(r['w'], r['h'])), fill=(0, 0, 0))
    sh.save('/downloads/' + name)
    print(name, sh.size)
half = (len(order) + 1) // 2
sheet(order[:half], 'c2_A.png')
sheet(order[half:], 'c2_B.png')
print('rows', len(rows))
for t in order:
    print(' ', t, len(byid.get(t, [])))
