import json, os, subprocess, sys, shutil
from PIL import Image
import numpy as np

SITE = '/downloads/rockid-site'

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

def run():
    r = subprocess.run(['bash', '-c', "google-chrome --headless=new --disable-gpu --window-size=900,1200 "
                        "--virtual-time-budget=180000 --dump-dom http://localhost:8765/app/st.html 2>/dev/null "
                        "| grep -o '<pre id=\"ST\">.*</pre>' | sed 's/<[^>]*>//g'"], capture_output=True, text=True)
    d = json.loads(r.stdout)
    g = {x[1]: x for x in d['degraded']}
    n = {x[1]: x for x in d['normal']}
    return n, g, sum(x[3] for x in d['degraded'])

def paths(kind, tid):
    return [os.path.join(SITE, 'enc/%s_%s.jpg' % (kind, tid)),
            os.path.join(SITE, 'app/photos/%s_%s.jpg' % (kind, tid))]

if __name__ == '__main__':
    pairs = list(zip(sys.argv[1::3], sys.argv[2::3], sys.argv[3::3]))  # tid kind file
    n0, g0, tot0 = run()
    print('baseline degraded %d/78' % tot0)
    kept, rejected = [], []
    for tid, kind, src in pairs:
        dests = paths(kind, tid)
        backups = []
        for dpath in dests:
            b = '/tmp/bk_%s.jpg' % os.path.basename(dpath)
            shutil.copy(dpath, b); backups.append(b)
        im = Image.open(src).convert('RGB')
        out = square(im)
        for dpath in dests:
            out.save(dpath, quality=88)
        n, g, tot = run()
        was_ok = bool(g0[tid][3]); now_ok = bool(g[tid][3])
        ok = n[tid][2] == tid and (now_ok or not was_ok)
        print('%-13s normal=%s degraded=%s (was %s) total=%d %s' % (
            tid, n[tid][2], g[tid][2], g0[tid][2], tot, 'KEEP' if ok else 'revert'))
        if ok:
            kept.append(tid)
        else:
            for dpath, b in zip(dests, backups):
                shutil.copy(b, dpath)
            rejected.append(tid)
    print('kept:', kept)
    print('rejected:', rejected)
