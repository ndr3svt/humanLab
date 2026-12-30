// Movement: phase-matched gait blending, starting and stopping in step, look-at and actions. What holds the feet on the floor is in feet.js.
// Clips are solved movements and retargeted CMU motion capture; ground is y = 0 of the scene plus whatever ground(x, z) returns.
import { Chain, ARM } from './ik.js';
import { Feet, glide } from './feet.js';
import { HANDS, blendHand, applyHand } from './hands.js';
import { EMOTIONS } from './face.js';
import { girdleAt, lifted, shrug } from './posture.js';
import { Poser } from './pose.js';
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (dt, r) => 1 - Math.exp(-dt * r), lerp = (a, b, t) => a + (b - a) * t;
const STRETCH = .8;     // how far before its full length (cm) an arm that reaches for something begins to resist
const GIVES = .2;       // how much further than by its own muscles (radians) the floor turns the forearm of somebody who leans on the hand. Without it a push-up needs four degrees more than there are, and the elbow leapt from one way round that to the other
const STILL = .85, KEEP = 4, AHEAD = 105;      // the head: how much of the trunk's rocking the neck takes out, how soon it follows what stays (per second), and how far ahead (cm) lies the spot the eyes keep to
const PASS = .31;       // where in a stride the right foot passes the left one; half a stride later it is the other way round. Whoever stops, stops there
export const OTHER = '*';      // a movement by this name plus a star is the same one the other way round
export const ANKLE = 7.39, BALL = 2.08, HIP = 87.9;
const SETTLE = .095;    // how much higher (dm) somebody stands than the clip has it: the knees are left a little bent, nobody locks them
const UP = n => /^(spine|neck|head|[lr]_(clav|uparm|elbow|lowarm|wrist|thumb|index|middle|ring|pinky))/.test(n);
export class Motion {
  constructor(rig, d) { this.thick = 2.12;
    this.rig = rig; this.d = d; this.clips = d.meta.clips; this.np = d.meta.params.length; this.map = d.meta.params; this.names = this.map.map(i => rig.params[i]);
    this.upper = this.names.map(n => UP(n) ? 1 : 0); this.armR = this.names.map(n => /^r_(clav|uparm|elbow|lowarm|wrist)/.test(n) ? 1 : 0); this.legs = this.names.map(n => UP(n) ? 0 : 1); this.back = this.names.map(n => /^(spine|neck|head)/.test(n) ? 1 : 0);
    this.arm = { l: new Chain(rig, ...ARM('l')), r: new Chain(rig, ...ARM('r')) };
    this.pos = { x: 0, y: 0, z: 0 }; this.yaw = 0; this.speed = 0; this.phase = .95; this.dir = null; this.want = 0; this.q = new Float32Array(this.np); this.tmp = new Float32Array(this.np); this.t2 = new Float32Array(this.np);
    this.ground = () => 0; this.groundY = 0; this.time = 0; this.scale = 1; this.emo = { neutral: 1 }; this.act = null; this.layers = []; this.handPose = { l: HANDS.relaxed, r: HANDS.relaxed }; this.hands = { l: HANDS.relaxed, r: HANDS.relaxed }; this.reach = { l: null, r: null }; this.reachW = { l: 0, r: 0 }; this.aim = { l: null, r: null }; this.look = null; this.gaze = [0, 0]; this.headAim = [0, 0]; this.headV = [0, 0]; this.lean = [0, 0]; this.vel = [0, 0]; this.sway = [0, 0, 0]; this.swayV = [0, 0, 0]; this.lastHip = null; this.fidget = 1; this.poseUser = null; this.airborne = 0; this.armOut = .07; this.palmIn = -.5;
    this.amp = { x: 0, v: 0 }; this.turnV = 0; this.runs = 0; this.fast = false; this.step = 0; this.push = 0; this.haste = Float32Array.from({ length: 136 }, (_, i) => { const n = rig.params[i] || ''; return i < 3 ? 32 : /upleg|knee|lowleg|foot|ball|talo|sub|transv/.test(n) ? 15 : /thumb|index|middle|ring|pinky/.test(n) ? 26 : /clav|uparm|elbow|lowarm|wrist/.test(n) ? 11 : 8; }); this.feet = new Feet(this); this.holds = {}; for (const n of Object.keys(this.clips)) if (this.clips[n].sides) this.clips[n + OTHER] ||= this.mirror(this.clips[n]); for (const n in this.clips) { const c = this.clips[n]; this.holds[n] = Feet.curves(c.own?.con || d.con, c.start, c.n, c.loop, c.fps); }
    this.headSigns();
  }
  // somebody who just stands there, arms held out by w. body: the parameters that carry the proportions
  standing(body, w) { const p = new Float32Array(204), P = this.rig.P, q = this.sample('stance', 0, new Float32Array(this.np)); for (let i = 136; i < 204; i++) p[i] = body[i]; for (let i = 0; i < this.np; i++) p[this.map[i]] = q[i]; for (const s of 'lr') { p[P[s + '_lowarm_twist']] += this.palmIn; p[P[s + '_uparm_rz']] -= .07; p[P[s + '_uparm_ry']] += w - .025; p[P[s + '_clavicle_ry']] += .012; applyHand(p, P, s, HANDS.relaxed, 0); } this.rig.fk(p); for (const s of 'lr') shrug(this.rig, p, s, girdleAt(lifted(this.rig, s))); return p; }
  // The same movement the other way round: what the left does the right does, and turns and leans go to the other side. The clip brings its own numbers along (own)
  mirror(c) {
    const n = this.np, { q, s, con } = this.d, at = this.names.map((k, i) => { const o = /^[lr]_/.test(k) ? this.names.indexOf((k[0] === 'l' ? 'r' : 'l') + k.slice(1)) : i; return [o, /root_(tx|ry|rz)|(spine|neck|head)_(twist|lean)/.test(k) ? -1 : 1]; }), Q = new Float32Array(c.n * n), C = new Uint8Array(c.n * 4);
    for (let f = 0; f < c.n; f++) { const a = (c.start + f) * n, b = (c.start + f) * 4; for (let i = 0; i < n; i++) Q[f * n + i] = q[a + at[i][0]] * s[at[i][0]] * at[i][1]; for (let i = 0; i < 4; i++) C[f * 4 + i] = con[b + (i + 2) % 4]; } return { ...c, start: 0, sides: 0, lift: null, own: { q: Q, s: new Float32Array(n).fill(1), con: C }, ...(c.palms ? { palms: c.palms.map(([l, r]) => [r, l]) } : {}) };
  }
  // --- clip sampling (frames are 30 per second)
  // a smooth curve through the frames (Catmull-Rom): straight lines between them would give every joint a small knock thirty times a second
  sample(name, f, out) {
    const c = this.clips[name], { q, s } = c.own || this.d, n = this.np, a = Math.floor(f), t = f - a, at = i => (c.start + (c.loop ? ((i % c.n) + c.n) % c.n : clamp(i, 0, c.n - 1))) * n, A = at(a - 1), B = at(a), C = at(a + 1), D = at(a + 2), t2 = t * t, t3 = t2 * t, wa = (-t3 + 2 * t2 - t) / 2, wb = (3 * t3 - 5 * t2 + 2) / 2, wc = (-3 * t3 + 4 * t2 + t) / 2, wd = (t3 - t2) / 2;
    for (let i = 0; i < n; i++) out[i] = (q[A + i] * wa + q[B + i] * wb + q[C + i] * wc + q[D + i] * wd) * s[i];
    if (c.lift) { const L = c.lift, k = L[A / n - c.start] * wa + L[B / n - c.start] * wb + L[C / n - c.start] * wc + L[D / n - c.start] * wd, T = this.tip; out[T[0]] += k * T[1]; out[T[2]] += k * T[3]; } return out;
  }
  con(name, f) { const c = this.clips[name]; let a = Math.round(f); a = c.loop ? ((a % c.n) + c.n) % c.n : clamp(a, 0, c.n - 1); const o = (c.start + a) * 4; return (c.own?.con || this.d.con).subarray(o, o + 4); }
  // how firmly heels and balls stand at this moment of a clip, and how free the feet are in between
  hold(name, f) { const c = this.clips[name], H = this.holds[name], a = Math.floor(f), t = f - a, i = c.loop ? (a % c.n + c.n) % c.n : clamp(a, 0, c.n - 1), j = c.loop ? (i + 1) % c.n : Math.min(c.n - 1, i + 1), mix = (A, k) => Array.from({ length: k }, (_, q) => lerp(A[i * k + q], A[j * k + q], t)); return [mix(H.grip, 4), mix(H.free, 2)]; }
  // One movement runs into the next as a body with weight does: at the change the pose goes on with the speed it had. What it is ahead or behind of the new movement, in place and in speed, dies away
  // within half a second without swinging over. Whoever turns round in the middle of a movement (turned) takes a little longer
  runOn(dt, p, A) {
    const n = 136, V = this.haste, o = this.flow ||= { on: p.slice(0, n), v: new Float32Array(n), raw: p.slice(0, n), e: new Float32Array(n), ev: new Float32Array(n), t: [9, 9] }, low = this.low ||= Uint8Array.from({ length: n }, (_, i) => +!UP(this.rig.params[i] || ''));
    // An arm that begins to wave, or stops, is no other movement to the legs: they would run on into a landing with a straight knee
    const fresh = this.ran !== A, light = x => !x || (x !== this && !x.full), arms = fresh && (A || this.ran) && light(A) && light(this.ran); if (fresh) { this.pace = this.turned ? 7 : 11; this.turned = false; } const w = this.pace, x = Math.exp(-w * dt); this.ran = A;
    for (const g of [0, 1]) {
      if (fresh && !(g && arms)) { o.t[g] = 0; for (let i = 0; i < n; i++) if (low[i] === g) { o.e[i] = o.on[i] + o.v[i] * dt - p[i]; o.raw[i] = p[i]; p[i] += o.e[i]; } }
      else if (o.t[g] < .9) { for (let i = 0; i < n; i++) if (low[i] === g) { if (!o.t[g] && dt) o.ev[i] = o.v[i] - (p[i] - o.raw[i]) / dt; const q = (o.ev[i] + w * o.e[i]) * dt; o.ev[i] = (o.ev[i] - w * q) * x; o.e[i] = (o.e[i] + q) * x; p[i] += o.e[i]; } o.t[g] += dt; }
    }
    for (let i = 0; i < n; i++) { if (dt) o.v[i] = clamp((p[i] - o.on[i]) / dt, -V[i], V[i]); o.on[i] = p[i]; }         // dt is 0 when only the body has been rebuilt: whatever is different then is no movement
  }
  headSigns() { // how each neck parameter turns the face, measured once on the rig
    const r = this.rig, p = new Float32Array(204), dir = () => { r.fk(p); const j = r.J.c_head * 4, [x, y, z, w] = r.q.subarray(j, j + 4); return [x, y, z, w]; }, a = dir(), inv = [-a[0], -a[1], -a[2], a[3]], mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    this.hs = {}; for (const n of ['neck_twist', 'neck_lean', 'neck_bend', 'head_twist', 'head_lean', 'head_bend', 'spine_twist1', 'spine_bend1', 'spine_bend0', 'spine_lean0', 'spine_lean1', 'spine_twist0']) { p.fill(0); p[r.P[n]] = .1; const b = mul(dir(), inv); this.hs[n] = [b[0] * 20, b[1] * 20, b[2] * 20]; } p.fill(0); r.fk(p);
    // Whoever was recorded held the chin up by a hand's breadth. People at ease look straight ahead: what the head is tipped back in standing, running and in what starts from standing is taken out
    const nb = this.map.indexOf(r.P.neck_bend), hb = this.map.indexOf(r.P.head_bend), q = new Float32Array(this.np); this.tip = [nb, .5 / this.hs.neck_bend[0], hb, .5 / this.hs.head_bend[0]];
    for (const n of ['stance', 'run', 'squat', 'jump', 'armsup', 'sidebend', 'pushdown']) { const c = this.clips[n]; if (!c) continue; c.lift = null; const L = Float32Array.from({ length: c.n }, (_, f) => { this.sample(n, f, q); for (let i = 0; i < this.np; i++) p[this.map[i]] = q[i]; const m = mul(dir(), inv); return Math.max(0, Math.asin(clamp(2 * (m[1] * m[2] - m[3] * m[0]), -1, 1)) - .02) * .95; }); c.lift = L; } p.fill(0); r.fk(p); }
  setMove(dir, speed) { this.dir = dir && speed > 0 ? Math.atan2(dir[0], dir[1]) : null; this.want = speed || 0; }
  toWorld(v) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [v[0] * c + v[2] * s + this.pos.x, v[1] + this.pos.y, -v[0] * s + v[2] * c + this.pos.z]; }
  toLocal(v) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = v[0] - this.pos.x, z = v[2] - this.pos.z; return [x * c - z * s, v[1] - this.pos.y, x * s + z * c]; }
  teleport(x, z, yaw) { this.jumps = (this.jumps || 0) + 1; this.pos.x = x; this.pos.z = z; this.yaw = yaw; this.speed = 0; this.push = 0; this.slip = null; this.turnV = 0; this.amp = { x: 0, v: 0 }; this.halt = null; this.runs = 0; this.fast = false; this.lastHip = null; this.groundY = this.ground(x, z); this.feet.clear(this.groundY); }
  // six points under the shoe in the body frame: heel, ball and toe cap, inner and outer edge
  sole(s) { const r = this.rig, { t, q, s: sc } = r; if (!this.soleL) { const p = r.param.slice(), z = new Float32Array(204); r.fk(z); const h = this.thick, hb = h ? -19.5 : -18, tp = h ? -1.3 : 0; this.soleL = {}; this.toeSign = {}; for (const a of 'lr') { const m = a === 'l' ? 1 : -1, F = r.J[a + '_transversetarsal'], B = r.J[a + '_ball'], b = [t[B * 3], t[B * 3 + 1], t[B * 3 + 2]]; this.soleL[a] = [[F, -3.2, -h, hb], [F, 2.6, -h, hb], [F, -4.4, -h, -1], [F, 5.4, -h, -1], [B, -3.4, tp, 5.2], [B, 2.2, tp, 5.2]].map(([j, x, y, zz]) => { const v = [b[0] + m * x - t[j * 3], y - t[j * 3 + 1], b[2] + zz - t[j * 3 + 2]]; return [j, ...qrot([-q[j * 4], -q[j * 4 + 1], -q[j * 4 + 2], q[j * 4 + 3]], v).map(u => u / sc[j])]; });
      { const q = this.solePts(a), j = r.J[a + '_ball'] * 3; this.soleLen = Math.hypot((q[0][0] + q[1][0]) / 2 - t[j], (q[0][2] + q[1][2]) / 2 - t[j + 2]); }
      const y0 = this.solePts(a)[4][1], k = r.P[a + '_ball_bend']; z[k] = .2; r.fk(z); this.toeSign[a] = this.solePts(a)[4][1] > y0 ? 1 : -1; z[k] = 0; r.fk(z); } r.fk(p); } return this.solePts(s); }
  solePts(s) { const { t, q, s: sc } = this.rig; return this.soleL[s].map(([j, x, y, z]) => { const v = qrot([q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], [x * sc[j], y * sc[j], z * sc[j]]); return [v[0] + t[j * 3], v[1] + t[j * 3 + 1], v[2] + t[j * 3 + 2]]; }); }
  bendToe(p, s, a) { this.sole(s); const r = this.rig, k = r.P[s + '_ball_bend'], v = clamp(a * this.toeSign[s], r.lim[k * 2], r.lim[k * 2 + 1]), d = v - p[k]; p[k] = v; const { ptj, ptp, ptw } = r.d; for (let i = 0; i < ptj.length; i++) if (ptp[i] === k) { r.jp[ptj[i]] += ptw[i] * d; } r.joint(r.J[s + '_ball']); }
  J(n) { const j = this.rig.J[n] * 3, t = this.rig.t; return [t[j], t[j + 1], t[j + 2]]; }
  // Walking or running, nothing in between: in a walk a foot is still down when the other one lands, in a run it has long left. So the change waits for the moment before a landing and is over when
  // the foot comes down. Whoever walks goes over into a run at two metres a second, whoever runs falls back into a walk a little below that
  gear(dt, v, Vw) {
    if (!this.gearing || v < Vw * .8) { if (v > Vw * 1.38) this.fast = true; else if (v < Vw * 1.28) this.fast = false; } const at = this.phase % .5, to = this.fast ? 1 : 0, r = this.runs; if (v < Vw * .8) this.gearing = r !== to; else if (r !== to && at > .23 && at < .30) this.gearing = true; if (r === to) this.gearing = false;
    if (this.gearing) this.runs = clamp(r + Math.sign(to - r) * Math.max(this.step || dt, v < Vw * .8 ? dt : 0) / .24, 0, 1); return S(this.runs);
  }
  // a movement made for hips at 88 cm, on this body
  stature(p) { const k = this.scale; p[0] *= k; p[2] *= k; p[1] = (p[1] * 10 + HIP) * k / 10 - HIP / 10 + this.hipFix / 10; }
  update(dt, p, face) {
    this.time += dt; const k = this.scale, rk = Math.sqrt(k), Vw = this.clips.walk.speed * rk, Vr = this.clips.run.speed * rk, A = this.act, B = A?.under || (A?.full ? A : null), full = B ? B.w : 0; let gait = 0;
    for (const n in this.emo) gait += this.emo[n] * EMOTIONS[n].gait.speed;
    // --- speed and heading
    const root = B?.def.root, go = B ? root?.call ? root(B) : +!!root : 1, moving = this.dir !== null && go > 0, tgt = moving ? this.want * gait * go : 0, acc = tgt > this.speed ? lerp(200, 270, S(this.speed / Vw - .8)) : lerp(250, 340, S(this.speed / Vw - .8)); const v0 = this.speed; let turnErr = 0; if (moving) turnErr = wrap(this.dir - this.yaw); const gate = moving ? Math.max(0, Math.cos(clamp(turnErr, -1.5, 1.5))) : 1, W = this.clips.walk, Rn = this.clips.run, long = W.speed * W.n / W.fps * k;
    // nobody brakes or sets off with full force from one moment to the next: it takes a good tenth of a second, or the jolt goes up the back and ends in the head
    const press = to => { this.push += clamp(to - this.push, -2400 * dt, 2400 * dt); this.speed = Math.max(0, v0 + this.push * dt); };
    // Whoever stops from a walk brakes so that the last step ends with the feet beside each other, not somewhere in a stride. How hard that is follows from how much of the stride is left, and steps get shorter on the way
    if (!moving && v0 > 0 && v0 < Vw * 1.38 && this.runs < .02 && !this.align) { const brake = left => v0 * v0 / (1.56 * long * Math.max(.2, this.amp.x) * Math.max(.01, left)); if (this.halt === null) { let left = ((PASS - this.phase) % .5 + .5) % .5; if (brake(left - .06) > 400 * rk) left += .5; this.halt = left; } press(-clamp(brake(this.halt), 60, 620)); if (v0 < 2) this.speed = this.push = 0; }
    else { this.halt = null; const top = this.runs > .5 ? 1e9 : Vw * 1.43, to = Math.min(top, tgt * (.25 + .75 * gate)); if (this.airborne) this.push = 0; else press(clamp((to - v0) * 9, -acc, acc)); if (this.speed < .5 && !tgt) this.speed = this.push = 0; }
    // the turn begins and ends softly: a body has weight. Nobody turns faster than the feet can follow
    const back = f => f.grip[1] > .5 ? Math.max(0, -f.turn.x * Math.sign(this.turnV)) : 0, rate = lerp(this.speed < 30 ? 3.4 : lerp(4.2, 2.6, S((this.speed - Vw) / (Vr - Vw))), 1.1, S((Math.max(back(this.feet.l), back(this.feet.r)) - .4) / .5)), to = moving ? turnErr : this.align ? wrap(this.align.yaw - this.yaw) : 0; this.turnV += clamp(clamp(to * 7, -rate, rate) - this.turnV, -22 * dt, 22 * dt); const dy = this.turnV * dt; this.yaw = wrap(this.yaw + dy);
    // to line up with a chair or a mug the body glides over in small steps, no faster than it could be stopped again
    { const g = this.align, d = g ? [g.x - this.pos.x, g.z - this.pos.z] : [0, 0], l = Math.hypot(...d), V = this.slip ||= [0, 0], v = l > 1e-3 ? Math.min(48 * k, l * 5) / l : 0, e = [d[0] * v - V[0], d[1] * v - V[1]], q = Math.min(1, 260 * dt / (Math.hypot(...e) || 1)); for (const c of [0, 1]) V[c] += e[c] * q; this.pos.x += V[0] * dt; this.pos.z += V[1] * dt; }
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt; if (this.bounds) this.bounds(this.pos);
    const ax = (this.speed - v0) / Math.max(dt, 1e-3), lat = this.speed * dy / Math.max(dt, 1e-3), L = this.leans ||= [{ x: 0, v: 0 }, { x: 0, v: 0 }]; this.lean[0] = glide(L[0], clamp(ax / 340, -1, 1), 7, dt); this.lean[1] = glide(L[1], clamp(lat / 700, -1, 1), 7, dt);
    // --- gait: blend by speed, advance phase so that stride length matches ground speed. Short legs take shorter steps in quicker time, as a short pendulum does. Whoever walks slowly takes
    // small steps, whoever hurries longer ones, and between two and two and a half metres a second everybody starts to run. How large the movement is follows softly: nobody is in full stride at once
    const v = this.speed, round = v > 0 ? S(Math.abs(this.turnV) / 2.4) * .95 / (W.n / W.fps * rk) * (1 - this.runs) : 0; let a0 = v > 0 ? Math.min(1.16, Math.pow(v / Vw, v < Vw ? .55 : .5)) : 0; if (round * long * a0 > v) a0 = Math.max(.32 * Math.min(1, v / 25), v / (long * round));      // whoever turns takes quick small steps
    const a = Math.max(0, glide(this.amp, a0, 15, dt)), ar = glide(this.big ||= { x: .72, v: 0 }, clamp(Math.sqrt(v / Vr), .72, 1.1), 11, dt), wr = this.gear(dt, v, Vw), sw = long * a, sr = Rn.speed * Rn.n / Rn.fps * k * ar, stride = lerp(sw, sr, wr);
    // the first step begins like the second half of one, with the feet beside each other, and is taken by the foot that is farther behind
    if (v > 0 && v0 === 0 && this.amp.x < .03) { const F = this.feet, back = f => f.x.x * Math.sin(this.yaw) + f.z.x * Math.cos(this.yaw); this.phase = back(F.l) < back(F.r) - .5 ? PASS + .45 : PASS - .05; } if (v > 1) { const d = this.step = Math.max(round * dt, Math.min(1.25 * dt / (W.n / W.fps * rk) * (1 + wr), v * dt / Math.max(8, stride))); this.phase = (this.phase + d) % 1; if (this.halt !== null) this.halt = Math.max(0, this.halt - d); }
    const q = this.q, tmp = this.tmp, n = this.np; this.sample('stance', 0, q); const base = this.base ||= q.slice(), ga = lerp(a, ar * Math.min(1, a / Math.max(.01, a0)), wr);
    // The legs go over from a walk to a run within a quarter of a second. The back does not: it leans forward as the speed grows, and comes up as it falls. Bent as fast as the legs change, it threw the head forward with two g
    const bow = glide(this.bow ||= { x: 0, v: 0 }, S((v / Vw - 1.1) / .8), 6, dt);
    if (a > .001) { this.sample('walk', this.phase * W.n, tmp); if (wr > .001 || bow > .001) { this.sample('run', this.phase * Rn.n, this.t2); for (let i = 0; i < n; i++) tmp[i] += (this.t2[i] - tmp[i]) * (this.back[i] ? bow : wr); } for (let i = 0; i < n; i++) q[i] += (tmp[i] - q[i]) * ga; }
    const both = (A, B, t) => t < .001 ? A : t > .999 ? B : A.map((x, i) => x.map((y, j) => Math.max(0, lerp(y, B[i][j], t) - 2 * t * (1 - t) * Math.abs(y - B[i][j]))));       // halfway between two movements a foot only holds where it would in both
    let con = both(wr < .999 ? this.hold('walk', this.phase * W.n) : null, wr > .001 ? this.hold('run', this.phase * Rn.n) : null, wr);
    if (v < 8) con = [con[0].map(y => Math.max(y, S((8 - v) / 6))), con[1]];       // whoever stands, stands on both feet, wherever in a stride that was
    // --- actions on top (whole body, upper body or right arm)
    this.airborne = 0; const lay = (a, m) => { if (!a.clip) return; this.sample(a.clip, a.frame, tmp); for (let i = 0; i < n; i++) { const g = m ? m[i] * a.w : a.w; if (g) q[i] += (tmp[i] - q[i]) * g; } }; if (A?.under) lay(A.under); if (A) lay(A, A.def.mask === 'arm' ? this.armR : A.def.mask === 'upper' ? this.upper : null);
    if (B?.clip) { const c = this.con(B.clip, B.frame); con = both(con, this.hold(B.clip, B.frame), B.w); if (B.w > .5 && !c[0] && !c[1] && !c[2] && !c[3]) this.airborne = 1; }
    for (let i = 0; i < n; i++) p[this.map[i]] = q[i];
    // stature: the clips were made for 88 cm hips
    const P = this.rig.P, kn = Math.max(0, 1 - a) * (1 - full); this.stature(p);
    // posture of the current mood, breathing, weight shift, lean into starts, stops and turns
    const T = this.time, calm = 1 - .75 * wr, X = this.strain || 0, br = Math.sin(this.breath = (this.breath || 0) + dt * (1.5 + 1.2 * wr + 2.6 * X)) * (.8 + .8 * wr + 1.0 * X); this.air = br; for (const nm in this.emo) { const e = this.emo[nm]; if (e > .002) { const o = EMOTIONS[nm].posture; for (const x in o) { if (x === 'clav') { p[P.l_clavicle_ry] += o[x] * e; p[P.r_clavicle_ry] += o[x] * e; } else if (x === 'arm') { p[P.l_elbow_bend] += o[x] * e * 1.6; p[P.r_elbow_bend] += o[x] * e * 1.6; } else if (x in P) p[P[x]] += o[x] * e; } } }
    p[P.l_lowarm_twist] += this.palmIn * kn; p[P.r_lowarm_twist] += this.palmIn * kn; p[1] += SETTLE * kn; p[P.l_uparm_rz] -= .07 * kn; p[P.r_uparm_rz] -= .07 * kn; p[P.l_uparm_ry] -= .025 * kn; p[P.r_uparm_ry] -= .025 * kn; p[P.spine_bend1] += -.010 * br; p[P.l_uparm_rz] += this.armOut * a * (1 - full); p[P.r_uparm_rz] += this.armOut * a * (1 - full); { const w = (this.wide || 0) * (1 - .4 * full) * (1 - wr); p[P.l_uparm_ry] += w; p[P.r_uparm_ry] += w; } p[P.l_clavicle_ry] += .012 + .012 * br; p[P.r_clavicle_ry] += .012 + .012 * br; p[P.neck_bend] += .006 * br;
    const no = (f, o) => Math.sin(T * f + o) * .6 + Math.sin(T * f * 1.618 + o * 2.1) * .4, id = kn * this.fidget * (1 - (this.rest || 0)); const sh = id * (S(.5 + 1.1 * no(.21, 1)) * 2 - 1); p[0] += sh * .24; p[2] += id * no(.33, 4) * .05; p[1] -= Math.abs(sh) * .03;
    p[P.spine_lean0] += -sh * .030 * Math.sign(this.hs.spine_lean0[2] || 1) * -1; p[P.spine_twist1] += id * no(.17, 2) * .030; p[P.l_uparm_ry] += id * no(.41, 3) * .012; p[P.r_uparm_ry] += id * no(.37, 6) * .012; p[P.l_elbow_bend] += id * no(.29, 5) * .02; p[P.r_elbow_bend] += id * no(.31, 7) * .02;
    const mv = 1 - full; p[P.spine_bend0] += this.lean[0] * .12 * mv; p[4 - 1] += 0; const rl = this.lean[1] * .14 * mv; p[P.spine_lean0] += rl * Math.sign(this.hs.spine_lean0[2] || 1) * -1; p[P.spine_twist1] += glide(this.wind ||= { x: 0, v: 0 }, clamp(this.turnV * .045, -.22, .22), 9, dt) * Math.sign(this.hs.spine_twist1[1] || 1) * mv;
    if (A && A.def.pose) A.def.pose(A, p, this, dt);
    this.runOn(dt, p, A);
    this.pre?.(p, dt); { const c = this.track?.apply(p, this); if (c) con = [Array.from(c, Number), [1, 1]]; }
    this.girdle(dt, p); this.lookAt(dt, p, face); this.temper(dt, p, 0);
    this.rig.fk(p); { const A = this.act?.under || (this.act?.full ? this.act : null), seen = (this.track?.legs || 0) > .5; this.feet.solve(dt, p, con, { idle: v < 8 && !seen && !(A && A.w > .3 && !A.def.plant), air: !!this.airborne, loose: seen, change: glide(this.hop ||= { x: 0, v: 0 }, this.fast ? 0 : 16 * (this.runs * (1 - this.runs)) ** 2 * (1 - full), 40, dt), act: full }); } this.solveHands(dt, p, A); this.lift = { l: lifted(this.rig, 'l'), r: lifted(this.rig, 'r') };
    // somebody poses this body by hand (pose.js): that pose takes over within a moment, and gives way as softly when it is over
    { const U = this.user; if (U && !U.p) U.p = new Poser(this, this.touch?.()).begin(p, this.atEase(p)); if (U) { this.posed = U.p; U.p.step(dt, this.shown); } this.held = clamp((this.held || 0) + (U ? dt / .25 : -dt / .8), 0, 1); if (this.held > 0 && this.posed) { const e = S(this.held), q = this.posed.sol; for (const i of this.posed.par) p[i] += (q[i] - p[i]) * e; this.rig.fk(p); if (U) { const g = U.p.gaze || (this.look && this.toLocal(this.look)); this.gaze = g ? U.p.glance(g, !!U.p.gaze) : [0, 0]; } } else this.posed = null; }
    // fingers: relaxed drift plus the requested pose
    for (const s of 'lr') { const tg = this.user?.p?.palm[s] > .5 ? HANDS.flat : this.reach[s]?.hand ? HANDS[this.reach[s].hand] || this.reach[s].hand : this.handPose[s]; let h = tg; const fist = Object.keys(this.emo).reduce((x, e) => x + this.emo[e] * (EMOTIONS[e].posture.fist || 0), 0); if (fist > .01 && tg === HANDS.relaxed) h = blendHand(tg, HANDS.fist, fist * .8); this.hands[s] = blendHand(this.hands[s], h, damp(dt, 9)); const D = this.drift ||= { l: 1, r: 1 }; D[s] += ((tg.still ? 0 : 1) - D[s]) * damp(dt, 9); applyHand(p, P, s, this.hands[s], .03 * D[s] * no(.5, s === 'l' ? 0 : 3) + .10 * wr); }       // still: fingers that lie on something do not drift this.track?.fingers(p);
    this.temper(dt, p, 1); this.spring(dt); return p;
  }
  // The collarbones follow the arms: low while an arm hangs, up when it reaches over the head. Where a hand is led to a place, the arm of the frame before tells. Whoever leans on his hands has his shoulders where the movement put them (act.hands)
  girdle(dt, p) { const r = this.rig, G = this.lifts ||= {}, H = this.bears = (this.bears || 0) + ((this.act?.hands ? 1 : 0) - (this.bears || 0)) * damp(dt, 7); r.fk(p); for (const s of 'lr') { let e = lifted(r, s); if (this.lift) e += (this.lift[s] - e) * this.reachW[s]; G[s] = G[s] === undefined ? e : G[s] + (e - G[s]) * damp(dt, 14); const g = girdleAt(G[s]), own = Math.max(0, p[r.P[s + '_clavicle_ry']]); shrug(r, p, s, (g > 0 ? Math.max(0, g - own) : g) * (1 - H)); } }
  // No joint turns faster than a body can. The recordings stay below 12 rad/s in the knees and 7 in the arms; whatever asks for more is a leap: an arm that has to be somewhere
  // else at once, a camera that lost sight of somebody. Then the limb travels there, and clothes and hair can follow. Radians and, for the hips, decimetres per second.
  // Trunk and legs come first (part 0), before the feet are placed: a planted foot has to stay where it is, whatever that asks of the knee. Arms and fingers come last (part 1)
  temper(dt, p, part) {
    const v = this.haste, k = this.track ? 2.2 : 1, L = this.shown ||= p.slice(0, 136), arm = this.arms ||= Uint8Array.from({ length: 136 }, (_, i) => +/thumb|index|middle|ring|pinky|clav|uparm|elbow|lowarm|wrist/.test(this.rig.params[i] || '')); for (let i = 0; i < 136; i++) { if (arm[i] !== part) continue; const d = p[i] - L[i], m = v[i] * k * dt; if (d > m) p[i] = L[i] + m; else if (d < -m) p[i] = L[i] - m; L[i] = p[i]; }
  }
  // Legs of another length. Whatever remembers how high the hips were counts in the new length from now on (poses: what the page has put aside). Otherwise whoever has just become smaller would hang in the
  // air, and a movement that begins in that moment would take the difference for a fall
  build(leg, fix, poses = []) {
    const q = leg / 84.03 / this.scale, was = this.hipFix || 0, F = this.flow; this.legLen = leg; this.scale = leg / 84.03; this.hipFix = fix; if (q === 1 && fix === was) return false; this.lastHip = this.high = null;
    for (const p of [this.shown, F?.on, F?.raw, ...poses]) if (p) { p[0] *= q; p[1] = ((p[1] * 10 + HIP - was) * q + fix - HIP) / 10; p[2] *= q; } if (F) for (const o of [F.v, F.e, F.ev]) for (let i = 0; i < 3; i++) o[i] *= q; return true;
  }
  // the body has another shape now
  refit(p) { this.girth = this.laid = null; const U = this.user?.p; if (U) U.renew(this.atEase(p), this.touch?.()); }
  // how a hand of this body lies on the floor (floor.js), worked out when it is first needed
  onFloor(s) { return (this.laid ||= this.lay?.())?.[s]; }
  // how far the inner side of a leg stands out from its bone at the height of a point c in the frame of the body: { at: the place on the bone, r }
  legAt(s, c) { const G = this.girth ||= this.inner?.(); if (!G) return null; const [h, k, a] = ['_upleg', '_lowleg', '_foot'].map(n => this.J(s + n)), up = c[1] > k[1], [A, B, L] = up ? [h, k, G[s].upleg] : [k, a, G[s].lowleg], d = A.map((v, i) => B[i] - v), u = clamp(d.reduce((e, v, i) => e + v * (c[i] - A[i]), 0) / d.reduce((e, v) => e + v * v, 0), 0, 1), f = u * (L.length - 1), i = Math.min(L.length - 2, Math.floor(f)); return { at: A.map((v, i) => v + d[i] * u), r: lerp(L[i], L[i + 1], f - i) }; }
  // somebody of this build who stands at ease: what a posed body tends to
  atEase(p) { const q = this.sample('stance', 0, new Float32Array(this.np)), o = new Float32Array(204); o.set(p.subarray(136), 136); for (let i = 0; i < this.np; i++) o[this.map[i]] = q[i]; o[1] = (o[1] * 10 + HIP) * this.scale / 10 - HIP / 10 + this.hipFix / 10; for (const s of 'lr') { const P = this.rig.P; for (const n of ['_clavicle_ry', '_clavicle_rz', '_uparm_twist', '_uparm_ry', '_uparm_rz', '_elbow_bend', '_lowarm_twist']) o[P[s + n]] = this.shown?.[P[s + n]] ?? o[P[s + n]]; } return o; }
  // goes on from this pose, whatever put the body into it
  resume(p) { this.flow = null; this.runOn(0, p, this); this.shown = p.slice(0, 136); this.ran = this; }
  lookAt(dt, p, face) {
    const r = this.rig, P = r.P, k = this.scale; let yaw = 0, pit = 0; const A = this.act; r.fk(p); const c = r.J.c_head, eye = this.J('c_head'); eye[1] += 8.8; eye[2] += 7;
    const j = c * 4, [x, y, z, w] = r.q.subarray(j, j + 4), h0 = this.h0 ||= (() => { const q = new Float32Array(204), a = r.q.slice(j, j + 4); return null; })();
    // facing of the animated head in the body frame
    const e = this.restHead, m = [w * -e[0] + x * e[3] + y * -e[2] - z * -e[1], w * -e[1] - x * -e[2] + y * e[3] + z * -e[0], w * -e[2] + x * -e[1] - y * -e[0] + z * e[3], w * e[3] - x * -e[0] - y * -e[1] - z * -e[2]], f = [2 * (m[0] * m[2] + m[3] * m[1]), 2 * (m[1] * m[2] - m[3] * m[0]), 1 - 2 * (m[0] * m[0] + m[1] * m[1])], facing = [Math.atan2(f[0], f[2]), Math.asin(clamp(f[1], -1, 1))]; let [hy, hp] = facing;
    const L = this.look; let seen = 0; if (L) { const t = this.toLocal(L), d = [t[0] - eye[0], t[1] - eye[1], t[2] - eye[2]]; yaw = Math.atan2(d[0], d[2]); pit = Math.atan2(d[1], Math.hypot(d[0], d[2])); seen = Math.abs(yaw) < 1.75 ? 1 : 0; }
    const wLook = seen * (A?.def.look ?? 1) * (1 - (this.track?.headW || 0)); if (!wLook) { yaw = hy; pit = hp * .7; }
    // the eyes jump first, the head follows on a critically damped spring and stops a little short
    const tx = clamp((yaw - hy) * .78 * (wLook || .0), -1.15, 1.15), ty = clamp((pit - hp) * .55 * (wLook || .0), -.45, .45); for (const [i, t] of [[0, tx], [1, ty]]) { const kf = 34, g = this.headAim[i] - t; this.headV[i] += (-kf * g - 2 * Math.sqrt(kf) * this.headV[i]) * dt; this.headAim[i] += this.headV[i] * dt; }
    const hs = this.hs, sg = (n, a) => hs[n][a] || 1; const ay = this.headAim[0], ap = -this.headAim[1]; const add = (n, v) => { const i = P[n]; p[i] = clamp(p[i] + v, r.lim[i * 2], r.lim[i * 2 + 1]); };
    add('spine_twist1', ay * .16 / sg('spine_twist1', 1)); add('neck_twist', ay * .42 / sg('neck_twist', 1)); add('head_twist', ay * .42 / sg('head_twist', 1)); add('neck_bend', ap * .45 / sg('neck_bend', 0)); add('head_bend', ap * .55 / sg('head_bend', 0));
    // The head rides on the trunk as on a gimbal. What it does is a soft copy of what the trunk asks of it (KEEP): quick rocking and jolts end in the neck, slow turns and bends arrive a little later, and nothing has a stop it could
    // hit. And it nods against its own rise and fall, so that eyes keep pointing at one spot ahead: walking, the chin goes down half a degree for every centimetre up (Pozzo et al. 1990, Hirasaki et al. 1999).
    // Somebody whose face points at the floor or at the sky has no left and right that could be kept
    { const rl = Math.asin(clamp(2 * (m[0] * m[1] + m[3] * m[2]), -1, 1)), now = [hy, hp, rl], busy = A ? A.w * (1 - (A.def.look ?? 1)) : 0, free = 1 - (this.track?.headW || 0), g = glide(this.grasp ||= { x: STILL, v: 0 }, STILL * free * (1 - .6 * busy), 9, dt) * S((.97 - Math.abs(f[1])) * 2.5), K = this.calm ||= now.map(x => ({ x, v: 0 })), U = this.high ||= { x: eye[1], v: 0 };
      const up = clamp((eye[1] - glide(U, eye[1], 2.2, dt)) / k, -4, 4) * free * Math.min(1, this.amp.x * 1.4), o = now.map((v, i) => { const c = K[i]; if (i === 0 || i === 2) { while (v - c.x > Math.PI) c.x += 2 * Math.PI; while (c.x - v > Math.PI) c.x -= 2 * Math.PI; } const d = (glide(c, v, KEEP, dt) - v) * g; return .5 * Math.tanh(d / .5); }); o[1] -= up / lerp(AHEAD, 2 * AHEAD, this.runs);
      for (const [n, c, i, w] of [['neck_twist', 1, 0, .5], ['head_twist', 1, 0, .5], ['neck_bend', 0, 1, -.5], ['head_bend', 0, 1, -.5], ['neck_lean', 2, 2, .55], ['head_lean', 2, 2, .45]]) add(n, o[i] * w / sg(n, c)); hy += o[0]; hp += o[1]; if (!wLook) { yaw = hy; pit = hp * .7; } }
    // a glance: the eyes alone go somewhere else
    if (this.glance) { const t = this.toLocal(this.glance), d = [t[0] - eye[0], t[1] - eye[1], t[2] - eye[2]]; yaw = Math.atan2(d[0], d[2]); pit = Math.atan2(d[1], Math.hypot(d[0], d[2])); }
    this.gaze = [clamp(yaw - hy - ay, -.70, .70), clamp(pit - hp + ap, -.50, .42)];
  }
  // A hand goes after its target: where that leaps, from the mug in the hand to a spot on the floor, the hand travels. In the body's own frame, so that walking costs nothing
  follow(s, dt, tip, fw, pa) {
    const A = this.aim[s]; if (!A) return this.aim[s] = { tip, fw, pa }; const e = Math.min(1, dt * 22), d = tip.map((v, i) => (v - A.tip[i]) * e), l = Math.hypot(...d), m = Math.min(1, 230 * dt / (l || 1)), t = damp(dt, 13), to = (a, b) => a && b ? nrm(a.map((v, i) => v + (b[i] - v) * t)) : b; A.tip = A.tip.map((v, i) => v + d[i] * m); A.fw = to(A.fw, fw); A.pa = to(A.pa, pa); return A;
  }
  // reach targets: { pos:[x,y,z] world, fwd, palm (world directions, optional), hand: pose name or pose, w }. firm: a hand that lies on the floor gives way neither to a stretched arm nor to the pose it had: a degree of tilt lifts the finger tips by 3 mm. Where the forearm cannot turn any further, the fingers point a little elsewhere instead
  solveHands(dt, p, A) {
    const r = this.rig; for (const s of 'lr') {
      const T = this.reach[s]; this.reachW[s] += ((T ? T.w ?? 1 : 0) - this.reachW[s]) * damp(dt, T?.rate || 9); if (T) this.lastReach ||= {}, this.lastReach[s] = T; const Q = T || this.lastReach?.[s], w = this.reachW[s]; if (!Q || w < .004) { this.aim[s] = null; continue; }
      const c = this.arm[s], jw = r.J[s + '_wrist'] * 3, jm = r.J[s + '_middle1'] * 3, ji = r.J[s + '_index1'] * 3, jp = r.J[s + '_pinky1'] * 3, t = r.t, rot = v => { const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); return [v[0] * cs - v[2] * sn, v[1], v[0] * sn + v[2] * cs]; }, { tip, fw, pa } = this.follow(s, dt, this.toLocal(Q.pos), Q.fwd && rot(Q.fwd), Q.palm && rot(Q.palm)), a0 = [t[jw], t[jw + 1], t[jw + 2]], grab = Q.at ?? 0;
      const f0 = nrm([t[jm] - t[jw], t[jm + 1] - t[jw + 1], t[jm + 2] - t[jw + 2]]), n0 = palmN(t, jw, ji, jp, s), tf = fw && nrm(f0.map((v, i) => lerp(v, fw[i], w))), tn = pa && nrm(n0.map((v, i) => lerp(v, pa[i], w)));
      const now = [0, 1, 2].map(i => a0[i] + (t[jm + i] - a0[i]) * grab + n0[i] * (Q.off || 0)), goal = [0, 1, 2].map(i => lerp(now[i], tip[i], Q.firm ? w ** 3 : w));       // on its way to the floor a hand first turns and then goes there: pulled down before the shoulders follow, the arm would be straight
      // The last centimetre of an arm costs the elbow half a right angle: like a leg it never quite gets there, or the elbow would snap straight (feet.js). For a hand on its way to the floor (firm) that ends as it arrives: there it has to be exactly where the floor is
      { const js = r.J[s + '_uparm'] * 3, je = r.J[s + '_lowarm'] * 3, at = j => [t[j], t[j + 1], t[j + 2]], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), S0 = at(js), L = gap(S0, at(je)) + gap(at(je), a0), hand = gap(a0, at(jm)), wr = goal.map((v, i) => v - (tf || f0)[i] * hand * grab - (tn || n0)[i] * (Q.off || 0)), d = gap(wr, S0), over = d - L + STRETCH; if (over > 0) { const e = (d - (L - STRETCH * Math.exp(-over / STRETCH))) * (Q.firm ? 1 - w ** 6 : w) / d; for (let i = 0; i < 3; i++) goal[i] += (S0[i] - wr[i]) * e; } }
      // From where the arm was a frame ago, or from the animated pose, whichever comes closer. It only changes its mind for a much better answer, and never at once if the goal asks for calm (steady). An arm that carries (firm) has no choice: it goes on from where it was
      const M = this.aim[s], calm = c.par.map(i => p[i]), res = R => { const f = nrm([t[jm] - t[jw], t[jm + 1] - t[jw + 1], t[jm + 2] - t[jw + 2]]), n = palmN(t, jw, ji, jp, s); for (let i = 0; i < 3; i++) R[i] = goal[i] - (t[jw + i] + (t[jm + i] - t[jw + i]) * grab + n[i] * (Q.off || 0)); let k = 3; if (tf) for (let i = 0; i < 3; i++) R[k++] = (tf[i] - f[i]) * (Q.firm ? lerp(9, i === 1 ? 25 : 3, w) : 9); if (tn) for (let i = 0; i < 3; i++) R[k++] = (tn[i] - n[i]) * (Q.firm ? lerp(7, 25, w) : 7); return k; };
      // A hand that leaves the floor (away): the movement takes it along, and what this body needed on the floor dies away. Looking on for a floor that is no longer below would throw the arm about
      if (Q.away && M.off) { c.par.forEach((_, k) => c.set(p, k, calm[k] + M.off[k] * w)); c.fk(); continue; }
      if (Q.firm) { const L = c.lim ||= r.lim.slice(), k = r.P[s + '_lowarm_twist'] * 2 + 1; L.set(r.lim); L[k] += GIVES * w; } else c.lim = null;
      const go = from => { c.par.forEach((i, k) => { const d = calm[k] - p[i]; if (d) { p[i] = calm[k]; for (const [q, v] of c.col[k]) r.jp[q] += v * d; } }); c.solve(p, res, { iters: Q.firm ? 14 : 8, wall: !!Q.firm, damp: .8, prior: Q.firm ? lerp(.8, .15, w) : .8, w: [30, 30, .6, .5, .5, .3, .6, 2, 2], from }); return { cost: c.cost, at: c.par.map(i => p[i]) }; };
      const was = Q.steady && M.off; let best = go(M.off && calm.map((v, k) => v + M.off[k])); if (M.off && best.cost > 4 && !Q.steady && !Q.firm) { const other = go(null); if (other.cost > best.cost * .6 - 1) go(best.at); else best = other; } M.off = c.par.map((i, k) => p[i] - calm[k]);
      if (was) { const e = damp(dt, 9); M.off = M.off.map((v, k) => was[k] + (v - was[k]) * e); c.par.forEach((_, k) => c.set(p, k, calm[k] + M.off[k])); c.fk(); }       // calm: what is new is taken over little by little
    }
  }
  spring(dt) { // cloth hems lag behind the hips
    const h = this.toWorld(this.J('c_spine0')); if (!this.lastHip) this.lastHip = h; const v = h.map((x, i) => (x - this.lastHip[i]) / Math.max(dt, 1e-3)); this.lastHip = h; this.hv ||= v; const a = v.map((x, i) => clamp((x - this.hv[i]) / Math.max(dt, 1e-3), -2500, 2500)); this.hv = v; const c = Math.cos(this.yaw), s = Math.sin(this.yaw), l = [a[0] * c - a[2] * s, a[1], a[0] * s + a[2] * c];
    for (let i = 0; i < 3; i++) { this.swayV[i] += (-l[i] * .055 * (i === 1 ? .4 : 1) - 130 * this.sway[i] - 9 * this.swayV[i]) * Math.min(dt, .03); this.sway[i] = clamp(this.sway[i] + this.swayV[i] * Math.min(dt, .03), -1.6, 1.6); } }
}
const qrot = ([x, y, z, w], v) => { const a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2]; return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)]; };
const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const palmN = (t, jw, ji, jp, s) => { const u = [t[ji] - t[jw], t[ji + 1] - t[jw + 1], t[ji + 2] - t[jw + 2]], v = [t[jp] - t[jw], t[jp + 1] - t[jw + 1], t[jp + 2] - t[jw + 2]], n = nrm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); return s === 'l' ? n.map(x => -x) : n; };
