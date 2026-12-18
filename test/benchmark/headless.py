#!/usr/bin/env python3
"""Headless benchmark runner: no Chrome needed.

Replicates the shipped photo pipeline (app/app.js setPhoto -> app/rock.js
identify -> app/identify.js): the frozen nine-crop plan on the original image,
each crop resized shortest-side-256 then centre-cropped 224 and normalised
with ImageNet mean/std, embedded by the shipped int8 DINOv2 + linear head
(embed.js, same ORT-WASM build as the app), max logit per type over crops.

Known difference from the browser: PIL bicubic resampling vs canvas
imageSmoothingQuality='high'. Both approximate the bicubic used in training;
expect tiny logit differences, not different rankings in the general case.

Usage:
  python3 test/benchmark/headless.py --manifest test/benchmark/library-manifest.json \
      --out test/benchmark/predictions-library-2026-12-18.json
Then score with the existing harness:
  node test/benchmark/run.js --manifest test/benchmark/library-manifest.json \
      --predictions test/benchmark/predictions-library-2026-12-18.json
"""
import argparse, json, math, os, subprocess, sys, tempfile, time

import numpy as np
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def js_round(x):  # Math.round
    return math.floor(x + 0.5)


def crop_plan(w, h):
    """identify.js cropPlan, byte-for-byte: full, 0.8 centre+corners,
    0.6 centre + top-left + top-right (asymmetric, as measured)."""
    out = []
    def add(f, fx, fy):
        cw, ch = js_round(w * f), js_round(h * f)
        out.append((js_round((w - cw) * fx), js_round((h - ch) * fy), cw, ch))
    add(1.0, 0.5, 0.5)
    add(0.8, 0.5, 0.5); add(0.8, 0, 0); add(0.8, 1, 0); add(0.8, 0, 1); add(0.8, 1, 1)
    add(0.6, 0.5, 0.5); add(0.6, 0, 0); add(0.6, 1, 0)
    return out


def prep(crop):
    """identify.js prepCanvas: shortest side 256, centre crop 224, normalise."""
    w, h = crop.size
    s = 256 / min(w, h)
    sw, sh = max(224, js_round(w * s)), max(224, js_round(h * s))
    img = crop.resize((sw, sh), Image.BICUBIC)
    ox, oy = (sw - 224) // 2, (sh - 224) // 2
    img = img.crop((ox, oy, ox + 224, oy + 224))
    a = np.asarray(img, dtype=np.float32) / 255.0
    a = (a - MEAN) / STD
    return np.ascontiguousarray(a.transpose(2, 0, 1), dtype=np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()
    manifest = json.load(open(args.manifest))
    base = os.path.dirname(os.path.abspath(args.manifest))
    items = manifest["items"][: args.limit or None]
    t0 = time.time()
    types, emb_results = None, []
    # Chunked: one bundle for 112 photos is ~600 MB of float32 tensors.
    for start in range(0, len(items), 8):
        tensors, header = [], {"items": []}
        for it in items[start:start + 8]:
            path = os.path.normpath(os.path.join(base, it["file"]))
            img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
            plan = crop_plan(img.width, img.height)
            for (x, y, cw, ch) in plan:
                tensors.append(prep(img.crop((x, y, x + cw, y + ch))))
            header["items"].append({"id": it["id"], "crops": len(plan)})
            print(it["id"], img.size, file=sys.stderr)
        with tempfile.NamedTemporaryFile(suffix=".bundle", delete=False) as f:
            f.write((json.dumps(header) + "\n").encode())
            np.concatenate([t.ravel() for t in tensors]).astype("<f4").tofile(f)
            bundle = f.name
        try:
            raw = subprocess.run(["node", os.path.join(HERE, "embed.js"), bundle],
                                 capture_output=True, text=True)
        finally:
            os.unlink(bundle)
        if raw.returncode:
            sys.stderr.write(raw.stderr[-3000:]); sys.exit(1)
        emb = json.loads(raw.stdout)
        types = emb["types"]
        emb_results.extend(emb["results"])
        print("chunk", start, "done", round(time.time() - t0), "s", file=sys.stderr)
    results = []
    for r in emb_results:
        logits = np.array(r["cropLogits"], dtype=np.float64)
        best = logits.max(axis=0)  # rankPerType: max logit per type over crops
        order = np.argsort(-best)
        results.append({
            "id": r["id"],
            "ranked": [types[i] for i in order],
            "scores": {types[i]: round(float(best[i]), 4) for i in order},
            "cropLogits": r["cropLogits"],
            # The photo stage alone never declines: the app always builds a
            # 6-rock pool and asks questions. Decline happens in the question
            # loop, which this benchmark does not answer (see README).
            "outcome": "answer",
        })
    pred = {"run": {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "mode": "headless-node-ort-wasm", "photos": len(items),
                    "manifest": os.path.basename(args.manifest),
                    "seconds": round(time.time() - t0, 1)},
            "types": types, "results": results}
    json.dump(pred, open(args.out, "w"), ensure_ascii=False, indent=1)
    print("wrote", args.out, len(results), "predictions in", pred["run"]["seconds"], "s")


if __name__ == "__main__":
    main()
