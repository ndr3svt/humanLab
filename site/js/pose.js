// Holds a body in any pose somebody pulls it into: standing, folded forward, on hands and feet, sitting, lying. The handles are wishes, the joints' limits, the floor and the
// weight of what hangs are conditions, and one solver finds the pose of the whole body that meets them best (Levenberg-Marquardt with exact derivatives, about a millisecond a step).
// When it has found it, it stops: the pose then does not change by a hair until a handle moves. A place out of reach gives the nearest pose, not a struggle.
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const turn = (x, y, z, w, v) => { const a = y * v[2] - z * v[1], b = z * v[0] - x * v[2], c = x * v[1] - y * v[0]; return [v[0] + 2 * (w * a + y * c - z * b), v[1] + 2 * (w * b + z * a - x * c), v[2] + 2 * (w * c + x * b - y * a)]; };
// what gives way first: how unwilling every joint is to leave the pose of somebody standing at ease, per radian
const STIFF = [[/^root_t/, 0], [/^root_r/, .5], [/^spine_bend/, 3], [/^spine/, 4], [/^neck/, 3], [/^head/, 3], [/clavicle/, 9], [/uparm_twist/, 1], [/uparm/, .9], [/elbow/, .6], [/lowarm/, .9], [/wrist/, 2.5], [/upleg_twist/, 1.3], [/upleg_ry/, 1.1], [/upleg/, .5], [/knee/, .5], [/lowleg/, 2], [/foot_bend/, .9], [/foot_lean/, 2.5], [/ball/, 2.5]];
const PARAMS = ['root_tx', 'root_ty', 'root_tz', 'root_rx', 'root_ry', 'root_rz', 'spine_twist0', 'spine_lean0', 'spine_bend0', 'spine_twist1', 'spine_lean1', 'spine_bend1', 'neck_twist', 'neck_lean', 'neck_bend', 'head_twist', 'head_lean', 'head_bend', ...['l', 'r'].flatMap(s => ['clavicle_ry', 'clavicle_rz', 'uparm_twist', 'uparm_ry', 'uparm_rz', 'elbow_bend', 'lowarm_twist', 'wrist_ry', 'wrist_rz', 'upleg_twist', 'upleg_ry', 'upleg_rz', 'knee_bend', 'lowleg_twist', 'foot_bend', 'foot_lean0', 'ball_bend'].map(n => s + '_' + n))];
// handle: the joint it sits on, where on it (in centimetres beside the joint, on somebody standing upright), and what it goes along with while others are moved
export const HANDLES = {
  head: { name: 'Head', j: 'c_head', o: [0, 15, 11], with: 'c_spine3' }, gaze: { name: 'Gaze', small: 1 }, chest: { name: 'Upper back and chest', j: 'c_spine3', o: [0, -8, 14], with: 'root' }, back: { name: 'Lower back', j: 'c_spine1', o: [0, 6, -9], with: 'root' }, hips: { name: 'Hips', j: 'root', o: [0, 0, 0] }, turn: { name: 'Turn the hips', j: 'root', o: [0, 0, 26], small: 1 },
  handR: { name: 'Right hand', j: 'r_wrist', with: 'c_spine3' }, handL: { name: 'Left hand', j: 'l_wrist', with: 'c_spine3' }, elbowR: { name: 'Right elbow', j: 'r_lowarm', with: 'c_spine3', small: 1 }, elbowL: { name: 'Left elbow', j: 'l_lowarm', with: 'c_spine3', small: 1 }, kneeR: { name: 'Right knee', j: 'r_lowleg', small: 1 }, kneeL: { name: 'Left knee', j: 'l_lowleg', small: 1 }, footR: { name: 'Right foot', j: 'r_foot' }, footL: { name: 'Left foot', j: 'l_foot' },
};
const PULL = { head: 1.6, chest: 2, back: 1.4, hips: 2.4, handR: 2, handL: 2, elbowR: .5, elbowL: .5, kneeR: .8, kneeL: .8, footR: 4, footL: 4 };
export class Poser {
  // motion: the movement engine it works for. points: [{ j, v, slack }] skin that can touch the floor, v in the frame of joint j; slack: how far soft parts may give way
  // solid: thick round bars that hands and elbows do not enter: { a: [joint, v], b: [joint, v], r, r2 }
  constructor(motion, { points = [], solid = [], skin = null } = {}) {
    const r = this.rig = motion.rig; this.m = motion; this.par = PARAMS.map(n => r.P[n]); this.n = this.par.length; this.points = points; this.solid = solid; this.skin = skin; this.sag = {}; const { ptj, ptp, ptw } = r.d;
    this.col = this.par.map(i => { const c = []; for (let k = 0; k < ptj.length; k++) if (ptp[k] === i) c.push([Math.floor(ptj[k] / 7), ptj[k] % 7, ptw[k]]); return c; });
    this.over = Array.from({ length: 127 }, (_, j) => { const s = new Uint8Array(127); while (j >= 0) { s[j] = 1; j = r.par[j]; } return s; });      // over[j][k]: joint k carries joint j
    this.k = PARAMS.map(n => STIFF.find(q => q[0].test(n))[1]); this.pins = {}; this.q = new Float64Array(this.n); this.sol = new Float32Array(136); this.p = new Float32Array(204); this.H = new Float64Array(this.n ** 2); this.A = new Float64Array(this.n ** 2); this.g = new Float64Array(this.n); this.lim = this.par.map(i => [r.lim[i * 2], r.lim[i * 2 + 1]]); this.dir = Array.from({ length: this.n }, () => []); this.busy = 0;
  }
  J(n) { return typeof n === 'number' ? n : this.rig.J[n]; }
  // a point that goes along with joint j: v in its frame
  at(j, v) { const { t, q, s } = this.rig, w = v ? turn(q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3], v) : [0, 0, 0]; return [t[j * 3] + w[0] * s[j], t[j * 3 + 1] + w[1] * s[j], t[j * 3 + 2] + w[2] * s[j]]; }
  to(j, x) { const { t, q, s } = this.rig, w = turn(-q[j * 4], -q[j * 4 + 1], -q[j * 4 + 2], q[j * 4 + 3], sub(x, [t[j * 3], t[j * 3 + 1], t[j * 3 + 2]])); return w.map(v => v / s[j]); }
  aim(j, v) { const q = this.rig.q; return turn(q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3], v); }
  unaim(j, v) { const q = this.rig.q; return turn(-q[j * 4], -q[j * 4 + 1], -q[j * 4 + 2], q[j * 4 + 3], v); }
  // begins at the pose p that is on show. base: somebody of this build standing at ease
  begin(p, base) {
    const r = this.rig; this.fit(base); this.p.set(p.subarray(0, 136)); this.par.forEach((i, k) => this.q[k] = p[i]); r.fk(this.p); this.flat = { l: 1, r: 1 }; this.palm = { l: 0, r: 0 }; this.way = {}; this.foot = {};
    this.pins = { hips: { x: this.at(r.J.root) } }; for (const s of 'lr') { this.pins[s === 'l' ? 'footL' : 'footR'] = { x: this.at(r.J[s + '_foot']), floor: true }; this.heading(s); } this.sol.set(p.subarray(0, 136)); this.tilt = 0; this.remember(); this.busy = 1.5; return this;
  }
  // measures the person: where the handles sit, which way hands, feet and trunk look in the frames of their joints, how long the arms are
  fit(base) {
    const r = this.rig; this.p.set(base); r.fk(this.p); this.off = {}; for (const k in HANDLES) { const h = HANDLES[k]; if (h.j) { const j = r.J[h.j], o = h.o || [0, 0, 0], a = this.at(j); this.off[k] = this.to(j, a.map((v, i) => v + o[i] * this.m.scale)); } } this.base = this.par.map(i => base[i]); this.size = this.m.scale;
    this.mark = {}; for (const s of 'lr') { const f = r.J[s + '_transversetarsal']; this.mark[s + 'sole'] = [f, this.unaim(f, [0, 1, 0])]; const w = r.J[s + '_wrist'], a = this.at(w), i = this.at(r.J[s + '_index1']), q = this.at(r.J[s + '_pinky1']), n = unit(cross(sub(i, a), sub(q, a))).map(v => s === 'l' ? -v : v); this.mark[s + 'palm'] = [w, this.unaim(w, n)]; }
    const j = r.J.root, c = r.J.c_spine3, h = r.J.c_head; this.mark.front = [j, this.unaim(j, [0, 0, 1])]; this.mark.up = [j, this.unaim(j, [0, 1, 0])]; this.mark.chest = [c, this.unaim(c, [0, 1, 0])]; this.mark.side = [j, this.unaim(j, [1, 0, 0])]; this.mark.ribs = [c, this.unaim(c, [1, 0, 0])]; this.mark.face = [h, this.unaim(h, [0, 0, 1])]; this.mark.crown = this.unaim(h, [0, 1, 0]);
    this.reach = {}; for (const s of 'lr') { const [a, b, w] = ['_uparm', '_lowarm', '_wrist'].map(n => this.at(r.J[s + n])); this.reach[s] = len(sub(a, b)) + len(sub(b, w)); } this.home = { hips: this.at(j), footL: this.at(r.J.l_foot), footR: this.at(r.J.r_foot) };
  }
  // back to standing at ease, by the way of the search
  rest() { const H = this.home; this.gaze = this.leans = null; this.pins = { hips: { x: H.hips.slice() }, footL: { x: H.footL.slice(), floor: true }, footR: { x: H.footR.slice(), floor: true } }; this.way = {}; this.busy = 2.5; return this; }
  // the person has grown, or put on other shoes: the same pose, as large as they are now
  renew(base, skin) { const k = this.m.scale / this.size; for (const n in this.pins) { const P = this.pins[n]; if (P.x) P.x = P.x.map(v => v * k); if (P.rel) P.rel = P.rel.map((v, i) => i && v ? v.map(x => x * k) : v); } if (skin) { this.points = skin.points; this.solid = skin.solid; this.skin = skin.skin; } this.fit(base); this.p.set(base); this.busy = 1.5; }
  heading(s) { const r = this.rig, a = this.at(r.J[s + '_foot']), b = this.at(r.J[s + '_ball']), d = [b[0] - a[0], 0, b[2] - a[2]], l = len(d); if (l > 4) this.way[s] = d.map(v => v / l); this.foot[s] = Math.max(8, l); }
  // the place of a handle in the body's own frame
  place(k) { const r = this.rig; if (k === 'gaze') { const j = r.J.c_head, e = this.off.head; return this.gaze ? this.gaze.slice() : this.at(j, e).map((v, i) => v + this.face()[i] * 34); } return this.at(r.J[HANDLES[k].j], this.off[k]); }
  face() { return this.aim(...this.mark.face); }
  // where the eyes turn to see x, side and height; without a wish of its own only what lies ahead is looked at
  glance(x, wish) { const j = this.rig.J.c_head, f = this.mark.face[1], u = this.mark.crown, d = this.unaim(j, unit(sub(x, this.at(j, this.off.head)))), y = Math.atan2(dot(d, cross(u, f)), dot(d, f)), h = Math.asin(clamp(dot(d, u), -1, 1)), k = wish || Math.abs(y) < .9 && Math.abs(h) < .7 ? 1 : 0; return [clamp(y, -.7, .7) * k, clamp(h, -.5, .42) * k]; }
  floor(x, z) { const w = this.m.toWorld([x, 0, z]); return this.m.ground(w[0], w[2]) - this.m.pos.y; }
  low(js) { let y = 1e9; for (const p of this.points) if (js(p)) { const x = this.at(p.j, p.v); y = Math.min(y, x[1] + p.slack + (this.sag[p.j] || 0) - this.floor(x[0], x[2])); } return y; }
  // Skin over a bent joint does not lie where a stiff body would have it. Where it really is, is measured, and the floor works with that
  sagging(e) { if (!this.skin) return; const low = {}, real = this.skin(this.rig); for (const p of this.points) { const x = this.at(p.j, p.v), y = x[1] - this.floor(x[0], x[2]); if (!(low[p.j] < y)) low[p.j] = y; } for (const j in low) { const y = real[j]; if (y === undefined) continue; const f = this.floor(this.rig.t[j * 3], this.rig.t[j * 3 + 2]), d = clamp(y - f - low[j], -6, 3), was = this.sag[j] || 0; this.sag[j] = was + (d - was) * e; } }
  // pull handle k to x (the body's own frame)
  pull(k, x) {
    const r = this.rig; if (k !== 'gaze' && k !== 'turn') x = [x[0], Math.max(x[1], this.floor(x[0], x[2]) + (k === 'hips' ? 5 : 2)), x[2]]; if (this.last?.[0] === k && len(sub(this.last[1], x)) < .02) return; this.last = [k, x.slice()]; this.busy = 1.5; r.fk(this.p); if (k === 'gaze') { this.gaze = x.slice(); return; } const P = this.pins;
    if (k === 'turn') { const c = this.at(r.J.root), f = unit(sub(x, c)), a = this.aim(...this.mark.front), u = this.aim(...this.mark.up), ax = cross(a, f), s = len(ax), an = Math.atan2(s, dot(a, f)), q = s > 1e-6 ? [...ax.map(v => v / s * Math.sin(an / 2)), Math.cos(an / 2)] : [0, 0, 0, 1]; P.turn = { f, u: turn(...q, u) }; return; }
    const was = P[k]?.x || this.place(k), d = sub(x, was); P[k] = { x: x.slice(), held: true };
    // what hangs on it goes along: knees with hips and feet, half way
    if (k === 'hips') for (const n of ['kneeL', 'kneeR']) if (P[n]) P[n].x = P[n].x.map((v, i) => v + d[i] / 2); if (/^foot/.test(k)) { const n = 'knee' + k.slice(-1); if (P[n]) P[n].x = P[n].x.map((v, i) => v + d[i] / 2); }
  }
  // let go: a handle that could not get there stays where it got to; what ended up a little above the floor is put down on it
  drop(k) {
    const P = this.pins[k], r = this.rig; this.last = null; if (!P || k === 'turn') return; this.busy = 1.5; r.fk(this.p); const h = HANDLES[k], x = this.place(k), j = r.J[h.j]; P.held = false; if (len(sub(P.x, x)) > 1.5) P.x = x.slice();
    // which part of the body this is: when it ends up near the floor, it is meant to lie there
    const s = /L$/.test(k) ? 'l' : 'r', up = this.over, N = r.joints, on = n => q => up[q.j][r.J[n]] === 1, part = k === 'hips' ? q => q.j === j || /upleg/.test(N[q.j]) || q.j === r.J.c_spine0 : k === 'head' ? on('c_head') : k === 'chest' ? q => /c_spine[23]|clavicle/.test(N[q.j]) : k === 'back' ? q => /c_spine[01]/.test(N[q.j]) : /^hand/.test(k) ? on(s + '_wrist') : /^foot/.test(k) ? on(s + '_foot') : /^knee/.test(k) ? q => N[q.j].startsWith(s + '_lowleg') : q => N[q.j].startsWith(s + '_lowarm') || N[q.j].startsWith(s + '_uparm');
    P.floor = this.low(part) < (k === 'hips' || k === 'chest' ? 6 : 5); P.lowest = /^foot/.test(k) && this.flat[s] > .5 ? null : part; this.remember();
    if (h.with && !P.floor) { const w = r.J[h.with]; P.rel = h.with === 'root' ? [w, null, sub(P.x, this.at(w))] : [w, this.to(w, P.x)]; }
  }
  // the trunk stays about where it is while something else is pulled, although nobody holds it
  remember() { const r = this.rig, a = this.at(r.J.root); this.leans = sub(this.at(r.J.c_spine3, this.off.chest), a); }
  // ---- one step of the search. Everything is a list of differences that should be nothing: rows of J
  rows(add) {
    const r = this.rig, P = this.pins, J = r.J, k = this.m.scale;
    for (const n in P) { if (n === 'turn') continue; const p = P[n], h = HANDLES[n], a = this.at(J[h.j], this.off[n]); let w = PULL[n] * (p.held ? 1.3 : 1), far = p.floor && !p.held ? 1e6 : p.held ? 14 : 30, b = p.x, jb = -1; if (p.rel && !p.held) { jb = p.rel[0]; b = this.at(jb, p.rel[1]); if (p.rel[2]) b = b.map((v, i) => v + p.rel[2][i]); } const d = sub(a, b); add.point(J[h.j], a, jb, p.rel?.[2] && !p.held ? this.at(jb) : b, w, far, d); }
    if (!P.chest && this.leans) { const a = this.at(J.c_spine3, this.off.chest), b = this.at(J.root); add.point(J.c_spine3, a, J.root, b, .5, 10, sub(sub(a, b), this.leans)); }
    if (P.turn) { add.aim(...this.mark.front, P.turn.f, 26); add.aim(...this.mark.up, P.turn.u, 26); }
    // who sits down, leans back or bends does not roll over: hips and chest stay level from left to right, unless they are turned on purpose
    else { add.level(...this.mark.side, 34); add.level(...this.mark.ribs, 16); }
    // feet lie flat on the floor under a leg that stands on them; hands that were put on the floor lie flat too
    for (const s of 'lr') { const f = this.flat[s]; if (f > .01) { add.aim(...this.mark[s + 'sole'], [0, 1, 0], 14 * f); if (this.way[s]) { const a = this.at(J[s + '_ball']), w = this.way[s], c = this.at(J[s + '_foot']), l = this.foot[s]; for (const i of [0, 2]) add.gap(J[s + '_ball'], a, J[s + '_foot'], c, i, w[i] * l, 1.6 * f); } }
      const H = P[s === 'l' ? 'handL' : 'handR'], g = this.palm[s]; if (H && g > .01) add.aim(...this.mark[s + 'palm'], [0, -1, 0], 12 * g);
      // an arm nobody holds hangs
      if (!H) { const a = this.at(J[s + '_uparm']), e = this.at(J[s + '_lowarm']), w = this.at(J[s + '_wrist']), T = this.tilt; const deep = this.floor(w[0], w[2]) + 3, W = .04 + .16 * T; if (a[1] - this.reach[s] > deep) add.gap(J[s + '_wrist'], w, J[s + '_uparm'], a, 1, -this.reach[s], W); else add.gap(J[s + '_wrist'], w, -1, w, 1, deep - w[1], W); if (T > .01) { add.gap(J[s + '_lowarm'], e, J[s + '_uparm'], a, 0, 0, .06 * T); add.gap(J[s + '_lowarm'], e, J[s + '_uparm'], a, 2, 0, .06 * T); add.gap(J[s + '_wrist'], w, J[s + '_lowarm'], e, 0, 0, .06 * T); add.gap(J[s + '_wrist'], w, J[s + '_lowarm'], e, 2, 0, .06 * T); } } }
    // nobody lets the head drop back while the trunk is up
    if (!P.head && this.tilt < .99) add.aim(J.c_head, this.mark.crown, [0, 1, 0], 6 * (1 - this.tilt)); if (!P.head && this.tilt > .01) { const a = this.at(J.c_head, this.off.head), b = this.at(J.c_neck); add.gap(J.c_head, a, J.c_neck, b, 1, -20 * k, .22 * this.tilt); }
    // the floor carries, and lets nothing through
    for (const p of this.points) { const x = this.at(p.j, p.v), y = x[1] + p.slack + (this.sag[p.j] || 0) - this.floor(x[0], x[2]); if (y < 0) add.one(p.j, x, y, 5); }
    for (const s of 'lr') { const q = this.m.sole(s), L = this.m.soleL[s]; for (let i = 0; i < 6; i++) { const y = q[i][1] - this.floor(q[i][0], q[i][2]); if (y < 0) add.one(L[i][0], q[i], y, 5); } }
    // hands and elbows stay outside the trunk, the thighs and the head
    for (const s of 'lr') for (const [n, rad] of [['_wrist', 3], ['_middle1', 2.2], ['_middle_null', 1.2], ['_lowarm', 4]]) { const j = J[s + n], x = this.at(j); for (const B of this.solid) { const a = this.at(B.a[0], B.a[1]), b = this.at(B.b[0], B.b[1]), ab = sub(b, a), t = clamp(dot(sub(x, a), ab) / (dot(ab, ab) || 1), 0, 1), c = a.map((v, i) => v + ab[i] * t), d = sub(x, c), l = len(d), R = B.r + (B.r2 - B.r) * t + rad; if (l < R && l > .01) add.line(j, x, t < .5 ? B.a[0] : B.b[0], c, d.map(v => v / l), l - R, 1.6); } }
  }
  axes() { // turning axes of every parameter in the pose the rig is in
    const { q, par, t } = this.rig, { prer } = this.rig.d, jp = this.rig.jp; for (let i = 0; i < this.n; i++) { const D = this.dir[i]; D.length = 0; for (const [j, c, w] of this.col[i]) { if (c < 3) { D.push([j, 1, [w * (c === 0), w * (c === 1), w * (c === 2)]]); continue; } const m = par[j], P = [prer[j * 4], prer[j * 4 + 1], prer[j * 4 + 2], prer[j * 4 + 3]]; let v = c === 5 ? [0, 0, 1] : c === 4 ? [0, 1, 0] : [1, 0, 0]; const y = jp[j * 7 + 4], z = jp[j * 7 + 5]; if (c === 3) v = [Math.cos(y), 0, -Math.sin(y)]; if (c < 5) v = [v[0] * Math.cos(z) - v[1] * Math.sin(z), v[0] * Math.sin(z) + v[1] * Math.cos(z), v[2]]; v = turn(...P, v); if (m >= 0) v = turn(q[m * 4], q[m * 4 + 1], q[m * 4 + 2], q[m * 4 + 3], v); D.push([j, 0, [v[0] * w, v[1] * w, v[2] * w], t[j * 3], t[j * 3 + 1], t[j * 3 + 2]]); } }
  }
  // how a point x on joint j moves with parameter i
  move(i, j, x, o) { o[0] = o[1] = o[2] = 0; if (j < 0) return o; const up = this.over[j]; for (const D of this.dir[i]) { if (!up[D[0]]) continue; const a = D[2]; if (D[1]) { o[0] += a[0]; o[1] += a[1]; o[2] += a[2]; } else { const u = x[0] - D[3], v = x[1] - D[4], w = x[2] - D[5]; o[0] += a[1] * w - a[2] * v; o[1] += a[2] * u - a[0] * w; o[2] += a[0] * v - a[1] * u; } } return o; }
  spin(i, j, d, o) { o[0] = o[1] = o[2] = 0; const up = this.over[j]; for (const D of this.dir[i]) { if (D[1] || !up[D[0]]) continue; const a = D[2]; o[0] += a[1] * d[2] - a[2] * d[1]; o[1] += a[2] * d[0] - a[0] * d[2]; o[2] += a[0] * d[1] - a[1] * d[0]; } return o; }
  put(q) { for (let i = 0; i < this.n; i++) this.p[this.par[i]] = q[i]; const r = this.rig; r.fk(this.p); }
  sum(q, grad) {
    const { n, H, g } = this; let cost = 0; if (grad) { H.fill(0); g.fill(0); this.axes(); } const a = [0, 0, 0], b = [0, 0, 0], R = this.R ||= new Float64Array(n), take = (r, w) => { for (let i = 0; i < n; i++) { const x = R[i] * w; if (!x) continue; g[i] += x * r; const o = i * n; for (let k = i; k < n; k++) H[o + k] += x * R[k]; } };
    const add = {
      point: (ja, xa, jb, xb, w, far, d) => { const l2 = dot(d, d), s = Math.sqrt(1 + l2 / (far * far)), W = w * w; cost += W * 2 * far * far * (s - 1); if (grad) for (let c = 0; c < 3; c++) { for (let i = 0; i < n; i++) { this.move(i, ja, xa, a); this.move(i, jb, xb, b); R[i] = a[c] - b[c]; } take(d[c], W / s); } },
      gap: (ja, xa, jb, xb, c, want, w) => { const e = xa[c] - xb[c] - want; cost += w * w * e * e; if (grad) { for (let i = 0; i < n; i++) { this.move(i, ja, xa, a); this.move(i, jb, xb, b); R[i] = a[c] - b[c]; } take(e, w * w); } },
      one: (j, x, y, w) => { cost += w * w * y * y; if (grad) { for (let i = 0; i < n; i++) R[i] = this.move(i, j, x, a)[1]; take(y, w * w); } },
      line: (ja, xa, jb, xb, u, e, w) => { cost += w * w * e * e; if (grad) { for (let i = 0; i < n; i++) { this.move(i, ja, xa, a); this.move(i, jb, xb, b); R[i] = dot(a, u) - dot(b, u); } take(e, w * w); } },
      aim: (j, v, want, w) => { const d = this.aim(j, v), e = sub(d, want); cost += w * w * dot(e, e); if (grad) for (let c = 0; c < 3; c++) { for (let i = 0; i < n; i++) R[i] = this.spin(i, j, d, a)[c]; take(e[c], w * w); } },
      level: (j, v, w) => { const d = this.aim(j, v), e = d[1]; cost += w * w * e * e; if (grad) { for (let i = 0; i < n; i++) R[i] = this.spin(i, j, d, a)[1]; take(e, w * w); } },
    }; this.rows(add);
    for (let i = 0; i < n; i++) { const d = q[i] - this.base[i], w = this.k[i] ** 2; cost += w * d * d; if (grad) { g[i] += w * d; H[i * n + i] += w; } } return cost;
  }
  // some steps of the search; true while it still gets somewhere
  search(steps = 3) {
    const { n, q, lim, A, H, g } = this; this.put(q); let mu = this.mu ??= .5, moved = 0;
    for (let it = 0; it < steps; it++) {
      const c0 = this.sum(q, true); let ok = false; for (let t = 0; t < 5 && !ok; t++) {
        const b = new Float64Array(n); for (let i = 0; i < n; i++) { b[i] = -g[i]; for (let k = i; k < n; k++) A[k * n + i] = A[i * n + k] = H[i * n + k]; } for (let i = 0; i < n; i++) { A[i * n + i] += mu * (i < 3 ? 100 : 1) + .02 * H[i * n + i] * Math.min(1, mu); if ((q[i] <= lim[i][0] + 1e-6 && b[i] < 0) || (q[i] >= lim[i][1] - 1e-6 && b[i] > 0)) { for (let k = 0; k < n; k++) A[i * n + k] = A[k * n + i] = 0; A[i * n + i] = 1; b[i] = 0; } }
        solve(A, b, n); let most = 0; for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(b[i]) * (i < 3 ? .3 : 1)); const f = most > .22 ? .22 / most : 1, x = new Float64Array(n); for (let i = 0; i < n; i++) { const v = q[i] + b[i] * f; x[i] = i < 6 ? v : clamp(v, Math.min(lim[i][0], q[i]), Math.max(lim[i][1], q[i])); }
        this.put(x); const c1 = this.sum(x, false); if (c1 < c0) { ok = true; moved = Math.max(moved, most * f); q.set(x); mu = Math.max(.002, mu * .3); if (c0 - c1 < 1e-5 * c0) { this.mu = mu; this.cost = c1; return moved > 2e-4; } } else mu = Math.min(1e6, mu * 5);
      } if (!ok) { this.put(q); this.mu = Math.min(mu, 100); return false; }
    } this.mu = mu; return true;
  }
  // every step of the clock: what depends on the pose itself (is this foot standing? is the trunk upright?) is looked at only while something moves, and then stays as it is
  // others: what this solver does not decide (fingers), as it is on show
  step(dt, others) {
    if (others && this.busy > 0) { const mine = this.mine ||= new Set(this.par); for (let i = 0; i < 136; i++) if (!mine.has(i)) this.p[i] = others[i]; }
    if (this.busy > 0) {
      const r = this.rig, e = 1 - Math.exp(-dt * 8), P = this.pins; r.fk(this.p); const up = this.aim(...this.mark.chest)[1]; this.tilt += (S((.93 - up) / .6) - this.tilt) * e;
      for (const s of 'lr') { const k = this.at(r.J[s + '_lowleg']), a = this.at(r.J[s + '_foot']), F = P[s === 'l' ? 'footL' : 'footR'], v = (k[1] - a[1]) / (len(sub(k, a)) || 1), want = S((v - .35) / .3) * S((20 - (F ? F.x[1] - this.floor(F.x[0], F.x[2]) : 99)) / 8); this.flat[s] += (want - this.flat[s]) * e; const H = P[s === 'l' ? 'handL' : 'handR'], q = H ? H.floor && !H.held ? 1 : S((9 - (H.x[1] - this.floor(H.x[0], H.x[2]))) / 5) : 0; this.palm[s] += (q - this.palm[s]) * e; }
      this.sagging(e); for (const n in P) if (P[n].floor && !P[n].held && P[n].lowest) { const y = this.low(P[n].lowest); if (y < 12) P[n].x[1] = clamp(P[n].x[1] - clamp(y, -3, 3) * e, -30, 60); }
      const on = this.search(3); this.busy = Math.max(0, this.busy - (on ? dt * .45 : dt));
    }
    // what is on show follows softly and arrives
    const e = 1 - Math.exp(-dt * 16); let far = 0; for (let i = 0; i < this.n; i++) { const k = this.par[i], d = this.q[i] - this.sol[k]; far = Math.max(far, Math.abs(d)); this.sol[k] += d * e; } if (far < 1e-5) for (let i = 0; i < this.n; i++) this.sol[this.par[i]] = this.q[i]; return this.sol;
  }
  get still() { return !this.busy; }
}
function solve(A, b, n) { // Cholesky
  for (let i = 0; i < n; i++) { const oi = i * n; for (let j = 0; j <= i; j++) { const oj = j * n; let s = A[oi + j]; for (let k = 0; k < j; k++) s -= A[oi + k] * A[oj + k]; A[oi + j] = i === j ? Math.sqrt(Math.max(s, 1e-9)) : s / A[oj + j]; } }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * b[k]; b[i] = s / A[i * n + i]; } for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k]; b[i] = s / A[i * n + i]; }
}

// How far the skin of the inner side of each leg is from the bone, for a foot that is set against it: { l: { upleg, lowleg }, r }, each a list from the upper joint to the lower one
export function inner(rig, col, LIMB) {
  const { ib } = rig.d, R = col.gather('base', new Float32Array(col.n * 4)), at = n => { const o = rig.J[n] * 8, v = turn(-ib[o + 3], -ib[o + 4], -ib[o + 5], ib[o + 6], [ib[o], ib[o + 1], ib[o + 2]]); return v.map(x => -x / ib[o + 7]); }, N = 12, out = {};
  for (const s of 'lr') { const g = s === 'l' ? 1 : -1, l = s === 'l' ? LIMB.legL : LIMB.legR, J = ['_upleg', '_lowleg', '_foot'].map(n => at(s + n)), D = out[s] = {}; ['upleg', 'lowleg'].forEach((k, b) => { const A = J[b], d = sub(J[b + 1], A), q = dot(d, d), m = new Array(N + 1).fill(0);
    for (let i = 0; i < col.n; i++) { if (col.label[i] !== l) continue; const v = sub([R[i * 4], R[i * 4 + 1], R[i * 4 + 2]], A), u = dot(v, d) / q; if (u < -.05 || u > 1.05) continue; const o = sub(v, d.map(x => x * u)), r = len(o); if (-g * o[0] < .8 * r) continue; for (let c = 0; c <= N; c++) if (Math.abs(u * N - c) < 1.2) m[c] = Math.max(m[c], r); }
    for (let c = 1; c <= N; c++) m[c] ||= m[c - 1]; for (let c = N - 1; c >= 0; c--) m[c] ||= m[c + 1]; D[k] = m; }); }
  return out;
}

// which spots of this person's skin can come to lie on the floor, and how thick trunk, thighs and head are: from the thinned skin that the clothes use as well (cloth/collider.js)
export function touch(rig, col, LIMB) {
  const { ib } = rig.d, R = col.gather('base', new Float32Array(col.n * 4)), names = rig.joints, all = [], J = rig.J, own = (j, x) => { const o = j * 8, w = turn(ib[o + 3], ib[o + 4], ib[o + 5], ib[o + 6], x); return [0, 1, 2].map(c => ib[o + c] + ib[o + 7] * w[c]); };
  for (let i = 0; i < col.n; i++) { let b = 0; for (let q = 1; q < 4; q++) if (col.sw[i * 4 + q] > col.sw[i * 4 + b]) b = q; all.push({ i, l: col.label[i], w: col.sw[i * 4 + b], j: col.si[i * 4 + b], x: [R[i * 4], R[i * 4 + 1], R[i * 4 + 2]] }); }
  const points = [], far = { [LIMB.torso]: 8, [LIMB.head]: 6.5, [LIMB.legL]: 8, [LIMB.legR]: 8, [LIMB.armL]: 7, [LIMB.armR]: 7, [LIMB.hand]: 3.4 }, seen = {};
  for (const p of all.filter(p => p.w > .55).sort((a, b) => b.w - a.w)) { const d = far[p.l]; if (!d) continue; const S = seen[p.l] ||= []; if (S.some(q => len(sub(q, p.x)) < d)) continue; S.push(p.x); const n = names[p.j]; points.push({ j: p.j, x: p.x, l: p.l, v: own(p.j, p.x), slack: p.l === LIMB.torso || /upleg/.test(n) ? .6 : p.l === LIMB.head ? .1 : .4 }); }
  const solid = [], T = all.filter(p => p.l === LIMB.torso), y0 = Math.min(...T.map(p => p.x[1])) + 12, y1 = Math.max(...T.map(p => p.x[1])) - 26, slice = (P, y) => { const Q = P.filter(p => Math.abs(p.x[1] - y) < 4), z = Q.map(p => p.x[2]), x = Q.map(p => p.x[0]), lo = Math.min(...z), hi = Math.max(...z); return { c: (lo + hi) / 2, r: (hi - lo) / 2, x: (Math.max(...x) + Math.min(...x)) / 2, w: (Math.max(...x) - Math.min(...x)) / 2 }; };
  const A = slice(T, y0 + 8), B = slice(T, y1); for (const g of [-1, 1]) solid.push({ a: [J.root, own(J.root, [g * Math.max(1, Math.min(A.w, 17) - A.r), y0, A.c])], b: [J.c_spine3, own(J.c_spine3, [g * Math.max(1, Math.min(B.w, 16) - B.r), y1, B.c])], r: A.r, r2: B.r });
  for (const s of 'lr') { const L = all.filter(p => p.l === (s === 'l' ? LIMB.legL : LIMB.legR)), h = L.filter(p => p.x[1] > 40).map(p => p.x[1]), top = Math.max(...h) - 14, j = J[s + '_upleg'], a = slice(L, top), b = slice(L, 52); solid.push({ a: [j, own(j, [a.x, top, a.c])], b: [j, own(j, [b.x, 52, b.c])], r: Math.min(a.r, a.w), r2: Math.min(b.r, b.w) }); }
  { const h = all.filter(p => p.l === LIMB.head).map(p => p.x), c = [0, 1, 2].map(k => (Math.max(...h.map(x => x[k])) + Math.min(...h.map(x => x[k]))) / 2), v = own(J.c_head, c); solid.push({ a: [J.c_head, v], b: [J.c_head, v.map((x, i) => x + (i ? 0 : .1))], r: 8.6, r2: 8.6 }); }
  // the lowest skin around every joint in the pose the rig is in, and what lies on that skin
  const own2 = new Int16Array(col.n).fill(-1); for (const p of all) { if (!far[p.l] || /index|middle[2-9]|ring|pinky|thumb/.test(names[p.j])) continue; let b = 1e9; for (const q of points) { if (q.l !== p.l) continue; const d = len(sub(q.x, p.x)); if (d < b) { b = d; own2[p.i] = q.j; } } }
  const cur = new Float32Array(col.n * 4), B0 = new Float32Array(127 * 4);
  const skin = rig => { col.gather('cur', cur); const { t, q, s } = rig, M = B0; for (let j = 0; j < 127; j++) { // only heights are needed: one row of every bone
      const o = j * 8, a = [q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], b = [ib[o + 3], ib[o + 4], ib[o + 5], ib[o + 6]], k = s[j] * ib[o + 7], row = v => turn(...a, turn(...b, v))[1] * k; M[j * 4] = row([1, 0, 0]); M[j * 4 + 1] = row([0, 1, 0]); M[j * 4 + 2] = row([0, 0, 1]); M[j * 4 + 3] = t[j * 3 + 1] + turn(...a, [ib[o], ib[o + 1], ib[o + 2]])[1] * s[j]; }
    const low = {}; for (let i = 0; i < col.n; i++) { const j = own2[i]; if (j < 0) continue; let y = 0; for (let c = 0; c < 4; c++) { const w = col.sw[i * 4 + c]; if (w) { const k = col.si[i * 4 + c] * 4; y += w * (M[k] * cur[i * 4] + M[k + 1] * cur[i * 4 + 1] + M[k + 2] * cur[i * 4 + 2] + M[k + 3]); } } if (!(low[j] < y)) low[j] = y; } return low; };
  return { points, solid, skin };
}
