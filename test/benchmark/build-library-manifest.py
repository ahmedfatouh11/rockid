#!/usr/bin/env python3
"""Build library-manifest.json from the labelled, licensed photos already in
the repo: each identified type's primary photo + gallery photos (credits in
app/data.json) + the s_* specimen set. Types are the 44 in app/model/props.json.

This is an IN-LIBRARY set, not a held-out set: the colour matcher's features
are derived from these photos and the classification head's training photos
are undocumented in the repo, so scores on it are an optimistic upper bound.
See RESULTS-2026-12-18.md. Gallery entries whose files are missing from the
repo are skipped and listed on stderr (16 mineral gallery photos at the time
of writing — a broken-gallery bug, not a benchmark choice)."""
import collections, hashlib, json, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
d = json.load(open(os.path.join(ROOT, "app/data.json")))
props = json.load(open(os.path.join(ROOT, "app/model/props.json")))
items, skipped = [], []

def add(id_, local, type_, specimen, subset, verified, licence, author, source):
    if not os.path.exists(os.path.join(ROOT, "app", local)):
        skipped.append(id_ + " (" + local + ")")
        return
    items.append(dict(id=id_, file="../../app/" + local, type=type_, specimen=specimen,
                      subset=subset, verifiedBy=verified, licence=licence,
                      author=author, source=source))

for t in sorted(props):
    rock = props[t]["kind"] == "rock"
    cred = (d["rcredits"].get(t) if rock else d["credits"].get(t)) or [None] * 3
    add(t + "-primary", (d["rphotos"] if rock else d["photos"])[t], t, t + "-primary",
        "primary", "Lithos library entry (Wikimedia Commons source)", cred[1], cred[0], cred[2])
    for i, e in enumerate((d["rmore"] if rock else d["mmore"]).get(t, []), 1):
        add("%s-g%d" % (t, i), e["local"], t, "%s-g%d" % (t, i), "gallery",
            "Lithos gallery (Wikimedia Commons source)", e.get("licence"),
            e.get("author"), e.get("source"))

for s in d["specimens"]:
    if s["rock"] not in props:
        skipped.append(s["id"] + " (type " + s["rock"] + " not among the 44 identified)")
        continue
    for i, f in enumerate(d["sphotos"][s["id"]], 1):
        add("%s-%d" % (s["id"], i), f, s["rock"], s["id"], "specimen",
            "Lithos specimen set (s_*)", "in-repo specimen photo", None, None)

hashes = collections.defaultdict(list)
sources = collections.defaultdict(list)
for it in items:
    p = os.path.normpath(os.path.join(ROOT, "test/benchmark", it["file"]))
    hashes[hashlib.md5(open(p, "rb").read()).hexdigest()].append(it["id"])
    if it["source"]:
        sources[it["source"]].append(it["id"])
dup_files = [v for v in hashes.values() if len(v) > 1]
dup_sources = [v for v in sources.values() if len(v) > 1]

manifest = {"version": 1,
            "name": "Lithos in-repo labelled library photos (NOT held-out; see RESULTS-2026-12-18.md)",
            "items": items}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "library-manifest.json")
json.dump(manifest, open(out, "w"), ensure_ascii=False, indent=1)
print(len(items), dict(collections.Counter(i["subset"] for i in items)),
      "types:", len(set(i["type"] for i in items)))
print("skipped:", skipped, file=sys.stderr)
print("duplicate files:", dup_files, "duplicate sources:", dup_sources, file=sys.stderr)
