// Torso and legs with four times the triangles. The model's own mesh stays what moves, touches and is measured; what is drawn is a finer one that is worked out from it in every frame:
// a point in the middle of every edge, lifted onto the curve that the normals at its two ends ask for (curved PN triangles, Vlachos 2001), and the relief of what lies under the skin.
export function refine(d) {
  const n = d.pos.length / 3, r = d.vmap.length, F = d.face, E = new Map(), R = new Map(), ea = [], eb = [], use = [], vm = Array.from(d.vmap), uv = Array.from(d.uv), out = [], key = (a, b) => a < b ? a * 65536 + b : b * 65536 + a;
  const edge = (a, b) => { const k = key(a, b); let i = E.get(k); if (i === undefined) { E.set(k, i = ea.length); ea.push(Math.min(a, b)); eb.push(Math.max(a, b)); use.push(0); } use[i]++; return i; }, mid = (a, b) => { const k = key(a, b), va = d.vmap[a], vb = d.vmap[b], e = edge(va, vb); let i = R.get(k); if (i === undefined) { R.set(k, i = vm.length); vm.push(n + e); uv.push(Math.round((d.uv[a * 2] + d.uv[b * 2]) / 2), Math.round((d.uv[a * 2 + 1] + d.uv[b * 2 + 1]) / 2)); } return i; };
  for (let t = 0; t < F.length; t += 3) { const [a, b, c] = [F[t], F[t + 1], F[t + 2]], x = mid(a, b), y = mid(b, c), z = mid(c, a); out.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  const N = n + ea.length, si = new d.si.constructor(N * 4), sw = new d.sw.constructor(N * 4); si.set(d.si); sw.set(d.sw); ea.forEach((a, e) => { const b = eb[e], m = new Map(); for (const v of [a, b]) for (let q = 0; q < 4; q++) { const w = d.sw[v * 4 + q]; if (w) m.set(d.si[v * 4 + q], (m.get(d.si[v * 4 + q]) || 0) + w); } const o = [...m].sort((p, q) => q[1] - p[1]).slice(0, 4), t = o.reduce((s, v) => s + v[1], 0); let left = 65535; o.forEach(([j, w], q) => { const v = q === o.length - 1 ? left : Math.round(w / t * 65535); left -= v; si[(n + e) * 4 + q] = j; sw[(n + e) * 4 + q] = v; }); });
  return { n: N, r: vm.length, coarse: n, ea: Uint16Array.from(ea), eb: Uint16Array.from(eb), rim: Uint8Array.from(use, v => v === 1 ? 1 : 0), d: { vmap: Uint32Array.from(vm), uv: Uint16Array.from(uv), face: Uint32Array.from(out), si, sw } };
}
// any three numbers per point of the coarse mesh, for the fine one
export const spread = (T, a, k = 3) => { const o = new Float32Array(T.n * k); o.set(a.subarray ? a.subarray(0, T.coarse * k) : a); for (let e = 0; e < T.ea.length; e++) for (let c = 0; c < k; c++) o[(T.coarse + e) * k + c] = (a[T.ea[e] * k + c] + a[T.eb[e] * k + c]) / 2; return o; };
export class Fine {
  // relief: how far each point stands out. The points of the coarse mesh already do (human.js setIdentity), only what lies between them is added here
  constructor(m) { this.m = m; const T = this.T = refine(m.d); this.d = T.d; this.n = T.n; this.r = T.r; this.cur = new Float32Array(T.n * 3); this.nrm = new Float32Array(T.n * 3); this.outP = new Float32Array(T.r * 3); this.outN = new Float32Array(T.r * 3); this.triAll = this.tri = Uint32Array.from(T.d.face, i => T.d.vmap[i]); this.pos = spread(T, m.d.pos); this.relief = null; this.shown = 1; }
  // what the coarse mesh hides stays hidden here: four triangles for each of its own
  limit(keep) { const D = this.T.d; this.shown = 1; this.face = null; if (!keep) { this.tri = this.triAll; } else { const c = this.m.triAll || this.m.tri, t = [], f = []; for (let i = 0; i < c.length; i += 3) if (keep[c[i]] || keep[c[i + 1]] || keep[c[i + 2]]) for (let k = i * 4; k < i * 4 + 12; k++) { t.push(this.triAll[k]); f.push(D.face[k]); } this.tri = Uint32Array.from(t); this.face = f; this.shown = t.length ? 1 : 0; } const use = new Uint8Array(this.n); for (const v of this.tri) use[v] = 1; this.live = Int32Array.from({ length: this.T.ea.length }, (_, e) => e).filter(e => use[this.T.coarse + e]); }
  update() {
    const { m, T, cur: o, relief: R } = this, c = m.cur, N = m.nrm, { ea, eb, rim, coarse: n } = T, L = this.live; o.set(c);
    for (let q = 0, l = L ? L.length : ea.length; q < l; q++) {
      const e = L ? L[q] : q, a = ea[e] * 3, b = eb[e] * 3, g = (n + e) * 3; let x = (o[a] + o[b]) / 2, y = (o[a + 1] + o[b + 1]) / 2, z = (o[a + 2] + o[b + 2]) / 2;
      if (!rim[e]) { const ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2], ax = N[a], ay = N[a + 1], az = N[a + 2], bx = N[b], by = N[b + 1], bz = N[b + 2], p = (ux * ax + uy * ay + uz * az) / 8, s = -(ux * bx + uy * by + uz * bz) / 8, r = R ? (R[n + e] - (R[ea[e]] + R[eb[e]]) / 2) / 2 : 0; x += (r - p) * ax + (r - s) * bx; y += (r - p) * ay + (r - s) * by; z += (r - p) * az + (r - s) * bz; }
      o[g] = x; o[g + 1] = y; o[g + 2] = z;
    }
  }
  normals() {
    const c = this.cur, n = this.nrm, t = this.tri; n.fill(0); for (let i = 0, L = t.length; i < L; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, g = t[i + 2] * 3, ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2], vx = c[g] - c[a], vy = c[g + 1] - c[a + 1], vz = c[g + 2] - c[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[g] += x; n[g + 1] += y; n[g + 2] += z; } for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; }
    // along the seams to head, arms and feet the normals were agreed on with the neighbours
    const { ea, eb, rim, coarse } = this.T, N = this.m.nrm, R = this.rims ||= Int32Array.from({ length: ea.length }, (_, e) => e).filter(e => rim[e]); for (const e of R) { const a = ea[e] * 3, b = eb[e] * 3, g = (coarse + e) * 3; for (let q = 0; q < 3; q++) { n[a + q] = N[a + q]; n[b + q] = N[b + q]; n[g + q] = (N[a + q] + N[b + q]) / 2; } } return n;
  }
  split() { const m = this.d.vmap, c = this.cur, n = this.nrm, p = this.outP, q = this.outN, t = this.tuck; for (let i = 0, L = this.r; i < L; i++) { const a = m[i] * 3, b = i * 3; p[b] = c[a]; p[b + 1] = c[a + 1]; p[b + 2] = c[a + 2]; q[b] = n[a]; q[b + 1] = n[a + 1]; q[b + 2] = n[a + 2]; if (t) { p[b] += t[a]; p[b + 1] += t[a + 1]; p[b + 2] += t[a + 2]; } } }
}
