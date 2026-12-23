// Damped least-squares IK on a few pose parameters of one limb. Respects the joint limits of the rig and stays
// close to the animated pose. The same solver drives legs, arms, neck and the editor's drag handles.
export class Chain {
  constructor(rig, params, joints) {                 // joints: every joint between the free parameters and the effectors, parents first
    this.rig = rig; this.par = params.map(n => rig.P[n]); this.joints = joints.map(n => rig.J[n]); const { ptj, ptp, ptw } = rig.d;
    this.col = this.par.map(i => { const c = []; for (let k = 0; k < ptj.length; k++) if (ptp[k] === i) c.push([ptj[k], ptw[k]]); return c; });
  }
  fk() { for (const j of this.joints) this.rig.joint(j); }
  // residual(out) writes the weighted residual vector and returns its length
  solve(p, residual, { iters = 4, damp = .06, prior = .015, w = null } = {}) {
    const n = this.par.length, jp = this.rig.jp, R0 = new Float64Array(24), R1 = new Float64Array(24), q0 = this.par.map(i => p[i]), lim = this.rig.lim; let m = 0;
    for (let it = 0; it < iters; it++) {
      this.fk(); m = residual(R0); const J = [], A = new Float64Array(n * n), b = new Float64Array(n);
      for (let c = 0; c < n; c++) { const h = 1e-3; for (const [k, v] of this.col[c]) jp[k] += v * h; this.fk(); residual(R1); for (const [k, v] of this.col[c]) jp[k] -= v * h; const g = new Float64Array(m); for (let i = 0; i < m; i++) g[i] = (R1[i] - R0[i]) / h; J.push(g); }
      for (let i = 0; i < n; i++) { const wi = prior * (w ? w[i] : 1); for (let j = i; j < n; j++) { let s = 0; for (let k = 0; k < m; k++) s += J[i][k] * J[j][k]; A[i * n + j] = A[j * n + i] = s; } A[i * n + i] += damp + wi; let s = 0; for (let k = 0; k < m; k++) s += J[i][k] * R0[k]; b[i] = s + wi * (q0[i] - p[this.par[i]]) * -1 * -1 ; }
      // solve A dq = target - current (residual is target minus current, so its Jacobian is negative)
      for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < m; k++) s -= J[i][k] * R0[k]; b[i] = s + prior * (w ? w[i] : 1) * (q0[i] - p[this.par[i]]); }
      cholesky(A, b, n);
      for (let i = 0; i < n; i++) { const k = this.par[i], v = p[k]; let x = v + Math.max(-.5, Math.min(.5, b[i])); x = Math.max(lim[k * 2], Math.min(lim[k * 2 + 1], x)); const d = x - v; p[k] = x; for (const [q, c] of this.col[i]) jp[q] += c * d; }
    }
    this.fk(); return m ? residual(R0) && Math.hypot(...R0.subarray(0, Math.min(m, 3))) : 0;
  }
}
function cholesky(A, b, n) {
  for (let i = 0; i < n; i++) { for (let j = 0; j <= i; j++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k]; A[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j * n + j]; } }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * b[k]; b[i] = s / A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k]; b[i] = s / A[i * n + i]; }
}
export const LEG = s => [['_upleg_twist', '_upleg_ry', '_upleg_rz', '_knee_bend', '_lowleg_twist', '_foot_bend', '_foot_lean0'].map(n => s + n), ['_upleg', '_lowleg', '_foot', '_talocrural', '_subtalar', '_transversetarsal', '_ball'].map(n => s + n)];
export const ARM = s => [['_clavicle_ry', '_clavicle_rz', '_uparm_twist', '_uparm_ry', '_uparm_rz', '_elbow_bend', '_lowarm_twist', '_wrist_ry', '_wrist_rz'].map(n => s + n), ['_clavicle', '_uparm', '_lowarm', '_wrist_twist', '_wrist', '_middle1', '_index1', '_pinky0', '_pinky1'].map(n => s + n)];
