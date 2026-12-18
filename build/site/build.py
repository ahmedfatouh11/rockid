# -*- coding: utf-8 -*-
import json, re, base64, os, sys, io

ROOT = os.path.expanduser('~/rockid2')
data = json.load(open(os.path.join(ROOT, 'web/data.json'), encoding='utf-8'))

def parse_strings(path):
    s = open(path, encoding='utf-8').read()
    out = {}
    for m in re.finditer(r'<string name="([^"]+)"[^>]*>(.*?)</string>', s, re.S):
        k, v = m.group(1), m.group(2)
        v = v.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
        v = v.replace("\\'", "'").replace('\\"', '"').replace('\\n', '\n').replace('\\t', '\t')
        if len(v) >= 2 and v[0] == '"' and v[-1] == '"':
            v = v[1:-1]
        out[k] = v
    return out

en = parse_strings(os.path.join(ROOT, 'res/values/strings.xml'))
ar = parse_strings(os.path.join(ROOT, 'res/values-ar/strings.xml'))

def grab(pattern, src, n):
    return re.findall(pattern, src, re.S)

# field kit
src = open(os.path.join(ROOT, 'src/com/ahmed/rockid/FieldKitScreen.java'), encoding='utf-8').read()
kit_items = grab(r'\{"(\w+)",\s*Ui\.s\(R\.string\.(k\d+)\),\s*Ui\.s\(R\.string\.(k\d+)\)\}', src, 3)
assert len(kit_items) == 15, len(kit_items)

# guided steps
src = open(os.path.join(ROOT, 'src/com/ahmed/rockid/GuidedScreen.java'), encoding='utf-8').read()
steps = grab(r'\{"(\w+)",\s*Ui\.s\(R\.string\.(k\d+)\),\s*Ui\.s\(R\.string\.(k\d+)\),\s*Ui\.s\(R\.string\.(k\d+)\)\}', src, 4)
assert len(steps) == 7, len(steps)

data['kit'] = {
    'ar': [[i[0], ar[i[1]], ar[i[2]]] for i in kit_items],
    'en': [[i[0], en[i[1]], en[i[2]]] for i in kit_items],
}
data['guided'] = {
    'ar': [[s[0], ar[s[1]], ar[s[2]], ar[s[3]]] for s in steps],
    'en': [[s[0], en[s[1]], en[s[2]], en[s[3]]] for s in steps],
}

# photo credits
src = open(os.path.join(ROOT, 'src/com/ahmed/rockid/PhotoCredits.java'), encoding='utf-8').read()
credits = {}
for m in re.finditer(r'CREDITS\.put\("(\w+)",\s*new String\[\]\{\s*"((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)"\s*\}\)', src):
    un = lambda v: v.replace('\\"', '"').replace("\\'", "'")
    credits[m.group(1)] = [un(m.group(2)), un(m.group(3)), un(m.group(4))]
data['credits'] = credits

# photos as base64
photos = {}
encm = {}
d = os.path.join(ROOT, 'res/drawable-nodpi')
HI = os.path.join(ROOT, 'web/photos_hi')
from PIL import Image
def photo_path(f):
    hi = os.path.join(HI, f)
    return hi if os.path.exists(hi) else os.path.join(d, f)

def square(im, side):
    # the page shows every photo in a square frame with object-fit:cover, so crop, never squash
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
    if s > side:
        im = im.resize((side, side), Image.LANCZOS)
    return im

for f in sorted(os.listdir(d)):
    if f.startswith('m_') and f.endswith('.jpg'):
        mid = f[2:-4]
        im = square(Image.open(photo_path(f)).convert('RGB'), 1400)
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=82, optimize=True, progressive=True)
        photos[mid] = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')
        encm[mid] = Image.open(io.BytesIO(buf.getvalue())).convert('RGB')
data['photos'] = photos

# rock photos, smaller: they are thumbnails and one detail image
rphotos = {}
encr = {}
for f in sorted(os.listdir(d)):
    if f.startswith('r_') and f.endswith('.jpg'):
        rid = f[2:-4]
        im = square(Image.open(photo_path(f)).convert('RGB'), 1400)
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=82, optimize=True, progressive=True)
        rphotos[rid] = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')
        encr[rid] = Image.open(io.BytesIO(buf.getvalue())).convert('RGB')
# the page carries exactly the rock types the app has (older dumps had two extra)
data['rocks'] = [r for r in data['rocks'] if r['id'] in rphotos]
data['counts']['rocks'] = len(data['rocks'])
data['rphotos'] = rphotos

src = open(os.path.join(ROOT, 'src/com/ahmed/rockid/RockCredits.java'), encoding='utf-8').read()
rcredits = {}
for m in re.finditer(r'CREDITS\.put\("([\w-]+)",\s*new String\[\]\{\s*"((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)"\s*\}\)', src):
    un = lambda v: v.replace('\\"', '"').replace("\\'", "'")
    rcredits[m.group(1)] = [un(m.group(2)), un(m.group(3)), un(m.group(4))]
data['rcredits'] = rcredits

# image features for every library photo, computed here so the page only measures his own photo
import numpy as np
SIZE = 96
ORDER = ['r', 'g', 'b', 'hue', 'sat', 'val', 'contrast', 'rough', 'edge', 'colour', 'satVar', 'dark']

def feats_of(im):
    im = im.convert('RGB')
    w, h = im.size
    keep = 0.74
    cw = max(8, int(w * keep)); ch = max(8, int(h * keep))
    im = im.crop(((w - cw) // 2, (h - ch) // 2, (w - cw) // 2 + cw, (h - ch) // 2 + ch))
    im = im.resize((SIZE, SIZE), Image.BILINEAR)
    a = np.asarray(im).astype(np.float64) / 255.0
    R, G, B = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    mx = a.max(axis=2); mn = a.min(axis=2)
    sat = np.where(mx <= 0, 0, (mx - mn) / np.maximum(mx, 1e-6))
    luma = 0.299 * R + 0.587 * G + 0.114 * B
    dd = np.where(mx - mn > 0.0001, mx - mn, 1)
    hue = np.zeros_like(mx)
    m = (mx - mn) > 0.0001
    cr = m & (mx == R); cg = m & (mx == G) & ~cr; cb = m & ~cr & ~cg
    hue[cr] = (((G - B) / dd + 6) % 6)[cr]
    hue[cg] = ((B - R) / dd + 2)[cg]
    hue[cb] = ((R - G) / dd + 4)[cb]
    hue = hue / 6.0
    bins = (hue * 12).astype(int) % 12
    hist = np.zeros(12)
    np.add.at(hist, bins.ravel(), (sat * mx).ravel())
    lap = np.zeros_like(luma)
    lap[1:-1, 1:-1] = (4 * luma[1:-1, 1:-1] - luma[:-2, 1:-1] - luma[2:, 1:-1]
                       - luma[1:-1, :-2] - luma[1:-1, 2:])
    rough = min(1, np.abs(lap[1:-1, 1:-1]).mean() * 6.0)
    gx = luma[1:-1, 2:] - luma[1:-1, :-2]; gy = luma[2:, 1:-1] - luma[:-2, 1:-1]
    edge = min(1, (np.sqrt(gx * gx + gy * gy) > 0.16).mean() * 2.5)
    return [round(float(x), 5) for x in (
        R.mean(), G.mean(), B.mean(), (int(hist.argmax()) + 0.5) / 12.0, sat.mean(), mx.mean(),
        min(1, luma.std() * 2.2), rough, edge, (mx - mn).mean(), min(1, sat.std() * 2.0), 1 - mx.mean())]

feat = {'m': {}, 'r': {}}
for mid, im in encm.items():
    feat['m'][mid] = feats_of(im)
for rid, im in encr.items():
    feat['r'][rid] = feats_of(im)
data['feat'] = feat
data['featOrder'] = ORDER

payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')

css = open(os.path.join(ROOT, 'web/app.css'), encoding='utf-8').read()
ui = open(os.path.join(ROOT, 'web/ui.js'), encoding='utf-8').read()
app = open(os.path.join(ROOT, 'web/app.js'), encoding='utf-8').read()

html = """<!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<meta name="description" content="RockID — offline rock and mineral identification for Egypt. الصخور والمعادن">
<title>الصخور والمعادن — RockID</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23161b22'/%3E%3Cpath d='M6 24l7-14 5 9 3-4 5 9z' fill='%23c9a227'/%3E%3C/svg%3E">
<style>
__CSS__
</style>
</head>
<body>
<script>window.__DATA__=%%PAYLOAD%%;</script>
<script>
__UI__
</script>
<script>
__APP__
</script>
</body>
</html>
"""
out = (html.replace('%%PAYLOAD%%', payload).replace('__CSS__', css)
           .replace('__UI__', ui).replace('__APP__', app))
dest = '/downloads/RockID-web.html'
open(dest, 'w', encoding='utf-8').write(out)
print('wrote', dest, len(out.encode('utf-8')), 'bytes')
print('photos', len(photos), 'rphotos', len(rphotos), 'rcredits', len(rcredits), 'feat', len(feat['m']), len(feat['r']))
