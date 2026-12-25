// Handles that know people. MHR describes how faces and bodies differ in a few dozen shapes; when a handle is taken somewhere, the smallest change of those
// shapes that brings it there is looked for, while pinned handles stay where they are and the rest of the face follows the way real faces do.
export const RANGE = { face: [20, 40], body: [0, 20] };
export class Shapes {
  constructor(human) { this.h = human; this.J = new Map(); }
  // how one point of a part moves with each shape: 3 x n
  slope(part, i, [a, b]) { const k = part + i + ':' + a; let J = this.J.get(k); if (J) return J; const { id, ids } = this.h[part].d, N = this.h[part].n * 3; J = new Float64Array((b - a) * 3); for (let s = a; s < b; s++) for (let c = 0; c < 3; c++) J[(s - a) * 3 + c] = id[s * N + i * 3 + c] * ids[s]; this.J.set(k, J); return J; }
  // want: [{ part, i, d: [x, y, z] how far it should move (cm, resting shape), hard: it has to get there, pin: it must not move }]; from: the shapes now. Returns the new ones
  solve(want, from, area) {
    const R = RANGE[area], n = R[1] - R[0], c0 = Float64Array.from({ length: n }, (_, k) => from[R[0] + k] || 0), x = c0.slice(), rows = []; for (const t of want) { const J = this.slope(t.part, t.i, R); for (let c = 0; c < 3; c++) { if (t.d[c] === null) continue; rows.push({ J: Float64Array.from({ length: n }, (_, k) => J[k * 3 + c]), r: t.d[c], w: t.pin ? 2600 : t.hard ? 700 : 5 }); } }
    // smallest change first of all, and a slight pull back to the average person, so that a face stays one. Shapes beyond what people have are out of reach
    const near = .8, mean = .05, B = 2.7, H = new Float64Array(n).fill(near + mean); for (const q of rows) for (let k = 0; k < n; k++) H[k] += q.w * q.J[k] ** 2;
    for (let it = 0; it < 160; it++) { let mv = 0; for (let k = 0; k < n; k++) { let g = -near * (x[k] - c0[k]) - mean * (x[k] - c0[k]); for (const q of rows) g += q.w * q.J[k] * q.r; const b = Math.max(B, Math.abs(c0[k])), v = Math.max(-b, Math.min(b, x[k] + g / H[k])), d = v - x[k]; if (!d) continue; x[k] = v; mv = Math.max(mv, Math.abs(d)); for (const q of rows) q.r -= q.J[k] * d; } if (mv < 5e-5) break; }
    const out = { ...from }; for (let k = 0; k < n; k++) { const v = Math.round(x[k] * 1e4) / 1e4; if (v) out[R[0] + k] = v; else delete out[R[0] + k]; } return out;
  }
}
