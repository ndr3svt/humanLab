// Finds a movement and the forces under the soles together, so that the body could really do it: the pelvis needs no invisible hand, the floor only pushes, only where a sole
// touches, and a loaded sole does not slide. The recorded movement and average joint angles are wishes, physics is not. (After Mordatch et al. 2012 and Erez & Todorov 2012.)
// Everything is least squares, solved by Gauss-Newton with damping. Unknowns per frame: the pose parameters, and three force components for each contact point, in body weights.
import fs from 'fs'; import { turn } from '../../site/js/mass.js';
const G = 981, wasm = (await WebAssembly.instantiate(fs.readFileSync(new URL('./blocks.wasm', import.meta.url)), {})).instance.exports;
export class Solver {
  // free: indices of the pose parameters; ref: [frame][k] wished values; base: the other parameters; points: [{ j, v }] on joints; marks: joints whose places the wishes need
  constructor({ rig, mass, free, ref, base, h, loop = false, adv = [0, 0, 0], points, marks = [], wish = null, load = null, calm = null, steady = null }) {
    Object.assign(this, { rig, mass, free, base, h, loop, adv, points, wish, load, calm, steady }); rig.jp = new Float64Array(127 * 7); this.N = ref.length; this.n = free.length; this.K = points.length; this.nz = this.n + 3 * this.K; this.S = mass.n; this.ref = ref.map(r => Float64Array.from(r)); this.Q = this.ref.map(r => r.slice()); this.F = ref.map(() => new Float64Array(3 * this.K)); this.marks = marks.map(n => rig.J[n]);
    const par = rig.par, need = new Set(), up = j => { while (j >= 0) { need.add(j); j = par[j]; } }; mass.seg.forEach(g => up(g.j)); points.forEach(p => up(p.j)); this.marks.forEach(up); this.need = [...need].sort((a, b) => a - b); const { ptj, ptp, ptw } = rig.d, below = (j, k) => { while (j >= 0) { if (j === k) return true; j = par[j]; } return false; };
    this.col = free.map(i => { const c = []; for (let k = 0; k < ptj.length; k++) if (ptp[k] === i) c.push([ptj[k], ptw[k]]); const js = [...new Set(c.map(a => Math.floor(a[0] / 7)))]; return { c, js: this.need.filter(j => js.some(k => below(j, k))) }; });
    for (const o of this.col) { const set = new Set(o.js); o.seg = mass.seg.map((g, i) => set.has(g.j) ? i : -1).filter(i => i >= 0); o.pts = points.map((p, i) => set.has(p.j) ? i : -1).filter(i => i >= 0); o.mk = this.marks.map((j, i) => set.has(j) ? i : -1).filter(i => i >= 0); }
    this.fit = Array.from({ length: this.N }, () => this.blank());
  }
  blank() { return { c: new Float64Array(this.S * 3), q: new Float64Array(this.S * 4), all: new Float64Array(3), p: new Float64Array(this.K * 3), m: new Float64Array(this.marks.length * 3) }; }
  // everything the physics needs to know about one pose
  read(o, segs, pts, mks) {
    const { t, q, s } = this.rig, M = this.mass.seg; for (const i of segs) { const g = M[i], j = g.j, Q = [q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], v = turn(Q, g.com); for (let c = 0; c < 3; c++) o.c[i * 3 + c] = t[j * 3 + c] + v[c] * s[j]; for (let c = 0; c < 4; c++) o.q[i * 4 + c] = Q[c]; }
    for (const i of pts) { const { j, v } = this.points[i], w = turn([q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], v); for (let c = 0; c < 3; c++) o.p[i * 3 + c] = t[j * 3 + c] + w[c] * s[j]; } for (const i of mks) for (let c = 0; c < 3; c++) o.m[i * 3 + c] = t[this.marks[i] * 3 + c];
    let x = 0, y = 0, z = 0; for (let i = 0; i < this.S; i++) { const m = M[i].m; x += m * o.c[i * 3]; y += m * o.c[i * 3 + 1]; z += m * o.c[i * 3 + 2]; } o.all[0] = x; o.all[1] = y; o.all[2] = z; return o;
  }
  pose(q, o) { const r = this.rig, p = this.tmp ||= new Float64Array(204); p.set(this.base); for (let k = 0; k < this.n; k++) p[this.free[k]] = q[k]; const { ptj, ptp, ptw } = r.d, jp = r.jp; jp.fill(0); for (let k = 0; k < ptj.length; k++) jp[ptj[k]] += ptw[k] * p[ptp[k]]; for (const j of this.need) r.joint(j); return this.read(o, this.allS ||= [...Array(this.S).keys()], this.allP ||= [...Array(this.K).keys()], this.allM ||= this.marks.map((_, i) => i)); }
  // momentum between two frames, for one unit of mass: how the centre moves, and turning about it
  half(a, b, out, ox = 0, oy = 0, oz = 0) {
    const M = this.mass.seg, ih = 1 / this.h, vx = (b.all[0] + ox - a.all[0]) * ih, vy = (b.all[1] + oy - a.all[1]) * ih, vz = (b.all[2] + oz - a.all[2]) * ih; let X = 0, Y = 0, Z = 0;
    for (let i = 0; i < this.S; i++) {
      const g = M[i], k = i * 3, m = g.m, rx = (a.c[k] + b.c[k] - a.all[0] - b.all[0]) / 2, ry = (a.c[k + 1] + b.c[k + 1] - a.all[1] - b.all[1]) / 2, rz = (a.c[k + 2] + b.c[k + 2] - a.all[2] - b.all[2]) / 2, ux = (b.c[k] + ox - a.c[k]) * ih - vx, uy = (b.c[k + 1] + oy - a.c[k + 1]) * ih - vy, uz = (b.c[k + 2] + oz - a.c[k + 2]) * ih - vz;
      const e = i * 4, ax = a.q[e], ay = a.q[e + 1], az = a.q[e + 2], aw = a.q[e + 3], bx = b.q[e], by = b.q[e + 1], bz = b.q[e + 2], bw = b.q[e + 3], sg = ax * bx + ay * by + az * bz + aw * bw < 0 ? -2 * ih : 2 * ih, wx = (-bw * ax + bx * aw - by * az + bz * ay) * sg, wy = (-bw * ay + bx * az + by * aw - bz * ax) * sg, wz = (-bw * az - bx * ay + by * ax + bz * aw) * sg;
      const [lx, ly, lz] = turn([ax, ay, az, aw], g.axis), along = (wx * lx + wy * ly + wz * lz) * (g.il - g.it), it = g.it;
      X += m * (ry * uz - rz * uy + it * wx + along * lx); Y += m * (rz * ux - rx * uz + it * wy + along * ly); Z += m * (rx * uy - ry * ux + it * wz + along * lz);
    }
    out[0] = vx; out[1] = vy; out[2] = vz; out[3] = X; out[4] = Y; out[5] = Z; return out;
  }
  // moment of the forces f about the centre of the body
  arm(o, f, out) { let X = 0, Y = 0, Z = 0; for (let k = 0; k < this.K; k++) { const i = k * 3, fx = f[i], fy = f[i + 1], fz = f[i + 2], x = o.p[i] - o.all[0], y = o.p[i + 1] - o.all[1], z = o.p[i + 2] - o.all[2]; X += y * fz - z * fy; Y += z * fx - x * fz; Z += x * fy - y * fx; } out[0] = X; out[1] = Y; out[2] = Z; return out; }
  at(t) { const N = this.N; return this.loop ? ((t % N) + N) % N : t; }
  turns(t) { return this.loop ? Math.floor(t / this.N) : 0; }
  has(t) { return this.loop || (t >= 0 && t < this.N); }
  // residuals and, when H is given, the normal equations
  sum(Q, F, w, H, g) {
    const { N, n, K, nz, h, free } = this, fit = this.fit, A = this.adv, leg = this.mass.leg; let cost = 0; for (let t = 0; t < N; t++) this.pose(Q[t], fit[t]);
    const add = (r, W, parts) => { r *= W; cost += r * r; if (!H) return; for (const [t, J, off, m] of parts) { const G_ = g[t]; for (let i = 0; i < m; i++) if (J[i]) G_[off + i] += W * J[i] * r; } for (const a of parts) for (const b of parts) this.put(H, a, b, W * W); };
    // physics
    const hs = Array.from({ length: N }, () => null), off = t => A.map(v => v * (this.turns(t + 1) - this.turns(t))); for (let t = 0; t < N; t++) if (this.has(t + 1)) { const o = off(t); hs[t] = this.half(fit[t], fit[this.at(t + 1)], new Float64Array(6), ...o); }
    let D = null; if (H) { // how every frame's figures change with every parameter
      D = this.D ||= Array.from({ length: N }, () => ({ prev: new Float64Array(6 * n), next: new Float64Array(6 * n), mom: new Float64Array(3 * n), com: new Float64Array(3 * n), p: new Float64Array(3 * K * n), m: this.steady && new Float64Array(this.marks.length * 3 * n), w: null })); const o = this.blank(), a6 = new Float64Array(6), m3 = new Float64Array(3), m0 = new Float64Array(3), e = 1e-4, rig = this.rig, sT = new Float64Array(rig.t.length), sQ = new Float64Array(rig.q.length);
      for (let t = 0; t < N; t++) {
        const b = fit[t], d = D[t]; this.pose(Q[t], this.scratch ||= this.blank()); sT.set(rig.t); sQ.set(rig.q); this.arm(b, F[t], m0); const w0 = this.wish ? this.wish(t, b, Q[t], this) : []; if (!d.w || d.w.length !== w0.length * n) d.w = new Float64Array(w0.length * n); d.w0 = w0; const pt = this.has(t - 1) ? this.at(t - 1) : -1, nt = this.has(t + 1) ? this.at(t + 1) : -1, oa = pt >= 0 ? off(t - 1) : null, ob = nt >= 0 ? off(t) : null, q = Q[t].slice();
        for (let i = 0; i < n; i++) {
          const C = this.col[i]; for (const [k, v] of C.c) rig.jp[k] += v * e; for (const j of C.js) rig.joint(j); o.c.set(b.c); o.q.set(b.q); o.p.set(b.p); o.m.set(b.m); this.read(o, C.seg, C.pts, C.mk); for (const [k, v] of C.c) rig.jp[k] -= v * e; for (const j of C.js) { for (let c = 0; c < 3; c++) rig.t[j * 3 + c] = sT[j * 3 + c]; for (let c = 0; c < 4; c++) rig.q[j * 4 + c] = sQ[j * 4 + c]; }
          if (pt >= 0) { this.half(fit[pt], o, a6, ...oa); const h0 = hs[pt]; for (let c = 0; c < 6; c++) d.prev[c * n + i] = (a6[c] - h0[c]) / e; } if (nt >= 0) { this.half(o, fit[nt], a6, ...ob); const h0 = hs[t]; for (let c = 0; c < 6; c++) d.next[c * n + i] = (a6[c] - h0[c]) / e; }
          this.arm(o, F[t], m3); for (let c = 0; c < 3; c++) { d.mom[c * n + i] = (m3[c] - m0[c]) / e; d.com[c * n + i] = (o.all[c] - b.all[c]) / e; } for (let c = 0; c < 3 * K; c++) d.p[c * n + i] = (o.p[c] - b.p[c]) / e; if (d.m) for (let c = 0; c < o.m.length; c++) d.m[c * n + i] = (o.m[c] - b.m[c]) / e; if (w0.length) { q[i] += e; const w1 = this.wish(t, o, q, this); q[i] -= e; for (let c = 0; c < w0.length; c++) d.w[c * n + i] = (w1[c] - w0[c]) / e; }
        }
      }
    }
    const m3 = new Float64Array(3), ih = 1 / h; for (let t = 0; t < N; t++) {
      const b = fit[t], f = F[t], P = this.has(t - 1) ? this.at(t - 1) : -1, X = this.has(t + 1) ? this.at(t + 1) : -1; const wr = w.root;
      if (P >= 0 && X >= 0) { // what a hand from outside would have to do
        const a = hs[P], c = hs[t]; this.arm(b, f, m3); for (let k = 0; k < 6; k++) {
          const lin = k < 3, sc = lin ? 1 / G : 1 / (G * leg), r = (c[k] - a[k]) * ih * sc + (k === 1 ? 1 : 0) - (lin ? fsum(f, k) : m3[k - 3] / leg), W = 1 / wr; if (!H) { add(r, W, null); continue; }
          const jp = new Float64Array(n), jt = new Float64Array(n), jn = new Float64Array(n), jf = new Float64Array(3 * K); const dP = D[P].next, dT = D[t], dX = D[X].prev; for (let i = 0; i < n; i++) { jp[i] = -dP[k * n + i] * ih * sc; jt[i] = (dT.next[k * n + i] - dT.prev[k * n + i]) * ih * sc - (lin ? 0 : dT.mom[(k - 3) * n + i] / leg); jn[i] = dX[k * n + i] * ih * sc; }
          for (let q = 0; q < K; q++) if (lin) jf[q * 3 + k] = -1; else { const x = b.p[q * 3] - b.all[0], y = b.p[q * 3 + 1] - b.all[1], z = b.p[q * 3 + 2] - b.all[2], s = -1 / leg; if (k === 3) { jf[q * 3 + 2] = y * s; jf[q * 3 + 1] = -z * s; } else if (k === 4) { jf[q * 3] = z * s; jf[q * 3 + 2] = -x * s; } else { jf[q * 3 + 1] = x * s; jf[q * 3] = -y * s; } }
          add(r, W, [[P, jp, 0, n], [t, jt, 0, n], [X, jn, 0, n], [t, jf, n, 3 * K]]);
        } }
      // wishes: stay near the recording, move smoothly
      for (let i = 0; i < n; i++) { const W = w.near[i] * (w.time ? w.time[t] : 1); if (W) this.one(H, g, t, i, W * W); const r = (Q[t][i] - this.ref[t][i]) * W; cost += r * r; if (g) g[t][i] += W * r; }
      if (this.has(t - 2) && this.has(t + 1)) { const T = [t + 1, t, t - 1, t - 2].map(u => this.at(u)), R = [t + 1, t, t - 1, t - 2].map(u => this.turns(u)), k = [1, -3, 3, -1]; for (let i = 0; i < n; i++) { const W = w.jerk[i]; let r = 0; for (let a = 0; a < 4; a++) r += k[a] * (Q[T[a]][i] - this.ref[T[a]][i] * w.keep + (free[i] < 3 ? A[free[i]] / 10 * R[a] : 0)); r *= W; cost += r * r; if (H) for (let a = 0; a < 4; a++) { g[T[a]][i] += W * k[a] * r; for (let c = 0; c < 4; c++) this.two(H, T[a], i, T[c], i, W * W * k[a] * k[c]); } } }
      // whoever begins and ends at rest does not move between the first two frames and the last two
      if (w.rest && !this.loop && (t === 0 || t === N - 2)) for (let i = 0; i < n; i++) { const W = w.rest, r = (Q[t + 1][i] - Q[t][i]) * W; cost += r * r; if (H) { g[t + 1][i] += W * r; g[t][i] -= W * r; this.one(H, g, t, i, W * W); this.one(H, g, t + 1, i, W * W); this.two(H, t, i, t + 1, i, -W * W); this.two(H, t + 1, i, t, i, -W * W); } }
      // what carries the eyes is kept steady. calm: sums of joint angles (how far a part of the trunk is turned) and how hard they may be turned, rad/s2; steady: marks and how hard they may be pushed, cm/s2
      if (P >= 0 && X >= 0) { const i2 = ih * ih, line = (J, k) => J.map(v => v * k);
        for (const { c, a } of this.calm || []) { let v = 0; for (const [i, k] of c) v += k * (Q[X][i] - 2 * Q[t][i] + Q[P][i]) * i2; const J = H && new Float64Array(n); if (H) for (const [i, k] of c) J[i] = k * i2; add(v, 1 / a, H && [[X, J, 0, n], [t, line(J, -2), 0, n], [P, J, 0, n]]); }
        for (const { k, a } of this.steady || []) for (let c = 0; c < 3; c++) if (a[c]) { const o = k * 3 + c, v = (fit[X].m[o] + A[c] * this.turns(t + 1) - 2 * b.m[o] + fit[P].m[o] + A[c] * this.turns(t - 1)) * i2; add(v, 1 / a[c], H && [[X, scaled(D[X].m, o * n, n, i2), 0, n], [t, scaled(D[t].m, o * n, n, -2 * i2), 0, n], [P, scaled(D[P].m, o * n, n, i2), 0, n]]); } }
      if (this.wish) { const r = H ? D[t].w0 : this.wish(t, b, Q[t], this); for (let c = 0; c < r.length; c++) add(r[c], 1, H && [[t, D[t].w.subarray(c * n, c * n + n), 0, n]]); }
      for (let i = 0; i < n; i++) { const lo = this.rig.lim[free[i] * 2], hi = this.rig.lim[free[i] * 2 + 1], x = Q[t][i], r = x < lo ? x - lo : x > hi ? x - hi : 0; if (r) { cost += (r * w.lim) ** 2; if (H) { g[t][i] += w.lim * w.lim * r; this.one(H, g, t, i, w.lim * w.lim); } } }
      // the floor: pushes only, only where the sole is, and what it pushes does not slide
      for (let k = 0; k < K; k++) {
        const c = k * 3, fn = f[c + 1], y = b.p[c + 1] - this.floor(t, k), hp = Math.max(y, 0), pt = this.points[k], J = H && D[t].p, light = (1 + (this.ease ? this.ease(t, k) : 0)) / w.f ** 2; for (let a = 0; a < 3; a++) { cost += f[c + a] ** 2 * light; if (H) { g[t][n + c + a] += f[c + a] * light; this.one(H, g, t, n + c + a, light); } }
        if (P >= 0) for (let a = 0; a < 3; a++) { const r = f[c + a] - F[P][c + a], W = 1 / w.df ** 2; cost += r * r * W; if (H) { g[t][n + c + a] += r * W; g[P][n + c + a] -= r * W; this.one(H, g, t, n + c + a, W); this.one(H, g, P, n + c + a, W); this.two(H, t, n + c + a, P, n + c + a, -W); this.two(H, P, n + c + a, t, n + c + a, -W); } }
        if (fn !== 0 || hp > 0) { const W = 1 / w.gap; add(fn * hp, W, H && [[t, scaled(J, (c + 1) * n, n, y > 0 ? fn : 0), 0, n], [t, unit(3 * K, c + 1, hp), n, 3 * K]]); }
        if (P >= 0 && X >= 0) for (const a of [0, 2]) { const op = A[a] * (this.turns(t - 1)), ox = A[a] * this.turns(t + 1), v = (fit[X].p[c + a] + ox - fit[P].p[c + a] - op) * ih / 2 - (this.belt?.[a] || 0); add(fn * v, 1 / w.slip, H && [[X, scaled(D[X].p, (c + a) * n, n, fn * ih / 2), 0, n], [P, scaled(D[P].p, (c + a) * n, n, -fn * ih / 2), 0, n], [t, unit(3 * K, c + 1, v), n, 3 * K]]); const st = this.still ? this.still(t, k) : 0; if (st) add(v, st / w.still, H && [[X, scaled(D[X].p, (c + a) * n, n, ih / 2), 0, n], [P, scaled(D[P].p, (c + a) * n, n, -ih / 2), 0, n]]); }
        // a foot lands, it is not stopped: how hard its points are braked and pushed on their way counts as well, in cm/s2
        if (w.acc && P >= 0 && X >= 0) { const st = this.soft ? this.soft(t, k) : 1; if (st) for (let a = 0; a < 3; a++) { const op = A[a] * this.turns(t - 1), ox = A[a] * this.turns(t + 1), v = (fit[X].p[c + a] + ox - 2 * b.p[c + a] + fit[P].p[c + a] + op) * ih * ih, i2 = ih * ih; add(v, st / w.acc, H && [[X, scaled(D[X].p, (c + a) * n, n, i2), 0, n], [t, scaled(J, (c + a) * n, n, -2 * i2), 0, n], [P, scaled(D[P].p, (c + a) * n, n, i2), 0, n]]); } }
        if (y < 0) add(y, 1 / w.pen, H && [[t, scaled(J, (c + 1) * n, n, 1), 0, n]]); if (fn < 0) add(fn, 1 / w.cone, H && [[t, unit(3 * K, c + 1, 1), n, 3 * K]]);
        for (const a of [0, 2]) { const ex = Math.abs(f[c + a]) - .6 * Math.max(fn, 0); if (ex > 0) { const u = unit(3 * K, c + a, Math.sign(f[c + a])); if (fn > 0) u[c + 1] = -.6; add(ex, 1 / w.cone, H && [[t, u, n, 3 * K]]); } }
      }
    }
    return cost;
  }
  floor() { return 0; }
  // the matrix is stored by blocks: H[t][d] couples frame t with frame t + d (d = 0..3)
  put(H, [ta, Ja, oa, ma], [tb, Jb, ob, mb], W) { const d = this.gap(ta, tb); if (d < 0) return; const B = H[ta][d], nz = this.nz; for (let i = 0; i < ma; i++) { const x = Ja[i] * W; if (!x) continue; const r = (oa + i) * nz + ob; for (let j = 0; j < mb; j++) B[r + j] += x * Jb[j]; } }
  gap(a, b) { let d = b - a; if (this.loop && d < 0) d += this.N; return d >= 0 && d <= 3 ? d : -1; }
  one(H, g, t, i, v) { if (H) H[t][0][i * this.nz + i] += v; }
  two(H, a, i, b, j, v) { const d = this.gap(a, b); if (d >= 0) H[a][d][i * this.nz + j] += v; }
  // Cholesky on the blocks. In a cycle the last three frames also touch the first ones: they come last, and everything carries a row for them
  step(H, g, mu) {
    const { N, nz } = this, edge = this.loop ? N - 3 : N, W = wasm, n2 = nz * nz, L = this.L ||= new Map(), key = (r, c) => r * 4096 + c; let mem = new Float64Array(W.memory.buffer); const rows = t => { const r = []; for (let u = t + 1; u < N; u++) if (u <= t + 3 || (this.loop && u >= edge)) r.push(u); return r; };
    if (!L.size) { for (let t = 0; t < N; t++) for (const u of [t, ...rows(t)]) L.set(key(u, t), W.room(n2 + (n2 & 1)) / 8); mem = new Float64Array(W.memory.buffer); } for (const o of L.values()) mem.fill(0, o, o + n2);
    for (let t = 0; t < N; t++) for (let d = 0; d <= 3; d++) { if (!this.has(t + d)) continue; const u = this.at(t + d), B = H[t][d]; if (u >= t) { const o = L.get(key(u, t)); for (let i = 0; i < nz; i++) for (let k = 0; k < nz; k++) mem[o + k * nz + i] += B[i * nz + k]; } else { const o = L.get(key(t, u)); for (let i = 0; i < n2; i++) mem[o + i] += B[i]; } }
    for (let t = 0; t < N; t++) { const o = L.get(key(t, t)); for (let i = 0; i < nz; i++) mem[o + i * nz + i] += mu * mem[o + i * nz + i] + 1e-9; }
    const x = g.map(v => v.map(a => -a)), at = (r, c) => mem.subarray(L.get(key(r, c)), L.get(key(r, c)) + n2);
    for (let t = 0; t < N; t++) { const d = L.get(key(t, t)) * 8; if (!W.chol(d, nz)) return null; lower(at(t, t), x[t], nz); const R = rows(t); for (const u of R) W.right(L.get(key(u, t)) * 8, d, nz); for (const u of R) { mulVec(at(u, t), x[t], x[u], nz); for (const v of R) if (v <= u) W.sub(L.get(key(u, v)) * 8, L.get(key(u, t)) * 8, L.get(key(v, t)) * 8, nz, u === v ? 1 : 0); } }
    for (let t = N - 1; t >= 0; t--) { for (const u of rows(t)) mulT(at(u, t), x[u], x[t], nz); upper(at(t, t), x[t], nz); } return x;
  }
  solve(w, iters = 20, say = null) {
    const { N, nz, n } = this, H = this.H ||= Array.from({ length: N }, () => [0, 1, 2, 3].map(() => new Float64Array(nz * nz))), g = Array.from({ length: N }, () => new Float64Array(nz)); let mu = this.mu ?? 1e-3, c0 = 0, first = 0;
    for (let it = 0; it < iters; it++) {
      for (const b of H) for (const a of b) a.fill(0); for (const a of g) a.fill(0); c0 = this.sum(this.Q, this.F, w, H, g); first ||= c0; let ok = false, c1 = c0;
      for (let k = 0; k < 7 && !ok; k++) { const x = this.step(H, g, mu); if (x) { let most = 0; for (const v of x) for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(v[i])); const s = Math.min(1, .25 / most), Q = this.Q.map((q, t) => q.map((v, i) => v + x[t][i] * s)), F = this.F.map((f, t) => f.map((v, i) => v + x[t][n + i] * s)); c1 = this.sum(Q, F, w); if (c1 < c0) { ok = true; this.Q = Q; this.F = F; mu = Math.max(mu / 5, 1e-8); break; } } mu = Math.max(mu * 8, 1e-5); }
      if (!ok || (c0 - c1) / c0 < 1e-3) { c0 = Math.min(c0, c1); break; } c0 = c1;
    }
    this.mu = Math.min(mu, 1e-2); say?.(`${first.toFixed(0)} -> ${c0.toFixed(0)}`); return c0;
  }
  // forces to begin with: on every point near the floor that hardly moves
  guess(near = 1.2, slow = 60) { for (let t = 0; t < this.N; t++) this.pose(this.Q[t], this.fit[t]); for (let t = 0; t < this.N; t++) { const P = this.has(t - 1) ? t - 1 : t, X = this.has(t + 1) ? t + 1 : t, a = this.fit[this.at(P)], b = this.fit[this.at(X)], f = this.fit[t]; let s = 0; const W = []; for (let k = 0; k < this.K; k++) { const v = [0, 2].map(c => (b.p[k * 3 + c] + this.adv[c] * this.turns(X) - a.p[k * 3 + c] - this.adv[c] * this.turns(P)) / ((X - P) * this.h) - (this.belt?.[c] || 0)), y = Math.max(0, f.p[k * 3 + 1] - this.floor(t, k)); W.push(Math.exp(-((y / near) ** 2) - (Math.hypot(...v) / slow) ** 2) + 1e-4); s += W[k]; } for (let k = 0; k < this.K; k++) this.F[t][k * 3 + 1] = W[k] / Math.max(s, .5); } }
  // what is still missing, frame by frame: force in body weights, moment in body weights times leg length
  missing(Q = this.Q, F = this.F) { const { N, h } = this, fit = this.fit; for (let t = 0; t < N; t++) this.pose(Q[t], fit[t]); const out = [], a = new Float64Array(6), c = new Float64Array(6), m = new Float64Array(3); for (let t = 0; t < N; t++) { if (!this.has(t - 1) || !this.has(t + 1)) continue; const o = u => this.adv.map(v => v * (this.turns(u + 1) - this.turns(u))); this.half(fit[this.at(t - 1)], fit[t], a, ...o(t - 1)); this.half(fit[t], fit[this.at(t + 1)], c, ...o(t)); this.arm(fit[t], F[t], m); const r = [0, 1, 2].map(k => (c[k] - a[k]) / h / G + (k === 1) - fsum(F[t], k)), q = [0, 1, 2].map(k => (c[k + 3] - a[k + 3]) / h / G / this.mass.leg - m[k] / this.mass.leg); out.push([Math.hypot(...r), Math.hypot(...q)]); } return out; }
}
const fsum = (f, k) => { let s = 0; for (let i = k; i < f.length; i += 3) s += f[i]; return s; };
const scaled = (J, at, n, s) => { const o = new Float64Array(n); if (s) for (let i = 0; i < n; i++) o[i] = J[at + i] * s; return o; }, unit = (n, i, v) => { const o = new Float64Array(n); o[i] = v; return o; };
const lower = (L, x, n) => { for (let i = 0; i < n; i++) { let s = x[i]; const I = i * n; for (let k = 0; k < i; k++) s -= L[I + k] * x[k]; x[i] = s / L[I + i]; } }, upper = (L, x, n) => { for (let i = n - 1; i >= 0; i--) { const v = x[i] /= L[i * n + i], I = i * n; for (let k = 0; k < i; k++) x[k] -= L[I + k] * v; } };
const mulVec = (A, x, y, n) => { for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < n; k++) s += A[i * n + k] * x[k]; y[i] -= s; } }, mulT = (A, x, y, n) => { for (let i = 0; i < n; i++) { const v = x[i]; for (let k = 0; k < n; k++) y[k] -= A[i * n + k] * v; } };
