// The landmark tracker (Google MediaPipe, Holistic). Normally runs in worker.js; on the page itself where workers are refused.
// In:  { base, delegate } once, then { frame: ImageBitmap | VideoFrame, t, id } per picture.  Out, through post: { progress }, { ready }, { error } or the points
import { FilesetResolver, HolisticLandmarker } from './vision_bundle.js';
const get = async (url, tick) => { const r = await fetch(url); if (!r.ok) throw Error('Could not load ' + url); const n = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = []; let k = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); k += value.length; tick(k, n); } return new Blob(parts).arrayBuffer(); };
const inflate = async b => { const h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; };
const pts = a => { const l = a?.[0]; if (!l) return null; const o = new Float32Array(l.length * 4); l.forEach((p, i) => { o[i * 4] = p.x; o[i * 4 + 1] = p.y; o[i * 4 + 2] = p.z; o[i * 4 + 3] = p.visibility ?? 1; }); return o; };
export function tracker(post) {
  let tracker = null, last = 0;
async function start({ base, delegate }) {
  const got = [0, 0], all = 3818225 + 13683609, tick = i => k => { got[i] = k; post({ progress: Math.min(1, (got[0] + got[1]) / all) }); };
  const [engine, model] = await Promise.all([get(base + 'engine.bin', tick(0)).then(inflate), get(base + 'model.bin', tick(1))]);
  // the engine ships compressed; hand it over when the loader asks for its .wasm
  const real = self.fetch; self.fetch = (u, o) => String(u?.url || u).endsWith('.wasm') ? Promise.resolve(new Response(engine, { headers: { 'content-type': 'application/wasm' } })) : real(u, o);
  const files = { wasmLoaderPath: base + 'engine_loader.js', wasmBinaryPath: base + 'engine.wasm' }, make = d => HolisticLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: new Uint8Array(model.slice(0)), delegate: d }, canvas: new OffscreenCanvas(16, 16), runningMode: 'VIDEO', outputFaceBlendshapes: true, outputPoseSegmentationMasks: false, minFaceDetectionConfidence: .5, minPoseDetectionConfidence: .5, minHandLandmarksConfidence: .5 });
  if (typeof document !== 'undefined') { const m = await import(files.wasmLoaderPath); self.ModuleFactory = m.default; files.wasmLoaderPath = null; }
  let used = delegate || 'GPU'; try { tracker = await make(used); } catch (e) { if (used === 'CPU') throw e; tracker = await make(used = 'CPU'); }
  self.fetch = real; post({ ready: used });
}
return async data => {
  if (data.base) return start(data).catch(e => post({ error: String(e?.message || e) }));
  const f = data.frame; if (!tracker) return f.close();
  try { const t0 = performance.now(), t = last = Math.max(last + 1, data.t), r = tracker.detectForVideo(f, t), c = r.faceBlendshapes?.[0]?.categories; post({ t: data.t, id: data.id, w: f.displayWidth || f.width, h: f.displayHeight || f.height, ms: performance.now() - t0, face: pts(r.faceLandmarks), shapes: c ? Object.fromEntries(c.map(x => [x.categoryName, x.score])) : null, pose: pts(r.poseLandmarks), world: pts(r.poseWorldLandmarks), left: pts(r.leftHandWorldLandmarks), right: pts(r.rightHandWorldLandmarks), leftI: pts(r.leftHandLandmarks), rightI: pts(r.rightHandLandmarks) }); }
  catch (e) { post({ t: data.t, id: data.id, fail: String(e?.message || e) }); }
  f.close();
};
}
