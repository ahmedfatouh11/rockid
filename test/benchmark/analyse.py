#!/usr/bin/env python3
"""Analyse benchmark predictions: overall + subset + per-family + per-type,
confusions, rock-pool behaviour (the app's actual candidate pool: rocks-only
top-6), and aggregation variants scored from the stored per-crop logits
(max is shipped; mean/median/mean-softmax/full-frame-only are experiments —
changing aggregation changes the model input and must be re-benchmarked on
held-out photos before shipping, per identify.js).

Usage: python3 test/benchmark/analyse.py [manifest] [predictions]"""
import collections, json, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
manifest = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "library-manifest.json")))
pred = json.load(open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "predictions-library-2026-12-18.json")))
props = json.load(open(os.path.join(ROOT, "app/model/props.json")))
types = pred["types"]
by_id = {r["id"]: r for r in pred["results"]}
CLS = {"نارية": "igneous", "متحولة": "metamorphic", "رسوبية": "sedimentary"}


def family(t):
    p = props[t]
    return "mineral" if p["kind"] == "mineral" else CLS[p["class"]] + "|" + p["grain"]


def score(items, ranked_of):
    n = len(items)
    if not n:
        return None
    t1 = sum(ranked_of(i)[0] == i["type"] for i in items)
    t3 = sum(i["type"] in ranked_of(i)[:3] for i in items)
    f1 = sum(family(ranked_of(i)[0]) == family(i["type"]) for i in items)
    f3 = sum(any(family(t) == family(i["type"]) for t in ranked_of(i)[:3]) for i in items)
    return dict(n=n, top1=(t1, round(100 * t1 / n, 1)), top3=(t3, round(100 * t3 / n, 1)),
                fam1=round(100 * f1 / n, 1), fam3=round(100 * f3 / n, 1))


items = manifest["items"]
shipped = lambda i: by_id[i["id"]]["ranked"]
print("OVERALL", score(items, shipped))
for subset in ("primary", "gallery", "specimen"):
    print(subset, score([i for i in items if i["subset"] == subset], shipped))
for kind in ("rock", "mineral"):
    print(kind, score([i for i in items if props[i["type"]]["kind"] == kind], shipped))
fams = collections.defaultdict(list)
for i in items:
    fams[family(i["type"])].append(i)
for f in sorted(fams):
    print("family", f, score(fams[f], shipped))

print("\nPER-TYPE (n, top1, top3) worst first:")
per = collections.defaultdict(list)
for i in items:
    per[i["type"]].append(i)
rows = []
for t, its in per.items():
    s = score(its, shipped)
    rows.append((s["top1"][1], s["top3"][1], t, s["n"], s["top1"][0], s["top3"][0]))
for r in sorted(rows):
    print("  %-14s n=%d top1 %d/%d top3 %d/%d" % (r[2], r[3], r[4], r[3], r[5], r[3]))

conf = collections.Counter()
misses = []
for i in items:
    r = shipped(i)
    if r[0] != i["type"]:
        conf[(i["type"], r[0])] += 1
        misses.append((i["id"], i["type"], r[:3], i["type"] in r[:3]))
print("\nCONFUSIONS (true -> predicted):")
for (a, b), c in conf.most_common():
    print("  %s -> %s x%d" % (a, b, c))
print("\nMISSES (id, true, top3, true-in-top3):")
for m in misses:
    print(" ", m)

# The app's real pool: rocks-only top-6 from the ranked candidates, then
# questions. For rock photos: is the true type in the pool at all?
rock_items = [i for i in items if props[i["type"]]["kind"] == "rock"]
in_pool = sum(i["type"] in [t for t in shipped(i) if props[t]["kind"] == "rock"][:6] for i in rock_items)
pool_top1 = sum([t for t in shipped(i) if props[t]["kind"] == "rock"][0] == i["type"] for i in rock_items)
print("\nROCK POOL: true type in rocks-only top-6 pool %d/%d (%.1f%%); pool[0] correct %d/%d"
      % (in_pool, len(rock_items), 100 * in_pool / len(rock_items), pool_top1, len(rock_items)))
min_items = [i for i in items if props[i["type"]]["kind"] == "mineral"]
print("MINERAL photos whose top-1 is a rock (pool can never contain the answer):",
      sum(props[shipped(i)[0]]["kind"] == "rock" for i in min_items), "/", len(min_items))

print("\nAGGREGATION VARIANTS (experiment only; max is shipped):")
def variant(fn):
    def ranked_of(i):
        logits = np.array(by_id[i["id"]]["cropLogits"], dtype=np.float64)
        agg = fn(logits)
        return [types[k] for k in np.argsort(-agg)]
    return ranked_of
variants = {
    "max (shipped)": lambda L: L.max(axis=0),
    "mean logit": lambda L: L.mean(axis=0),
    "median logit": lambda L: np.median(L, axis=0),
    "mean softmax": lambda L: np.exp(L - L.max(axis=1, keepdims=True)).mean(axis=0),
    "full-frame only": lambda L: L[0],
    "centre crops only (full,0.8c,0.6c)": lambda L: L[[0, 1, 6]].max(axis=0),
    "symmetric 11-crop unavailable (needs 2 more crops)": None,
}
for name, fn in variants.items():
    if fn:
        print(" ", name, score(items, variant(fn)),
              "| gallery", score([i for i in items if i["subset"] == "gallery"], variant(fn)),
              "| specimen", score([i for i in items if i["subset"] == "specimen"], variant(fn)))
