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
import { TRACKED, GROUPS } from './retarget.js';
export { Movement, pack };
const SWAP = [0, 4, 5, 6, 1, 2, 3, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15, 18, 17, 20, 19, 22, 21, 24, 23, 26, 25, 28, 27, 30, 29, 32, 31];
const T = (a, n) => a && Array.from({ length: n }, (_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]), inflate = async b => { const h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; };
export class Track {
  constructor(lab) { this.lab = lab; this.eyes = {}; this.data = {}; this.base = lab.base; this.drv = new Driver(lab.human); this.rt = new Retarget(lab.human.rig.d); this.ix = TRACKED.map(n => this.rt.rig.P[n]); this.mirror = true; this.parts = 'all'; this.neutral = null; this.mode = null; this.seen = {}; this.strength = 1; this.filters(); }
  filters() { this.fW = new Euro(99, { cut: 1.6, beta: 5 }); this.fH = { l: new Euro(63, { cut: 1.6, beta: 18 }), r: new Euro(63, { cut: 1.6, beta: 18 }) }; this.fS = new Euro(52, { cut: 3.5, beta: 9 }); this.fD = new Euro(6, { cut: 1.8, beta: 7 }); this.at = {}; this.raw = null; this.last = null; this.box = null; this.lost = 0; this.rt.reset(); this.drop = {}; }
  // Trackers are fetched the first time they are needed: 7.6 MB for the face, 13.7 MB more for body and hands
  async load(onProgress, kinds = this.parts === 'face' ? ['face'] : ['face', 'body']) {
    const need = kinds.filter(k => !this.eyes[k]), size = { engine: 3818204, face: 3758596, body: 13683609 }, name = { engine: 'engine.bin', face: 'face.bin', body: 'model.bin' }, base = new URL(this.base + 'track/', location.href).href; if (!need.length) return; const got = {}, want = [...(this.data.engine ? [] : ['engine']), ...need.filter(k => !this.data[k])], all = want.reduce((s, k) => s + size[k], 0), tick = () => onProgress?.(all ? Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / all) : 1, all);
    await Promise.all(want.map(async k => { const r = await fetch(base + name[k]); if (!r.ok) throw Error('A tracker file did not arrive. Check the connection.'); const rd = r.body.getReader(), P = []; got[k] = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; P.push(value); got[k] += value.length; tick(); } this.data[k] = await inflate(await new Blob(P).arrayBuffer()); }));
    onProgress?.(1, all); await Promise.all(need.map(k => this.open(k, base)));
  }
  open(kind, base) {
    const begin = here => new Promise(async (ok, no) => { try {
      const eye = { wait: new Map(), here }, hear = d => { if (d.ready) { this.eyes[kind] = eye; return ok(); } if (d.error) return no(Error(d.error)); const f = eye.wait.get(d.id); eye.wait.delete(d.id); f?.(d); };
      if (here) { const run = (await import('./look.js')).tracker(hear); eye.worker = { postMessage: run, terminate() {} }; } else { const w = eye.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => hear(e.data); w.onerror = e => { e.preventDefault?.(); w.terminate(); no(Error(e.message || 'The tracker could not start')); }; }
      eye.worker.postMessage({ kind, base, engine: this.data.engine, model: this.data[kind] });
    } catch (e) { no(e); } }); return begin(false).catch(e => { console.warn('Tracker worker: ' + e.message + '. Trying on the page.'); return begin(true); });
  }
  look(kind, frame, t, box) { const e = this.eyes[kind], id = this.id = (this.id || 0) + 1; return new Promise(ok => { e.wait.set(id, ok); e.worker.postMessage({ frame, t, id, box }, [frame]); }); }
  async grab(v) { if (self.VideoFrame) try { return new VideoFrame(v, { timestamp: performance.now() * 1000 | 0 }); } catch { } return createImageBitmap(v); }
  async both(v, t) { const f = await this.grab(v), g = this.parts !== 'face' ? (f.clone ? f.clone() : await createImageBitmap(f)) : null, had = this.box, [a0, b] = await Promise.all([this.look('face', f, t, had), g && this.look('body', g, t)]); let a = a0; this.aimBox(a); if (b && !a.face) { this.aimBox(null, b); if (this.box && this.box !== had) { a = await this.look('face', await this.grab(v), t, this.box); this.aimBox(a); } } return { ...(b?.fail ? null : b), ...(a.fail ? null : { face: a.face, shapes: a.shapes }), w: a.w || b?.w, h: a.h || b?.h, t }; }

  // Which part of the picture the face tracker looks at: [centre x, centre y, side / height]. It stays put until the face
  // nears its edge, because the tracker follows a face from one picture to the next.
  aimBox(face, body) {
    if (face?.face) { const f = face.face, a = face.w / face.h; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let i = 0; i < f.length; i += 4) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); y0 = Math.min(y0, f[i + 1]); y1 = Math.max(y1, f[i + 1]); } const s = Math.max(y1 - y0, (x1 - x0) * a), x = (x0 + x1) / 2, y = (y0 + y1) / 2, b = this.box; this.lost = 0; this.scan = -1; if (s > .42) this.box = null; else if (!b ? s < .34 : Math.abs(x - b[0]) * a > b[2] * .2 || Math.abs(y - b[1]) > b[2] * .2 || s > b[2] * .62 || s < b[2] * .28) this.box = [x, y, s * 2.3]; return; }
    // a face that is small in the picture is easily missed: search the upper part of it in close-up, one piece per picture
    if (face) { if (++this.lost > 4 && !(this.lost % 2)) { const i = this.scan = ((this.scan ?? -1) + 1) % 6; this.box = i ? [[.5, .4], [.3, .4], [.7, .4], [.15, .4], [.85, .4]][i - 1].concat(.55) : null; } return; }
    const p = body?.pose; if (p && (!this.box || this.lost > 2) && p[3] > .5) { const m = [(p[44] + p[48]) / 2, (p[45] + p[49]) / 2], s = Math.hypot((p[0] - m[0]) * body.w / body.h, p[1] - m[1]) * 1.05; if (s < .34) { this.box = [p[0], p[1], Math.max(.06, s * 2.3)]; this.lost = 0; } }
  }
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
  headOf(o) { const c = Math.cos(this.neutral?.pitch || 0), s = Math.sin(this.neutral?.pitch || 0), rot = v => [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; return o.H ? { fwd: rot([...o.H.subarray(0, 3)]), up: rot([...o.H.subarray(3, 6)]) } : o.W && o.v && Math.min(o.v[0], o.v[7], o.v[8]) > .6 ? headPose(T(o.W, 33)) : null; }
  faceInto(f, o) { if (!o.S) { f.fw = 0; return; } const e = faceFrom(o.S, this.neutral?.shapes, this.strength); f.face.set(e.expr); f.gaze = e.gaze; f.fw = 1; }
  pose(o) { // arrays -> a fitted frame
    const f = frame(), head = this.headOf(o);
    const r = this.rt.solve({ W: o.W && anatomy(T(o.W, 33)), v: o.v || new Float32Array(33), hand: { l: T(o.l, 21), r: T(o.r, 21) }, head, img: o.img && { hip: [o.img[0], 0], foot: o.img[1], size: o.img[2], w: 0, h: o.img[3] } });
    for (let i = 0; i < NQ; i++) f.q[i] = r.p[this.ix[i]]; WG.forEach((g, i) => f.w[i] = r.w[g] || 0); f.con = r.con.slice(); f.air = r.air; f.trip = r.trip ? r.trip.slice() : [0, 0];
    this.faceInto(f, o); this.seen = { body: !!o.W && r.w.torso > .5, legs: this.rt.full, face: !!o.S, hands: (o.l ? 1 : 0) + (o.r ? 1 : 0) }; return f;
  }
  live(kind, d) { // one camera picture, seen by one of the trackers; they run side by side, each at its own pace
    if (d.fail) return; const o = this.read(d), t = d.t / 1000, dt = this.at[kind] === undefined ? 1 : t - this.at[kind], q = this.raw ||= {}; this.at[kind] = t; const F = (k, f, a) => { if (!a) { this.drop[k] = (this.drop[k] || 0) + 1; if (this.drop[k] > 4) f.reset(); return this.drop[k] <= 4 && f.on ? f.x : null; } this.drop[k] = 0; return f.run(a, dt); };
    if (kind === 'face') { q.S = F('S', this.fS, o.S); q.H = F('H', this.fD, o.H); if (this.calib && o.S) { this.calib.push(q.S.slice()); if (this.calib.length >= 12) this.setNeutral(); } this.now = this.parts === 'face' || !this.now ? this.pose({ S: q.S, H: q.H }) : this.glance(q); }
    else { if (o.W) q.v = o.v; q.W = F('W', this.fW, o.W); q.l = F('l', this.fH.l, o.l); q.r = F('r', this.fH.r, o.r); q.img = o.img; this.now = this.pose({ ...q, v: q.W && q.v }); }
    this.stamp = performance.now(); this.last ||= {}; this.last[kind] = d; this.onSee?.({ ...(this.parts !== 'face' && this.last.body), face: this.last.face?.face, t: d.t }, this.seen);
  }
  // only the face is new: the body stays as it was last fitted
  glance(q) { const f = { ...this.now, q: this.now.q.slice(), w: this.now.w.slice() }, h = this.headOf(q); if (h) { this.rt.aim(h); GROUPS.head.forEach(n => { const i = TRACKED.indexOf(n); f.q[i] = this.rt.p[this.ix[i]]; }); f.w[WG.indexOf('head')] = this.rt.w.head; } this.faceInto(f, q); return f; }
  // relaxed face, looking at the camera: this becomes the zero point
  calibrate() { this.calib = []; }
  setNeutral() { const n = this.calib.length, s = new Float32Array(52); for (const a of this.calib) a.forEach((v, i) => s[i] += v / n); const H = this.fD.on ? this.fD.x : null; this.neutral = { shapes: s, pitch: H ? clamp(Math.asin(clamp(H[1], -1, 1)) - LEVEL, -.5, .5) : 0 }; this.calib = null; this.onNeutral?.(); }

  async camera({ mirror = true, onProgress, deviceId } = {}) {
    this.stop(); if (!navigator.mediaDevices?.getUserMedia) throw Error('No camera is available in this view.'); const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user', ...(deviceId && { deviceId }) } });
    const v = this.el ||= Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true }); v.srcObject = s; this.stream = s; this.mode = 'loading'; s.getVideoTracks()[0].onended = () => { this.stop(); this.onEnd?.('The camera was disconnected.'); };
    try { await v.play(); await this.load(onProgress); } catch (e) { this.stop(); throw e; } if (this.stream !== s) return false; this.mirror = mirror; this.filters(); this.now = null; this.mode = 'camera'; this.neutral = null; this.calibrate(); this.drv.start(() => this.now && performance.now() - this.stamp < Math.max(700, 3 * (this.ms || 0)) ? this.now : null, 34);
    // each tracker takes the newest picture as soon as it is free, so a slow one never holds up the other
    this.rate = {}; const fresh = seen => new Promise(ok => { const go = () => { if (this.stream !== s || (v.readyState >= 2 && v.currentTime !== seen)) return ok(); let done = false; const once = () => { if (!done) { done = true; go(); } }; v.requestVideoFrameCallback?.(once); setTimeout(once, v.requestVideoFrameCallback ? 60 : 8); }; go(); });
    const run = async kind => { let seen = -1; while (this.stream === s) { if (kind === 'body' && this.parts === 'face') { await new Promise(r => setTimeout(r, 200)); continue; } if (!this.eyes[kind]) await this.load(null); await fresh(seen); if (this.stream !== s) break; seen = v.currentTime; const t = performance.now(), d = await this.look(kind, await this.grab(v), t, kind === 'face' ? this.box : null); if (this.stream !== s) break; if (!d.fail) kind === 'face' ? this.aimBox(d) : this.aimBox(null, d); this.live(kind, d); const e = performance.now(), R = this.rate[kind] ||= { n: 0, t: e, ms: e - t, hz: 0 }; R.n++; R.ms += (e - t - R.ms) * .1; R.get = d.get; R.find = d.ms; R.trick = d.trick; if (e - R.t > 900) { R.hz = R.n * 1000 / (e - R.t); R.n = 0; R.t = e; } this.ms = R.ms; } };
    for (const k of ['face', 'body']) run(k).catch(e => { if (this.stream !== s) return; this.stop(); this.onEnd?.('Tracking stopped: ' + e.message); }); return true;
  }
  stop() { if (this.stream) for (const t of this.stream.getTracks()) t.stop(); this.stream = null; if (this.el) this.el.srcObject = null; this.cancelled = true; this.drv.stop(); if (this.mode !== 'video') this.mode = null; this.now = null; this.playing = null; this.calib = null; }

  // goes through a video picture by picture, so nothing is skipped however slow the computer is
  // what a video element shows while it is being read: this.src
  async video(file, { onProgress, from = 0, max = 60, mirror = false } = {}) {
    this.stop(); this.cancelled = false; this.mode = 'video'; const url = URL.createObjectURL(file), v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }); this.src = v;
    try {
      const ev = (n, ms = 15000) => new Promise((ok, no) => { const t = setTimeout(() => no(Error('This video could not be read.')), ms); v.addEventListener(n, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(Error('This browser cannot play that video. MP4 with H.264 works everywhere.')); }, { once: true }); }), go = async t => { const p = ev('seeked'); v.currentTime = t; await p; };
      const loaded = ev('loadeddata'); v.src = url; v.load(); await loaded; if (!v.videoWidth) throw Error('That file has no picture.'); if (!isFinite(v.duration)) { await go(1e7); await go(0); } await this.load((p, all) => onProgress?.('load', p, all)); this.mirror = mirror; const len = Math.min(max, v.duration - from), n = Math.max(2, Math.floor(len * FPS)), rows = []; this.box = null;
      for (let i = 0; i < n; i++) { if (this.cancelled) return null; await go(Math.min(v.duration - .001, from + (i + .5) / FPS)); const d = await this.both(v, performance.now()); rows.push(this.read(d)); onProgress?.('track', (i + 1) / n, d); if (i % 4 === 3) await new Promise(r => setTimeout(r)); }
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
