// MHR skeleton maths: parameters -> joint parameters -> global joint states -> bone matrices, and
// the pose-corrective activations. Mirrors mhr/_torch_rig.py and mhr/_model.py (Apache 2.0, Meta).
export const NP = 204, NJ = 127;
export class Rig {
  constructor(d) {
    this.d = d; this.joints = d.meta.joints; this.params = d.meta.params;
    this.J = Object.fromEntries(this.joints.map((n, i) => [n, i]));
    this.P = Object.fromEntries(this.params.map((n, i) => [n, i]));
    this.par = d.par; this.lim = d.lim; for (const q of 'lr') this.lim[this.P[q + '_clavicle_ry'] * 2] = -.36;   // the model's artists stopped at its rest pose; hanging arms pull the shoulders lower
    this.jp = new Float32Array(NJ * 7);
    this.t = new Float64Array(NJ * 3); this.q = new Float64Array(NJ * 4); this.s = new Float64Array(NJ);
    this.bones = new Float32Array(128 * 12);          // 3 rows of 4 per joint, bind -> posed
    this.feat = new Float32Array(750); this.act = new Float32Array(3000);
    // columns of the parameter transform, for fast partial updates
    this.param = new Float32Array(NP);
  }
  jointParams(p) {
    const { ptj, ptp, ptw } = this.d, jp = this.jp; jp.fill(0);
    for (let k = 0; k < ptj.length; k++) jp[ptj[k]] += ptw[k] * p[ptp[k]];
    return jp;
  }
  // forward kinematics for the whole body
  fk(p) { this.param.set(p); this.jointParams(p); for (let j = 0; j < NJ; j++) this.joint(j); return this; }
  // global state of one joint from its joint parameters and its parent's state
  joint(j) {
    const jp = this.jp, { offs, prer, par } = this.d, { t, q, s } = this;
    const a = j * 7, hx = jp[a + 3] * .5, hy = jp[a + 4] * .5, hz = jp[a + 5] * .5;
    const cx = Math.cos(hx), sx = Math.sin(hx), cy = Math.cos(hy), sy = Math.sin(hy), cz = Math.cos(hz), sz = Math.sin(hz);
    const ex = sx * cy * cz - cx * sy * sz, ey = cx * sy * cz + sx * cy * sz, ez = cx * cy * sz - sx * sy * cz, ew = cx * cy * cz + sx * sy * sz;
    const px = prer[j * 4], py = prer[j * 4 + 1], pz = prer[j * 4 + 2], pw = prer[j * 4 + 3];
    let lx = pw * ex + px * ew + py * ez - pz * ey, ly = pw * ey - px * ez + py * ew + pz * ex, lz = pw * ez + px * ey - py * ex + pz * ew, lw = pw * ew - px * ex - py * ey - pz * ez;
    const tx = jp[a] + offs[j * 3], ty = jp[a + 1] + offs[j * 3 + 1], tz = jp[a + 2] + offs[j * 3 + 2], sc = 2 ** jp[a + 6];
    const n = 1 / Math.hypot(lx, ly, lz, lw); lx *= n; ly *= n; lz *= n; lw *= n;
    const m = par[j];
    if (m < 0) { t[j * 3] = tx; t[j * 3 + 1] = ty; t[j * 3 + 2] = tz; q[j * 4] = lx; q[j * 4 + 1] = ly; q[j * 4 + 2] = lz; q[j * 4 + 3] = lw; s[j] = sc; return; }
    const ax = q[m * 4], ay = q[m * 4 + 1], az = q[m * 4 + 2], aw = q[m * 4 + 3], ms = s[m];
    const ux = ay * tz - az * ty, uy = az * tx - ax * tz, uz = ax * ty - ay * tx;
    t[j * 3] = t[m * 3] + ms * (tx + 2 * (aw * ux + ay * uz - az * uy));
    t[j * 3 + 1] = t[m * 3 + 1] + ms * (ty + 2 * (aw * uy + az * ux - ax * uz));
    t[j * 3 + 2] = t[m * 3 + 2] + ms * (tz + 2 * (aw * uz + ax * uy - ay * ux));
    q[j * 4] = aw * lx + ax * lw + ay * lz - az * ly; q[j * 4 + 1] = aw * ly - ax * lz + ay * lw + az * lx;
    q[j * 4 + 2] = aw * lz + ax * ly - ay * lx + az * lw; q[j * 4 + 3] = aw * lw - ax * lx - ay * ly - az * lz;
    s[j] = ms * sc;
  }
  updateBones() {
    const { t, q, s, bones } = this, ib = this.d.ib;
    for (let j = 0; j < NJ; j++) {
      const ax = q[j * 4], ay = q[j * 4 + 1], az = q[j * 4 + 2], aw = q[j * 4 + 3], b = j * 8;
      const tx = ib[b], ty = ib[b + 1], tz = ib[b + 2]; let bx = ib[b + 3], by = ib[b + 4], bz = ib[b + 5], bw = ib[b + 6];
      const n = 1 / Math.hypot(bx, by, bz, bw); bx *= n; by *= n; bz *= n; bw *= n;
      const ux = ay * tz - az * ty, uy = az * tx - ax * tz, uz = ax * ty - ay * tx;
      const ox = t[j * 3] + s[j] * (tx + 2 * (aw * ux + ay * uz - az * uy)), oy = t[j * 3 + 1] + s[j] * (ty + 2 * (aw * uy + az * ux - ax * uz)), oz = t[j * 3 + 2] + s[j] * (tz + 2 * (aw * uz + ax * uy - ay * ux));
      const x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz;
      const S = s[j] * ib[b + 7], o = j * 12;
      bones[o] = S * (1 - 2 * (y * y + z * z)); bones[o + 1] = S * 2 * (x * y - z * w); bones[o + 2] = S * 2 * (x * z + y * w); bones[o + 3] = ox;
      bones[o + 4] = S * 2 * (x * y + z * w); bones[o + 5] = S * (1 - 2 * (x * x + z * z)); bones[o + 6] = S * 2 * (y * z - x * w); bones[o + 7] = oy;
      bones[o + 8] = S * 2 * (x * z - y * w); bones[o + 9] = S * 2 * (y * z + x * w); bones[o + 10] = S * (1 - 2 * (x * x + y * y)); bones[o + 11] = oz;
    }
    return bones;
  }
  // the 3000 ReLU units behind the pose correctives
  activations() {
    const { jp, feat, act } = this, { nrow, ncol, nw } = this.d;
    for (let j = 2; j < NJ; j++) {
      const a = j * 7, o = (j - 2) * 6, rx = jp[a + 3], ry = jp[a + 4], rz = jp[a + 5];
      if (rx === 0 && ry === 0 && rz === 0) { feat.fill(0, o, o + 6); continue; }
      const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
      feat[o] = cy * cz - 1; feat[o + 1] = cy * sz; feat[o + 2] = -sy; feat[o + 3] = -cx * sz + sx * sy * cz; feat[o + 4] = cx * cz + sx * sy * sz - 1; feat[o + 5] = sx * cy;
    }
    for (let u = 0; u < 3000; u++) { let v = 0; for (let k = nrow[u]; k < nrow[u + 1]; k++) v += nw[k] * feat[ncol[k]]; act[u] = v > 0 ? v : 0; }
    return act;
  }
}
