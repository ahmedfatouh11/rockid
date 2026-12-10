#!/usr/bin/env python3
"""Stamp the build: the ?v= query and the service worker cache name both come from a hash of the app files,
so any change to app.js produces a new query and a new cache name with no hand editing."""
import hashlib, re, pathlib, json
ROOT = pathlib.Path(__file__).resolve().parent.parent
app = ROOT / "app"
h = hashlib.sha256()
for f in sorted(list(app.glob("*.js")) + list(app.glob("*.css")) + list(app.glob("licences.json"))):
    h.update(f.name.encode()); h.update(f.read_bytes())
ver = h.hexdigest()[:8]
idx = app / "index.html"; s = idx.read_text()
s = re.sub(r"\?v=[0-9a-f]{8}", "?v=" + ver, s); idx.write_text(s)

# the encyclopedia pages load app/db.js too: keep their query stamp in step
for f in (ROOT / "enc").rglob("*.html"):
    t = f.read_text()
    if "db.js?v=" in t:
        n = re.sub(r"db\.js\?v=[0-9a-f]{8}", "db.js?v=" + ver, t)
        if n != t: f.write_text(n)
# the root worker covers the landing and the encyclopedia: same idea, hashed from those pages
rh = hashlib.sha256()
for f in [ROOT / "index.html"] + sorted((ROOT / "enc").rglob("*.html")):
    rh.update(str(f.relative_to(ROOT)).encode()); rh.update(f.read_bytes())
rsw = ROOT / "sw.js"; rt = rsw.read_text()
rt2 = re.sub(r"var CACHE = 'rockid-root-[0-9a-z-]+';", "var CACHE = 'rockid-root-%s';" % rh.hexdigest()[:8], rt)
if rt2 != rt: rsw.write_text(rt2)

# the running build id comes from the same hash, so a deploy always changes what the update check sees
aj = app / "app.js"; at = aj.read_text()
at2 = re.sub(r'const BUILD = "[^"]*";', 'const BUILD = "b-%s";' % ver, at, count=1)
if at2 != at: aj.write_text(at2)
sw = app / "sw.js"; t = sw.read_text()
t = re.sub(r"var CACHE = 'rockid-[0-9a-f]{8}';", "var CACHE = 'rockid-%s';" % ver, t); sw.write_text(t)
# the database seed hash: same inputs, so a data change re-seeds the on-device database
ROOT = pathlib.Path(__file__).resolve().parent.parent
dh = hashlib.sha256()
for f in (ROOT / "app/data.json", ROOT / "app/mineral_index.json", ROOT / "app/db.js"): dh.update(f.read_bytes())
d = json.loads((ROOT / "app/data.json").read_text()); mi = json.loads((ROOT / "app/mineral_index.json").read_text())
arts = len(d["minerals"]) + len(d.get("tier2", [])) + len(d["rocks"]) + len(d.get("rocks2", []))
(ROOT / "app/db_version.json").write_text(json.dumps({"hash": dh.hexdigest()[:16], "species": len(mi["items"]), "articles": arts, "built": ver}, ensure_ascii=False))
print("stamped", ver)
