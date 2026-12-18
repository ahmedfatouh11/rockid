# Lithos labelled-photo benchmark

The gate for any identification change (crop set, aggregation, head, questions):
run the same labelled photos before and after, compare top-1 / top-3 / family.
First measured run: `RESULTS-2026-12-18.md` on the in-repo library photos
(`library-manifest.json`, 112 photos — in-library, NOT held-out; read the
leakage note there before quoting). Ahmed's / the university pilot's verified
specimen photos are still needed for a true held-out number.

## Drop in pilot photos

```
bench/                      (any folder; keep photos out of git unless licensed)
  manifest.json
  photos/
    gabbro-001.jpg
    gabbro-002.jpg          (same specimen, second angle)
    granite-001.jpg
```

`manifest.json` (schema: `manifest.schema.json`, example: `manifest.example.json`):

```json
{
  "version": 1,
  "name": "Cairo University pilot, spring",
  "items": [
    { "id": "gabbro-001", "file": "photos/gabbro-001.jpg", "type": "gabbro",
      "specimen": "CU-GAB-01", "verifiedBy": "Prof. X, lab practical set",
      "licence": "pilot consent, benchmark use", "locality": "Eastern Desert" }
  ]
}
```

Rules that keep the number honest:

- `type` is a verified label: an id from `app/model/props.json` (the 44 identified
  types). Reference-only encyclopedia types cannot be scored — the identifier
  never proposes them.
- `specimen` groups photos of one physical specimen. Report specimen-grouped
  top-1 alongside photo top-1, and never train/tune on one photo of a specimen
  while testing on another (grouped split, no leakage).
- `verifiedBy` + `licence` are required in practice (the validator warns):
  who confirmed the label, and consent to use the photo for benchmarking.
- Photograph like a student would: phone camera, daylight, specimen filling the
  frame, plus the hard cases (wet, shadow, small in frame) labelled as such in
  `notes`. A benchmark of only perfect photos measures nothing useful.
- Aim for ≥5 specimens per common type before quoting per-type numbers.

## Run

```bash
# Headless mode (no Chrome): replicates the shipped pipeline in python (PIL
# preprocessing) + node (the app's own ORT-WASM build, model and head).
# ~10 min for 112 photos. Writes predictions incl. per-crop logits.
python3 test/benchmark/build-library-manifest.py   # rebuild library-manifest.json
python3 test/benchmark/headless.py --manifest test/benchmark/library-manifest.json \
    --out test/benchmark/predictions-library-2026-12-18.json
python3 test/benchmark/analyse.py        # subsets, families, confusions, aggregation variants
node test/benchmark/simulate-loop.js     # full question loop, truthful answers

# Browser mode: drives the real app in headless Chrome (needs google-chrome;
# CHROME=/path/to/chromium to override), one photo at a time, writes predictions.
node test/benchmark/run.js --manifest bench/manifest.json --browser --out predictions-after.json

# Score existing predictions (also the synthetic/unit mode — no browser):
node test/benchmark/run.js --manifest bench/manifest.json --predictions predictions-after.json

# Before/after comparison (same manifest, two prediction files):
node test/benchmark/run.js --manifest bench/manifest.json \
     --compare predictions-before.json predictions-after.json
```

Browser mode measures the photo stage (ranked candidates + pool outcome); it does
not answer the narrowing questions, so `declined` means the photo pool emptied,
not the full loop's verdict. Question-loop behaviour is measured by simulation
in `test/identify.test.js`.

Scoring (`score.js`, unit-tested): top-1, top-3, family top-1/top-3 (family =
class × grain, or mineral), specimen-grouped top-1, declined/error/missing
counts, per-type table, top confusions. A run with missing predictions scores
them as wrong — partial runs cannot inflate the number.

## Deprecated harnesses

- `build/nine_check.py` measured the colour matcher (`S.match.rocks[].obj`),
  which no longer exists in that shape, and printed no labels/scores. It now
  delegates to `run.js --photos` and is kept only so old commands fail loudly
  with directions instead of silently measuring the wrong thing.
- `build/photo_check.py` / `build/harness/*` are training-side photo curation
  tools, not identification benchmarks; they were not repaired here.
