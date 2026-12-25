// Brushes for the hair. They move, cut and paint the guide hairs that the strands lean on, so a stroke is seen at once; when it ends, the strands are laid
// anew around the changed guides. Everything is kept in the head's space and goes with the style it was made for.
import { THREE } from '../gfx.js';
import { Skull, S } from './grow.js';
export const BRUSHES = [['', 'None'], ['comb', 'Comb'], ['puff', 'Puff'], ['smooth', 'Smooth'], ['cut', 'Cut'], ['tint', 'Tint'], ['restore', 'Restore']];
const { min, max, hypot } = Math, C = [0, 163, 2.6], ease = x => x * x * (3 - 2 * x);
export class HairBrush {
  constructor(lab, el) { this.lab = lab; this.h = lab.human; this.el = el; this.tool = ''; this.size = 3.5; this.power = .5; this.color = '#c9a368'; this.live = false; }
  get hair() { return this.h.hair; }
  // where a guide point is while nothing moves, in the head's space (c: x, y or z). What was brushed before the strands were laid is part of how they hang
  still(o, c) { const { g, edits: E } = this.hair; return g.hang[o * 4 + c] + E.d[o * 3 + c] - (g.baked ? g.baked[o * 3 + c] : 0); }
  // where every guide point stands in the picture: x, y in points from the top left, and how far away
  see() {
    const H = this.hair, { g, sim } = H, n = g.guides * g.GK, c = this.lab.stage.camera, r = this.el.getBoundingClientRect(), M = new THREE.Matrix4().multiplyMatrices(this.h.group.matrixWorld, this.h.headM), V = new THREE.Matrix4().multiplyMatrices(c.matrixWorldInverse, M).elements, P = c.projectionMatrix.elements, O = this.at?.length === n * 3 ? this.at : this.at = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const x = this.still(i, 0) + sim[i * 4], y = this.still(i, 1) + sim[i * 4 + 1], z = this.still(i, 2) + sim[i * 4 + 2], a = V[0] * x + V[4] * y + V[8] * z + V[12], b = V[1] * x + V[5] * y + V[9] * z + V[13], d = -(V[2] * x + V[6] * y + V[10] * z + V[14]); O[i * 3] = ((P[0] * a - P[8] * d) / d + 1) * r.width / 2; O[i * 3 + 1] = (1 - (P[5] * b - P[9] * d) / d) * r.height / 2; O[i * 3 + 2] = d; }
    this.box = r; this.M = M; return O;
  }
  // how many points of the picture one centimetre takes at a distance
  scale(d) { return this.box.height / (2 * Math.tan(this.lab.stage.camera.fov * Math.PI / 360) * d); }
  // how much each guide point is under the brush; null where there is no hair. Only what is in front: the hair on the far side of the head stays as it is
  under(e) {
    const H = this.hair; if (!H?.edits) return null; const { g } = H, K = g.GK, O = this.see(), X = e.clientX - this.box.left, Y = e.clientY - this.box.top, w = new Float32Array(g.guides * K), near = [], l = H.edits.l;
    for (let i = 0; i < w.length; i++) { const d = O[i * 3 + 2], R = this.size * this.scale(d), q = hypot(O[i * 3] - X, O[i * 3 + 1] - Y); if (q > R || (i % K) / (K - 1) > l[i / K | 0] + .5 / K) continue; w[i] = ease(1 - q / R); near.push(d); }
    if (near.length < 2) return null; near.sort((a, b) => a - b); const far = near[min(near.length - 1, 3)] + this.size * .9 + 1.6; for (let i = 0; i < w.length; i++) if (w[i] && O[i * 3 + 2] > far) w[i] = 0; this.depth = near[min(near.length - 1, 3)]; return w;
  }
  skull() { const h = this.h; if (this.skullAt !== h.headAt) { this.skullAt = h.headAt; this.sk = new Skull(h.head.base, C, h.head.d.fld); } return this.sk; }
  begin(e) { if (!this.tool || !this.under(e)) return false; const H = this.hair, E = H.edits; this.live = true; this.did = false; this.last = [e.clientX, e.clientY]; this.keep = { d: E.d.slice(), l: E.l.slice(), c: E.c.slice() }; this.neighbours(); if (this.tool !== 'comb') this.dab(e); return true; }
  move(e) { if (!this.live) return; const dx = e.clientX - this.last[0], dy = e.clientY - this.last[1], far = hypot(dx, dy); if (far < (this.tool === 'comb' ? 1 : 4)) return; const n = this.tool === 'cut' ? Math.ceil(far / 12) : 1, [x0, y0] = this.last; for (let i = 1; i <= n; i++) this.dab({ clientX: x0 + dx * i / n, clientY: y0 + dy * i / n, altKey: e.altKey }, dx / n, dy / n); this.last = [e.clientX, e.clientY]; }
  // returns the changed texts, or null if nothing happened
  end(ok = true) { if (!this.live) return null; this.live = false; const E = this.hair?.edits; if (!E) return null; if (!ok) { for (const k in this.keep) E[k].set(this.keep[k]); this.hair.brush(E); return null; } return this.did ? E.write() : null; }
  dab(e, dx = 0, dy = 0) {
    const w = this.under(e); if (!w) return; const H = this.hair, E = H.edits, { g } = H, K = g.GK, k = this.power, tool = e.altKey ? { puff: 'press', cut: 'grow', tint: 'untint' }[this.tool] || this.tool : this.tool; this.did = true;
    if (tool === 'comb') { const s = 1 / this.scale(this.depth), c = this.lab.stage.camera.matrixWorld, v = new THREE.Vector3().setFromMatrixColumn(c, 0).multiplyScalar(dx * s).addScaledVector(new THREE.Vector3().setFromMatrixColumn(c, 1), -dy * s), size = this.h.motion.scale || 1; v.transformDirection(new THREE.Matrix4().copy(this.M).invert()).multiplyScalar(hypot(dx, dy) * s / size); this.pull(w, () => v.toArray(), .35 + .65 * k); }
    else if (tool === 'puff' || tool === 'press') this.pull(w, p => { const q = [p[0], p[1] - max(155, min(168, p[1])), p[2] - 1], l = hypot(...q) || 1, a = (tool === 'puff' ? 1 : -1) * k * .5; return q.map(x => x / l * a); }, 1, true);
    else if (tool === 'smooth') { const D = E.d.slice(); for (let i = 0; i < g.guides; i++) { if (!g.free[i]) continue; const nb = this.nb[i]; for (let q = 2; q < K; q++) { const o = i * K + q; if (!w[o]) continue; for (let c = 0; c < 3; c++) { let s = D[(o - 1) * 3 + c] + D[(q < K - 1 ? o + 1 : o) * 3 + c], m = 2; for (const j of nb) { s += D[(j * K + q) * 3 + c]; m++; } E.d[o * 3 + c] += (s / m - D[o * 3 + c]) * w[o] * k; } } } }
    else if (tool === 'cut') { const X = e.clientX - this.box.left, Y = e.clientY - this.box.top, O = this.at; for (let i = 0; i < g.guides; i++) { if (!g.free[i]) continue; let bd = 1e9, bu = -1; for (let q = 1; q < K; q++) { const o = i * K + q; if (!w[o] && !w[o - 1]) continue; const a = (o - 1) * 3, b = o * 3, ux = O[b] - O[a], uy = O[b + 1] - O[a + 1], t = max(0, min(1, ((X - O[a]) * ux + (Y - O[a + 1]) * uy) / (ux * ux + uy * uy + 1e-6))), d = hypot(O[a] + ux * t - X, O[a + 1] + uy * t - Y); if (d < bd) { bd = d; bu = (q - 1 + t) / (K - 1); } } if (bu >= 0 && bd < this.size * this.scale(this.depth) * .8) E.l[i] = min(E.l[i], max(min(1, 1.2 / g.lengths[i]), bu)); } }
    else if (tool === 'grow') { for (let i = 0; i < g.guides; i++) { let m = 0; for (let q = 0; q < K; q++) m = max(m, w[i * K + q]); E.l[i] = min(1, E.l[i] + m * k * .12); } }
    else if (tool === 'tint' || tool === 'untint') { const v = [1, 3, 5].map(i => parseInt(this.color.slice(i, i + 2), 16)); for (let o = 0; o < w.length; o++) { if (!w[o]) continue; const f = w[o] * k * .7, a = E.c[o * 4 + 3]; if (tool === 'tint') { const n = a + (255 - a) * f, share = n ? f * 255 / max(f * 255, n) : 1; for (let c = 0; c < 3; c++) E.c[o * 4 + c] = a ? E.c[o * 4 + c] + (v[c] - E.c[o * 4 + c]) * max(f, share) : v[c]; E.c[o * 4 + 3] = n; } else E.c[o * 4 + 3] = a * (1 - f); if (E.c[o * 4 + 3] < 4) E.c.fill(0, o * 4, o * 4 + 4); } }
    else { for (let o = 0; o < w.length; o++) { if (!w[o]) continue; const f = w[o] * k; for (let c = 0; c < 3; c++) { E.d[o * 3 + c] *= 1 - f; if (Math.abs(E.d[o * 3 + c]) < .006) E.d[o * 3 + c] = 0; } const a = E.c[o * 4 + 3] * (1 - f); if (a < 4) E.c.fill(0, o * 4, o * 4 + 4); else E.c[o * 4 + 3] = a; const i = o / K | 0; E.l[i] += (1 - E.l[i]) * f * .5; if (E.l[i] > .99) E.l[i] = 1; } }
    H.brush(E);
  }
  // Move what is under the brush and take everything further down along. Afterwards every piece has its old length again, and nothing is
  // further inside the head than it hung before.
  // way(p): where to, in the head's space; root: the first centimetres follow only a little
  pull(w, way, k, root) {
    const H = this.hair, E = H.edits, { g } = H, K = g.GK, sk = this.skull(), P = [], L = [];
    for (let i = 0; i < g.guides; i++) {
      if (!g.free[i]) continue; let any = 0; for (let q = 1; q < K; q++) any = max(any, w[i * K + q]); if (!any) continue; const seg = g.lengths[i] / (K - 1); let hold = 0;
      for (let q = 0; q < K; q++) { const o = i * K + q; P[q] = [0, 1, 2].map(c => this.still(o, c)); if (q) L[q] = hypot(...[0, 1, 2].map(c => g.hang[o * 4 + c] - g.hang[(o - 1) * 4 + c])) || seg; }
      const N = P.map(p => p.slice()); for (let q = 1; q < K; q++) { hold = max(w[i * K + q], hold * (root ? Math.exp(-seg / 9) : .985)); const m = hold * k * S(0, root ? 1.4 : .9, q * seg), v = way(P[q]); for (let c = 0; c < 3; c++) N[q][c] += v[c] * m; }
      for (let q = 1; q < K; q++) { const a = N[q - 1], b = N[q], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1; for (let c = 0; c < 3; c++) b[c] = a[c] + d[c] / l * L[q]; if (b[1] > 153) { const h = [0, 1, 2].map(c => g.hang[(i * K + q) * 4 + c] - C[c]), t = hypot(...h), room = t - sk.r(h, t); if (room < 6) N[q] = sk.push(b, min(.3, q * seg * .3, room)); } for (let c = 0; c < 3; c++) E.d[(i * K + q) * 3 + c] = max(-60, min(60, E.d[(i * K + q) * 3 + c] + N[q][c] - P[q][c])); }
    }
  }
  // the four guides that grow nearest to each
  neighbours() { const { g } = this.hair, K = g.GK, n = g.guides; if (this.nbOf === g) return; this.nbOf = g; this.nb = Array.from({ length: n }, (_, i) => { const a = i * K * 4, L = []; for (let j = 0; j < n; j++) if (j !== i) { const b = j * K * 4, d = (g.hang[a] - g.hang[b]) ** 2 + (g.hang[a + 1] - g.hang[b + 1]) ** 2 + (g.hang[a + 2] - g.hang[b + 2]) ** 2; if (L.length < 4 || d < L[3][0]) { L.push([d, j]); L.sort((p, q) => p[0] - q[0]); if (L.length > 4) L.pop(); } } return L.map(v => v[1]); }); }
}
