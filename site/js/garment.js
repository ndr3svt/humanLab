// A garment: identity and pose correctives act on a coarse cage and are spread over the fabric; simulated
// key-pose folds are blended on top by how close the current pose is to each key pose.
export class Garment {
  constructor(d) {
    this.d = d; const n = this.n = d.meta.nv; this.r = n; this.nc = d.meta.nc; this.keys = d.meta.keys;
    this.cid = new Float32Array(this.nc * 3); this.cage = new Float32Array(this.nc * 3); this.cur = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3); this.outP = this.cur; this.outN = this.nrm; if (d.rf) { this.r = d.vmap.length; this.outP = new Float32Array(this.r * 3); this.outN = new Float32Array(this.r * 3); }
    this.tri = d.face; this.wl = new Float32Array(n); for (let i = 0; i < n; i++) { const x = d.rp[i * 3] * d.meta.rps; { const q = Math.min(1, Math.max(0, x / 34 + .5)); this.wl[i] = q * q * (3 - 2 * q); } }
    this.uw = new Float32Array(d.uw.length); for (let i = 0; i < d.uw.length; i++) this.uw[i] = d.uw[i] / 255;
    this.pos = new Float32Array(d.pos); this.src = d.pos;
  }
  identity(c) { const { cid, cids } = this.d, N = this.nc * 3, o = this.cid; o.fill(0); for (let k = 0; k < 45; k++) { const w = (c[k] || 0) * cids[k]; if (w) for (let i = 0, b = k * N; i < N; i++) o[i] += w * cid[b + i]; } }
  // move the fabric with a warp of the body that is not one of the model's shapes (the neck slider)
  warp(fn) { const { ui } = this.d, pos = this.src || this.d.pos, P = this.pos, uw = this.uw, c = this.cid, o = [0, 0, 0]; for (let v = 0; v < this.n; v++) { const a = v * 3; let x = pos[a], y = pos[a + 1], z = pos[a + 2]; for (let k = v * 6, e = k + 6; k < e; k++) { const w = uw[k], i = ui[k] * 3; x += w * c[i]; y += w * c[i + 1]; z += w * c[i + 2]; } fn(x, y, z, o); P[a] = pos[a] + o[0]; P[a + 1] = pos[a + 1] + o[1]; P[a + 2] = pos[a + 2] + o[2]; } }
  // A shirt hangs from the widest place above and is held out by the widest place below; it does not follow every hollow.
  // Works on the cage of the torso as a change against the simulated default body, so the default shirt stays as it is.
  hang(def, low = 0) {
    const nc = this.nc, c = this.cid, d = this.d; if (!this.cp) { const P = this.cp = new Float32Array(nc * 3), W = new Float32Array(nc); for (let v = 0; v < this.n; v++) for (let k = v * 6; k < v * 6 + 6; k++) { const w = this.uw[k] ** 4, i = d.ui[k]; W[i] += w; for (let q = 0; q < 3; q++) P[i * 3 + q] += w * d.pos[v * 3 + q]; } for (let i = 0; i < nc; i++) for (let q = 0; q < 3; q++) P[i * 3 + q] /= W[i] || 1; this.torso = []; for (let i = 0; i < nc; i++) if (Math.abs(P[i * 3]) < 17.5 && P[i * 3 + 1] < 134 && P[i * 3 + 1] > low) this.torso.push(i); }
    const T = this.torso, n = T.length, P = this.cp, lift = (off, out) => { const y = new Float32Array(n), a = new Float32Array(n), r = new Float32Array(n), cz = -1; T.forEach((i, k) => { const x = P[i * 3] + off[i * 3], z = P[i * 3 + 2] + off[i * 3 + 2] - cz; y[k] = P[i * 3 + 1] + off[i * 3 + 1]; a[k] = Math.atan2(x, z); r[k] = Math.hypot(x, z); });
      for (let k = 0; k < n; k++) { let up = 0, dn = 0; for (let j = 0; j < n; j++) { let da = Math.abs(a[k] - a[j]); if (da > 3.1416) da = 6.2832 - da; if (da > .3) continue; const dy = y[j] - y[k], q = r[j] - 9 * da * da * 3 - r[k]; if (dy > 0) up = Math.max(up, q - .10 * dy); else dn = Math.max(dn, q + .34 * dy); } out[k] = Math.max(up, dn * .8) * Math.min(1, Math.max(0, (134 - y[k]) / 10)); } return { a, out }; };
    if (!this.h0) { const o = new Float32Array(nc * 3); for (let k = 0; k < 45; k++) { const w = (def[k] || 0) * d.cids[k]; if (w) for (let i = 0; i < nc * 3; i++) o[i] += w * d.cid[k * nc * 3 + i]; } this.h0 = lift(o, new Float32Array(n)).out; }
    const { a, out } = lift(c, new Float32Array(n)); for (let k = 0; k < n; k++) { const e = Math.min(9, Math.max(0, out[k] - this.h0[k])) * .8, i = T[k] * 3; c[i] += Math.sin(a[k]) * e; c[i + 2] += Math.cos(a[k]) * e; }
  }
  // pushes from below arrive vertex by vertex; near a hem they are evened out so that the edge stays a clean line
  hemZone() {
    if (this.zone) return this.zone; const d = this.d, t = this.tri, n = this.n, near = new Uint8Array(n), out = v => !d.inner[v]; for (let i = 0; i < n; i++) if (out(i)) { const m = Math.min(d.da[i * 4], d.da[i * 4 + 1], d.da[i * 4 + 2]); near[i] = m === 0 ? 2 : m < 90 ? 1 : 0; }
    const nb = new Map(); for (let i = 0; i < t.length; i += 3) for (let c = 0; c < 3; c++) { const a = t[i + c], b = t[i + (c + 1) % 3]; for (const [p, q] of [[a, b], [b, a]]) if (near[p] && out(q) && (near[p] === 1 || near[q] === 2)) (nb.get(p) || nb.set(p, new Set()).get(p)).add(q); }
    const v = Int32Array.from(nb.keys()), at = new Int32Array(v.length + 1), l = []; v.forEach((p, k) => { l.push(...nb.get(p)); at[k + 1] = l.length; }); return this.zone = { v, at, l: Int32Array.from(l), was: new Float32Array(n * 3), D: new Float32Array(n * 3), E: new Float32Array(v.length * 3) };
  }
  // where the folded-in side of each hem lies: straight behind its outer side, never through it
  tucked() {
    if (this.tuck) return this.tuck; const { fold: F, da, pos } = this.d, c = this.cur, n = this.nrm, O = this.tuck = new Float32Array(F.length / 2 * 3); this.cur = pos; this.nrm = new Float32Array(this.n * 3); GarmentNormals(this); const N = this.nrm; this.cur = c; this.nrm = n;
    for (let i = 0, k = 0; i < F.length; i += 2) { const b = F[i + 1], j = b / 3 * 4, t = .32 * Math.min(1, Math.min(da[j], da[j + 1], da[j + 2]) / 45); for (let q = 0; q < 3; q++) O[k++] = -N[b + q] * t; } return O;
  }
  mark() { this.hemZone().was.set(this.cur); }
  calm() { const { v, at, l, was, D, E } = this.zone, c = this.cur; for (let i = 0; i < D.length; i++) D[i] = c[i] - was[i]; for (let it = 0; it < 6; it++) { for (let k = 0; k < v.length; k++) { let x = 0, y = 0, z = 0; const a = at[k], b = at[k + 1], w = .7 / (b - a), o = v[k] * 3; for (let q = a; q < b; q++) { const j = l[q] * 3; x += D[j]; y += D[j + 1]; z += D[j + 2]; } E[k * 3] = D[o] * .3 + x * w; E[k * 3 + 1] = D[o + 1] * .3 + y * w; E[k * 3 + 2] = D[o + 2] * .3 + z * w; } for (let k = 0; k < v.length; k++) { const o = v[k] * 3; D[o] = E[k * 3]; D[o + 1] = E[k * 3 + 1]; D[o + 2] = E[k * 3 + 2]; } } for (let k = 0; k < v.length; k++) { const o = v[k] * 3; c[o] = was[o] + D[o]; c[o + 1] = was[o + 1] + D[o + 1]; c[o + 2] = was[o + 2] + D[o + 2]; } }
  // folds: { key: [left weight, right weight] }
  update(act, folds) {
    const d = this.d, c = this.cage, n = this.n, { ui } = d, pos = this.pos, uw = this.uw, o = this.cur; c.set(this.cid);
    if (act) for (let u = 0; u < 3000; u++) { const a = act[u]; if (a > 1e-4) { const w = a * d.co_s[u]; for (let k = d.co_st[u], e = d.co_st[u + 1]; k < e; k++) { const i = d.co_i[k] * 3, j = k * 3; c[i] += w * d.co_d[j]; c[i + 1] += w * d.co_d[j + 1]; c[i + 2] += w * d.co_d[j + 2]; } } }
    if (this.posed) this.posed.of.drape(this); else for (let v = 0; v < n; v++) { let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; for (let k = v * 6, e = k + 6; k < e; k++) { const w = uw[k], i = ui[k] * 3; x += w * c[i]; y += w * c[i + 1]; z += w * c[i + 2]; } o[v * 3] = x; o[v * 3 + 1] = y; o[v * 3 + 2] = z; }
    if (folds) this.keys.forEach((key, q) => { const f = folds[key]; if (!f || (f[0] < .004 && f[1] < .004)) return; const s = d.pss[q], P = d.ps, b = q * n * 3, L = f[0] * s, R = f[1] * s, wl = this.wl; for (let v = 0; v < n; v++) { const w = R + (L - R) * wl[v], i = v * 3; o[i] += w * P[b + i]; o[i + 1] += w * P[b + i + 1]; o[i + 2] += w * P[b + i + 2]; } });
  }
  normals() { return this.posed ? this.posed.of.light(this) : GarmentNormals(this); }
  split() { const m = this.d.rf && this.d.vmap; if (!m) return; if (this.posed) return this.posed.of.split(this); const c = this.cur, n = this.nrm, p = this.outP, q = this.outN; for (let i = 0; i < this.r; i++) { const a = m[i] * 3, b = i * 3; p[b] = c[a]; p[b + 1] = c[a + 1]; p[b + 2] = c[a + 2]; q[b] = n[a]; q[b + 1] = n[a + 1]; q[b + 2] = n[a + 2]; } }
}
function GarmentNormals(g) {
  const c = g.cur, n = g.nrm, t = g.tri; n.fill(0);
  for (let i = 0, L = t.length; i < L; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, e = t[i + 2] * 3, ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2], vx = c[e] - c[a], vy = c[e + 1] - c[a + 1], vz = c[e + 2] - c[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[e] += x; n[e + 1] += y; n[e + 2] += z; }
  for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; } return n;
}
