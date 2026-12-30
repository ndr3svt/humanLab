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
    for (let v = 0; v < n; v++) { let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; for (let k = v * 6, e = k + 6; k < e; k++) { const w = uw[k], i = ui[k] * 3; x += w * c[i]; y += w * c[i + 1]; z += w * c[i + 2]; } o[v * 3] = x; o[v * 3 + 1] = y; o[v * 3 + 2] = z; }
    if (folds) this.keys.forEach((key, q) => { const f = folds[key]; if (!f || (f[0] < .004 && f[1] < .004)) return; const s = d.pss[q], P = d.ps, b = q * n * 3, L = f[0] * s, R = f[1] * s, wl = this.wl; for (let v = 0; v < n; v++) { const w = R + (L - R) * wl[v], i = v * 3; o[i] += w * P[b + i]; o[i + 1] += w * P[b + i + 1]; o[i + 2] += w * P[b + i + 2]; } });
  }
  normals() { return GarmentNormals(this); }
  split() { const m = this.d.rf && this.d.vmap; if (!m) return; const c = this.cur, n = this.nrm, p = this.outP, q = this.outN; for (let i = 0; i < this.r; i++) { const a = m[i] * 3, b = i * 3; p[b] = c[a]; p[b + 1] = c[a + 1]; p[b + 2] = c[a + 2]; q[b] = n[a]; q[b + 1] = n[a + 1]; q[b + 2] = n[a + 2]; } }
}
function GarmentNormals(g) {
  const c = g.cur, n = g.nrm, t = g.tri; n.fill(0);
  for (let i = 0, L = t.length; i < L; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, e = t[i + 2] * 3, ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2], vx = c[e] - c[a], vy = c[e + 1] - c[a + 1], vz = c[e + 2] - c[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[e] += x; n[e + 1] += y; n[e + 2] += z; }
  for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; } return n;
}
// keeps one garment outside another: the shirt's lower part is pushed off the jeans in the posed body, then taken back to rest space
export class Layer {
  constructor(top, under, sel, selU, gap = .45, fade = null, reach = 1.6) { this.reach = reach; this.max = 4.5; this.core = false; this.ky = .3; this.a = top; this.b = under; this.gap = gap; const RP = (g, i, c) => g.d.rp ? g.d.rp[i * 3 + c] * g.d.meta.rps : g.d.pos[i * 3 + c]; this.ia = []; this.ib = []; for (let i = 0; i < top.n; i++) if (!top.d.inner?.[i] && sel(RP(top, i, 0), RP(top, i, 1), i)) this.ia.push(i); for (let i = 0; i < under.n; i++) if (selU(RP(under, i, 0), RP(under, i, 1), i)) this.ib.push(i); this.fd = Float32Array.from(this.ia, i => fade ? fade(RP(top, i, 0), RP(top, i, 1), i) : 1); this.A = new Float32Array(this.ia.length * 12); this.pb = new Float32Array(this.ib.length * 6); this.dx = new Float32Array(top.n * 3); this.map = new Int32Array(top.n).fill(-1); this.ia.forEach((v, k) => this.map[v] = k); const nb = Array.from({ length: this.ia.length }, () => new Set()), t = top.tri; for (let i = 0; i < t.length; i += 3) for (let c = 0; c < 3; c++) { const u = this.map[t[i + c]], w = this.map[t[i + (c + 1) % 3]]; if (u >= 0 && w >= 0) { nb[u].add(w); nb[w].add(u); } } this.nb = nb.map(s => Int32Array.from(s)); this.head = new Int32Array(8192); this.next = new Int32Array(this.ib.length); }
  // posed positions (and normals) of the listed vertices; M receives the blended matrices when given
  pose(g, list, bones, P, st, M) {
    const { si, sw } = g.d, c = g.cur, n = g.nrm;
    for (let k = 0, L = list.length; k < L; k++) {
      const i = list[k], a = i * 4, v = i * 3, o = k * st; let m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0, m8 = 0, m9 = 0, m10 = 0, m11 = 0;
      for (let q = 0; q < 4; q++) { const w = sw[a + q] * 1.5259e-5; if (w === 0) continue; const j = si[a + q] * 12; m0 += w * bones[j]; m1 += w * bones[j + 1]; m2 += w * bones[j + 2]; m3 += w * bones[j + 3]; m4 += w * bones[j + 4]; m5 += w * bones[j + 5]; m6 += w * bones[j + 6]; m7 += w * bones[j + 7]; m8 += w * bones[j + 8]; m9 += w * bones[j + 9]; m10 += w * bones[j + 10]; m11 += w * bones[j + 11]; }
      const x = c[v], y = c[v + 1], z = c[v + 2]; P[o] = m0 * x + m1 * y + m2 * z + m3; P[o + 1] = m4 * x + m5 * y + m6 * z + m7; P[o + 2] = m8 * x + m9 * y + m10 * z + m11;
      if (st === 6) { const u = n[v], w = n[v + 1], t = n[v + 2]; P[o + 3] = m0 * u + m1 * w + m2 * t; P[o + 4] = m4 * u + m5 * w + m6 * t; P[o + 5] = m8 * u + m9 * w + m10 * t; }
      if (M) { const q = k * 9; M[q] = m0; M[q + 1] = m1; M[q + 2] = m2; M[q + 3] = m4; M[q + 4] = m5; M[q + 5] = m6; M[q + 6] = m8; M[q + 7] = m9; M[q + 8] = m10; }
    }
  }
  run(bones) {
    const { a, b, ia, ib, A, pb, gap, fd } = this, C = 1 / 3.4, NA = ia.length, NB = ib.length, X = this.X ||= new Float32Array(NA * 3), D = this.D ||= new Float32Array(NA * 3);
    if (!this.nf) { this.nf = Int32Array.from(this.nb.flatMap(n => [...n])); this.ns = new Int32Array(NA + 1); this.nb.forEach((n, k) => this.ns[k + 1] = this.ns[k] + n.length); this.closest = new Int32Array(NA).fill(-1); this.lst = new Int32Array(NA); this.stamp = new Int32Array(NA); this.tick = 0; }
    this.pose(b, ib, bones, pb, 6); this.pose(a, ia, bones, X, 3, A);
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let o = 0; o < NB * 6; o += 6) { const x = pb[o], y = pb[o + 1], z = pb[o + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const nx = Math.floor((x1 - x0) * C) + 1, ny = Math.floor((y1 - y0) * C) + 1, nz = Math.floor((z1 - z0) * C) + 1, NC = nx * ny * nz; if (NC > 200000) return 0; if (!this.head || this.head.length < NC) this.head = new Int32Array(NC * 2); const head = this.head, next = this.next; head.fill(-1, 0, NC);
    for (let k = 0, o = 0; k < NB; k++, o += 6) { const c = (Math.floor((pb[o] - x0) * C) * ny + Math.floor((pb[o + 1] - y0) * C)) * nz + Math.floor((pb[o + 2] - z0) * C); next[k] = head[c]; head[c] = k; }
    D.fill(0); let any = 0; const lst = this.lst, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, core = this.core;
    for (let k = 0; k < NA; k++) { if (fd[k] < .01) continue; const o = k * 3, x = X[o], y = X[o + 1], z = X[o + 2], gx = Math.floor((x - x0) * C), gy = Math.floor((y - y0) * C), gz = Math.floor((z - z0) * C); if (gx < -1 || gy < -1 || gz < -1 || gx > nx || gy > ny || gz > nz) continue; let bd = 1e9, bi = -1;
      // Last frame's closest sample is an upper bound, never a substitute
      // for the search. Skip whole cells whose box is farther than that bound.
      const prev = this.closest[k];
      if (prev >= 0) {
        const dx=pb[prev]-x, dy=pb[prev+1]-y, dz=pb[prev+2]-z;
        const d2=dx*dx+dy*dy+dz*dz;
        if (d2 < 3.4*3.4) { bd=d2; bi=prev; }
      }
      const Xc=x-x0-3.4*gx, Yc=y-y0-3.4*gy, Zc=z-z0-3.4*gz;
      for (let u=Math.max(0,gx-1); u<=Math.min(nx-1,gx+1); u++) {
        const du=u===gx?0:u<gx?Xc:3.4-Xc;
        if (du*du>bd) continue;
        for (let v=Math.max(0,gy-1); v<=Math.min(ny-1,gy+1); v++) {
          const dv=v===gy?0:v<gy?Yc:3.4-Yc;
          const uv=du*du+dv*dv;
          if (uv>bd) continue;
          const r=(u*ny+v)*nz;
          for (let w=Math.max(0,gz-1); w<=Math.min(nz-1,gz+1); w++) {
            const dw=w===gz?0:w<gz?Zc:3.4-Zc;
            if (uv+dw*dw>bd) continue;
            for (let q=head[r+w]; q>=0; q=next[q]) {
              const j=q*6, dx=pb[j]-x, dy=pb[j+1]-y, dz=pb[j+2]-z, e=dx*dx+dy*dy+dz*dz;
              if (e<bd) { bd=e; bi=j; }
            }
          }
        }
      }
      this.closest[k]=bi;
      if (bi >= 0) { let g = gap - ((x - pb[bi]) * pb[bi + 3] + (y - pb[bi + 1]) * pb[bi + 4] + (z - pb[bi + 2]) * pb[bi + 5]); if (g > 0 && g < this.max && bd < (g + this.reach) * (g + this.reach)) { if (core) { const u = x - mx, w = z - mz; if (u * pb[bi + 3] + w * pb[bi + 5] < -.2 * Math.hypot(u, w)) continue; } g *= fd[k]; D[o] = pb[bi + 3] * g; D[o + 1] = pb[bi + 4] * g * this.ky; D[o + 2] = pb[bi + 5] * g; lst[any++] = k; } } }
    if (!any) return 0;
    // spread the push outwards ring by ring so that it reads as cloth being lifted, never less than needed
    const nf = this.nf, ns = this.ns, st = this.stamp; let from = 0, to = any; const tk = ++this.tick; for (let i = 0; i < any; i++) st[lst[i]] = tk;
    for (let it = 0; it < 7; it++) { const end = to; for (let i = 0; i < end; i++) { const k = lst[i]; for (let q = ns[k]; q < ns[k + 1]; q++) if (st[nf[q]] !== tk) { st[nf[q]] = tk; lst[to++] = nf[q]; } }
      for (let i = 0; i < to; i++) { const k = lst[i], o = k * 3, e = ns[k + 1]; let x = 0, y = 0, z = 0; for (let q = ns[k]; q < e; q++) { const j = nf[q] * 3; x += D[j]; y += D[j + 1]; z += D[j + 2]; } const f = .955 / (e - ns[k] || 1); x *= f; y *= f; z *= f; if (x * x + y * y + z * z > D[o] * D[o] + D[o + 1] * D[o + 1] + D[o + 2] * D[o + 2]) { D[o] = x; D[o + 1] = y; D[o + 2] = z; } } }
    const c = a.cur; for (let q = 0; q < to; q++) { const k = lst[q], o = k * 3, i = ia[k] * 3, m = k * 9, x = D[o], y = D[o + 1], z = D[o + 2]; c[i] += A[m] * x + A[m + 3] * y + A[m + 6] * z; c[i + 1] += A[m + 1] * x + A[m + 4] * y + A[m + 7] * z; c[i + 2] += A[m + 2] * x + A[m + 5] * y + A[m + 8] * z; }
    return any;
  }
}
// Irons a zone of the posed fabric: where a raised sleeve was sewn, a lowered arm crushes the cloth into creases finer than the mesh
export class Ease extends Layer {
  constructor(top, sel, fade, its = 10) { super(top, top, sel, () => false, 0, fade); this.its = its; }
  run(bones) {
    const { a, ia, A, fd } = this, N = ia.length, X = this.X ||= new Float32Array(N * 3), D = this.D ||= new Float32Array(N * 3); if (!this.nf) { this.nf = Int32Array.from(this.nb.flatMap(n => [...n])); this.ns = new Int32Array(N + 1); this.nb.forEach((n, k) => this.ns[k + 1] = this.ns[k] + n.length); } const { nf, ns } = this;
    this.pose(a, ia, bones, X, 3, A); D.set(X);
    for (let it = 0; it < this.its; it++) for (let k = 0; k < N; k++) { const w = fd[k] * .6, e = ns[k + 1], c = e - ns[k]; if (w < .01 || c < 3) continue; let x = 0, y = 0, z = 0; for (let q = ns[k]; q < e; q++) { const j = nf[q] * 3; x += D[j]; y += D[j + 1]; z += D[j + 2]; } const o = k * 3; D[o] += (x / c - D[o]) * w; D[o + 1] += (y / c - D[o + 1]) * w; D[o + 2] += (z / c - D[o + 2]) * w; }
    const c = a.cur; for (let k = 0; k < N; k++) { if (fd[k] < .01) continue; const o = k * 3, i = ia[k] * 3, m = k * 9, x = D[o] - X[o], y = D[o + 1] - X[o + 1], z = D[o + 2] - X[o + 2]; c[i] += A[m] * x + A[m + 3] * y + A[m + 6] * z; c[i + 1] += A[m + 1] * x + A[m + 4] * y + A[m + 7] * z; c[i + 2] += A[m + 2] * x + A[m + 5] * y + A[m + 8] * z; }
  }
}
// how close the pose is to each simulated key pose, per side
export function foldWeights(rig) {
  const { t, q, J } = rig, rot = (j, v) => { const x = q[j * 4], y = q[j * 4 + 1], z = q[j * 4 + 2], w = q[j * 4 + 3], ux = y * v[2] - z * v[1], uy = z * v[0] - x * v[2], uz = x * v[1] - y * v[0]; return [v[0] + 2 * (w * ux + y * uz - z * uy), v[1] + 2 * (w * uy + z * ux - x * uz), v[2] + 2 * (w * uz + x * uy - y * ux)]; };
  const P = j => [t[j * 3], t[j * 3 + 1], t[j * 3 + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const frame = (up, lat) => { const y = nm(up), z = nm(cr(lat, y)), x = cr(y, z); return [x, y, z]; };
  const chest = frame(sub(P(J.c_neck), P(J.c_spine2)), sub(P(J.l_uparm), P(J.r_uparm))), hips = frame(sub(P(J.c_spine0), [(t[J.l_upleg * 3] + t[J.r_upleg * 3]) / 2, (t[J.l_upleg * 3 + 1] + t[J.r_upleg * 3 + 1]) / 2, (t[J.l_upleg * 3 + 2] + t[J.r_upleg * 3 + 2]) / 2]), sub(P(J.l_upleg), P(J.r_upleg)));
  // pelvis frame from the root joint is steadier than the short hip-spine vector
  const f = {}, S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const root = rig.J.root, r0 = [rot(root, this_x), rot(root, this_y), rot(root, this_z)]; let up = null; for (const a of r0) for (const s of [1, -1]) { const v = a.map(k => k * s); if (!up || dot(v, hips[1]) > dot(up, hips[1])) up = v; } const H = frame(up, sub(P(J.l_upleg), P(J.r_upleg)));
  const A = [], B = [], D = [], E = [], F = []; for (const [s, sg] of [['l', 1], ['r', -1]]) {
    const u = nm(sub(P(J[s + '_lowarm']), P(J[s + '_uparm']))), v = chest.map(a => dot(a, u)), out = v[0] * sg, fwd = v[2], lift = Math.acos(Math.max(-1, Math.min(1, -v[1]))), w = S((lift - .2) / 1.35), az = Math.max(0, Math.min(1, (Math.atan2(Math.max(0, fwd), Math.max(.001, out))) / 1.45)); A.push(w * (1 - S(az))); B.push(w * S(az));
    const th = nm(sub(P(J[s + '_lowleg']), P(J[s + '_upleg']))), h = H.map(a => dot(a, th)), sh = nm(sub(P(J[s + '_foot']), P(J[s + '_lowleg']))), hip = Math.atan2(h[2], -h[1]), knee = Math.acos(Math.max(-1, Math.min(1, dot(th, sh))));
    // radial blending in hip/knee space
    const g = (a, b, wd) => Math.exp(-(((hip - a) / wd) ** 2 + ((knee - b) / wd) ** 2)), k0 = g(.03, .05, .45), kd = g(1.5, 1.5, .62) * S((hip - .65) / .6), ke = g(.62, .3, .45), kf = g(-.32, .75, .45), sum = k0 + kd + ke + kf + .02; D.push(kd / sum); E.push(ke / sum); F.push(kf / sum);
  }
  const bend = Math.asin(Math.max(-1, Math.min(1, dot(chest[1], H[2])))), tw = Math.atan2(dot(chest[0], H[2]), dot(chest[0], H[0])); const gb = S(bend / 1.15), ht = Math.max(-1, Math.min(1, -tw / .8));
  f.A = A; f.B = B; f.D = D; f.E = E; f.F = F; f.G = [gb, gb]; f.H = [Math.max(0, ht), Math.max(0, ht)]; f._bend = bend; f._twist = tw; return f;
}
const this_x = [1, 0, 0], this_y = [0, 1, 0], this_z = [0, 0, 1];
