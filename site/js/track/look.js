// The landmark trackers (Google MediaPipe). Two of them, each in its own worker: "face" (478 points, 52 values) and "body"
// (Holistic: body and hands). They run on the processor: on the graphics card they would queue behind the 3D scene at
// every step, 18 times per picture.
// In:  { kind, base, engine, model } once, then { frame: VideoFrame | ImageBitmap, t, id }.  Out, through post: { ready }, { error } or the points
import { FaceLandmarker, HolisticLandmarker } from './vision_bundle.js';
const pts = a => { const l = a?.[0]; if (!l) return null; const o = new Float32Array(l.length * 4); l.forEach((p, i) => { o[i * 4] = p.x; o[i * 4 + 1] = p.y; o[i * 4 + 2] = p.z; o[i * 4 + 3] = p.visibility ?? 1; }); return o; };
export function tracker(post) {
  let find = null, face = false, last = 0, pix = null, trick = 0, cv = null;
  async function start({ kind, base, engine, model }) {
    face = kind === 'face'; const real = self.fetch, files = { wasmLoaderPath: base + 'engine_loader.js', wasmBinaryPath: base + 'engine.wasm' }, canvas = new OffscreenCanvas(16, 16), common = { baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate: 'CPU' }, canvas, runningMode: 'VIDEO' };
    // the engine arrives unpacked; hand it over when the loader asks for its .wasm
    self.fetch = (u, o) => String(u?.url || u).endsWith('.wasm') ? Promise.resolve(new Response(engine, { headers: { 'content-type': 'application/wasm' } })) : real(u, o);
    try { if (typeof document !== 'undefined') { const m = await import(files.wasmLoaderPath); self.ModuleFactory = m.default; files.wasmLoaderPath = null; }
      find = face ? await FaceLandmarker.createFromOptions(files, { ...common, numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: .5, minTrackingConfidence: .5 }) : await HolisticLandmarker.createFromOptions(files, { ...common, outputFaceBlendshapes: false, outputPoseSegmentationMasks: false, minPoseDetectionConfidence: .5, minHandLandmarksConfidence: .5 });
    } finally { self.fetch = real; } shortcut(canvas.getContext('webgl2')); post({ ready: true });
  }
  // The tracker sends every picture to the graphics card and reads it straight back, which again waits for the 3D scene.
  // We have those pixels already. The first pictures are read for real and compared; only if they agree is the wait skipped.
  function shortcut(gl) {
    if (!gl) return; const read = gl.readPixels.bind(gl); let same = 0, flip = 0; gl.readPixels = (x, y, w, h, f, t, heap, off) => {
      const at = off || 0, out = heap?.subarray?.(at, at + w * h * 4); // the engine reads into its own memory at an offset
      const p = pix, ok = p && !x && !y && w === p.width && h === p.height && f === gl.RGBA && t === gl.UNSIGNED_BYTE && heap instanceof Uint8Array && out.length === w * h * 4; if (!ok || trick < 0) return read(x, y, w, h, f, t, heap, at);
      const put = up => { const s = p.data, L = w * 4; if (!up) out.set(s); else for (let r = 0; r < h; r++) out.set(s.subarray((h - 1 - r) * L, (h - r) * L), r * L); }; if (trick >= 3) return put(flip);
      read(x, y, w, h, f, t, heap, at); let a = 0, b = 0, n = 0; for (let r = 5; r < h; r += 17) for (let c = 3; c < w; c += 13) for (let q = 0; q < 3; q++) { const v = out[(r * w + c) * 4 + q]; a += Math.abs(v - p.data[(r * w + c) * 4 + q]); b += Math.abs(v - p.data[((h - 1 - r) * w + c) * 4 + q]); n++; } a /= n; b /= n; const up = b < a ? 1 : 0; if (Math.min(a, b) < 2 && Math.max(a, b) > 4 && (!trick || up === flip)) { flip = up; trick++; } else if (++same > 6) trick = -1;
    };
  }
  async function pixels(f, box) { // to plain memory, at most 640 wide; a face that is small in the picture is cut out and enlarged
    const w0 = f.displayWidth || f.width, h0 = f.displayHeight || f.height; if (box) { const n = 320, s = box[2] * h0; if (!cv || cv.canvas.width !== n || cv.canvas.height !== n) cv = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true }); cv.fillRect(0, 0, n, n); cv.drawImage(f, n / 2 - box[0] * w0 * n / s, n / 2 - box[1] * h0 * n / s, w0 * n / s, h0 * n / s); return cv.getImageData(0, 0, n, n); }
    const k = Math.min(1, 640 / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k); if (k === 1 && f.copyTo && f.visibleRect?.width === w && f.visibleRect.height === h) try { const o = { format: 'RGBA', layout: [{ offset: 0, stride: w * 4 }] }, b = new Uint8ClampedArray(w * h * 4); await f.copyTo(b, o); return new ImageData(b, w, h); } catch { }
    if (!cv || cv.canvas.width !== w || cv.canvas.height !== h) cv = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); cv.drawImage(f, 0, 0, w, h); return cv.getImageData(0, 0, w, h);
  }
  return async d => {
    if (d.kind) return start(d).catch(e => post({ error: String(e?.message || e) })); const f = d.frame; if (!find) return f.close(); const t0 = performance.now();
    try { const W = f.displayWidth || f.width, H = f.displayHeight || f.height, B = d.box; pix = await pixels(f, B); const t1 = performance.now(), r = find.detectForVideo(pix, last = Math.max(last + 1, d.t)), o = { id: d.id, t: d.t, w: W, h: H, get: t1 - t0, ms: performance.now() - t1, trick }; if (face) { const c = r.faceBlendshapes?.[0]?.categories, F = pts(r.faceLandmarks); if (F && B) { const s = B[2] * H; for (let i = 0; i < F.length; i += 4) { F[i] = B[0] + (F[i] - .5) * s / W; F[i + 1] = B[1] + (F[i + 1] - .5) * s / H; F[i + 2] *= s / W; } } Object.assign(o, { face: F, shapes: c ? Object.fromEntries(c.map(x => [x.categoryName, x.score])) : null }); } else Object.assign(o, { pose: pts(r.poseLandmarks), world: pts(r.poseWorldLandmarks), left: pts(r.leftHandWorldLandmarks), right: pts(r.rightHandWorldLandmarks), leftI: pts(r.leftHandLandmarks), rightI: pts(r.rightHandLandmarks) }); post(o); }
    catch (e) { post({ id: d.id, t: d.t, fail: String(e?.message || e) }); } f.close();
  };
}
