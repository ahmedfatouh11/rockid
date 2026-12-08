# Frozen shipping candidate

Baseline measured 2026-12-08, before the 25-pool audit retrain. Do not replace it unless a later build beats it
on the same nine photos and on the specimen-grouped in-domain split.

- Head: app/model/head_W.f32, head_b.f32, feat_mean.f32, head.json (44 classes, nine-crop-augmented, filtered pools)
- Backbone: app/model/dinov2s_int8.onnx (24.4 MB), ort-wasm-simd-threaded.wasm, ort.min.js
- Property table: app/model/props.json (9 field-test questions, "any" where a question does not discriminate)
- Question text: app/model/questions.json
- Loop: app/identify.js nextQuestion / applyAnswer / confirmQuestion

Measured on his nine, browser path, nine crops, centring, rock-only candidates:
- Right type first 2/9, right type in top three 5/9.
- Final answer after the loop: 7 right, 1 wrong (andesite, ranked 13th), 1 declined (granofels, outside the library).
- With the confirmation question and truthful answers. Answer-noise replication: 15% noise 6.6 right / 1.0 wrong / 1.4 declined; 30% noise 5.4 / 2.0 / 1.6.
- Grouped in-domain split (cosine 0.90, five seeds): 52.6% first, 73.7% top three, filtered pools.
