// Damped least-squares IK on a few pose parameters of one limb. Respects the joint limits of the rig and stays
// close to the animated pose. The same solver drives legs, arms, neck and the editor's drag handles.
export class Chain {
  constructor(rig, params, joints) {                 // joints: every joint between the free parameters and the effectors, parents first
    this.rig = rig; this.par = params.map(n => rig.P[n]); this.joints = joints.map(n => rig.J[n]); const { ptj, ptp, ptw } = rig.d;
    this.col = this.par.map(i => { const c = []; for (let k = 0; k < ptj.length; k++) if (ptp[k] === i) c.push([ptj[k], ptw[k]]); return c; });
  }
  fk() { for (const j of this.joints) this.rig.joint(j); }
  set(p, i, x) { const k = this.par[i], d = x - p[k]; if (!d) return; p[k] = x; for (const [q, c] of this.col[i]) this.rig.jp[q] += c * d; }
  // residual(out) writes the weighted residual vector and returns its length. The search only ever takes steps that bring it closer (Levenberg-Marquardt), and joints that have
  // come to their limit stay out of it as long as they push against it: otherwise an arm swings to and fro between two answers. from: where the search begins, if not at the
  // animated pose. wall: a joint that a step would take past its limit goes as far as the limit, and the others are worked out again with that; otherwise the step is only cut off there, fits nobody any more, and the search stands still. A pose that starts a hair past a limit may stay there, not go further. Returns how far the first three residuals are still off; this.cost tells what is left of everything
  solve(p, residual, { iters = 4, damp = .06, prior = .015, w = null, from = null, wall = false } = {}) {
    const n = this.par.length, jp = this.rig.jp, lim = this.lim || this.rig.lim, par = this.par, col = this.col; let R0 = this.R0 ||= new Float64Array(32), R1 = this.R1 ||= new Float64Array(32); const q0 = par.map(i => p[i]), pw = q0.map((_, i) => prior * (w ? w[i] : 1)), J = this.Jm ||= new Float64Array(32 * 12), A = new Float64Array(n * n), H = new Float64Array(n * n), g = new Float64Array(n), b = new Float64Array(n), old = new Float64Array(n);
    const put = (i, x) => { const k = par[i], d = x - p[k]; if (!d) return; p[k] = x; for (const [q, c] of col[i]) jp[q] += c * d; }, cut = (i, x) => Math.max(lim[par[i] * 2], Math.min(lim[par[i] * 2 + 1], x)), cost = (R, m) => { let s = 0; for (let k = 0; k < m; k++) s += R[k] * R[k]; for (let i = 0; i < n; i++) s += pw[i] * (p[par[i]] - q0[i]) ** 2; return s; };
    if (from) for (let i = 0; i < n; i++) if (from[i] !== p[par[i]]) put(i, cut(i, from[i])); this.fk(); let m = residual(R0), c0 = cost(R0, m), mu = damp;
    for (let it = 0; it < iters; it++) {
      for (let c = 0; c < n; c++) { const h = 1e-3; for (const [k, v] of col[c]) jp[k] += v * h; this.fk(); residual(R1); for (const [k, v] of col[c]) jp[k] -= v * h; for (let i = 0; i < m; i++) J[c * 32 + i] = (R1[i] - R0[i]) / h; }
      for (let i = 0; i < n; i++) { for (let j = i; j < n; j++) { let s = 0; for (let k = 0; k < m; k++) s += J[i * 32 + k] * J[j * 32 + k]; H[i * n + j] = H[j * n + i] = s; } H[i * n + i] += pw[i]; let s = pw[i] * (q0[i] - p[par[i]]); for (let k = 0; k < m; k++) s -= J[i * 32 + k] * R0[k]; g[i] = s; old[i] = p[par[i]]; }
      let ok = false, gain = 0; for (let t = 0; t < 4 && !ok; t++) {
        A.set(H); for (let i = 0; i < n; i++) { A[i * n + i] += mu; b[i] = g[i]; const k = par[i]; if ((old[i] <= lim[k * 2] + 1e-5 && g[i] < 0) || (old[i] >= lim[k * 2 + 1] - 1e-5 && g[i] > 0)) { for (let j = 0; j < n; j++) A[i * n + j] = A[j * n + i] = 0; A[i * n + i] = 1; b[i] = 0; } }
        if (wall) for (let more = 0, held = new Uint8Array(n); more < n; more++) { const x = b.slice(); cholesky(A.slice(), x, n); let i = 0, d = 0; for (; i < n; i++) { const lo = Math.min(lim[par[i] * 2], old[i]) - old[i], hi = Math.max(lim[par[i] * 2 + 1], old[i]) - old[i]; if (!held[i] && (x[i] < lo - 1e-9 || x[i] > hi + 1e-9)) { d = x[i] < lo ? lo : hi; break; } } if (i === n) break; held[i] = 1; for (let j = 0; j < n; j++) { if (j !== i) b[j] -= A[j * n + i] * d; A[i * n + j] = A[j * n + i] = 0; } A[i * n + i] = 1; b[i] = d; }
        cholesky(A, b, n); let most = 0; for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(b[i])); const f = most > .5 ? .5 / most : 1; for (let i = 0; i < n; i++) put(i, Math.max(Math.min(lim[par[i] * 2], old[i]), Math.min(Math.max(lim[par[i] * 2 + 1], old[i]), old[i] + b[i] * f))); this.fk(); residual(R1); const c1 = cost(R1, m);
        if (c1 <= c0) { ok = true; gain = c0 - c1; c0 = c1; [R0, R1] = [R1, R0]; mu = Math.max(damp * .1, mu * .3); } else { for (let i = 0; i < n; i++) put(i, old[i]); mu = Math.max(mu, 1e-3) * 6; }
      }
      if (!ok || gain < 1e-6 * c0 + 1e-9) break;
    }
    this.fk(); this.cost = c0; m = residual(R0); return Math.hypot(...R0.subarray(0, Math.min(m, 3)));
  }
}
function cholesky(A, b, n) {
  for (let i = 0; i < n; i++) { for (let j = 0; j <= i; j++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k]; A[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j * n + j]; } }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * b[k]; b[i] = s / A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k]; b[i] = s / A[i * n + i]; }
}
export const LEG = s => [['_upleg_twist', '_upleg_ry', '_upleg_rz', '_knee_bend', '_lowleg_twist', '_foot_bend', '_foot_lean0'].map(n => s + n), ['_upleg', '_lowleg', '_foot', '_talocrural', '_subtalar', '_transversetarsal', '_ball'].map(n => s + n)];
export const ARM = s => [['_clavicle_ry', '_clavicle_rz', '_uparm_twist', '_uparm_ry', '_uparm_rz', '_elbow_bend', '_lowarm_twist', '_wrist_ry', '_wrist_rz'].map(n => s + n), ['_clavicle', '_uparm', '_lowarm', '_wrist_twist', '_wrist', '_middle1', '_index1', '_pinky0', '_pinky1'].map(n => s + n)];
