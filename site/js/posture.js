// How a body carries itself: the collarbones go with the arms. In the model's rest pose the arms are held out by 45 degrees and the shoulders are up with them.
// On somebody whose arms hang the shoulder blades have sunk, and the tips of the shoulders sit about four centimetres lower; over the head they rise again.
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// turn of the collarbone for an upper arm lifted by e, in radians from hanging along the trunk
export const girdleAt = e => -.26 * (1 - S((e - .42) / 1.4)) + .36 * S((e - 1.6) / 1.45);
const euler = (x, y, z) => { const a = Math.cos(x / 2), b = Math.sin(x / 2), c = Math.cos(y / 2), d = Math.sin(y / 2), e = Math.cos(z / 2), f = Math.sin(z / 2); return [b * c * e - a * d * f, a * d * e + b * c * f, a * c * f - b * d * e, a * c * e + b * d * f]; };
const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], inv = ([x, y, z, w]) => [-x, -y, -z, w];
// how far the upper arm is lifted from the trunk in the pose the rig is in
export function lifted(rig, s) {
  const { t, J } = rig, a = J[s + '_uparm'] * 3, b = J[s + '_lowarm'] * 3, c = J.c_neck * 3, d = J.c_spine1 * 3; let k = 0, l = 0, m = 0; for (let i = 0; i < 3; i++) { const u = t[b + i] - t[a + i], v = t[d + i] - t[c + i]; k += u * v; l += u * u; m += v * v; } return Math.acos(Math.min(1, Math.max(-1, k / Math.sqrt(l * m || 1))));
}
// turns one collarbone by d and leaves the upper arm pointing where it pointed
export function shrug(rig, p, s, d) {
  const { P, J, lim } = rig, c = P[s + '_clavicle_ry'], z = P[s + '_clavicle_rz'], [tw, ry, rz] = ['_uparm_twist', '_uparm_ry', '_uparm_rz'].map(n => P[s + n]), to = Math.min(lim[c * 2 + 1], Math.max(lim[c * 2], p[c] + d)); d = to - p[c]; if (Math.abs(d) < 1e-6) return;
  const u = J[s + '_uparm'] * 4, r = rig.d.prer, pre = [r[u], r[u + 1], r[u + 2], r[u + 3]], q = mul(mul(inv(pre), mul(inv(euler(0, to, p[z])), euler(0, p[c], p[z]))), mul(pre, euler(p[tw], p[ry], p[rz]))), [X, Y, Z, W] = q, sy = 2 * (W * Y - Z * X); p[c] = to; if (Math.abs(sy) > .985) return;      // too close to where the angles stop making sense: the arm goes along
  const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b)); p[tw] = near(Math.atan2(2 * (W * X + Y * Z), 1 - 2 * (X * X + Y * Y)), p[tw]); p[ry] = Math.asin(sy); p[rz] = near(Math.atan2(2 * (W * Z + X * Y), 1 - 2 * (Y * Y + Z * Z)), p[rz]);
}
