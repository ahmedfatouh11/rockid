# -*- coding: utf-8 -*-
"""Single self-contained HTML: no external file, runs from file:// offline."""
import os, io, json, base64, importlib.util
from PIL import Image

spec = importlib.util.spec_from_file_location('b', os.path.expanduser('~/rockid2/web/build.py'))
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
data, css, ui, app = b.data, b.css, b.ui, b.app

MAXSIDE = 660
QUAL = 58

def shrink(uri, maxside, qual):
    raw = base64.b64decode(uri.split(',', 1)[1])
    im = Image.open(io.BytesIO(raw)).convert('RGB')
    im.thumbnail((maxside, maxside), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, 'JPEG', quality=qual, optimize=True, progressive=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(out.getvalue()).decode('ascii'), len(out.getvalue())

tot = 0; n = 0
for key, maxside in (('photos', MAXSIDE), ('rphotos', MAXSIDE)):
    for k, uri in list(data[key].items()):
        if not uri: continue
        new, size = shrink(uri, maxside, QUAL)
        data[key][k] = new; tot += size; n += 1
data.pop('thumbs', None)

# every photo is inside this file already, so decode them up front: no lazy loading, no blank rows
app = app.replace('loading="lazy"', 'loading="eager"')

# fonts inside the css
for f in ('Montserrat-latin.woff2', 'Plex-Regular.woff2', 'Plex-SemiBold.woff2', 'Plex-Bold.woff2'):
    raw = open('/tmp/fonts/' + f, 'rb').read()
    uri = 'data:font/woff2;base64,' + base64.b64encode(raw).decode('ascii')
    css = css.replace('url(fonts/%s)' % f, 'url(%s)' % uri)

blob = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
assert '</script' not in blob.lower() and '</script' not in app.lower() and '</script' not in ui.lower()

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
@@CSS@@
</style>
</head>
<body>
<div id="boot" style="min-height:100vh;display:flex;align-items:center;justify-content:center;font:600 15px/1.4 system-ui,sans-serif;color:#8a8f98">الصخور والمعادن</div>
<script>window.__DATA__=@@DATA@@;</script>
<script>@@UI@@</script>
<script>@@APP@@</script>
</body>
</html>
"""
html = (html.replace("@@CSS@@", css).replace("@@DATA@@", blob)
            .replace("@@UI@@", ui).replace("@@APP@@", app))

out = '/downloads/RockID-الصخور-والمعادن.html'
open(out, 'w', encoding='utf-8').write(html)
print('photos', n, 'photo_bytes', tot)
print('file', out, os.path.getsize(out))
