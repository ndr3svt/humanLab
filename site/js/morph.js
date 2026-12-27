// A deformable mesh: base + identity (baked when a slider moves), then per frame expression and
// sparse correctives, smooth normals across UV seams. Skinning happens on the GPU (cpuSkin is for tests and IK). On the page this runs in WebAssembly (posed.js), and the loops here are what Node and the exports use.
export class Morph {
  constructor(d) {
    this.d = d; const n = this.n = d.meta.nv, r = this.r = d.meta.nr;
    this.base = new Float32Array(d.pos); this.cur = new Float32Array(d.pos); this.nrm = new Float32Array(n * 3);
    this.outP = new Float32Array(r * 3); this.outN = new Float32Array(r * 3);
    this.tri = new Uint32Array(d.face.length); for (let i = 0; i < this.tri.length; i++) this.tri[i] = d.vmap[d.face[i]];
  }
  // keep only the listed vertices alive (null: all): triangles, correctives and normals of covered skin cost nothing
  limit(keep) {
    const d = this.d, all = this.triAll ||= this.tri; this.shown = keep ? 0 : 1; this.face = null; if (!keep) { this.tri = all; this.co = null; this.shown = 1; this.use = new Uint8Array(this.n).fill(1); this.posed?.of.sync(this); return; }
    const t = [], f = []; for (let i = 0; i < all.length; i += 3) if (keep[all[i]] || keep[all[i + 1]] || keep[all[i + 2]]) { t.push(all[i], all[i + 1], all[i + 2]); f.push(d.face[i], d.face[i + 1], d.face[i + 2]); }
    this.tri = Uint32Array.from(t); this.face = f; this.shown = t.length ? 1 : 0; const use = new Uint8Array(this.n); for (const v of t) use[v] = 1; this.use = use;
    const st = new Uint32Array(3001), I = [], D = []; for (let u = 0; u < 3000; u++) { st[u] = I.length; for (let k = d.co_st[u]; k < d.co_st[u + 1]; k++) if (use[d.co_i[k]] || this.need?.[d.co_i[k]]) { I.push(d.co_i[k]); D.push(d.co_d[k * 3], d.co_d[k * 3 + 1], d.co_d[k * 3 + 2]); } } st[3000] = I.length; this.co = { st, i: Uint16Array.from(I), d: Int16Array.from(D) }; this.posed?.of.sync(this);
  }
  identity(c) {                                  // c: 45 coefficients
    const { id, ids } = this.d, pos = this.pos0 || this.d.pos, b = this.base, N = this.n * 3; b.set(pos);
    for (let k = 0; k < 45; k++) { const w = (c[k] || 0) * ids[k]; if (!w) continue; const o = k * N; for (let i = 0; i < N; i++) b[i] += w * id[o + i]; }
    if (this.extra) for (let i = 0; i < N; i++) b[i] += this.extra[i];
    return b;
  }
  add(st, idx, dl, sc, u, w) {
    const c = this.cur; w *= sc[u];
    for (let k = st[u], e = st[u + 1]; k < e; k++) { const i = idx[k] * 3, j = k * 3; c[i] += w * dl[j]; c[i + 1] += w * dl[j + 1]; c[i + 2] += w * dl[j + 2]; }
  }
  // expr: 72 weights or null; act: 3000 activations or null
  update(expr, act) {
    if (this.posed) return this.posed.of.morph(this, expr, act); const d = this.d; this.cur.set(this.base);
    if (expr && d.ex_st) for (let e = 0; e < 72; e++) if (expr[e]) this.add(d.ex_st, d.ex_i, d.ex_d, d.ex_s, e, expr[e]);
    const q = this.co, sc = d.co_s; if (act && d.co_st) for (let u = 0; u < 3000; u++) if (act[u] * sc[u] > 5e-8) q ? this.add(q.st, q.i, q.d, sc, u, act[u]) : this.add(d.co_st, d.co_i, d.co_d, sc, u, act[u]);       // 5e-8: nowhere more than 16 thousandths of a millimetre
    return this.cur;
  }
  normals() {
    if (this.posed) return this.posed.of.light(this); const c = this.cur, n = this.nrm, t = this.tri; n.fill(0);
    for (let i = 0, L = t.length; i < L; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, g = t[i + 2] * 3;
      const ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2], vx = c[g] - c[a], vy = c[g + 1] - c[a + 1], vz = c[g + 2] - c[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[g] += x; n[g + 1] += y; n[g + 2] += z;
    }
    for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; }
    return n;
  }
  split() {
    if (this.posed) return this.posed.of.split(this); const m = this.d.vmap, c = this.cur, n = this.nrm, p = this.outP, q = this.outN, t = this.tuck; // tuck: skin under clothes lies a little deeper than it is
    if (t) { for (let i = 0, L = this.r; i < L; i++) { const a = m[i] * 3, b = i * 3; p[b] = c[a] + t[a]; p[b + 1] = c[a + 1] + t[a + 1]; p[b + 2] = c[a + 2] + t[a + 2]; q[b] = n[a]; q[b + 1] = n[a + 1]; q[b + 2] = n[a + 2]; } return; }
    for (let i = 0, L = this.r; i < L; i++) { const a = m[i] * 3, b = i * 3; p[b] = c[a]; p[b + 1] = c[a + 1]; p[b + 2] = c[a + 2]; q[b] = n[a]; q[b + 1] = n[a + 1]; q[b + 2] = n[a + 2]; }
  }
  cpuSkin(bones, out = new Float32Array(this.n * 3), src = this.cur) {
    const { si, sw } = this.d;
    for (let i = 0; i < this.n; i++) out.set(this.skinPoint(bones, i, src), i * 3);
    return out;
  }
  skinPoint(bones, i, src = this.cur) {
    const { si, sw } = this.d, x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2]; let X = 0, Y = 0, Z = 0;
    for (let k = 0; k < 4; k++) { const w = sw[i * 4 + k] / 65535; if (!w) continue; const o = si[i * 4 + k] * 12; X += w * (bones[o] * x + bones[o + 1] * y + bones[o + 2] * z + bones[o + 3]); Y += w * (bones[o + 4] * x + bones[o + 5] * y + bones[o + 6] * z + bones[o + 7]); Z += w * (bones[o + 8] * x + bones[o + 9] * y + bones[o + 10] * z + bones[o + 11]); }
    return [X, Y, Z];
  }
}
