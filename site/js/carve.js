// The edges of a face. Shapes that are averages of many people are rounder than any one of them, and a scanned nose has no openings. Here every face gets back what averaging took away: ridges and folds
// are drawn sharper than their surroundings (as an unsharp mask does with a picture, only on the surface, at the scale of a nose and at that of a jaw), the nose gets nostrils with a rim, two small
// domes at its tip and an edge along its back. How much of it differs from person to person: recipe.face { edges, nose, tip, holes }
import { restNormals } from './cloth/collider.js';
const { exp, max, min, abs, hypot, sqrt, floor } = Math, S = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, spot = (x, y, z, c, r) => exp(-(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2));
// a nostril on the average head, seen from below: its middle, the direction of its long axis (to the back and outwards), half its length and width. skin.js draws its inside with the same numbers
export const HOLE = { x: 1.0, z: 14.0, ax: .62, az: -.785, long: .57, wide: .27 };
const oval = (x, z, k = 1) => { const dx = abs(x) - HOLE.x, dz = z - HOLE.z, a = (dx * HOLE.ax + dz * HOLE.az) / (HOLE.long * k), b = (dx * -HOLE.az + dz * HOLE.ax) / (HOLE.wide * k); return [sqrt(a * a + b * b), a, b]; };
export class Carve {
  constructor(d, tri) {
    const P = this.P = d.pos, n = this.n = P.length / 3, N = this.N0 = restNormals(P, tri, n), area = new Float32Array(n); this.tri = tri; for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]), s = hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 6; for (const q of [a, b, c]) area[q / 3] += s; }
    // where it may work: not at the lids, where the lips meet or at the ears, whose shapes fit other parts
    const quiet = (x, y, z) => (1 - spot(abs(x), y, z, [3.2, 162.4, 11.4], [2.3, 1.25, 3]) * .97) * (1 - .95 * spot(abs(x), y, z, [2.5, 155.4, 12], [1.0, .55, 2])) * (1 - .9 * spot(x, y, z, [0, 155.45, 13], [2.6, .32, 3])) * S(-1.5, 2.5, z) * S(146.5, 149.5, y) * (1 - S(171, 175, y)) * (1 - S(7.0, 7.7, abs(x)) * S(4, 1, z));
    const nose = (x, y, z) => S(11.4, 12.7, z) * S(156.6, 157.5, y) * (1 - S(161.8, 163.6, y)) * (1 - S(1.7, 2.6, abs(x)));
    // two scales: [reach in cm, spacing of the samples, how strongly each place takes part]
    this.scales = [[1.0, .26, (x, y, z) => [quiet(x, y, z) * nose(x, y, z), quiet(x, y, z) * (.55 * spot(abs(x), y, z, [0, 155.2, 13], [3.2, 1.7, 3]) + .25)]], [2.3, .55, (x, y, z) => [0, quiet(x, y, z) * (1 - .7 * nose(x, y, z)) * min(1, spot(abs(x), y, z, [5.6, 151.5, 7], [3.2, 3.0, 5.5]) + .9 * spot(abs(x), y, z, [5.4, 159.2, 9], [2.0, 1.7, 3.5]) + .9 * spot(abs(x), y, z, [2.6, 165, 11.5], [2.7, 1.3, 3]) + .8 * spot(x, y, z, [0, 152.2, 12.5], [2.0, 1.5, 3]) + .12)]]].map(([R, h, mask]) => {
      const gn = new Float32Array(n), ge = new Float32Array(n), at = []; for (let i = 0; i < n; i++) { const [a, b] = mask(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); gn[i] = a; ge[i] = b; if (a > .01 || b > .01) at.push(i); }
      // samples: evenly spaced, each standing for the skin around it
      const cell = new Map(), key = (a, b, c) => (a + 200) * 1e6 + (b + 200) * 1e3 + c + 200, all = []; for (let i = 0; i < n; i++) { const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; if (y < 143 || y > 178 || z < -4) continue; const side = [0, 1, 2].reduce((m, k) => abs(N[i * 3 + k]) > abs(N[i * 3 + m]) ? k : m, 0), k = key(floor(x / h), floor((y - 150) / h), floor(z / h)) * 8 + side * 2 + (N[i * 3 + side] < 0 ? 1 : 0); let q = cell.get(k); if (!q) { cell.set(k, q = { v: i, a: 0 }); all.push(q); } q.a += area[i]; }
      const grid = new Map(); for (const q of all) { const k = key(floor(P[q.v * 3] / R), floor((P[q.v * 3 + 1] - 150) / R), floor(P[q.v * 3 + 2] / R)); (grid.get(k) || grid.set(k, []).get(k)).push(q); } const st = new Uint32Array(at.length + 1), J = [], W = [];
      at.forEach((i, o) => { st[o] = J.length; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = floor(x / R), b = floor((y - 150) / R), c = floor(z / R); let s = 0; for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) for (let w = c - 1; w <= c + 1; w++) for (const q of grid.get(key(u, v, w)) || []) { const j = q.v * 3, r2 = ((P[j] - x) ** 2 + (P[j + 1] - y) ** 2 + (P[j + 2] - z) ** 2) / (R * R), f = N[i * 3] * N[j] + N[i * 3 + 1] * N[j + 1] + N[i * 3 + 2] * N[j + 2]; if (r2 >= 1 || f < -.1) continue; const e = q.a * (1 - r2) ** 2 * S(-.1, .5, f); J.push(q.v); W.push(e); s += e; } for (let k = st[o]; k < J.length; k++) W[k] /= s || 1; }); st[at.length] = J.length; return { R, at: Uint32Array.from(at), st, j: Uint32Array.from(J), w: Float32Array.from(W), gn, ge };
    });
    // the parts of the nose, in the frame of the average head
    this.parts = []; for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (abs(x) > 2.8 || y < 156.4 || y > 164 || z < 11.2) continue; const ny = N[i * 3 + 1], under = S(-.05, -.45, ny) * S(160, 159.2, y) * S(157.2, 157.7, y), [e] = oval(x, z), tip = spot(x, y, z, [0, 159.0, 15.4], [1.35, 1.15, 1.5]), wing = spot(abs(x), y, z, [1.75, 158.4, 13.4], [.5, .75, 1.0]), back = spot(x, y, z, [0, 161.4, 13.8], [1.5, 1.5, 2]);
      this.parts.push({ i, x, y, z, under, e, tip, wing, back }); }
  }
  // changes the places B (x y z each, a face in its resting shape)
  apply(B, { edges = 1, nose = 1, tip = 0, holes = 1 } = {}) {
    const n = this.n, broad = () => { let m = 0; for (const { i, x, y, z } of this.parts) if (z > 13.1 && abs(x) < 2.05 && y > 157.4 && y < 159.6 && abs(this.N0[i * 3]) > .75) m = max(m, abs(B[i * 3])); return m; }, was = broad(); let N = restNormals(B, this.tri, n); const M = new Float32Array(n);
    for (const { at, st, j, w, gn, ge, R } of this.scales) { const cap = .19 * R; at.forEach((i, o) => { const k = gn[i] * nose * 1.25 + ge[i] * edges * (R > 2 ? 1.45 : .8); if (!k) return; let x = 0, y = 0, z = 0; for (let q = st[o], e = st[o + 1]; q < e; q++) { const v = j[q] * 3, a = w[q]; x += a * B[v]; y += a * B[v + 1]; z += a * B[v + 2]; } const d = ((B[i * 3] - x) * N[i * 3] + (B[i * 3 + 1] - y) * N[i * 3 + 1] + (B[i * 3 + 2] - z) * N[i * 3 + 2]) * k; M[i] += cap * Math.tanh(d / cap); }); }
    for (let i = 0; i < n; i++) if (M[i]) for (let c = 0; c < 3; c++) B[i * 3 + c] += N[i * 3 + c] * M[i];
    // the nose itself. Its middle line may lie to one side
    N = null; for (const { i, x, y, under, e, tip: T, wing, back } of this.parts) { const o = i * 3, s = x < 0 ? -1 : 1, ax = abs(x);
      // the tip: narrow or broad; two domes with a shallow valley between them; a flat plane towards the lip
      B[o] += -x * T * (.16 - .20 * tip); B[o + 2] += T * (-.05 * tip) + nose * T * .10 * (exp(-(((ax - .42) / .26) ** 2)) - .55 * exp(-((x / .17) ** 2))) * exp(-(((y - 159.0) / .55) ** 2)); B[o + 1] += -T * .05 * tip;
      // its back is a narrow plane with an edge on each side
      B[o] += s * nose * back * -.07 * S(.35, .9, ax); B[o + 2] += nose * back * .06 * exp(-(((ax - .42) / .22) ** 2));
      // the wings: a crease behind them, and their lower rim arches up so that the openings show
      B[o + 1] += .16 * holes * wing * S(158.7, 158.0, y) + .17 * holes * under * S(1.75, 1.15, e) * S(.55, 1.0, ax);
      // the openings: pushed in along a way that leads up and back
      if (under > .01) { const k = max(.2, holes), q = oval(x, this.P[o + 2], .75 + .25 * k)[0], deep = under * S(1.06, .55, q); B[o + 1] += deep * .80; B[o + 2] -= deep * .22; B[o] -= s * deep * .10; const rim = under * exp(-(((q - 1.22) / .16) ** 2)); B[o + 1] -= rim * .035; } }
    // sharper wings stand out further; the nose keeps the width that was measured
    const wide = was - broad(); for (const { i, x, y } of this.parts) { const ax = abs(x); B[i * 3] += (x < 0 ? -1 : 1) * wide * S(.7, 1.7, ax) * (1 - S(2.1, 2.8, ax)) * S(156.6, 157.6, y) * (1 - S(159.6, 161.2, y)); }
    return B;
  }
}
