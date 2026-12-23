// A garment: identity and pose correctives act on a coarse cage and are spread over the fabric; simulated
// key-pose folds are blended on top by how close the current pose is to each key pose.
export class Garment {
  constructor(d) {
    this.d = d; const n = this.n = d.meta.nv; this.r = n; this.nc = d.meta.nc; this.keys = d.meta.keys;
    this.cid = new Float32Array(this.nc * 3); this.cage = new Float32Array(this.nc * 3); this.cur = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3); this.outP = this.cur; this.outN = this.nrm;
    this.tri = d.face; this.wl = new Float32Array(n); for (let i = 0; i < n; i++) { const x = d.rp[i * 3] * d.meta.rps; this.wl[i] = Math.min(1, Math.max(0, x / 7 + .5)); }
    this.uw = new Float32Array(d.uw.length); for (let i = 0; i < d.uw.length; i++) this.uw[i] = d.uw[i] / 255;
  }
  identity(c) { const { cid, cids } = this.d, N = this.nc * 3, o = this.cid; o.fill(0); for (let k = 0; k < 45; k++) { const w = (c[k] || 0) * cids[k]; if (w) for (let i = 0, b = k * N; i < N; i++) o[i] += w * cid[b + i]; } }
  // folds: { key: [left weight, right weight] }
  update(act, folds) {
    const d = this.d, c = this.cage, n = this.n, { ui, pos } = d, uw = this.uw, o = this.cur; c.set(this.cid);
    if (act) for (let u = 0; u < 3000; u++) { const a = act[u]; if (a > 1e-4) { const w = a * d.co_s[u]; for (let k = d.co_st[u], e = d.co_st[u + 1]; k < e; k++) { const i = d.co_i[k] * 3, j = k * 3; c[i] += w * d.co_d[j]; c[i + 1] += w * d.co_d[j + 1]; c[i + 2] += w * d.co_d[j + 2]; } } }
    for (let v = 0; v < n; v++) { let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; for (let k = v * 6, e = k + 6; k < e; k++) { const w = uw[k], i = ui[k] * 3; x += w * c[i]; y += w * c[i + 1]; z += w * c[i + 2]; } o[v * 3] = x; o[v * 3 + 1] = y; o[v * 3 + 2] = z; }
    if (folds) this.keys.forEach((key, q) => { const f = folds[key]; if (!f || (f[0] < .004 && f[1] < .004)) return; const s = d.pss[q], P = d.ps, b = q * n * 3, L = f[0] * s, R = f[1] * s, wl = this.wl; for (let v = 0; v < n; v++) { const w = R + (L - R) * wl[v], i = v * 3; o[i] += w * P[b + i]; o[i + 1] += w * P[b + i + 1]; o[i + 2] += w * P[b + i + 2]; } });
  }
  normals() { return GarmentNormals(this); }
  split() {}
}
function GarmentNormals(g) {
  const c = g.cur, n = g.nrm, t = g.tri; n.fill(0);
  for (let i = 0, L = t.length; i < L; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, e = t[i + 2] * 3, ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2], vx = c[e] - c[a], vy = c[e + 1] - c[a + 1], vz = c[e + 2] - c[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[e] += x; n[e + 1] += y; n[e + 2] += z; }
  for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; } return n;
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
    const g = (a, b, wd) => Math.exp(-(((hip - a) / wd) ** 2 + ((knee - b) / wd) ** 2)), k0 = g(.03, .05, .45), kd = g(1.5, 1.5, .8), ke = g(.62, .3, .45), kf = g(-.32, .75, .45), sum = k0 + kd + ke + kf + .02; D.push(kd / sum); E.push(ke / sum); F.push(kf / sum);
  }
  const bend = Math.asin(Math.max(-1, Math.min(1, dot(chest[1], H[2])))), tw = Math.atan2(dot(chest[0], H[2]), dot(chest[0], H[0])); const gb = S(bend / 1.15), ht = Math.max(-1, Math.min(1, -tw / .8));
  f.A = A; f.B = B; f.D = D; f.E = E; f.F = F; f.G = [gb, gb]; f.H = [Math.max(0, ht), Math.max(0, ht)]; f._bend = bend; f._twist = tw; return f;
}
const this_x = [1, 0, 0], this_y = [0, 1, 0], this_z = [0, 0, 1];
