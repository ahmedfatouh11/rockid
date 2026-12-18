#!/usr/bin/env python3
"""Apply authored content files into app/data.json. One file per batch, idempotent: running it twice changes nothing.

A file looks like:
{"rocks": [{"id": "slate",
            "sections": {"where": [{"t": "Arabic paragraph", "k": ["w1"]}],
                         "use":   [{"t": "Arabic paragraph", "k": ["u1"]}]},
            "refs": {"w1": ["label", "url"], "u1": ["label", "url"]}}],
 "entries": [{"id": "breccia", "ar": "...", "en": "Breccia", "cls": "رسوبية",
              "lead": "...", "leadEn": "...", "caveat": "...", "note": "...",
              "usgs": {"label": "...", "url": "..."}}]}
Sections replace whatever the entry had for that section; a section the file does not name is left alone.
"""
import json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "app/data.json"

def apply(doc, d):
    long_ = d.setdefault("long", {})
    r2 = d.setdefault("rocks2", [])
    byid = {x["id"]: i for i, x in enumerate(r2)}
    n_entries = 0
    for en in doc.get("entries", []):
        row = dict(id=en["id"], ar=en["ar"], en=en["en"], cls=en["cls"], qid="", wp="",
                   nameTag=en.get("nameTag", ""), lead=en["lead"], leadEn=en.get("leadEn", ""),
                   note=en.get("note", ""), caveat=en.get("caveat", ""), usgs=en.get("usgs"),
                   refs=en.get("refs") or {})
        if en["id"] in byid: r2[byid[en["id"]]] = row
        else: r2.append(row); byid[en["id"]] = len(r2) - 1
        n_entries += 1
    byid = {x["id"]: i for i, x in enumerate(r2)}
    n_sections = 0
    for r in doc.get("rocks", []):
        if r["id"] in byid:                       # a short entry keeps its sections inside the entry
            e = r2[byid[r["id"]]]
            e.setdefault("refs", {}).update(r.get("refs") or {})
            sc = e.setdefault("secs", {}); ps = e.setdefault("psrc", {})
            for sec, items in (r.get("sections") or {}).items():
                sc[sec] = [x["t"] for x in items]
                ps[sec] = [x.get("k") or [] for x in items]
                n_sections += 1
            continue
        e = long_.setdefault(r["id"], {})
        refs = e.setdefault("refs", {})
        refs.update(r.get("refs") or {})
        psrc = e.setdefault("psrc", {})
        for sec, items in (r.get("sections") or {}).items():
            e[sec] = [x["t"] for x in items]
            psrc[sec] = [x.get("k") or [] for x in items]
            n_sections += 1
        for k in ("caveat", "note", "nameTag"):
            if r.get(k) is not None: e[k] = r[k]
    return n_sections, n_entries

def main(paths):
    d = json.loads(DATA.read_text(encoding="utf-8"))
    for p in paths:
        doc = json.loads(pathlib.Path(p).read_text(encoding="utf-8"))
        s, e = apply(doc, d)
        print("%s: %d sections, %d entries" % (pathlib.Path(p).name, s, e))
    DATA.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    print("rocks2 now", len(d["rocks2"]))

if __name__ == "__main__":
    main(sys.argv[1:] or [str(p) for p in sorted((ROOT / "build/ingest").glob("*.json"))])
