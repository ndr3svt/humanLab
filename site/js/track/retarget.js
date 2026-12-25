// From tracked points to MHR pose parameters. Works with directions (upper arm, forearm, palm, thigh...), never with
// positions, so the proportions of the person in the picture do not matter. Body frame: x = left, y = up, z = front.
import { Rig } from '../rig.js';
import { Chain, LEG, ARM } from '../ik.js';
import { HANDS } from '../hands.js';
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mid = (a, b) => mix(a, b, .5), qrot = (x, y, z, w, v) => { const a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2]; return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)]; };
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// Least squares on a chain, like the hand and foot solver, but pulled towards a rest pose (so that nothing the camera
// cannot see drifts away) and towards the last solution (so that ambiguous twists do not jump).
export class Fit extends Chain {
  constructor(rig, params, ends, rest, keep, wide = {}) {
    const need = new Set(), { ptj, ptp } = rig.d, first = new Set(); for (const n of params) for (let k = 0; k < ptj.length; k++) if (ptp[k] === rig.P[n]) first.add(Math.floor(ptj[k] / 7));
    for (const e of ends) { let j = rig.J[e], path = []; while (j >= 0) { path.push(j); if (first.has(j)) for (const q of path) need.add(q); j = rig.par[j]; } }
    super(rig, params, []); this.joints = [...need].sort((a, b) => a - b); this.rest = rest; this.keep = keep; this.wide = params.map(n => wide[n]); this.zero = params.map(() => 0);
  }
  run(p, residual, iters = 5) {
    const { par, col, rig, rest, keep, zero } = this, n = par.length, jp = rig.jp, lim = rig.lim, R0 = new Float64Array(40), R1 = new Float64Array(40), q0 = par.map(i => p[i]), h = 1e-3;
    for (let it = 0; it < iters; it++) {
      this.fk(); const m = residual(R0), J = [], A = [], b = new Float64Array(n); for (let c = 0; c < n; c++) { for (const [k, v] of col[c]) jp[k] += v * h; this.fk(); residual(R1); for (const [k, v] of col[c]) jp[k] -= v * h; const g = new Float64Array(m); for (let i = 0; i < m; i++) g[i] = (R1[i] - R0[i]) / h; J.push(g); }
      for (let i = 0; i < n; i++) { A.push(new Float64Array(n)); for (let j = 0; j <= i; j++) { let s = 0; for (let k = 0; k < m; k++) s += J[i][k] * J[j][k]; A[i][j] = s; } A[i][i] += rest[i] + keep[i] + 1e-4; let s = 0; for (let k = 0; k < m; k++) s -= J[i][k] * R0[k]; b[i] = s + rest[i] * (zero[i] - p[par[i]]) + keep[i] * (q0[i] - p[par[i]]); }
      for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= A[i][k] * A[j][k]; A[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j][j]; }
      for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i][k] * b[k]; b[i] = s / A[i][i]; } for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k][i] * b[k]; b[i] = s / A[i][i]; }
      let most = 0; for (let i = 0; i < n; i++) { const k = par[i], v = p[k], w = this.wide[i], x = clamp(v + clamp(b[i], -.6, .6), w ? w[0] : lim[k * 2], w ? w[1] : lim[k * 2 + 1]), d = x - v; p[k] = x; for (const [q, c] of col[i]) jp[q] += c * d; most = Math.max(most, Math.abs(d)); } if (most < 1e-3) break;
    }
    this.fk(); let e = 0; const m = residual(R0); for (let i = 0; i < m; i++) e += R0[i] * R0[i]; return e;
  }
}
const FING = ['index', 'middle', 'ring', 'pinky'], ROOT = ['root_rx', 'root_ry', 'root_rz'], SPINE = ['spine_twist0', 'spine_twist1', 'spine_lean0', 'spine_lean1', 'spine_bend0', 'spine_bend1'], HEAD = ['neck_twist', 'neck_lean', 'neck_bend', 'head_twist', 'head_lean', 'head_bend'];
const THUMB = s => ['thumb0_ry', 'thumb0_rz', 'thumb1_ry', 'thumb1_rz', 'thumb2_rz', 'thumb3_rz'].map(n => s + '_' + n);
export const GROUPS = { root: ROOT, torso: SPINE, head: HEAD, armL: ARM('l')[0], armR: ARM('r')[0], legL: LEG('l')[0], legR: LEG('r')[0], handL: [], handR: [] };
for (const [g, s] of [['handL', 'l'], ['handR', 'r']]) GROUPS[g] = [...FING.flatMap(f => [f + '1_rz', f + '2_rz', f + '3_rz', f + '1_ry'].map(n => s + '_' + n)), ...THUMB(s)];
export const TRACKED = [...new Set(Object.values(GROUPS).flat())];

const HEADFIT = r => new Fit(r, HEAD, ['c_head'], [.03, .06, .05, .03, .06, .05], Array(6).fill(.005));
// where the head points: fwd and up in the body frame, h0 = inverse of its rest rotation
export const headAt = (r, h0) => { const j = r.J.c_head * 4, q = r.q, t = v => qrot(q[j], q[j + 1], q[j + 2], q[j + 3], qrot(...h0, v)); return [t([0, 0, 1]), t([0, 1, 0])]; };
export const aimHead = (fit, r, h0, p, fwd, up, iters) => fit.run(p, R => { const [a, b] = headAt(r, h0); for (let i = 0; i < 3; i++) { R[i] = fwd[i] - a[i]; R[i + 3] = (up[i] - b[i]) * .7; } return 6; }, iters);
export { HEADFIT };
export class Retarget {
  constructor(d) {
    const r = this.rig = new Rig(d), p = this.p = new Float32Array(204), tor = ['l_upleg', 'r_upleg', 'l_uparm', 'r_uparm'], sp = [.10, .10, .10, .10, .10, .10];
    this.whole = new Fit(r, [...ROOT, ...SPINE], tor, [0, 0, 0, ...sp], Array(9).fill(.01)); this.bust = new Fit(r, SPINE, tor, sp, Array(6).fill(.01)); this.head = HEADFIT(r);
    this.arm = {}; this.leg = {}; this.finger = {}; for (const s of 'lr') { this.arm[s] = new Fit(r, ARM(s)[0], ['_lowarm', '_wrist', '_middle1', '_index1', '_pinky1'].map(n => s + n), [.9, .9, .02, .004, .004, .001, .02, .05, .05], [.05, .05, .03, .01, .01, .01, .03, .02, .02], { [s + '_elbow_bend']: [-.35, 2.45] }); this.leg[s] = new Fit(r, LEG(s)[0], ['_lowleg', '_foot', '_ball'].map(n => s + n), [.06, .02, .003, .001, .15, .08, .2], [.03, .02, .01, .01, .03, .02, .02]); this.finger[s] = { thumb: new Fit(r, THUMB(s), ['1', '2', '3', '_null'].map(n => s + '_thumb' + n), [.12, .12, .3, .2, .12, .15], Array(6).fill(.04)) }; for (const f of FING) this.finger[s][f] = new Fit(r, ['1_rz', '2_rz', '3_rz', '1_ry'].map(n => s + '_' + f + n), ['1', '2', '3', '_null'].map(n => s + '_' + f + n), [.01, .01, .03, .12], [.02, .02, .02, .02]); }
    r.fk(p); const j = r.J.c_head * 4; this.h0 = [-r.q[j], -r.q[j + 1], -r.q[j + 2], r.q[j + 3]]; this.f0 = {}; for (const s of 'lr') { const k = r.J[s + '_foot'] * 4; this.f0[s] = qrot(-r.q[k], -r.q[k + 1], -r.q[k + 2], r.q[k + 3], [0, 0, 1]); } this.reset();
  }
  reset() { this.p.fill(0); for (const s of 'lr') { this.p[this.rig.P[s + '_uparm_rz']] = 0; for (const f of FING) HANDS.relaxed[f].forEach((v, i) => this.p[this.rig.P[s + '_' + f + ['1_rz', '2_rz', '3_rz', '1_ry'][i]]] = v); } this.full = false; this.floor = null; this.start = null; this.trip = null; this.gap = null; this.slow = 0; this.last = null; this.w = Object.fromEntries(Object.keys(GROUPS).map(k => [k, 0])); }
  J(n) { const j = this.rig.J[n] * 3, t = this.rig.t; return [t[j], t[j + 1], t[j + 2]]; }
  toe(s) { const k = this.rig.J[s + '_foot'] * 4, q = this.rig.q; return qrot(q[k], q[k + 1], q[k + 2], q[k + 3], this.f0[s]); }
  dir(a, b) { return nrm(sub(this.J(b), this.J(a))); }
  // f: { W: 33 body points in metres (body frame), v: visibility per point, hand: { l, r } 21 points or null, head: { fwd, up } or null, img: placing in the picture }
  solve(f) {
    const { rig: r, p } = this, { W, v } = f, w = {}, see = (...i) => Math.min(...i.map(k => v[k])), put = (R, k, a, b, g) => { for (let i = 0; i < 3; i++) R[k + i] = (a[i] - b[i]) * g; return k + 3; };
    r.fk(p); const sh = see(11, 12), hip = see(23, 24), kn = Math.max(Math.min(v[25], v[23]), Math.min(v[26], v[24])); // whole-body fitting needs hips and at least one knee
    if (W && sh > .4) {
      this.full = this.full ? hip > .4 && kn > .3 : hip > .6 && kn > .5; const S = nrm(sub(W[11], W[12])), U = nrm(sub(mid(W[11], W[12]), mid(W[23], W[24])));
      if (this.full) { const H = nrm(sub(W[23], W[24])); this.whole.run(p, R => { const a = this.J('l_upleg'), b = this.J('r_upleg'), c = this.J('l_uparm'), d = this.J('r_uparm'); let k = put(R, 0, H, nrm(sub(a, b)), .8); k = put(R, k, S, nrm(sub(c, d)), 1); return put(R, k, U, nrm(sub(mid(c, d), mid(a, b))), 1.4); }); }
      else { for (const n of ROOT) { r.P[n] >= 0 && (p[r.P[n]] *= .8); } r.fk(p); const hv = smooth(.3, .7, hip), T = nrm(mix([S[1] * -.35, 1, 0], [U[0], U[1], U[2] * .4], hv)); this.bust.run(p, R => { const c = this.J('l_uparm'), d = this.J('r_uparm'); const k = put(R, 0, S, nrm(sub(c, d)), 1); return put(R, k, T, nrm(sub(mid(c, d), mid(this.J('l_upleg'), this.J('r_upleg')))), .4 + hv); }); }
      w.torso = 1; w.root = this.full ? 1 : 0; r.fk(p);
      for (const [s, a, b, c, i5, i17, h] of [['l', 11, 13, 15, 19, 17, f.hand?.l], ['r', 12, 14, 16, 20, 18, f.hand?.r]]) {
        const e = smooth(.25, .6, v[b]), g = smooth(.25, .6, v[c]) * e, up = nrm(sub(W[b], W[a])), lo = nrm(sub(W[c], W[b])); w[s === 'l' ? 'armL' : 'armR'] = e; if (e < .02) continue;
        const F = h ? nrm(sub(h[9], h[0])) : nrm(sub(mid(W[i5], W[i17]), W[c])), N = h ? palm(h[0], h[5], h[17], s) : null, hw = h ? .7 : .12 * g;
        const res = R => { const A = this.J(s + '_uparm'), B = this.J(s + '_lowarm'), C = this.J(s + '_wrist'), M = this.J(s + '_middle1'); let k = put(R, 0, up, nrm(sub(B, A)), 1.4); k = put(R, k, lo, nrm(sub(C, B)), 1.4 * g + .02); k = put(R, k, F, nrm(sub(M, C)), hw); if (N) k = put(R, k, N, palm(C, this.J(s + '_index1'), this.J(s + '_pinky1'), s), .5); return k; };
        const fit = this.arm[s], i = fit.par, was = i.map(k => p[k]); let err = fit.run(p, res, 5);
        if (err > .25) { // stuck behind a limit: try again from a few well-spread arm poses and keep the best
          let best = i.map(k => p[k]); for (const q of [[0, 0, 0, 0, .8, .4, -.4, 0, 0], [.2, 0, .8, .4, -.6, 1.2, -.4, 0, 0], [.3, 0, -.6, .6, 1.2, 1.2, -.4, 0, 0], [.1, 0, 0, -.6, .4, 1.4, -.6, 0, 0]]) { i.forEach((k, n) => p[k] = q[n]); r.fk(p); const e2 = fit.run(p, res, 9); if (e2 < err * .8) { err = e2; best = i.map(k => p[k]); } } i.forEach((k, n) => p[k] = best[n]); r.fk(p); }
        this.err ||= {}; this.err[s] = err;
        if (h) { r.fk(p); this.fingers(s, h, p); } w[s === 'l' ? 'handL' : 'handR'] = h ? 1 : 0;
      }
      if (this.full) for (const [s, a, b, c, he, to] of [['l', 23, 25, 27, 29, 31], ['r', 24, 26, 28, 30, 32]]) {
        const e = smooth(.2, .55, v[b]), g = smooth(.2, .55, v[c]) * e, ft = smooth(.3, .7, see(he, to)) * g, up = nrm(sub(W[b], W[a])), lo = nrm(sub(W[c], W[b])), fo = nrm(sub(W[to], W[he])); w[s === 'l' ? 'legL' : 'legR'] = e;
        this.leg[s].run(p, R => { const A = this.J(s + '_upleg'), B = this.J(s + '_lowleg'), C = this.J(s + '_foot'), D = this.J(s + '_ball'), y = this.toe(s); let k = put(R, 0, up, nrm(sub(B, A)), 1.4 * e); k = put(R, k, lo, nrm(sub(C, B)), 1.4 * g); return put(R, k, fo, y, .8 * ft); }, 6);
      }
    } else { this.full = false; for (const n of [...ROOT, ...SPINE]) p[r.P[n]] *= .9; r.fk(p); }
    if (f.head) { aimHead(this.head, r, this.h0, p, f.head.fwd, f.head.up); w.head = 1; }
    for (const g in this.w) this.w[g] += ((w[g] || 0) - this.w[g]) * .25; // a part that drops out of view lets go gently
    r.fk(p); this.place(f); return this;
  }
  aim(h) { const { rig: r, p } = this; r.fk(p); aimHead(this.head, r, this.h0, p, h.fwd, h.up); this.w.head += (1 - this.w.head) * .25; }
  fingers(s, h, p) {
    // finger directions are carried over from the seen palm to the palm of the rig
    const Mh = frame(h[0], h[5], h[17], h[9], s), Mr = frame(this.J(s + '_wrist'), this.J(s + '_index1'), this.J(s + '_pinky1'), this.J(s + '_middle1'), s), carry = v => { const l = Mh.map(e => dot(e, v)); return nrm([0, 1, 2].map(i => Mr[0][i] * l[0] + Mr[1][i] * l[1] + Mr[2][i] * l[2])); };
    ['thumb', ...FING].forEach((f, i) => { const T = [1, 2, 3].map(k => carry(nrm(sub(h[i * 4 + k + 1], h[i * 4 + k])))), J = ['1', '2', '3', '_null'].map(n => s + '_' + f + n); this.finger[s][f].run(p, R => { let k = 0; for (let i = 0; i < 3; i++) { const u = this.dir(J[i], J[i + 1]); for (let q = 0; q < 3; q++) R[k++] = T[i][q] - u[q]; } return k; }, 4); });
  }
  // where the body is: feet on the floor, travel and jumps read from the picture
  place(f) {
    const r = this.rig, p = this.p, low = s => Math.min(this.J(s + '_foot')[1] - 7.39, this.J(s + '_ball')[1] - 2.08), a = low('l'), b = low('r'); this.lift = -Math.min(a, b); this.hipY = this.J('root')[1]; this.air = 0;
    const g = this.full && f.img; if (!g) { this.floor = null; this.con = [1, 1, 1, 1]; return; }
    // px per metre from the bones that show their full length, so turning sideways does not read as walking away
    this.size = this.start ? this.size + (g.size - this.size) * .12 : g.size; const x = g.hip[0] / this.size, z = -1.15 * Math.max(g.w, g.h) / this.size, y = g.foot / this.size; this.start ||= [x, z]; this.floor ??= y;
    const to = [(x - this.start[0]) * 100, (z - this.start[1]) * 100], pr = this.trip && this.start.on ? this.trip : to, dv = to.map((v, i) => v - pr[i]), dl = Math.hypot(...dv), top = 16; this.trip = dl > top ? pr.map((v, i) => v + dv[i] * top / dl) : to; this.start.on = true;  this.floor += (y - this.floor) * (y > this.floor ? .5 : .03); const up = (this.floor - y) * 100; this.air = up > 6 ? Math.min(60, up - 4) : 0;
    // contact: the lower foot stands; the other one too while it is near the floor and hardly moves against the first.
    // One camera cannot tell a few centimetres of height, so a still foot is put down rather than left hovering.
    const h = s => [this.J(s + '_foot')[1] - 7.39 + this.lift, this.J(s + '_ball')[1] - 2.08 + this.lift], H = { l: h('l'), r: h('r') }, d = sub(this.J('l_foot'), this.J('r_foot')), v = this.gap ? Math.hypot(...sub(d, this.gap)) * 30 : 0; this.gap = d; this.slow = (this.slow ?? 0) + (v - (this.slow ?? 0)) * .4; const still = this.slow < (this.stood ? 55 : 35); this.stood = still; const lowest = Math.min(...H.l) < Math.min(...H.r) ? 'l' : 'r';
    this.con = this.air ? [0, 0, 0, 0] : ['l', 'r'].flatMap(s => { const m = Math.min(...H[s]), near = m < (still ? 14 : s === lowest ? 4 : 2.5); return H[s].map(y => near && y - (still ? m : 0) < (still ? 5 : 3.2) ? 1 : 0); });
  }
}
const palm = (w, i, k, s) => { const n = nrm(cross(sub(i, w), sub(k, w))); return s === 'l' ? n.map(x => -x) : n; };
const frame = (w, i, k, m, s) => { const f = nrm(sub(m, w)), n0 = palm(w, i, k, s), n = nrm(sub(n0, f.map(x => x * dot(f, n0)))); return [f, n, cross(f, n)]; };
// The tracker marks shoulders a little inside the real joint, the ankle a little behind it and the heel above the sole.
// Measured on a film of our own character with known joints; moved here to where MHR has its joints.
export function anatomy(W) {
  const w = W.map(p => p.slice()), S = sub(W[11], W[12]), add = (i, d, k) => { for (let q = 0; q < 3; q++) w[i][q] += d[q] * k; }; add(11, S, .09); add(12, S, -.09);
  for (const [k, a, h, t] of [[25, 27, 29, 31], [26, 28, 30, 32]]) { const f = nrm(sub(W[t], W[h])), l = nrm(sub(W[k], W[a])), g = nrm(sub(f, l.map(x => x * dot(f, l)))), n = nrm(sub(l, f.map(x => x * dot(f, l)))), len = Math.hypot(...sub(W[k], W[a])); add(a, g, .10 * len); const fl = Math.hypot(...sub(W[t], W[h])); add(t, n, .23 * fl); } return w;
}
