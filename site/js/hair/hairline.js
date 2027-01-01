// Where the hair of the head begins. The scalp ends in a line with names on it, and hairdressers, surgeons and photographs agree on its parts: a front edge with a small point in the middle and a soft
// mound to either side, a corner that runs back (the recess), a temple that comes forward again to a point above the end of the brow, a hollow below it, a sideburn in front of the ear, then the ear
// itself, which the line runs under so that no skin shows between the two, and a nape that is as broad as the neck. Distances are those measured on people (Nusbaum and Fuentefria 2009, Kashiyama et al. 2021, see README): from between the brows to the
// front edge 5.9 cm for women and 6.4 for men along the skin, from the corner of the eye to the edge at the temple 4.2 and 4.4, to the point of the temple 4.5.
// The line is drawn on the average head, so that every vertex keeps its hair when the head changes its shape. Written into the head's map hr: [0] how densely hair grows, [3] the way to the line, +-4 cm, positive
// under the hair. Nothing here touches the DOM: the worker combs by the same map the skin is shaded with
const { min, max, abs, hypot, sin, cos, atan2, PI, floor, sqrt } = Math, S = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// what can differ from person to person. high: how far up the front edge lies, in cm; temples: how deep the corners run back, 0 round, 1 a clear M; peak: the point in the middle, 0 to 1
export const LINE = { high: 0, temples: .55, peak: .25 };
// Half a line, from the middle of the forehead round the ear to the middle of the nape: [angle around the head, 0 front, pi back; height in cm], once round and soft, once as deep as `temples` = 1 makes it
const ROUND = [[0, 169.62], [.10, 169.58], [.21, 169.66], [.32, 169.66], [.43, 169.36], [.53, 168.82], [.615, 168.02], [.672, 167.05], [.688, 166.1], [.70, 165.2]], DEEP = [[0, 169.95], [.10, 169.92], [.20, 170.05], [.31, 170.22], [.43, 170.52], [.56, 170.78], [.70, 170.35], [.80, 169.0], [.805, 167.4], [.745, 165.9]];
// from the point of the temple on: hollow, sideburn (shorter where the temples are round), up in front of the ear, through the ear where its rim hides the line, out from under it at half its height, nape
const REST = [[.755, 164.35], [.835, 163.25], [.905, 162.1], [.975, 161.0, .45], [1.02, 160.0, .85], [1.06, 159.1, 1], [1.13, 158.45, 1.1], [1.23, 158.45, 1.1], [1.325, 159.0, .9], [1.375, 160.0, .5], [1.42, 161.0], [1.50, 161.6], [1.60, 161.65], [1.675, 161.1], [1.70, 160.3], [1.70, 159.4], [1.705, 158.5], [1.745, 157.6], [1.825, 156.65], [1.935, 155.7], [2.05, 154.8], [2.18, 153.95], [2.36, 153.3], [2.58, 152.95], [2.85, 152.95], [PI, 153.15]];
// how near a place is to the rim of an ear: 1 up to a few millimetres, 0 from a centimetre behind it and two above it. The ear leans back: its lobe lies further forward than its top
export const atEar = (y, z) => { const b = y - 159.9, c = z - 2.5 + .27 * b; return S(1.75, 1.05, hypot(b / 2.8, c / 1.5)) * (c < 0 ? 1 : .55); };
const CENTRE = [0, 2];      // the axis the angle is counted around: x, z
// a smooth curve through the corners (Catmull and Rom), eight pieces between two of them
const curve = P => { const o = [], n = P.length, at = i => i < 0 ? [-P[1][0], P[1][1]] : i >= n ? [2 * PI - P[n - 2][0], P[n - 2][1]] : P[i]; for (let i = 0; i < n - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } o.push(P[n - 1].slice()); return o; };
export function outline(o = {}) {
  const w = { ...LINE, ...o }, t = min(1.15, max(0, w.temples)), P = ROUND.map((a, i) => { const b = DEEP[i], up = w.high * S(.78, .45, a[0]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up]; });
  P[0][1] -= .62 * w.peak; P[1][1] -= .20 * w.peak; return curve([...P, ...REST.map(([a, y, k = 0]) => [a, y + k * 1.1 * max(0, 1 - t)])]);
}
export class Hairline {
  // d: the head's data, as unpacked: pos, face, vmap, fld (ears), hr
  constructor(d) {
    this.d = d; const P = d.pos, n = this.n = P.length / 3; this.ang = new Float32Array(n); this.key = '';
    for (let i = 0; i < n; i++) this.ang[i] = atan2(abs(P[i * 3]), P[i * 3 + 2] - CENTRE[1]);
    // the skin by angle and height, ears left out: where the line runs in space
    const A = this.A = 96, H = this.H = 56, R = new Float32Array(A * H); for (let i = 0; i < n; i++) { const y = P[i * 3 + 1]; if (y < 149 || d.fld[i * 4 + 1] > 40) continue; const u = min(A - 1, floor(this.ang[i] / PI * A)), v = min(H - 1, floor((y - 149) * 2.33)), r = hypot(P[i * 3], P[i * 3 + 2] - CENTRE[1]); if (r > R[v * A + u]) R[v * A + u] = r; }
    for (let it = 0; it < 12; it++) { const Q = R.slice(); let gap = false; for (let v = 0; v < H; v++) for (let u = 0; u < A; u++) { if (R[v * A + u]) continue; gap = true; let s = 0, m = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = min(A - 1, max(0, u + a)), y = v + b; if (y < 0 || y >= H) continue; const r = R[y * A + x]; if (r) { s += r; m++; } } if (m) Q[v * A + u] = s / m; } R.set(Q); if (!gap) break; } this.R = R;
  }
  r(a, y) { const { A, H, R } = this, u = min(A - 1.001, max(0, a / PI * A - .5)), v = min(H - 1.001, max(0, (y - 149) * 2.33 - .5)), i = floor(u), j = floor(v), f = u - i, g = v - j, q = (x, z) => R[z * A + x]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; }
  // draws the line anew; returns whether anything has changed
  draw(o) {
    const key = JSON.stringify([o.high, o.temples, o.peak]); if (key === this.key) return false; this.key = key; const { d, n, ang } = this, P = d.pos, hr = d.hr, L = outline(o), m = L.length, X = new Float32Array(m * 3); L.forEach(([a, y], i) => { const r = this.r(a, y); X[i * 3] = sin(a) * r; X[i * 3 + 1] = y; X[i * 3 + 2] = CENTRE[1] + cos(a) * r; });
    // at which heights the line crosses each of 720 directions around the head: a point with an even number of crossings above it lies inside
    const B = 720, cross = Array.from({ length: B }, () => []); for (let j = 0; j < m - 1; j++) { const [a0, y0] = L[j], [a1, y1] = L[j + 1], lo = min(a0, a1), hi = max(a0, a1); for (let b = max(0, Math.ceil(lo / PI * B - .5)); b < B && (b + .5) / B * PI < hi; b++) cross[b].push(y0 + (y1 - y0) * ((b + .5) / B * PI - a0) / (a1 - a0)); }
    const near = new Float32Array(Math.ceil(m / 8) + 1);
    for (let i = 0; i < n; i++) {
      const x = abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < 147) { hr[i * 4] = 0; hr[i * 4 + 3] = 0; continue; } let best = 16, first = 1e9, over = true;
      // first the corners of the line, eight pieces apart, then only what lies beside the nearest of them
      let c = 0; for (let j = 0; j < m; j += 8, c++) { const a = j * 3, e = (x - X[a]) ** 2 + (y - X[a + 1]) ** 2 + (z - X[a + 2]) ** 2; near[c] = e; if (e < first) first = e; } const reach = (sqrt(first) + 1.1) ** 2;
      if (first < 30) for (let k = 0; k < c; k++) { if (near[k] > reach) continue; for (let j = max(0, k * 8 - 8), e1 = min(m - 1, k * 8 + 8); j < e1; j++) { const a = j * 3, dx = x - X[a], dy = y - X[a + 1], dz = z - X[a + 2], ux = X[a + 3] - X[a], uy = X[a + 4] - X[a + 1], uz = X[a + 5] - X[a + 2], t = min(1, max(0, (dx * ux + dy * uy + dz * uz) / (ux * ux + uy * uy + uz * uz + 1e-9))), e = (dx - ux * t) ** 2 + (dy - uy * t) ** 2 + (dz - uz * t) ** 2; if (e < best) best = e; } }
      for (const h of cross[min(B - 1, floor(ang[i] / PI * B))]) if (h > y) over = !over; const ear = d.fld[i * 4 + 1]; if (ear > 90) over = false;
      // beside the ear hair does not thin out as it does at an open edge: it ends because there is an ear
      let w = min(4, sqrt(best)) * (over ? 1 : -1); if (ear > 90) w = min(w, -.25 - 1.2 * S(90, 200, ear)); else if (w > 0) w = min(4, w + .95 * atEar(y, z)); hr[i * 4 + 3] = Math.round((w / 8 + .5) * 255); hr[i * 4] = Math.round(255 * S(-.55, .45, w) * (1 - S(40, 120, ear)));
    }
    // a single point on the wrong side of its neighbours would be a star in the skin's colour
    { const M = d.vmap, F = d.face, sum = new Float32Array(n), odd = new Uint8Array(n), cnt = new Uint8Array(n); for (let t = 0; t < F.length; t += 3) for (let k = 0; k < 3; k++) { const a = M[F[t + k]], b = M[F[t + (k + 1) % 3]]; sum[a] += hr[b * 4 + 3]; cnt[a]++; if (hr[a * 4 + 3] > 127 !== hr[b * 4 + 3] > 127) odd[a]++; }
      for (let i = 0; i < n; i++) { const w = (hr[i * 4 + 3] / 255 - .5) * 8, ear = d.fld[i * 4 + 1]; if (!cnt[i] || ear > 40 || w > 1.2 || w < -1.2) continue; const m = sum[i] / cnt[i]; hr[i * 4 + 3] = Math.round(odd[i] > cnt[i] * .7 ? m : (hr[i * 4 + 3] + m) / 2); hr[i * 4] = Math.round(255 * S(-.55, .45, (hr[i * 4 + 3] / 255 - .5) * 8)); } }
    return true;
  }
}
