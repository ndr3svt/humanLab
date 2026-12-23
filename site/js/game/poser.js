// Plays the solved poses of poses.js on any body: blends from one to the next, keeps the hands and feet that carry
// weight planted, and hands the body back to the walking engine without a jump.
// It plugs into a Motion from outside (two methods of the instance are wrapped), so motion.js stays untouched.
import { POSES, NAMES } from './poses.js';
import { HIP, palmN } from '../motion.js';
const SOLE = 2.12;      // the poses were solved in trainers; a barefoot body stands this much lower, but its hands and its seat stay where they are
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), S = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k) => a.map((v, i) => v + b[i] * k);
const K = NAMES.length, at = Object.fromEntries(NAMES.map((n, i) => [n, i])), ODD = /^root_(tx|ry|rz)$|^(spine|neck|head)_(twist|lean)/;
// left and right share the sign of their angles, so a mirrored pose swaps the sides and flips what turns or leans
const MIRROR = NAMES.map(n => ODD.test(n) ? [at[n], -1] : /^[lr]_/.test(n) ? [at[(n[0] === 'l' ? 'r' : 'l') + n.slice(1)], 1] : [at[n], 1]);

// Damped least squares like ik.js, but it starts from last frame's angles while it leans towards the pose, and no angle
// turns faster than `most` in one frame. A leg that swings past a deep bend stays on its side instead of flipping.
const LEGW = [1, .4, .2, .2, 1.4, .3, .3], N = 7, A = new Float64Array(N * N), b = new Float64Array(N), R0 = new Float64Array(12), R1 = new Float64Array(12), G = Array.from({ length: N }, () => new Float64Array(12));
function track(c, p, last, residual, w, most) {
  const { rig, par, col } = c, jp = rig.jp, lim = rig.lim, own = par.map(i => p[i]), set = (k, x) => { const i = par[k], d = x - p[i]; if (!d) return; p[i] = x; for (const [q, v] of col[k]) jp[q] += v * d; }; if (last) for (let k = 0; k < N; k++) set(k, last[k]);
  for (let it = 0; it < 6; it++) {
    c.fk(); const m = residual(R0); for (let k = 0; k < N; k++) { for (const [q, v] of col[k]) jp[q] += v * 1e-3; c.fk(); residual(R1); for (const [q, v] of col[k]) jp[q] -= v * 1e-3; for (let i = 0; i < m; i++) G[k][i] = (R1[i] - R0[i]) * 1e3; }
    for (let i = 0; i < N; i++) { for (let j = 0; j < N; j++) { let s = 0; for (let q = 0; q < m; q++) s += G[i][q] * G[j][q]; A[i * N + j] = s; } A[i * N + i] += 2.5 + w[i] * 2; let s = w[i] * 2 * (own[i] - p[par[i]]); for (let q = 0; q < m; q++) s -= G[i][q] * R0[q]; b[i] = s; }
    for (let i = 0; i < N; i++) for (let r = i + 1; r < N; r++) { const f = A[r * N + i] / A[i * N + i]; for (let q = i; q < N; q++) A[r * N + q] -= f * A[i * N + q]; b[r] -= f * b[i]; } for (let i = N - 1; i >= 0; i--) { for (let q = i + 1; q < N; q++) b[i] -= A[i * N + q] * b[q]; b[i] /= A[i * N + i]; }
    for (let k = 0; k < N; k++) { const i = par[k]; let x = p[i] + clamp(b[k], -.4, .4); if (last) x = clamp(x, last[k] - most, last[k] + most); set(k, clamp(x, lim[i * 2], lim[i * 2 + 1])); }
  }
  c.fk(); return par.map(i => p[i]);
}
export class Poser {
  constructor(h) {
    this.h = h; this.m = h.motion; this.rig = h.rig; this.id = NAMES.map(n => h.rig.P[n]); this.cache = {}; this.active = false; this.to = null; this.t = 0; this.dur = 1; this.time = 0; this.zero = new Float32Array(204);
    const m = this.m, feet = m.solveFeet, spring = m.spring;
    m.solveFeet = (dt, p, con) => this.active ? this.contacts(dt, p) : feet.call(m, dt, p, con);
    m.spring = dt => { m.act?.def.fingers?.(m.act, h.p, m); spring.call(m, dt); };       // last word on the fingers, after the hand poses
  }
  // a pose fitted to this body: angles as solved, contact points moved with leg length
  fit(name, mirror) {
    const k = this.m.scale, lift = SOLE - this.m.thick, key = name + (mirror ? '~' : ''), c = this.cache[key]; if (c && c.k === k && c.lift === lift) return c;
    const P = POSES[name], v = Float32Array.from(P.p, (x, i) => mirror ? P.p[MIRROR[i][0]] * MIRROR[i][1] : x), on = P.on.map(s => mirror ? s[0] + (s[1] === 'l' ? 'r' : 'l') : s), z = this.zero, o = { k, lift, v, on, foot: {}, hand: {} };
    z.fill(0); this.id.forEach((i, j) => z[i] = v[j]); this.rig.fk(z); const q = P.abs ? 1 : k, sc = a => [a[0] * q, a[1], a[2] * q];
    for (const s of 'lr') { o.foot[s] = { a: sc(this.m.J(s + '_foot')), b: sc(this.m.J(s + '_ball')) }; o.hand[s] = this.hand(s); o.hand[s].at = sc(o.hand[s].at); o.hand[s].at[1] += lift; } if (P.abs) v[1] += lift / 10;
    if (!P.abs) { v[0] *= k; v[2] *= k; v[1] = (v[1] * 10 + HIP) * k / 10 - HIP / 10; }
    return this.cache[key] = o;
  }
  hand(s) { const J = this.rig.J, a = this.m.J(s + '_wrist'); return { at: a, f: nrm(sub(this.m.J(s + '_middle1'), a)), p: palmN(this.rig.t, J[s + '_wrist'] * 3, J[s + '_index1'] * 3, J[s + '_pinky1'] * 3, s) }; }
  begin() {
    const p = this.h.p; this.rig.fk(p); const foot = {}, hand = {}; for (const s of 'lr') { foot[s] = { a: this.m.J(s + '_foot'), b: this.m.J(s + '_ball'), w: 1 }; hand[s] = { ...this.hand(s), w: 0 }; }
    this.last = {}; this.now = { v: Float32Array.from(this.id, i => p[i]), foot, hand }; this.active = true; this.to = null; this.from = this.now; this.t = this.dur = 1;
  }
  go(name, dur, mirror) { const n = this.now; this.from = { v: n.v.slice(), foot: structuredClone(n.foot), hand: structuredClone(n.hand) }; this.to = name === 'stand' ? null : this.fit(name, mirror); this.t = 0; this.dur = Math.max(.01, dur); }
  get done() { return this.t >= this.dur; }
  end() { this.active = false; const m = this.m; m.feet = { l: m.foot(), r: m.foot() }; m.feet.l.h = m.feet.r.h = m.groundY; m.dropY = 0; }
  // called from the action's pose hook, on top of whatever the walking engine wanted
  pose(p) {
    const { id, now, from, to } = this, u = clamp(this.t / this.dur, 0, 1), e = S(u); let live = null; if (!to) { this.rig.fk(p); live = { l: { a: this.m.J('l_foot'), b: this.m.J('l_ball') }, r: { a: this.m.J('r_foot'), b: this.m.J('r_ball') } }; }
    for (let i = 0; i < K; i++) { const g = to ? to.v[i] : p[id[i]]; now.v[i] = lerp(from.v[i], g, e); }
    for (const s of 'lr') {
      const F = from.foot[s], N = now.foot[s], T = to ? to.foot[s] : live[s], w = to ? (to.on.includes('f' + s) ? 1 : 0) : 1, d = F.w > .5 && w ? Math.hypot(F.a[0] - T.a[0], F.a[2] - T.a[2]) : 0;
      if (d > 2.5) { const k = clamp((u - (s === 'l' ? .06 : .42)) / .52, 0, 1), q = S(k), up = Math.sin(Math.PI * k) * Math.min(14, 3 + d * .09); N.a = mix(F.a, T.a, q); N.b = mix(F.b, T.b, q); N.a[1] += up * 1.15; N.b[1] += up; N.w = 1; }      // one foot, then the other
      else { N.w = lerp(F.w, w, e); if (w) { const q = F.w > .05 ? e : 1; N.a = mix(F.a, T.a, q); N.b = mix(F.b, T.b, q); } }
      const H = from.hand[s], M = now.hand[s], hw = to?.on.includes('h' + s) ? 1 : 0; M.w = lerp(H.w, hw, S(hw ? (u - .25) / .6 : u / .45)); if (hw) { const q = H.w > .5 ? e : 1, G = to.hand[s]; M.at = mix(H.at, G.at, q); M.f = nrm(mix(H.f, G.f, q)); M.p = nrm(mix(H.p, G.p, q)); }
    }
    const T = this.time, P = this.rig.P, b = Math.sin(T * 1.45), n = Math.sin(T * .9) * .6 + Math.sin(T * 1.7 + 1) * .4, k = to ? e : 1 - e; for (let i = 0; i < K; i++) p[id[i]] = now.v[i];
    p[P.spine_bend1] -= .012 * b * k; p[P.l_clavicle_ry] += .010 * b * k; p[P.r_clavicle_ry] += .010 * b * k; p[P.spine_lean0] += .008 * n * k; p[P.head_lean] += .010 * n * k;      // breath and a trace of balance
  }
  contacts(dt, p) {
    const m = this.m, r = this.rig, t = r.t; this.time += dt; this.t += dt; m.groundY += (m.ground(m.pos.x, m.pos.z) - m.groundY) * (1 - Math.exp(-dt * 9)); m.pos.y = m.thick + m.groundY; const palm = 5.2 - m.thick, tips = SOLE + 1.2 - m.thick;
    let dn = 0; for (const s of 'lr') { const F = this.now.foot[s], h = m.J(s + '_upleg'), L = m.legLen * .9975, dx = Math.hypot(F.a[0] - h[0], F.a[2] - h[2]); if (F.w > .5) dn = Math.max(dn, h[1] - F.a[1] - Math.sqrt(Math.max(1, L * L - dx * dx))); } if (dn > .001) { p[1] -= Math.min(12, dn) / 10; r.fk(p); }
    for (const s of 'lr') {
      const F = this.now.foot[s], leg = m.leg[s]; let A = m.J(s + '_foot'), B = m.J(s + '_ball'); if (F.w > .01) { A = mix(A, F.a, F.w); B = mix(B, F.b, F.w); } A[1] = Math.max(A[1], 5.2); B[1] = Math.max(B[1], 2.08);      // nothing goes through the floor
      const ja = r.J[s + '_foot'] * 3, jb = r.J[s + '_ball'] * 3, flat = F.a[1] < 9 && F.w > .5 ? 1 : 0; m.sole(s);
      this.last[s] = track(leg, p, this.last[s], R => { for (let i = 0; i < 3; i++) { R[i] = A[i] - t[ja + i]; R[i + 3] = (B[i] - t[jb + i]) * 1.4; } if (!flat) return 6; const q = m.sole(s); R[6] = q[3][1] - q[2][1]; return 7; }, LEGW, dt * 11);
      const H = this.now.hand[s], h = this.hand(s); let g = h.at, f = h.f, n = h.p; if (H.w > .01) { g = mix(g, H.at, H.w); f = nrm(mix(f, H.f, H.w)); n = nrm(mix(n, H.p, H.w)); } const lim = -Math.max(0, g[1] < palm ? 0 : g[1] - tips) / 17, under = g[1] < palm || f[1] < lim - .01;
      if (H.w > .01 || under) {
        if (under) { g = [g[0], Math.max(g[1], palm), g[2]]; const fl = Math.max(f[1], -Math.max(0, g[1] - tips) / 17), k = Math.sqrt(Math.max(0, 1 - fl * fl)) / (Math.hypot(f[0], f[2]) || 1); f = [f[0] * k, fl, f[2] * k]; n = nrm(add(n, f, -n.reduce((q, v, i) => q + v * f[i], 0))); }
        const J = r.J, w = J[s + '_wrist'] * 3, i1 = J[s + '_index1'] * 3, p1 = J[s + '_pinky1'] * 3, m1 = J[s + '_middle1'] * 3;
        m.arm[s].solve(p, R => { const a = nrm([t[m1] - t[w], t[m1 + 1] - t[w + 1], t[m1 + 2] - t[w + 2]]), b = palmN(t, w, i1, p1, s); for (let i = 0; i < 3; i++) { R[i] = g[i] - t[w + i]; R[i + 3] = (f[i] - a[i]) * 8; R[i + 6] = (n[i] - b[i]) * 6; } return 9; }, { iters: 6, damp: .6, prior: .6, w: [30, 30, .6, .5, .5, .3, .6, 1, 1] });
      }
    }
  }
}
