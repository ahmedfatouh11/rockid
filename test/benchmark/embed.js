/* Headless embedding for the benchmark: the same onnxruntime-web WASM build,
   int8 DINOv2 model, feat_mean centring and linear head the app ships
   (app/rock.js), driven from node so no Chrome is needed. Input is a tensor
   bundle written by headless.py: a JSON header line {items:[{id,crops:9}]}
   followed by float32 CHW 224x224 tensors. Output: JSON on stdout with the
   per-crop logits per item, so aggregation variants can be scored offline
   without re-running the model. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const I = require(path.join(ROOT, 'app/identify.js'));
const ort = require(path.join(ROOT, 'app/model/ort.min.js'));

async function main() {
  const bundle = fs.readFileSync(process.argv[2]);
  const nl = bundle.indexOf(10);
  const header = JSON.parse(bundle.slice(0, nl).toString('utf8'));
  const raw = new Uint8Array(bundle.length - nl - 1);   // aligned copy (header need not align to 4)
  raw.set(bundle.subarray(nl + 1));
  const data = new Float32Array(raw.buffer);
  const headJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/model/head.json'), 'utf8'));
  const f32 = f => { const b = fs.readFileSync(path.join(ROOT, 'app/model', f));
                     return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
  const head = { types: headJson.types, dim: headJson.dim || 384, W: f32('head_W.f32'), b: f32('head_b.f32') };
  const mean = f32('feat_mean.f32');
  ort.env.wasm.wasmPaths = path.join(ROOT, 'app/model') + path.sep;
  ort.env.wasm.numThreads = 1;   // same as the app (no cross-origin isolation)
  const sess = await ort.InferenceSession.create(
    fs.readFileSync(path.join(ROOT, 'app/model/dinov2s_int8.onnx')),
    { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const input = sess.inputNames[0], output = sess.outputNames[0];
  const per = 3 * 224 * 224;
  const results = [];
  let at = 0;
  for (const item of header.items) {
    const cropLogits = [];
    for (let c = 0; c < item.crops; c++, at++) {
      const t = new ort.Tensor('float32', data.subarray(at * per, (at + 1) * per), [1, 3, 224, 224]);
      const feed = {}; feed[input] = t;
      const out = (await sess.run(feed))[output];
      const n = out.dims[out.dims.length - 1];
      const cls = Array.prototype.slice.call(out.data.subarray(0, n));
      const logits = I.logits(I.centre(cls, mean), head);
      cropLogits.push(Array.from(logits, v => +v.toFixed(4)));
    }
    results.push({ id: item.id, cropLogits });
    console.error(item.id, 'done');
  }
  process.stdout.write(JSON.stringify({ types: head.types, results }));
}
main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
