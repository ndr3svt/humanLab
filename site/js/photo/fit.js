// From points in a photo to the shape of a head. The points that the face tracker finds are matched with the same places on our own head; then that shape, that turn of the
// head and that distance of the camera are looked for which explain the points best, without leaving what real faces look like. A shape is our twenty face shapes and,
// beyond them, the ways in which scanned real faces differ from what those twenty can say. The tracker makes mistakes of its own: whole mouths or eyes a little aside, and
// unusual faces drawn towards the usual. How, was measured on people whose shape is known, and the solver takes it into account (pipeline/marks.py). Pure arithmetic: runs in
// the page and in Node.
import { FIRST, WAYS } from '../ways.js';
const { hypot, abs, min, max, sin, cos, sqrt, exp } = Math;
// the shapes of the face by their numbers in a recipe: MHR's twenty, and those of ways.js
export const FACE = Array.from({ length: 20 + WAYS }, (_, i) => i < 20 ? 20 + i : FIRST + i - 20), MID = [0, 159, 6], POINTS = 468;
// the usual face of men and women, and how far people stray from it
const MEAN = { m: { 20: -.1, 24: -.8, 25: -.7, 26: -.4 }, f: { 20: -1.35, 24: -.35, 25: -.6, 26: .15 } };
export const average = sex => Object.fromEntries(FACE.map(k => [k, MEAN[sex][k] || 0]));
/* what is known about the tracker, from site/data/marks.bin. at: the vertex of our head that each point means; off: where it lies beside it on average (cm in the picture, x and y); w: how far each
   point can be trusted (1/cm2); zero: 52 values it reads off a calm face; more: how the points answer to every shape beyond what the head itself does; pat: patterns of its mistakes, m of them */
export function marks(b) {
  const n = POINTS, v = new DataView(b), m = v.getUint16(0, true), T = v.getUint16(2, true), s = v.getFloat32(4, true); let o = 8; const take = (A, k) => { const a = new A(b.slice(o, o + k * A.BYTES_PER_ELEMENT)); o += k * A.BYTES_PER_ELEMENT; return a; }, at = take(Uint16Array, n), off = Float32Array.from(take(Int16Array, n * 2), x => x / 1000), w = Float32Array.from(take(Uint8Array, n * 2), x => x), zero = Float32Array.from(take(Uint8Array, 52), x => x / 255), size = take(Float32Array, m), more = Float32Array.from(take(Int8Array, n * 2 * T), x => x * s), pat = Float32Array.from(take(Int8Array, n * 2 * m), x => x / 127); for (let i = 0; i < pat.length; i++) pat[i] *= size[i % m]; return { at, off, w, zero, more, pat, m, T };
}
// solve A x = b for a symmetric positive matrix, in place
export function solve(A, b, n) {
  for (let i = 0; i < n; i++) { for (let j = 0; j < i; j++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k]; A[i * n + j] = s / A[j * n + j]; } let d = A[i * n + i]; for (let k = 0; k < i; k++) d -= A[i * n + k] ** 2; A[i * n + i] = sqrt(max(d, 1e-12)); }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * b[k]; b[i] = s / A[i * n + i]; } for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k]; b[i] = s / A[i * n + i]; } return b;
}
const turn = (R, w) => { const a = hypot(...w); if (a < 1e-12) return R; const [x, y, z] = w.map(v => v / a), c = cos(a), s = sin(a), t = 1 - c, Q = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c], o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = Q[i * 3] * R[j] + Q[i * 3 + 1] * R[3 + j] + Q[i * 3 + 2] * R[6 + j]; return o; };
/* views: [{ at: Float32Array(n*2) points in the photo in pixels, y down; rest: Float64Array(n*3) those places on the head, with all face shapes at zero and the expression of the photo;
   moves: [{ by: Float64Array(n*3), sd }] ways the mouth may be different from what rest says, how each moves the places, and how much of it is likely;
   far: { is, sd } what is known about the distance of the camera, as 1/cm }], slope: Float64Array(n*T*3) how the places move with the shapes, K: from marks().
   Returns { coef: { 20: … }, views: [{ R, x, y, s, far, moved: how much of each move }], error: what is left over between the points and the head, in cm } */
export function fit(views, slope, K, { sex = 'm', wide = 1, rounds = 30, still = false } = {}) {
  const T = K.T, W3 = T * 3, F = still ? 0 : T, mu = Float64Array.from(FACE, k => MEAN[sex][k] || 0), c = mu.slice(), m = K.m, X0 = max(0, ...views.map(v => v.moves?.length || 0)), V = views.map(v => begin(v, slope, mu, T)), P = 7 + m + X0, N = F + P * V.length, S = F + P; let error = 0;
  for (let it = 0; it < rounds; it++) {
    const H = new Float64Array(N * N), g = new Float64Array(N), A = new Float64Array(S), B = new Float64Array(S); let sum = 0, cnt = 0;
    V.forEach((v, q) => {
      const { R, src, u, e: amount } = v, o = F + P * q, { at, rest, off = K.off, moves = [] } = src, soft = it < 5 ? .7 : .28, sure = 1 / (1 + 20 * (1 - max(0, R[8]))),   // a head turned away is read less well
        idx = k => k < F ? k : o + k - F;
      for (let i = 0; i < POINTS; i++) {
        const D = i * W3, E = i * 2 * T, G = i * 2 * m; let x = rest[i * 3] - MID[0], y = rest[i * 3 + 1] - MID[1], z = rest[i * 3 + 2] - MID[2], bx = off[i * 2], by = off[i * 2 + 1]; for (let k = 0; k < T; k++) { x += c[k] * slope[D + k * 3]; y += c[k] * slope[D + k * 3 + 1]; z += c[k] * slope[D + k * 3 + 2]; bx += (c[k] - mu[k]) * K.more[E + k]; by += (c[k] - mu[k]) * K.more[E + T + k]; } for (let k = 0; k < m; k++) { bx += u[k] * K.pat[G + k]; by += u[k] * K.pat[G + m + k]; } moves.forEach(({ by }, k) => { x += amount[k] * by[i * 3]; y += amount[k] * by[i * 3 + 1]; z += amount[k] * by[i * 3 + 2]; });
        const X = R[0] * x + R[1] * y + R[2] * z, Y = R[3] * x + R[4] * y + R[5] * z, Z = R[6] * x + R[7] * y + R[8] * z, e = 1 / max(.2, 1 - v.far * Z), ex = (at[i * 2] - v.x) / v.s - X * e - bx, ey = (v.y - at[i * 2 + 1]) / v.s - Y * e - by;
        // one small step of every unknown, seen in the picture in centimetres: face shapes, turn, place, size, distance, patterns
        const far = v.far * e * e; for (let k = 0; k < F; k++) { const a = slope[D + k * 3], b = slope[D + k * 3 + 1], d = slope[D + k * 3 + 2], t = R[6] * a + R[7] * b + R[8] * d; A[k] = (R[0] * a + R[1] * b + R[2] * d) * e + X * far * t + K.more[E + k]; B[k] = (R[3] * a + R[4] * b + R[5] * d) * e + Y * far * t + K.more[E + T + k]; }
        A[F] = X * far * Y; B[F] = -Z * e + Y * far * Y; A[F + 1] = Z * e - X * far * X; B[F + 1] = -Y * far * X; A[F + 2] = -Y * e; B[F + 2] = X * e; A[F + 3] = 1; B[F + 3] = 0; A[F + 4] = 0; B[F + 4] = 1; A[F + 5] = X * e; B[F + 5] = Y * e; A[F + 6] = X * Z * e * e; B[F + 6] = Y * Z * e * e; for (let k = 0; k < m; k++) { A[F + 7 + k] = K.pat[G + k]; B[F + 7 + k] = K.pat[G + m + k]; }
        for (let k = 0; k < X0; k++) { const d = moves[k]?.by, a = d ? d[i * 3] : 0, b = d ? d[i * 3 + 1] : 0, c = d ? d[i * 3 + 2] : 0, t = R[6] * a + R[7] * b + R[8] * c; A[F + 7 + m + k] = (R[0] * a + R[1] * b + R[2] * c) * e + X * far * t; B[F + 7 + m + k] = (R[3] * a + R[4] * b + R[5] * c) * e + Y * far * t; }
        const r2 = ex * ex + ey * ey, rob = 1 / (1 + r2 / (soft * soft)) ** 2, wx = K.w[i * 2] * rob * sure, wy = K.w[i * 2 + 1] * rob * sure; sum += min(r2, 1); cnt++;
        for (let a = 0; a < S; a++) { const p = A[a] * wx, r = B[a] * wy, ia = idx(a); g[ia] += p * ex + r * ey; for (let b = 0; b <= a; b++) H[ia * N + idx(b)] += p * A[b] + r * B[b]; }
      }
      // what is known beforehand: how far away cameras usually are, and that mistakes are rare
      const f = o + 6, sd = src.far?.sd || .006, is = src.far?.is ?? .011; H[f * N + f] += 1 / (sd * sd); g[f] += (is - v.far) / (sd * sd); for (let k = 0; k < 6; k++) H[(o + k) * N + o + k] += 1e-6; for (let k = 0; k < m; k++) { H[(o + 7 + k) * N + o + 7 + k] += 1; g[o + 7 + k] -= u[k]; } for (let k = 0; k < X0; k++) { const j = o + 7 + m + k, l = 1 / (moves[k]?.sd || .01) ** 2; H[j * N + j] += l; g[j] -= l * amount[k]; }
    });
    for (let k = 0; k < F; k++) { const l = 1 / (wide * wide); H[k * N + k] += l; g[k] += l * (mu[k] - c[k]); }
    const d = solve(H, g, N); let step = 0; for (let k = 0; k < F; k++) { const n = max(-2.8, min(2.8, c[k] + d[k])); step = max(step, abs(n - c[k])); c[k] = n; }
    V.forEach((v, q) => { const o = F + P * q, w = [d[o], d[o + 1], d[o + 2]].map(a => max(-.4, min(.4, a))); v.R = turn(v.R, w); v.x += d[o + 3] * v.s; v.y -= d[o + 4] * v.s; v.s *= exp(max(-.4, min(.4, d[o + 5]))); v.far = max(1 / 600, min(1 / 28, v.far + d[o + 6])); for (let k = 0; k < m; k++) v.u[k] += d[o + 7 + k]; for (let k = 0; k < X0; k++) v.e[k] = max(v.src.moves?.[k]?.min ?? 0, v.e[k] + d[o + 7 + m + k]); step = max(step, hypot(...w) * 3); }); error = sqrt(sum / cnt); if (it > 7 && step < 2e-3) break;
  }
  return { coef: Object.fromEntries(FACE.map((k, i) => [k, c[i]])), views: V.map(({ R, x, y, s, far, e }) => ({ R, x, y, s, far, moved: [...e] })), error };
}
// a first guess: size and place from the spread of the points, the head facing the camera
function begin(src, slope, mu, T) {
  const n = POINTS, X = new Float64Array(n), Y = new Float64Array(n); for (let i = 0; i < n; i++) { X[i] = src.rest[i * 3] - MID[0]; Y[i] = src.rest[i * 3 + 1] - MID[1]; for (let k = 0; k < T; k++) { X[i] += mu[k] * slope[i * T * 3 + k * 3]; Y[i] += mu[k] * slope[i * T * 3 + k * 3 + 1]; } } const mean = f => { let s = 0; for (let i = 0; i < n; i++) s += f(i); return s / n; }, a = mean(i => src.at[i * 2]), b = mean(i => src.at[i * 2 + 1]), c = mean(i => X[i]), d = mean(i => Y[i]);
  const u = mean(i => (src.at[i * 2] - a) ** 2 + (src.at[i * 2 + 1] - b) ** 2), v = mean(i => (X[i] - c) ** 2 + (Y[i] - d) ** 2), p = mean(i => (X[i] - c) * (src.at[i * 2] - a) - (Y[i] - d) * (src.at[i * 2 + 1] - b)), q = mean(i => -(X[i] - c) * (src.at[i * 2 + 1] - b) - (Y[i] - d) * (src.at[i * 2] - a)), s = sqrt(u / v), R = turn([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, Math.atan2(q, p)]); return { src, R, s, x: a - s * (R[0] * c + R[1] * d), y: b + s * (R[3] * c + R[4] * d), far: src.far?.is ?? .011, u: new Float64Array(64), e: new Float64Array(8) };
}
// which way the head looks in the photo, in degrees: to the side, up or down, tilted
export const angles = R => [Math.atan2(R[2], R[8]) * 57.3, -Math.asin(max(-1, min(1, R[5]))) * 57.3, Math.atan2(R[3], R[4]) * 57.3];
