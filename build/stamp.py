#!/usr/bin/env python3
"""Stamp the build: the ?v= query and the service worker cache name both come from a hash of the app files,
so any change to app.js produces a new query and a new cache name with no hand editing."""
import hashlib, re, pathlib
app = pathlib.Path(__file__).resolve().parent.parent / "app"
h = hashlib.sha256()
for f in sorted(list(app.glob("*.js")) + list(app.glob("*.css"))):
    if f.name == "sw.js":
        continue
    h.update(f.name.encode()); h.update(f.read_bytes())
ver = h.hexdigest()[:8]
idx = app / "index.html"; s = idx.read_text()
s = re.sub(r"\?v=[0-9a-f]{8}", "?v=" + ver, s); idx.write_text(s)
sw = app / "sw.js"; t = sw.read_text()
t = re.sub(r"var CACHE = 'rockid-[0-9a-f]{8}';", "var CACHE = 'rockid-%s';" % ver, t); sw.write_text(t)
print("stamped", ver)
