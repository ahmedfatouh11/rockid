# Wiring the photo identifier (branch rockid-dinov2)

## Assets that must sit next to the page
| file | size | source |
|---|---|---|
| model/dinov2s_int8.onnx | 24.4 MB | huggingface.co/Xenova/dinov2-small onnx/model_quantized.onnx, Apache-2.0 |
| model/ort-wasm-simd.wasm + ort js | ~14.8 MB + 54 KB | onnxruntime-web 1.19 (MIT) |
| model/head_W.f32 | 67,584 B | trained here, class-balanced linear head, 384 x 44 float32 row-major |
| model/head_b.f32 | 176 B | 44 float32 biases |
| model/head.json | - | class order, dim, layout |
| model/props.json | - | per-type field-test properties used by the narrowing loop |
| model/names.json | - | Arabic and English names for the 44 types |

The 24.4 MB onnx and the wasm are NOT committed yet: they would sit in git history forever.
Decide hosting (same repo, Pages, or a release asset) before committing them.

## Runtime contract
1. Load on first identification only. Show progress (bytes loaded). Cache the session for the tab.
2. If the session fails to load or throws at any point, fall back to the existing feature matcher, unchanged.
3. Query pass: nine crops (full, 0.8, 0.6 centre, plus four 0.6 corners). Embed each with the
   preprocessor below, L2-normalise, run the head, take the max logit per type over all crops.
4. Show the top candidates as ranked names with a similarity bar, never a probability.
5. Narrowing loop: ask the property question that best splits the current candidates, drop the ones
   the answer rules out, stop at one type when the answers settle it, otherwise say not sure and show
   the closest two. Properties come from props.json; questions in Arabic from the strings file.

## Preprocessor (must match training)
shortest side 256 bicubic, centre crop 224, RGB /255, mean [0.485,0.456,0.406], std [0.229,0.224,0.225], CHW.
DINOv2 output (1,257,384): CLS token at index 0 is the embedding.
