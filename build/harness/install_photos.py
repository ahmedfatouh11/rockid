import json, os, re, subprocess
from PIL import Image
import numpy as np

UA = "RockID-personal-app/3.3 (educational mineral identifier)"
rows = json.load(open('/tmp/cand2_rows.json'))
PICK = {'beryl': 3, 'copper': 10, 'hematite': 20, 'sphalerite': 30, 'granite': 35}
KIND = {'beryl': 'm', 'copper': 'm', 'hematite': 'm', 'sphalerite': 'm', 'granite': 'r'}

os.makedirs('/tmp/new', exist_ok=True)
records = {}

def square(im, size=900):
    W, H = im.size
    small = im.resize((180, max(1, int(180.0 * H / W))), Image.BILINEAR)
    a = np.asarray(small).astype(np.int16)
    h, w, _ = a.shape
    k = 8
    corners = np.concatenate([a[:k, :k].reshape(-1, 3), a[:k, -k:].reshape(-1, 3),
                              a[-k:, :k].reshape(-1, 3), a[-k:, -k:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    mask = (np.abs(a - bg).sum(axis=2) > 60)
    ys, xs = np.nonzero(mask)
    if len(xs) < 50:
        cx, cy, side = W / 2.0, H / 2.0, min(W, H)
    else:
        x0, x1 = np.percentile(xs, 2), np.percentile(xs, 98)
        y0, y1 = np.percentile(ys, 2), np.percentile(ys, 98)
        sx, sy = W / float(w), H / float(h)
        x0, x1, y0, y1 = x0 * sx, x1 * sx, y0 * sy, y1 * sy
        cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        side = max(x1 - x0, y1 - y0) * 1.22
    side = min(side, min(W, H))
    l = max(0, min(W - side, cx - side / 2.0)); t = max(0, min(H - side, cy - side / 2.0))
    return im.crop((int(l), int(t), int(l + side), int(t + side))).resize((size, size), Image.LANCZOS)

for tid, i in PICK.items():
    r = rows[i]
    name = r['title'].split(':', 1)[1]
    url = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + \
          __import__('urllib.parse', fromlist=['x']).quote(name.replace(' ', '_')) + '?width=1500'
    raw = '/tmp/new/%s.img' % tid
    subprocess.run(['curl', '-sSL', '-A', UA, '-o', raw, url, '--max-time', '60'], capture_output=True)
    im = Image.open(raw); im.load(); im = im.convert('RGB')
    out = square(im)
    kind = KIND[tid]
    for dest in ('/downloads/rockid-site/enc/%s_%s.jpg' % (kind, tid),
                 '/downloads/rockid-site/app/photos/%s_%s.jpg' % (kind, tid),
                 os.path.expanduser('~/rockid2/res/drawable-nodpi/%s_%s.jpg' % (kind, tid)),
                 os.path.expanduser('~/rockid2/web/photos_hi/%s_%s.jpg' % (kind, tid))):
        out.save(dest, quality=88)
    records[tid] = {'kind': kind, 'author': r['author'], 'licence': r['lic'],
                    'source': r['page'], 'file': r['title'], 'width': r['w'], 'height': r['h'],
                    'used': 'specimen photo, cropped square', 'changes': 'cropped and resized to 900px'}
    print('%-12s %s | %s | %s' % (tid, r['author'][:30], r['lic'], r['page']))

json.dump(records, open('/tmp/new_records.json', 'w'), ensure_ascii=False, indent=1)
