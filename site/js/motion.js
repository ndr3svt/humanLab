// Movement: phase-matched gait blending, world-space foot locks, stepping, balance, look-at and actions.
// Clips are retargeted CMU motion capture; ground is y = 0 of the scene plus whatever ground(x, z) returns.
import { Chain, LEG, ARM } from './ik.js';
import { HANDS, blendHand, applyHand } from './hands.js';
import { EMOTIONS } from './face.js';
import { girdleAt, lifted, shrug } from './posture.js';
import { Poser } from './pose.js';
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (dt, r) => 1 - Math.exp(-dt * r), lerp = (a, b, t) => a + (b - a) * t;
const STILL = .75;      // how much of the trunk's rocking the neck takes out
export const ANKLE = 7.39, BALL = 2.08, HIP = 87.9;
const UP = n => /^(spine|neck|head|[lr]_(clav|uparm|elbow|lowarm|wrist|thumb|index|middle|ring|pinky))/.test(n);
export class Motion {
  constructor(rig, d) { this.thick = 2.12;
    this.rig = rig; this.d = d; this.clips = d.meta.clips; this.np = d.meta.params.length; this.map = d.meta.params; this.names = this.map.map(i => rig.params[i]);
    this.upper = this.names.map(n => UP(n) ? 1 : 0); this.armR = this.names.map(n => /^r_(clav|uparm|elbow|lowarm|wrist)/.test(n) ? 1 : 0); this.legs = this.names.map(n => UP(n) ? 0 : 1);
    this.leg = { l: new Chain(rig, ...LEG('l')), r: new Chain(rig, ...LEG('r')) }; this.arm = { l: new Chain(rig, ...ARM('l')), r: new Chain(rig, ...ARM('r')) };
    this.pos = { x: 0, y: 0, z: 0 }; this.yaw = 0; this.speed = 0; this.phase = .95; this.dir = null; this.want = 0; this.q = new Float32Array(this.np); this.tmp = new Float32Array(this.np); this.t2 = new Float32Array(this.np);
    this.feet = { l: this.foot(), r: this.foot() }; this.ground = () => 0; this.groundY = 0; this.time = 0; this.scale = 1; this.emo = { neutral: 1 }; this.act = null; this.layers = []; this.handPose = { l: HANDS.relaxed, r: HANDS.relaxed }; this.hands = { l: HANDS.relaxed, r: HANDS.relaxed }; this.reach = { l: null, r: null }; this.reachW = { l: 0, r: 0 }; this.aim = { l: null, r: null }; this.look = null; this.gaze = [0, 0]; this.headAim = [0, 0]; this.headV = [0, 0]; this.lean = [0, 0]; this.vel = [0, 0]; this.sway = [0, 0, 0]; this.swayV = [0, 0, 0]; this.lastHip = null; this.fidget = 1; this.poseUser = null; this.airborne = 0; this.armOut = .07; this.palmIn = -.5;
    this.headSigns();
  }
  foot() { return { on: [false, false], lock: [[0, 0], [0, 0]], off: [[0, 0], [0, 0]], yawL: 0, step: null, h: 0, vis: 1 }; }
  // somebody who just stands there, arms held out by w. body: the parameters that carry the proportions
  standing(body, w) { const p = new Float32Array(204), P = this.rig.P, q = this.sample('stance', 0, new Float32Array(this.np)); for (let i = 136; i < 204; i++) p[i] = body[i]; for (let i = 0; i < this.np; i++) p[this.map[i]] = q[i]; for (const s of 'lr') { p[P[s + '_lowarm_twist']] += this.palmIn; p[P[s + '_uparm_rz']] -= .07; p[P[s + '_uparm_ry']] += w - .025; p[P[s + '_clavicle_ry']] += .012; applyHand(p, P, s, HANDS.relaxed, 0); } this.rig.fk(p); for (const s of 'lr') shrug(this.rig, p, s, girdleAt(lifted(this.rig, s))); return p; }
  // --- clip sampling (frames are 30 per second)
  // a smooth curve through the frames (Catmull-Rom): straight lines between them would give every joint a small knock thirty times a second
  sample(name, f, out) {
    const c = this.clips[name], { q, s } = this.d, n = this.np, a = Math.floor(f), t = f - a, at = i => (c.start + (c.loop ? ((i % c.n) + c.n) % c.n : clamp(i, 0, c.n - 1))) * n, A = at(a - 1), B = at(a), C = at(a + 1), D = at(a + 2), t2 = t * t, t3 = t2 * t, wa = (-t3 + 2 * t2 - t) / 2, wb = (3 * t3 - 5 * t2 + 2) / 2, wc = (-3 * t3 + 4 * t2 + t) / 2, wd = (t3 - t2) / 2;
    for (let i = 0; i < n; i++) out[i] = (q[A + i] * wa + q[B + i] * wb + q[C + i] * wc + q[D + i] * wd) * s[i];
    if (c.lift) { const L = c.lift, k = L[A / n - c.start] * wa + L[B / n - c.start] * wb + L[C / n - c.start] * wc + L[D / n - c.start] * wd, T = this.tip; out[T[0]] += k * T[1]; out[T[2]] += k * T[3]; } return out;
  }
  con(name, f) { const c = this.clips[name]; let a = Math.round(f); a = c.loop ? ((a % c.n) + c.n) % c.n : clamp(a, 0, c.n - 1); const o = (c.start + a) * 4; return this.d.con.subarray(o, o + 4); }
  headSigns() { // how each neck parameter turns the face, measured once on the rig
    const r = this.rig, p = new Float32Array(204), dir = () => { r.fk(p); const j = r.J.c_head * 4, [x, y, z, w] = r.q.subarray(j, j + 4); return [x, y, z, w]; }, a = dir(), inv = [-a[0], -a[1], -a[2], a[3]], mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    this.hs = {}; for (const n of ['neck_twist', 'neck_lean', 'neck_bend', 'head_twist', 'head_lean', 'head_bend', 'spine_twist1', 'spine_bend1', 'spine_bend0', 'spine_lean0', 'spine_lean1', 'spine_twist0']) { p.fill(0); p[r.P[n]] = .1; const b = mul(dir(), inv); this.hs[n] = [b[0] * 20, b[1] * 20, b[2] * 20]; } p.fill(0); r.fk(p);
    // Whoever was recorded held the chin up by a hand's breadth. People at ease look straight ahead: what the head is tipped back in standing, running and in what starts from standing is taken out
    const nb = this.map.indexOf(r.P.neck_bend), hb = this.map.indexOf(r.P.head_bend), q = new Float32Array(this.np); this.tip = [nb, .5 / this.hs.neck_bend[0], hb, .5 / this.hs.head_bend[0]];
    for (const n of ['stance', 'run', 'squat', 'jump', 'armsup', 'sidebend', 'pushdown']) { const c = this.clips[n]; if (!c) continue; c.lift = null; const L = Float32Array.from({ length: c.n }, (_, f) => { this.sample(n, f, q); for (let i = 0; i < this.np; i++) p[this.map[i]] = q[i]; const m = mul(dir(), inv); return Math.max(0, Math.asin(clamp(2 * (m[1] * m[2] - m[3] * m[0]), -1, 1)) - .02) * .95; }); c.lift = L; } p.fill(0); r.fk(p); }
  setMove(dir, speed) { this.dir = dir && speed > 0 ? Math.atan2(dir[0], dir[1]) : null; this.want = speed || 0; }
  toWorld(v) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [v[0] * c + v[2] * s + this.pos.x, v[1] + this.pos.y, -v[0] * s + v[2] * c + this.pos.z]; }
  toLocal(v) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = v[0] - this.pos.x, z = v[2] - this.pos.z; return [x * c - z * s, v[1] - this.pos.y, x * s + z * c]; }
  teleport(x, z, yaw) { this.jumps = (this.jumps || 0) + 1; this.pos.x = x; this.pos.z = z; this.yaw = yaw; this.speed = 0; this.feet = { l: this.foot(), r: this.foot() }; this.lastHip = null; this.groundY = this.ground(x, z); this.feet.l.h = this.feet.r.h = this.groundY; }
  // six points under the shoe in the body frame: heel, ball and toe cap, inner and outer edge
  sole(s) { const r = this.rig, { t, q, s: sc } = r; if (!this.soleL) { const p = r.param.slice(), z = new Float32Array(204); r.fk(z); const h = this.thick, hb = h ? -19.5 : -18, tp = h ? -1.3 : 0; this.soleL = {}; this.toeSign = {}; for (const a of 'lr') { const m = a === 'l' ? 1 : -1, F = r.J[a + '_transversetarsal'], B = r.J[a + '_ball'], b = [t[B * 3], t[B * 3 + 1], t[B * 3 + 2]]; this.soleL[a] = [[F, -3.2, -h, hb], [F, 2.6, -h, hb], [F, -4.4, -h, -1], [F, 5.4, -h, -1], [B, -3.4, tp, 5.2], [B, 2.2, tp, 5.2]].map(([j, x, y, zz]) => { const v = [b[0] + m * x - t[j * 3], y - t[j * 3 + 1], b[2] + zz - t[j * 3 + 2]]; return [j, ...qrot([-q[j * 4], -q[j * 4 + 1], -q[j * 4 + 2], q[j * 4 + 3]], v).map(u => u / sc[j])]; });
      { const q = this.solePts(a), j = r.J[a + '_ball'] * 3; this.soleLen = Math.hypot((q[0][0] + q[1][0]) / 2 - t[j], (q[0][2] + q[1][2]) / 2 - t[j + 2]); }
      const y0 = this.solePts(a)[4][1], k = r.P[a + '_ball_bend']; z[k] = .2; r.fk(z); this.toeSign[a] = this.solePts(a)[4][1] > y0 ? 1 : -1; z[k] = 0; r.fk(z); } r.fk(p); } return this.solePts(s); }
  solePts(s) { const { t, q, s: sc } = this.rig; return this.soleL[s].map(([j, x, y, z]) => { const v = qrot([q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], [x * sc[j], y * sc[j], z * sc[j]]); return [v[0] + t[j * 3], v[1] + t[j * 3 + 1], v[2] + t[j * 3 + 2]]; }); }
  bendToe(p, s, a) { this.sole(s); const r = this.rig, k = r.P[s + '_ball_bend'], v = clamp(a * this.toeSign[s], r.lim[k * 2], r.lim[k * 2 + 1]), d = v - p[k]; p[k] = v; const { ptj, ptp, ptw } = r.d; for (let i = 0; i < ptj.length; i++) if (ptp[i] === k) { r.jp[ptj[i]] += ptw[i] * d; } r.joint(r.J[s + '_ball']); }
  J(n) { const j = this.rig.J[n] * 3, t = this.rig.t; return [t[j], t[j + 1], t[j + 2]]; }
  update(dt, p, face) {
    this.time += dt; const k = this.scale, rk = Math.sqrt(k), Vw = this.clips.walk.speed * rk, Vr = this.clips.run.speed * rk, A = this.act, B = A?.under || (A?.full ? A : null), full = B ? B.w : 0; let gait = 0;
    for (const n in this.emo) gait += this.emo[n] * EMOTIONS[n].gait.speed;
    // --- speed and heading
    const moving = this.dir !== null && !(B && B.def.root !== 'free'), tgt = moving ? this.want * gait : 0, acc = tgt > this.speed ? lerp(200, 270, S(this.speed / Vw - .8)) : lerp(250, 340, S(this.speed / Vw - .8)); const v0 = this.speed; let turnErr = 0; if (moving) turnErr = wrap(this.dir - this.yaw); const gate = moving ? Math.max(0, Math.cos(clamp(turnErr, -1.5, 1.5))) : 1;
    this.speed += clamp(tgt * (.25 + .75 * gate) - this.speed, -acc * dt, acc * dt); if (this.speed < .5 && !tgt) this.speed = 0;
    const rate = this.speed < 30 ? 3.6 : lerp(4.2, 2.6, S((this.speed - Vw) / (Vr - Vw))); let dy = 0; if (moving) dy = clamp(turnErr * Math.min(1, dt * 7), -rate * dt, rate * dt); this.yaw = wrap(this.yaw + dy);
    if (this.align) { const g = this.align, e = damp(dt, 5); this.pos.x += (g.x - this.pos.x) * e; this.pos.z += (g.z - this.pos.z) * e; const d = wrap(g.yaw - this.yaw); this.yaw = wrap(this.yaw + clamp(d, -3.2 * dt, 3.2 * dt)); dy = clamp(d, -3.2 * dt, 3.2 * dt); }
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt; if (this.bounds) this.bounds(this.pos);
    const ax = (this.speed - v0) / Math.max(dt, 1e-3), lat = this.speed * dy / Math.max(dt, 1e-3), le = damp(dt, 6); this.lean[0] += (clamp(ax / 340, -1, 1) - this.lean[0]) * le; this.lean[1] += (clamp(lat / 700, -1, 1) - this.lean[1]) * le;
    // --- gait: blend by speed, advance phase so that stride length matches ground speed. Short legs take shorter steps in quicker time, as a short pendulum does. Whoever walks slowly takes
    // small steps, whoever hurries longer ones, and between two and two and a half metres a second everybody starts to run
    const v = this.speed, W = this.clips.walk, Rn = this.clips.run, a = v > 0 ? Math.min(1.16, Math.pow(v / Vw, v < Vw ? .55 : .5)) : 0, ar = clamp(Math.sqrt(v / Vr), .72, 1.1), wr = S((v - Vw * 1.42) / (Vw * .34)), sw = W.speed * W.n / W.fps * k * a, sr = Rn.speed * Rn.n / Rn.fps * k * ar, stride = lerp(sw, sr, wr); if (v > 0 && v0 === 0) this.phase = this.feet.l.off ? .93 : .43; if (v > 1) this.phase = (this.phase + v * dt / Math.max(20, stride)) % 1;
    const q = this.q, tmp = this.tmp, n = this.np; this.sample('stance', 0, q); const base = this.base ||= q.slice(), ga = lerp(a, ar, wr);
    if (a > .001) { this.sample('walk', this.phase * W.n, tmp); if (wr > .001) { this.sample('run', this.phase * Rn.n, this.t2); for (let i = 0; i < n; i++) tmp[i] += (this.t2[i] - tmp[i]) * wr; } for (let i = 0; i < n; i++) q[i] += (tmp[i] - q[i]) * ga; }
    this.gaitNow = v < 8 || full > .5 ? null : { clip: wr > .5 ? 'run' : 'walk', stride }; let con; if (v < 8) con = [1, 1, 1, 1]; else { con = wr > .5 ? this.con('run', this.phase * Rn.n) : this.con('walk', this.phase * W.n); }
    // --- actions on top (whole body, upper body or right arm)
    this.own = S(ga * 1.6) * (W.solved ? 1 : 0); this.airborne = 0; const lay = (a, m) => { if (!a.clip) return; this.sample(a.clip, a.frame, tmp); for (let i = 0; i < n; i++) { const g = m ? m[i] * a.w : a.w; if (g) q[i] += (tmp[i] - q[i]) * g; } }; if (A?.under) lay(A.under); if (A) lay(A, A.def.mask === 'arm' ? this.armR : A.def.mask === 'upper' ? this.upper : null);
    if (B?.clip) this.own += ((this.clips[B.clip].solved ? 1 : 0) - this.own) * B.w; if (B && B.w > .5 && B.clip) { con = this.con(B.clip, B.frame); if (!con[0] && !con[1] && !con[2] && !con[3]) this.airborne = 1; }
    for (let i = 0; i < n; i++) p[this.map[i]] = q[i];
    // stature: the clips were made for 88 cm hips
    const P = this.rig.P, kn = Math.max(0, 1 - a) * (1 - full); p[0] *= k; p[2] *= k; p[1] = (p[1] * 10 + HIP) * k / 10 - HIP / 10 + this.hipFix / 10; 
    // posture of the current mood, breathing, weight shift, lean into starts, stops and turns
    const T = this.time, calm = 1 - .75 * wr, X = this.strain || 0, br = Math.sin(this.breath = (this.breath || 0) + dt * (1.5 + 1.2 * wr + 2.6 * X)) * (.8 + .8 * wr + 1.0 * X); this.air = br; for (const nm in this.emo) { const e = this.emo[nm]; if (e > .002) { const o = EMOTIONS[nm].posture; for (const x in o) { if (x === 'clav') { p[P.l_clavicle_ry] += o[x] * e; p[P.r_clavicle_ry] += o[x] * e; } else if (x === 'arm') { p[P.l_elbow_bend] += o[x] * e * 1.6; p[P.r_elbow_bend] += o[x] * e * 1.6; } else if (x in P) p[P[x]] += o[x] * e; } } }
    p[P.l_lowarm_twist] += this.palmIn * kn; p[P.r_lowarm_twist] += this.palmIn * kn; p[1] += .11 * kn; p[P.l_uparm_rz] -= .07 * kn; p[P.r_uparm_rz] -= .07 * kn; p[P.l_uparm_ry] -= .025 * kn; p[P.r_uparm_ry] -= .025 * kn; p[P.spine_bend1] += -.010 * br; p[P.l_uparm_rz] += this.armOut * a * (1 - full); p[P.r_uparm_rz] += this.armOut * a * (1 - full); { const w = (this.wide || 0) * (1 - .4 * full) * (1 - wr); p[P.l_uparm_ry] += w; p[P.r_uparm_ry] += w; } p[P.l_clavicle_ry] += .012 + .012 * br; p[P.r_clavicle_ry] += .012 + .012 * br; p[P.neck_bend] += .006 * br;
    const no = (f, o) => Math.sin(T * f + o) * .6 + Math.sin(T * f * 1.618 + o * 2.1) * .4, id = kn * this.fidget * (1 - (this.rest || 0)); const sh = id * (S(.5 + 1.1 * no(.21, 1)) * 2 - 1); p[0] += sh * .24; p[2] += id * no(.33, 4) * .05; p[1] -= Math.abs(sh) * .03;
    p[P.spine_lean0] += -sh * .030 * Math.sign(this.hs.spine_lean0[2] || 1) * -1; p[P.spine_twist1] += id * no(.17, 2) * .030; p[P.l_uparm_ry] += id * no(.41, 3) * .012; p[P.r_uparm_ry] += id * no(.37, 6) * .012; p[P.l_elbow_bend] += id * no(.29, 5) * .02; p[P.r_elbow_bend] += id * no(.31, 7) * .02;
    const mv = 1 - full; p[P.spine_bend0] += this.lean[0] * .12 * mv; p[4 - 1] += 0; const rl = this.lean[1] * .14 * mv; p[P.spine_lean0] += rl * Math.sign(this.hs.spine_lean0[2] || 1) * -1; p[P.spine_twist1] += clamp(dy / Math.max(dt, .001) * .045, -.22, .22) * Math.sign(this.hs.spine_twist1[1] || 1) * mv;
    if (A && A.def.pose) A.def.pose(A, p, this, dt);
    // One movement runs into the next: what the pose would leap by at the change is added to the new one and fades out
    { const L = this.was ||= p.slice(0, 136), E = this.ease ||= new Float32Array(136); if (this.ran !== A) { this.ran = A; this.easeT = 0; for (let i = 0; i < 136; i++) E[i] = L[i] - p[i]; } const e = 1 - S((this.easeT = (this.easeT ?? 9) + dt) / .42); if (e > 0) for (let i = 0; i < 136; i++) p[i] += E[i] * e; L.set(p.subarray(0, 136)); }
    this.pre?.(p, dt); if (this.track) con = this.track.apply(p, this) || con;
    this.girdle(dt, p); this.lookAt(dt, p, face); this.temper(dt, p, 0);
    this.rig.fk(p); this.solveFeet(dt, p, con); this.solveHands(dt, p, A); this.lift = { l: lifted(this.rig, 'l'), r: lifted(this.rig, 'r') };
    // somebody poses this body by hand (pose.js): that pose takes over within a moment, and gives way as softly when it is over
    { const U = this.user; if (U && !U.p) U.p = new Poser(this, this.touch?.()).begin(p, this.atEase(p)); if (U) { this.posed = U.p; U.p.step(dt, this.shown); } this.held = clamp((this.held || 0) + (U ? dt / .25 : -dt / .8), 0, 1); if (this.held > 0 && this.posed) { const e = S(this.held), q = this.posed.sol; for (const i of this.posed.par) p[i] += (q[i] - p[i]) * e; this.rig.fk(p); if (U) { const g = U.p.gaze || (this.look && this.toLocal(this.look)); this.gaze = g ? U.p.glance(g, !!U.p.gaze) : [0, 0]; } } else this.posed = null; }
    // fingers: relaxed drift plus the requested pose
    for (const s of 'lr') { const tg = this.user?.p?.palm[s] > .5 ? HANDS.flat : this.reach[s]?.hand ? HANDS[this.reach[s].hand] : this.handPose[s]; let h = tg; const fist = Object.keys(this.emo).reduce((x, e) => x + this.emo[e] * (EMOTIONS[e].posture.fist || 0), 0); if (fist > .01 && tg === HANDS.relaxed) h = blendHand(tg, HANDS.fist, fist * .8); this.hands[s] = blendHand(this.hands[s], h, damp(dt, 9)); applyHand(p, P, s, this.hands[s], .03 * no(.5, s === 'l' ? 0 : 3) + .10 * wr); } this.track?.fingers(p);
    this.temper(dt, p, 1); this.spring(dt); return p;
  }
  // The collarbones follow the arms: low while an arm hangs, up when it reaches over the head. Where a hand is led to a place, the arm of the frame before tells
  girdle(dt, p) { const r = this.rig, G = this.lifts ||= {}; r.fk(p); for (const s of 'lr') { let e = lifted(r, s); if (this.lift) e += (this.lift[s] - e) * this.reachW[s]; G[s] = G[s] === undefined ? e : G[s] + (e - G[s]) * damp(dt, 14); const g = girdleAt(G[s]), own = Math.max(0, p[r.P[s + '_clavicle_ry']]); shrug(r, p, s, g > 0 ? Math.max(0, g - own) : g); } }
  // No joint turns faster than a body can. The recordings stay below 12 rad/s in the knees and 7 in the arms; whatever asks for more is a leap: an arm that has to be somewhere
  // else at once, a camera that lost sight of somebody. Then the limb travels there, and clothes and hair can follow. Radians and, for the hips, decimetres per second.
  // Trunk and legs come first (part 0), before the feet are placed: a planted foot has to stay where it is, whatever that asks of the knee. Arms and fingers come last (part 1)
  temper(dt, p, part) {
    const v = this.haste ||= Float32Array.from({ length: 136 }, (_, i) => { const n = this.rig.params[i] || ''; return i < 3 ? 32 : /upleg|knee|lowleg|foot|ball|talo|sub|transv/.test(n) ? 15 : /thumb|index|middle|ring|pinky/.test(n) ? 26 : /clav|uparm|elbow|lowarm|wrist/.test(n) ? 11 : 8; }), k = this.track ? 2.2 : 1, L = this.shown ||= p.slice(0, 136), arm = this.arms ||= Uint8Array.from({ length: 136 }, (_, i) => +/thumb|index|middle|ring|pinky|clav|uparm|elbow|lowarm|wrist/.test(this.rig.params[i] || '')); for (let i = 0; i < 136; i++) { if (arm[i] !== part) continue; const d = p[i] - L[i], m = v[i] * k * dt; if (d > m) p[i] = L[i] + m; else if (d < -m) p[i] = L[i] - m; L[i] = p[i]; }
  }
  // the body has another shape now
  refit(p) { const U = this.user?.p; if (U) U.renew(this.atEase(p), this.touch?.()); }
  // somebody of this build who stands at ease: what a posed body tends to
  atEase(p) { const q = this.sample('stance', 0, new Float32Array(this.np)), o = new Float32Array(204); o.set(p.subarray(136), 136); for (let i = 0; i < this.np; i++) o[this.map[i]] = q[i]; o[1] = (o[1] * 10 + HIP) * this.scale / 10 - HIP / 10 + this.hipFix / 10; for (const s of 'lr') { const P = this.rig.P; for (const n of ['_clavicle_ry', '_clavicle_rz', '_uparm_twist', '_uparm_ry', '_uparm_rz', '_elbow_bend', '_lowarm_twist']) o[P[s + n]] = this.shown?.[P[s + n]] ?? o[P[s + n]]; } return o; }
  // goes on from this pose, whatever put the body into it
  resume(p) { this.was = p.slice(0, 136); this.shown = p.slice(0, 136); this.ran = this; }
  lookAt(dt, p, face) {
    const r = this.rig, P = r.P; let yaw = 0, pit = 0; const A = this.act; r.fk(p); const c = r.J.c_head, eye = this.J('c_head'); eye[1] += 8.8; eye[2] += 7;
    const j = c * 4, [x, y, z, w] = r.q.subarray(j, j + 4), h0 = this.h0 ||= (() => { const q = new Float32Array(204), a = r.q.slice(j, j + 4); return null; })();
    // facing of the animated head in the body frame
    const e = this.restHead, m = [w * -e[0] + x * e[3] + y * -e[2] - z * -e[1], w * -e[1] - x * -e[2] + y * e[3] + z * -e[0], w * -e[2] + x * -e[1] - y * -e[0] + z * e[3], w * e[3] - x * -e[0] - y * -e[1] - z * -e[2]], f = [2 * (m[0] * m[2] + m[3] * m[1]), 2 * (m[1] * m[2] - m[3] * m[0]), 1 - 2 * (m[0] * m[0] + m[1] * m[1])], facing = [Math.atan2(f[0], f[2]), Math.asin(clamp(f[1], -1, 1))]; let [hy, hp] = facing;
    const L = this.look; let seen = 0; if (L) { const t = this.toLocal(L), d = [t[0] - eye[0], t[1] - eye[1], t[2] - eye[2]]; yaw = Math.atan2(d[0], d[2]); pit = Math.atan2(d[1], Math.hypot(d[0], d[2])); seen = Math.abs(yaw) < 1.75 ? 1 : 0; }
    const wLook = seen * (A?.def.look ?? 1) * (1 - (this.track?.headW || 0)); if (!wLook) { yaw = hy; pit = hp * .7; }
    // the eyes jump first, the head follows on a critically damped spring and stops a little short
    const tx = clamp((yaw - hy) * .78 * (wLook || .0), -1.15, 1.15), ty = clamp((pit - hp) * .55 * (wLook || .0), -.45, .45); for (const [i, t] of [[0, tx], [1, ty]]) { const kf = 34, g = this.headAim[i] - t; this.headV[i] += (-kf * g - 2 * Math.sqrt(kf) * this.headV[i]) * dt; this.headAim[i] += this.headV[i] * dt; }
    const hs = this.hs, sg = (n, a) => hs[n][a] || 1; const ay = this.headAim[0], ap = -this.headAim[1]; const add = (n, v) => { const i = P[n]; p[i] = clamp(p[i] + v, r.lim[i * 2], r.lim[i * 2 + 1]); };
    add('spine_twist1', ay * .16 / sg('spine_twist1', 1)); add('neck_twist', ay * .42 / sg('neck_twist', 1)); add('head_twist', ay * .42 / sg('head_twist', 1)); add('neck_bend', ap * .45 / sg('neck_bend', 0)); add('head_bend', ap * .55 / sg('head_bend', 0));
    // Whoever walks carries the head still on a trunk that rocks: the neck takes out most of what is quick, slow turns and bends stay (as in Pozzo et al. 1990)
    { const rl = Math.asin(clamp(2 * (m[0] * m[1] + m[3] * m[2]), -1, 1)), now = [hy, hp, rl], K = this.calm ||= now.slice(), busy = A ? A.w * (1 - (A.def.look ?? 1)) : 0, g = STILL * (1 - (this.track?.headW || 0)) * (1 - busy), o = now.map((v, i) => { K[i] += wrap(v - K[i]) * damp(dt, 1.4); return clamp(-wrap(v - K[i]) * g, -.35, .35); });
      for (const [n, c, i, w] of [['neck_twist', 1, 0, .5], ['head_twist', 1, 0, .5], ['neck_bend', 0, 1, -.5], ['head_bend', 0, 1, -.5], ['neck_lean', 2, 2, .55], ['head_lean', 2, 2, .45]]) add(n, o[i] * w / sg(n, c)); hy += o[0]; hp += o[1]; if (!wLook) { yaw = hy; pit = hp * .7; } }
    // a glance: the eyes alone go somewhere else
    if (this.glance) { const t = this.toLocal(this.glance), d = [t[0] - eye[0], t[1] - eye[1], t[2] - eye[2]]; yaw = Math.atan2(d[0], d[2]); pit = Math.atan2(d[1], Math.hypot(d[0], d[2])); }
    this.gaze = [clamp(yaw - hy - ay, -.70, .70), clamp(pit - hp + ap, -.50, .42)];
  }
  solveFeet(dt, p, con) {
    const r = this.rig, act = this.act?.under || (this.act?.full ? this.act : null), idle = this.speed < 8 && !(this.track?.legs > .5) && !(act && act.w > .3 && !act.def.plant), G = {}, own = (this.track?.legs || 0) > .5 ? 0 : this.own || 0, lock = this.airborne ? 0 : 1, Yk = this.scale;
    for (const [s, o] of [['l', 0], ['r', 2]]) {
      // what is held on the floor is the heel's edge and the ball, not the ankle: that rolls forward over the heel as a foot comes down
      const F = this.feet[s], an = this.toWorld(this.J(s + '_foot')), ba = this.toWorld(this.J(s + '_ball')), so = this.sole(s).map(v => this.toWorld(v)), he = [0, 1, 2].map(c => (so[0][c] + so[1][c]) / 2), pts = [he, ba], roll = [an[0] - he[0], an[2] - he[2]], cur = [con[o] && lock, con[o + 1] && lock]; if (idle) cur[0] = cur[1] = lock;
      // A solved movement says itself when a foot is down, to the nearest picture of its clip: in between, what already hangs in the air is not down. Measured from where this person's sole lies when it is flat
      if (!idle && own > .5) { const y = so.map(v => v[1] - this.pos.y), all = Math.min(...y); F.base ??= 0; if (cur[0] && cur[1]) F.base += (clamp(all, -1.5, 1.5) - F.base) * damp(dt, 25); if (Math.min(y[0], y[1]) - F.base > (F.on[0] ? .5 : .12)) cur[0] = 0; if (Math.min(...y.slice(2)) - F.base > (F.on[1] ? .5 : .12)) cur[1] = 0; }
      if (idle && !this.airborne && !F.step && F.rel?.[0] && this.stands(s === 'l' ? 'r' : 'l')) { F.rel = [false, false]; F.step = { t: 0, a: pts.map((P, i) => [P[0] + F.off[i][0], P[2] + F.off[i][1]]), h: 3.5, T: .30 }; }
      if (idle && !this.airborne && !F.step && F.on[0] && F.on[1]) { // take a small step when the body has moved or turned away from a planted foot
        const O = this.feet[s === 'l' ? 'r' : 'l'], d = Math.hypot(F.lock[0][0] - he[0], F.lock[0][1] - he[2]), yL = Math.atan2(F.lock[1][0] - F.lock[0][0], F.lock[1][1] - F.lock[0][1]), yA = Math.atan2(ba[0] - he[0], ba[2] - he[2]), e = d / 7.5 + Math.abs(wrap(yL - yA)) / .42; F.err = e; if (e > 1 && this.stands(s === 'l' ? 'r' : 'l') && (O.err || 0) <= e + .001) F.step = { t: 0, a: [F.lock[0].slice(), F.lock[1].slice()], h: 3.2 + Math.min(4, d * .15), T: .30 }; }
      // a tracked foot that has moved on lets go of its old place and glides to the new one
      if (this.track?.legs > .5) { const o = Math.max(Math.hypot(...F.off[0]), Math.hypot(...F.off[1])); if (o > 7) F.slip = true; else if (o < 1.2) F.slip = false; if (F.slip) cur[0] = cur[1] = 0; } else F.slip = false;
      if (F.step) { const st = F.step; st.t += dt / st.T; const e = S(st.t); for (let i = 0; i < 2; i++) { F.on[i] = false; const P = pts[i]; F.off[i][0] = lerp(st.a[i][0], P[0], e) - P[0]; F.off[i][1] = lerp(st.a[i][1], P[2], e) - P[2]; } st.up = Math.sin(Math.PI * Math.min(1, st.t)) * st.h; if (st.t >= 1 || !idle) F.step = null; else cur[0] = cur[1] = 0; }
      // A leg about to overstretch lets go like a real one: heel first, then the toes. Whoever stands lets the hips sink first, as on the edge of a step with one foot down: otherwise the lower foot would step on the spot for ever.
      // In a solved gait the leg behind is nearly straight on purpose
      F.rel ||= [false, false]; const hipW = this.toWorld(this.J(s + '_upleg')), far = (x, z, y) => Math.hypot(x - hipW[0], z - hipW[2], Math.max(0, hipW[1] - (idle ? 12 * Yk : 2.2) - y)), reach = this.legLen * lerp(.996, 1.004, own); for (let i = 0; i < 2; i++) { if (!cur[i]) F.rel[i] = false; else if (F.on[i] && !F.step && far(F.lock[i][0] + (i ? 0 : roll[0]), F.lock[i][1] + (i ? 0 : roll[1]), this.thick + F.h + (i ? BALL : Math.max(ANKLE, lerp(ANKLE, an[1] - Math.min(so[0][1], so[1][1]), own)))) > reach + (i ? 10.5 : 0)) F.rel[i] = true; } if (F.rel[1]) F.rel[0] = true; if (F.rel[0]) cur[0] = 0; if (F.rel[1]) cur[1] = 0;
      // coming down off an edge: the foot finishes its way to the new level before it may plant
      F.fall = false; if (!F.step && !F.on[0] && !F.on[1] && (cur[0] || cur[1])) { const q = pts.map((P, i) => [P[0] + F.off[i][0], P[2] + F.off[i][1]]), dx = q[1][0] - q[0][0], dz = q[1][1] - q[0][1], l = Math.hypot(dx, dz) || 1, gg = Math.max(...[-6.5, 0, l, l + 6.5].map(d => this.ground(q[0][0] + dx / l * d, q[0][1] + dz / l * d))); if (Math.abs(F.h - gg) > 1) { cur[0] = cur[1] = 0; F.fall = true; } }
      // locks: a planted point keeps its world position; heel and ball together always keep the real foot length
      const Lf = this.soleLen, fresh = [cur[0] && !F.on[0], cur[1] && !F.on[1]], yawA = Math.atan2(ba[0] - he[0], ba[2] - he[2]);
      if (!F.step) {
        if (cur[0] && cur[1] && (fresh[0] || fresh[1])) { // foot goes flat: pivot on whichever point is already down
          if (fresh[0] && fresh[1]) { F.lock[0] = [he[0] + F.off[0][0], he[2] + F.off[0][1]]; F.yawL = yawA; F.lock[1] = [F.lock[0][0] + Math.sin(F.yawL) * Lf, F.lock[0][1] + Math.cos(F.yawL) * Lf]; }
          else if (fresh[1]) { const y = Math.atan2(ba[0] + F.off[1][0] - F.lock[0][0], ba[2] + F.off[1][1] - F.lock[0][1]); F.lock[1] = [F.lock[0][0] + Math.sin(y) * Lf, F.lock[0][1] + Math.cos(y) * Lf]; }
          else { const y = Math.atan2(F.lock[1][0] - he[0] - F.off[0][0], F.lock[1][1] - he[2] - F.off[0][1]); F.lock[0] = [F.lock[1][0] - Math.sin(y) * Lf, F.lock[1][1] - Math.cos(y) * Lf]; }
        } else for (let i = 0; i < 2; i++) if (fresh[i]) F.lock[i] = [pts[i][0] + F.off[i][0], pts[i][2] + F.off[i][1]];
        const e = Math.exp(-dt * 11), fol = Math.exp(-dt * 22); for (let i = 0; i < 2; i++) { F.on[i] = !!cur[i]; if (cur[i]) { F.off[i][0] = F.lock[i][0] - pts[i][0]; F.off[i][1] = F.lock[i][1] - pts[i][2]; } }
        for (let i = 0; i < 2; i++) if (!cur[i]) { if (cur[1 - i]) { const o2 = F.off[1 - i]; F.off[i][0] = o2[0] + (F.off[i][0] - o2[0]) * fol; F.off[i][1] = o2[1] + (F.off[i][1] - o2[1]) * fol; } else { const k = Math.max(e, 1 - 260 * dt / (Math.hypot(...F.off[i]) || 1)); F.off[i][0] *= k; F.off[i][1] *= k; } }
        if (Math.hypot(...F.off[0]) > 30 || Math.hypot(...F.off[1]) > 30) { F.on = [false, false]; F.rel = [true, true]; }       // much too far behind: it lets go and glides back
      }
      const X = [an, ba].map((P, i) => [P[0] + F.off[i][0], P[1], P[2] + F.off[i][1]]), ux = X[1][0] - X[0][0], uz = X[1][2] - X[0][2], ul = Math.hypot(ux, uz) || 1, along = (P, d) => this.ground(P[0] + ux / ul * d, P[2] + uz / ul * d), g = Math.max(along(X[0], 0), along(X[1], 0), along(X[1], 6.5), along(X[0], -6.5), cur[0] || cur[1] ? 0 : Math.max(...[12, 24, 38].map(d => { const q = d * clamp(this.speed / 110, .3, 1.6), dx = F.step ? 0 : Math.sin(this.yaw) * q, dz = F.step ? 0 : Math.cos(this.yaw) * q; return this.ground(X[1][0] + dx, X[1][2] + dz); }))); F.h += (g - F.h) * (cur[0] || cur[1] ? 1 : damp(dt, g > F.h ? 26 : F.fall ? 22 : 12)); if (cur[0] && cur[1] && Math.abs(F.h - g) < .05) F.h = g; F.g = g;
      // a planted foot stands on the lowest point of its sole, tilted as the movement has it; once heel and ball have both arrived it lies flat
      F.flat = clamp((F.flat ?? 1) + (cur[0] && cur[1] ? 9 : -14) * dt, 0, 1); const lowest = Math.min(...so.map(v => v[1])) - this.pos.y + this.thick; G[s] = { low: own > 0 ? lowest : 0, flat: 1 - own, X, cur, up: F.step?.up || (cur[0] || cur[1] ? 0 : Math.min(4.5, Math.max(0, Math.hypot(...F.off[1]) - 3 * own) * .4)) };
      // A foot on its way forward never brushes the floor: from just after it has left until just before it comes down it keeps a finger's breadth. Short, slow steps would let it drag
      F.free = cur[0] || cur[1] || F.step ? 0 : (F.free || 0) + dt; if (F.free > 0 && !idle && !this.airborne && this.speed > 8) { const room = 1.5 * Yk * S(F.free / .09) * S(this.lands(s) / .06), y = lowest - this.thick + G[s].up; if (y < room) G[s].up += room - y; } }
    // the body rides between the two foot heights, low enough for both legs to reach
    const hl = this.feet.l.h, hr = this.feet.r.h, tgtY = lerp(Math.min(hl, hr), Math.max(hl, hr), .45); this.groundY += (tgtY - this.groundY) * damp(dt, 9); this.pos.y = this.thick + this.groundY; 
    // heights: planted points sit on the ground, moving points keep their animated clearance
    const drop = {}; for (const s of 'lr') { const F = this.feet[s], { X, cur, up, low, flat } = G[s], any = cur[0] || cur[1], y = i => { const h0 = i ? BALL : ANKLE, was = X[i][1] - this.pos.y, roll = was - low; return this.thick + F.h + (any ? (cur[i] ? lerp(roll, h0, flat) : lerp(Math.max(h0, was), roll, 1 - flat)) : Math.max(h0, was)) + up; }; drop[s] = [this.toLocal([X[0][0], y(0), X[0][2]]), this.toLocal([X[1][0], y(1), X[1][2]])]; }
    // as the heel lifts the toes hinge and stay on the ground, up to the bend of a real shoe
    for (const s of 'lr') { const [ta, tb] = drop[s], F = this.feet[s], fl = this.thick + F.h - this.pos.y, da = ta[1] - fl - ANKLE, db = tb[1] - fl - BALL, th = Math.asin(clamp((da - db) / 13.8, 0, .95)), bend = Math.min(th, .6) * (1 - S((db - 2) / 7) * .8); const mine = p[this.rig.P[s + '_ball_bend']] * this.toeSign[s]; F.toe = (F.toe || 0) + (lerp(bend, clamp(mine, 0, .7), own) - (F.toe || 0)) * damp(dt, 40); this.bendToe(p, s, F.toe); }
    // lower the pelvis when a leg would have to overstretch
    const len = (this.lenU ||= 0, this.legLen), hipL = this.J('l_upleg'), hipR = this.J('r_upleg'), over = (h, t) => { const dx = Math.hypot(t[0] - h[0], t[2] - h[2]), m = len * lerp(.9975, .9999, own); const top = t[1] + Math.sqrt(Math.max(1, m * m - dx * dx)); return Math.max(0, h[1] - top); }; const o = Math.max(over(hipL, drop.l[0]), over(hipR, drop.r[0])); this.dropY = (this.dropY || 0) + (o - (this.dropY || 0)) * (o > (this.dropY || 0) ? damp(dt, 30) : damp(dt, 8)); const dn = Math.max(this.dropY, o * .85 * (1 - own)); if (dn > .001) { p[1] -= dn / 10; r.fk(p); }
    for (const s of 'lr') { const [ta, tb] = drop[s], c = this.leg[s], F0 = this.feet[s], [ca, cb] = G[s].cur, wa = ca || !cb ? 1 : .35, wb = cb || !ca ? 1.5 : .8, ja = r.J[s + '_foot'] * 3, jb = r.J[s + '_ball'] * 3, t = r.t, wr = ca && cb ? 1 : cb ? .7 : .25 * (1 - own), flat = R => { const q = this.sole(s); R[6] = (q[2][1] - q[3][1]) * -wr; return 7; }, W = [1, .4, .2, .2, 1.4, .3, .3];
      c.solve(p, R => { for (let i = 0; i < 3; i++) { R[i] = (ta[i] - t[ja + i]) * wa; R[i + 3] = (tb[i] - t[jb + i]) * wb; } return flat(R); }, { iters: 7, damp: .3, prior: 1, w: W });
      // contact is tested on the outline of the sole itself: heel, ball and toe cap, both edges
      const floor = v => { const w = this.toWorld(v), gr = this.ground(w[0], w[2]); return (ca || cb ? Math.min(gr, F0.h) : gr) - w[1]; };
      for (let it = 0; it < 4; it++) { let q = this.sole(s); const toe = Math.max(floor(q[4]), floor(q[5])), rest = Math.max(floor(q[0]), floor(q[1]), floor(q[2]), floor(q[3])); if (toe > .03 && toe > rest && F0.toe < .75) { F0.toe = Math.min(.75, F0.toe + (toe - Math.max(0, rest)) / 6); this.bendToe(p, s, F0.toe); q = this.sole(s); }
        const sink = Math.min(5, Math.max(...q.map(floor))); if (sink < .05) break; ta[1] = Math.max(ta[1], t[ja + 1]) + sink; tb[1] = Math.max(tb[1], t[jb + 1]) + sink; c.solve(p, R => { for (let i = 0; i < 3; i++) { R[i] = ta[i] - t[ja + i]; R[i + 3] = (tb[i] - t[jb + i]) * 1.5; } return flat(R); }, { iters: 4, damp: .1, prior: .3, w: W }); }
      // if the leg still could not hold the lock, the point is lifting, not planted: hand over from where it really is
      const F = this.feet[s]; for (let i = 0; i < 2; i++) if (F.on[i]) { const q = i ? null : this.sole(s), w = this.toWorld(i ? [t[jb], 0, t[jb + 2]] : [(q[0][0] + q[1][0]) / 2, 0, (q[0][2] + q[1][2]) / 2]), e = [w[0] - F.lock[i][0], w[2] - F.lock[i][1]]; if (Math.hypot(...e) > .7) { F.on[i] = false; F.rel[i] = true; if (i) { F.rel[0] = true; F.on[0] = false; } F.off[i][0] += e[0]; F.off[i][1] += e[1]; } } }
    // one leg had to let go while the other had just begun a step: that one stays down, or the body would hang in the air
    if (idle && !this.airborne) for (const [a, b] of [['l', 'r'], ['r', 'l']]) { const A = this.feet[a], B = this.feet[b]; if (A.step && A.step.t < .4 && !B.step && !B.on[0] && !B.on[1]) { A.step = null; A.rel = [false, false]; } }
  }
  // nobody lifts a foot while the other one is still in the air
  stands(s) { const F = this.feet[s]; return !F.step && (F.on[0] || F.on[1]); }
  // seconds until this foot comes down again
  lands(s) { const k = this.gaitNow; if (!k) return 1; const c = this.clips[k.clip], o = s === 'l' ? 0 : 2, f = this.phase * c.n; for (let i = 1; i <= c.n; i++) { const q = this.con(k.clip, (f + i) % c.n); if (q[o] || q[o + 1]) return (i - (f % 1)) / c.n * k.stride / Math.max(20, this.speed); } return 1; }
  // A hand goes after its target: where that leaps, from the mug in the hand to a spot on the floor, the hand travels. In the body's own frame, so that walking costs nothing
  follow(s, dt, tip, fw, pa) {
    const A = this.aim[s]; if (!A) return this.aim[s] = { tip, fw, pa }; const e = Math.min(1, dt * 22), d = tip.map((v, i) => (v - A.tip[i]) * e), l = Math.hypot(...d), m = Math.min(1, 230 * dt / (l || 1)), t = damp(dt, 13), to = (a, b) => a && b ? nrm(a.map((v, i) => v + (b[i] - v) * t)) : b; A.tip = A.tip.map((v, i) => v + d[i] * m); A.fw = to(A.fw, fw); A.pa = to(A.pa, pa); return A;
  }
  // reach targets: { pos:[x,y,z] world, fwd, palm (world directions, optional), hand: pose name, w }
  solveHands(dt, p, A) {
    const r = this.rig; for (const s of 'lr') {
      const T = this.reach[s]; this.reachW[s] += ((T ? T.w ?? 1 : 0) - this.reachW[s]) * damp(dt, T?.rate || 9); if (T) this.lastReach ||= {}, this.lastReach[s] = T; const Q = T || this.lastReach?.[s], w = this.reachW[s]; if (!Q || w < .004) { this.aim[s] = null; continue; }
      const c = this.arm[s], jw = r.J[s + '_wrist'] * 3, jm = r.J[s + '_middle1'] * 3, ji = r.J[s + '_index1'] * 3, jp = r.J[s + '_pinky1'] * 3, t = r.t, rot = v => { const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); return [v[0] * cs - v[2] * sn, v[1], v[0] * sn + v[2] * cs]; }, { tip, fw, pa } = this.follow(s, dt, this.toLocal(Q.pos), Q.fwd && rot(Q.fwd), Q.palm && rot(Q.palm)), a0 = [t[jw], t[jw + 1], t[jw + 2]], grab = Q.at ?? 0;
      const f0 = nrm([t[jm] - t[jw], t[jm + 1] - t[jw + 1], t[jm + 2] - t[jw + 2]]), n0 = palmN(t, jw, ji, jp, s), tf = fw && nrm(f0.map((v, i) => lerp(v, fw[i], w))), tn = pa && nrm(n0.map((v, i) => lerp(v, pa[i], w)));
      const now = [0, 1, 2].map(i => a0[i] + (t[jm + i] - a0[i]) * grab + n0[i] * (Q.off || 0)), goal = [0, 1, 2].map(i => lerp(now[i], tip[i], w));
      // From where the arm was a frame ago, or from the animated pose, whichever comes closer. It only changes its mind for a much better answer
      const M = this.aim[s], calm = c.par.map(i => p[i]), res = R => { const f = nrm([t[jm] - t[jw], t[jm + 1] - t[jw + 1], t[jm + 2] - t[jw + 2]]), n = palmN(t, jw, ji, jp, s); for (let i = 0; i < 3; i++) R[i] = goal[i] - (t[jw + i] + (t[jm + i] - t[jw + i]) * grab + n[i] * (Q.off || 0)); let k = 3; if (tf) for (let i = 0; i < 3; i++) R[k++] = (tf[i] - f[i]) * 9; if (tn) for (let i = 0; i < 3; i++) R[k++] = (tn[i] - n[i]) * 7; return k; };
      const go = from => { c.par.forEach((i, k) => { const d = calm[k] - p[i]; if (d) { p[i] = calm[k]; for (const [q, v] of c.col[k]) r.jp[q] += v * d; } }); c.solve(p, res, { iters: 8, damp: .8, prior: .8, w: [30, 30, .6, .5, .5, .3, .6, 2, 2], from }); return { cost: c.cost, at: c.par.map(i => p[i]) }; };
      let best = go(M.off && calm.map((v, k) => v + M.off[k])); if (M.off && best.cost > 4) { const other = go(null); if (other.cost > best.cost * .6 - 1) go(best.at); else best = other; } M.off = c.par.map((i, k) => p[i] - calm[k]);
    }
  }
  spring(dt) { // cloth hems lag behind the hips
    const h = this.toWorld(this.J('c_spine0')); if (!this.lastHip) this.lastHip = h; const v = h.map((x, i) => (x - this.lastHip[i]) / Math.max(dt, 1e-3)); this.lastHip = h; this.hv ||= v; const a = v.map((x, i) => clamp((x - this.hv[i]) / Math.max(dt, 1e-3), -2500, 2500)); this.hv = v; const c = Math.cos(this.yaw), s = Math.sin(this.yaw), l = [a[0] * c - a[2] * s, a[1], a[0] * s + a[2] * c];
    for (let i = 0; i < 3; i++) { this.swayV[i] += (-l[i] * .055 * (i === 1 ? .4 : 1) - 130 * this.sway[i] - 9 * this.swayV[i]) * Math.min(dt, .03); this.sway[i] = clamp(this.sway[i] + this.swayV[i] * Math.min(dt, .03), -1.6, 1.6); } }
}
const qrot = ([x, y, z, w], v) => { const a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2]; return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)]; };
const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const palmN = (t, jw, ji, jp, s) => { const u = [t[ji] - t[jw], t[ji + 1] - t[jw + 1], t[ji + 2] - t[jw + 2]], v = [t[jp] - t[jw], t[jp + 1] - t[jw + 1], t[jp + 2] - t[jw + 2]], n = nrm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); return s === 'l' ? n.map(x => -x) : n; };
