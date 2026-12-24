/* Live and recorded movement for a Human Lab character.

   const track = await lab.animate();
   await track.camera({ mirror: true })      live; the picture never leaves the device
   const json = await track.video(file, { onProgress })   a whole video file -> movement JSON
   track.record(); const json = track.finish('Name')      keep what is happening live
   track.play(json, { loop: true });  track.stop() */
import { Retarget, clamp, anatomy } from './retarget.js';
import { Driver } from './driver.js';
import { Movement, pack, frame, FPS, WG, NQ } from './movement.js';
import { Euro, smoothRows } from './filter.js';
import { SHAPES, faceFrom, headFrom, LEVEL } from './face.js';
import { TRACKED } from './retarget.js';
export { Movement, pack };
const MAX = 640, SWAP = [0, 4, 5, 6, 1, 2, 3, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15, 18, 17, 20, 19, 22, 21, 24, 23, 26, 25, 28, 27, 30, 29, 32, 31];
export class Track {
  constructor(lab) { this.lab = lab; this.base = lab.base; this.drv = new Driver(lab.human); this.rt = new Retarget(lab.human.rig.d); this.ix = TRACKED.map(n => this.rt.rig.P[n]); this.mirror = true; this.parts = 'all'; this.neutral = null; this.mode = null; this.seen = {}; this.strength = 1; this.filters(); }
  filters() { this.fW = new Euro(99, { cut: 1.6, beta: 5 }); this.fH = { l: new Euro(63, { cut: 1.6, beta: 18 }), r: new Euro(63, { cut: 1.6, beta: 18 }) }; this.fS = new Euro(52, { cut: 3, beta: 6 }); this.fD = new Euro(6, { cut: 1.5, beta: 3 }); this.t0 = null; this.rt.reset(); this.drop = {}; }
  // the tracker itself (17.8 MB) is only fetched the first time it is needed
  load(onProgress) {
    this.onLoad = onProgress; const begin = here => new Promise(async (ok, no) => { try {
      this.wait = new Map(); const hear = d => { if (d.progress) return this.onLoad?.(d.progress); if (d.ready) { this.engine = d.ready + (here ? ', page' : ', worker'); return ok(); } if (d.error) return no(Error(d.error)); const f = this.wait.get(d.id); this.wait.delete(d.id); f?.(d); };
      if (here) { const run = (await import('./look.js')).tracker(hear); this.worker = { postMessage: run, terminate() {} }; } else { const w = this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => hear(e.data); w.onerror = e => { e.preventDefault?.(); no(Error(e.message || 'The tracker could not start')); }; }
      this.worker.postMessage({ base: new URL(this.base + 'track/', location.href).href, delegate: this.delegate });
    } catch (e) { no(e); } }); return this.ready ||= begin(false).catch(e => { console.warn('Tracker worker: ' + e.message + '. Trying on the page.'); this.worker?.terminate(); return begin(true); }).catch(e => { this.ready = null; throw e; });
  }
  look(bitmap, t) { const id = this.id = (this.id || 0) + 1; return new Promise(ok => { this.wait.set(id, ok); this.worker.postMessage({ frame: bitmap, t, id }, [bitmap]); }); }
  grab(v) { const k = Math.min(1, MAX / Math.max(v.videoWidth, v.videoHeight)); return createImageBitmap(v, { resizeWidth: Math.round(v.videoWidth * k), resizeHeight: Math.round(v.videoHeight * k), resizeQuality: 'medium' }); }

  // tracker output -> arrays in the body frame (x = left, y = up, z = towards the camera), mirrored if wanted
  read(d) {
    const M = this.mirror ? -1 : 1, o = { W: null, v: null, l: null, r: null, S: null, H: null, img: null };
    const body = this.parts !== 'face' && d.world && d.pose; if (body) {
      o.W = new Float32Array(99); o.v = new Float32Array(33); for (let i = 0; i < 33; i++) { const k = this.mirror ? SWAP[i] : i, a = i * 3, b = k * 4; o.W[a] = d.world[b] * M; o.W[a + 1] = -d.world[b + 1]; o.W[a + 2] = -d.world[b + 2]; const x = d.pose[b], y = d.pose[b + 1], inside = x > -.02 && x < 1.02 && y > -.02 && y < 1.02; o.v[i] = inside ? d.pose[b + 3] : Math.min(.15, d.pose[b + 3]); }
      const h = a => { if (!a) return null; const q = new Float32Array(63); for (let i = 0; i < 21; i++) { q[i * 3] = a[i * 4] * M; q[i * 3 + 1] = -a[i * 4 + 1]; q[i * 3 + 2] = -a[i * 4 + 2]; } return q; }; o.l = h(this.mirror ? d.right : d.left); o.r = h(this.mirror ? d.left : d.right);
      let n = 0, m = 0; for (const [a, b] of [[11, 12], [23, 24], [11, 23], [12, 24], [23, 25], [24, 26], [25, 27], [26, 28]]) { const D = (A, W, H, Z) => Math.hypot((A[a * 4] - A[b * 4]) * W, (A[a * 4 + 1] - A[b * 4 + 1]) * H), flat = Math.hypot(d.world[a * 4] - d.world[b * 4], d.world[a * 4 + 1] - d.world[b * 4 + 1]); n += D(d.pose, d.w, d.h); m += flat; }
      o.img = Float32Array.of(((d.pose[92] + d.pose[96]) / 2 - .5) * d.w * M, Math.max(...[27, 28, 29, 30, 31, 32].map(i => d.pose[i * 4 + 1])) * d.h, n / Math.max(.2, m), Math.max(d.w, d.h));
    }
    if (d.shapes) { o.S = new Float32Array(52); SHAPES.forEach((n, i) => o.S[i] = d.shapes[this.mirror ? n.replace(/Left|Right/, x => x === 'Left' ? 'Right' : 'Left') : n] || 0); o.H = headFrom(d.face, d.w, d.h, M); } return o;
  }
  pose(o) { // arrays -> a fitted frame
    const T = (a, n) => a && Array.from({ length: n }, (_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]), N = this.neutral, f = frame(), tilt = N?.pitch || 0, c = Math.cos(tilt), s = Math.sin(tilt), rot = v => [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
    const head = o.H ? { fwd: rot([...o.H.subarray(0, 3)]), up: rot([...o.H.subarray(3, 6)]) } : o.v && Math.min(o.v[0], o.v[7], o.v[8]) > .6 ? headPose(T(o.W, 33)) : null;
    const r = this.rt.solve({ W: o.W && anatomy(T(o.W, 33)), v: o.v || new Float32Array(33), hand: { l: T(o.l, 21), r: T(o.r, 21) }, head, img: o.img && { hip: [o.img[0], 0], foot: o.img[1], size: o.img[2], w: 0, h: o.img[3] } });
    for (let i = 0; i < NQ; i++) f.q[i] = r.p[this.ix[i]]; WG.forEach((g, i) => f.w[i] = r.w[g] || 0); f.con = r.con.slice(); f.air = r.air; f.trip = r.trip ? r.trip.slice() : [0, 0];
    if (o.S) { const e = faceFrom(o.S, N?.shapes, this.strength); f.face.set(e.expr); f.gaze = e.gaze; f.fw = 1; } this.seen = { body: !!o.W && r.w.torso > .5, legs: this.rt.full, face: !!o.S, hands: (o.l ? 1 : 0) + (o.r ? 1 : 0) }; return f;
  }
  live(d) { // one camera picture
    if (d.fail) return; const o = this.read(d), t = d.t / 1000, dt = this.t0 === null ? 1 : t - this.t0; this.t0 = t; const keep = {}, F = (k, f, a) => { if (!a) { this.drop[k] = (this.drop[k] || 0) + 1; if (this.drop[k] > 4) f.reset(); return this.drop[k] <= 4 && f.on ? f.x : null; } this.drop[k] = 0; return f.run(a, dt); };
    if (o.W) this.v = o.v; const q = { W: F('W', this.fW, o.W), l: F('l', this.fH.l, o.l), r: F('r', this.fH.r, o.r), S: F('S', this.fS, o.S), H: F('H', this.fD, o.H), img: o.img }; q.v = q.W && (o.v || this.v); this.raw = q; this.now = this.pose(q); this.stamp = performance.now(); this.onSee?.(d, this.seen);
    if (this.calib && o.S) { this.calib.push(q.S.slice()); if (this.calib.length >= 12) this.setNeutral(); }
  }
  // relaxed face, looking at the camera: this becomes the zero point
  calibrate() { this.calib = []; }
  setNeutral() { const n = this.calib.length, s = new Float32Array(52); for (const a of this.calib) a.forEach((v, i) => s[i] += v / n); const H = this.fD.on ? this.fD.x : null; this.neutral = { shapes: s, pitch: H ? clamp(Math.asin(clamp(H[1], -1, 1)) - LEVEL, -.5, .5) : 0 }; this.calib = null; this.onNeutral?.(); }

  async camera({ mirror = true, onProgress, deviceId } = {}) {
    this.stop(); if (!navigator.mediaDevices?.getUserMedia) throw Error('No camera is available in this view.'); const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user', ...(deviceId && { deviceId }) } });
    const v = this.el ||= Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true }); v.srcObject = s; this.stream = s; this.mode = 'loading'; s.getVideoTracks()[0].onended = () => { this.stop(); this.onEnd?.('The camera was disconnected.'); };
    try { await v.play(); await this.load(onProgress); } catch (e) { this.stop(); throw e; } if (this.stream !== s) return false; this.mirror = mirror; this.filters(); this.now = null; this.mode = 'camera'; this.neutral = null; this.calibrate(); this.drv.start(() => this.now && performance.now() - this.stamp < 600 ? this.now : null, 24);
    const run = async () => { let last = -1; while (this.stream === s) { if (v.readyState < 2 || v.currentTime === last) { await new Promise(r => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(r) && setTimeout(r, 200) : setTimeout(r, 12)); continue; } last = v.currentTime; const t = performance.now(), d = await this.look(await this.grab(v), t); if (this.stream !== s) break; this.live(d); const ms = performance.now() - t; this.ms = this.ms ? this.ms * .9 + ms * .1 : ms; } }; run().catch(e => { this.stop(); this.onEnd?.('Tracking stopped: ' + e.message); }); return true;
  }
  stop() { if (this.stream) for (const t of this.stream.getTracks()) t.stop(); this.stream = null; if (this.el) this.el.srcObject = null; this.cancelled = true; this.drv.stop(); if (this.mode !== 'video') this.mode = null; this.now = null; this.playing = null; this.calib = null; }

  // goes through a video picture by picture, so nothing is skipped however slow the computer is
  // what a video element shows while it is being read: this.src
  async video(file, { onProgress, from = 0, max = 60, mirror = false } = {}) {
    this.stop(); this.cancelled = false; this.mode = 'video'; const url = URL.createObjectURL(file), v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }); this.src = v;
    try {
      const ev = (n, ms = 15000) => new Promise((ok, no) => { const t = setTimeout(() => no(Error('This video could not be read.')), ms); v.addEventListener(n, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(Error('This browser cannot play that video. MP4 with H.264 works everywhere.')); }, { once: true }); }), go = async t => { const p = ev('seeked'); v.currentTime = t; await p; };
      const loaded = ev('loadeddata'); v.src = url; v.load(); await loaded; if (!v.videoWidth) throw Error('That file has no picture.'); if (!isFinite(v.duration)) { await go(1e7); await go(0); } await this.load(p => onProgress?.('load', p)); this.mirror = mirror; const len = Math.min(max, v.duration - from), n = Math.max(2, Math.floor(len * FPS)), rows = []; this.clock = (this.clock || 0) + 5000;
      for (let i = 0; i < n; i++) { if (this.cancelled) return null; await go(Math.min(v.duration - .001, from + (i + .5) / FPS)); const d = await this.look(await this.grab(v), performance.now()); rows.push(d.fail ? {} : this.read(d)); onProgress?.('track', (i + 1) / n, d); if (i % 4 === 3) await new Promise(r => setTimeout(r)); }
      return this.fromRows(rows, file.name?.replace(/\.[^.]+$/, '') || 'Video', { cut: v.duration - from > max + .1 ? max : 0 });
    } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); this.src = null; if (this.mode === 'video') this.mode = null; }
  }
  fromRows(rows, name, extra = {}) {
    const n = rows.length, S = (k, s, g) => smoothRows(rows.map(r => r[k] || null), s, g), W = S('W', 1.3, 10), V = S('v', 1.5, 10), l = S('l', 1.1, 8), r = S('r', 1.1, 8), Sh = S('S', .8, 8), H = S('H', 1.2, 10), I = S('img', 4, 10); if (W.filter(Boolean).length + Sh.filter(Boolean).length < 3) throw Error('No person was found in this video.');
    this.rt.reset(); const keep = this.neutral; this.neutral = null; const s = Sh.filter(Boolean); if (s.length > 15) { const z = new Float32Array(52); for (let i = 0; i < 52; i++) { const a = s.map(x => x[i]).sort((a, b) => a - b); z[i] = Math.min(.5, a[Math.floor(a.length * .12)]); } this.neutral = { shapes: z, pitch: 0 }; } // the calmest moments of the clip are its neutral face
    const row = i => ({ W: W[i], v: V[i], l: l[i], r: r[i], S: Sh[i], H: H[i], img: I[i] }); for (let i = 0; i < 12; i++) this.pose(row(Math.min(i, n - 1) * 0)); this.rt.start = null; this.rt.trip = null; this.rt.floor = null; const F = rows.map((_, i) => this.pose(row(i))); this.neutral = keep; const o = pack(name, F); if (extra.cut) Object.defineProperty(o, 'cut', { value: extra.cut }); return o;
  }

  // --- recording what the character does right now
  record() { this.rec = { t: 0, acc: 0, F: [] }; }
  get recording() { return this.rec ? this.rec.F.length / FPS : null; }
  finish(name = 'Recording') { const F = this.rec?.F || []; this.rec = null; if (F.length < 5) return null; return pack(name, F); }
  play(m, { loop = true, onEnd } = {}) { const mv = m instanceof Movement ? m : new Movement(m); this.stop(); this.playing = { mv, t: 0, loop }; this.onPlayEnd = onEnd; this.mode = 'play'; this.drv.start(dt => { const p = this.playing; if (!p) return null; const f = mv.at(p.t); p.t += dt; if (p.t >= mv.length) { if (p.loop) { p.t %= mv.length; this.drv.loop(); } else { this.stop(); this.onPlayEnd?.(); } } return f; }, 1e6); return mv; }
  // called by the character every frame
  update(dt) {
    this.drv.update(dt); const R = this.rec; if (R && this.drv.w > .05) { R.acc += dt; while (R.acc >= 1 / FPS && R.F.length < FPS * 120) { R.acc -= 1 / FPS; const a = this.drv.f, n = this.now; R.F.push({ q: a.q.slice(), w: a.w.map(x => x * this.drv.w), trip: n ? n.trip.slice() : [0, 0], air: a.air, con: a.con.slice(), face: a.face.slice(), gaze: a.gaze.slice(), fw: a.fw * this.drv.w }); } }
  }
}
function headPose(W) { const s = (a, b) => a.map((v, i) => v - b[i]), n = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, ears = n(s(W[7], W[8])), m = W[7].map((v, i) => (v + W[8][i]) / 2), eye = W[2].map((v, i) => (v + W[5][i]) / 2), f0 = s(eye, m), d = f0[0] * ears[0] + f0[1] * ears[1] + f0[2] * ears[2], f1 = n(f0.map((v, i) => v - ears[i] * d)), up = n([f1[1] * ears[2] - f1[2] * ears[1], f1[2] * ears[0] - f1[0] * ears[2], f1[0] * ears[1] - f1[1] * ears[0]]), a = .28, c = Math.cos(a), q = Math.sin(a); return { fwd: f1.map((v, i) => v * c - up[i] * q), up: up.map((v, i) => v * c + f1[i] * q) }; }
