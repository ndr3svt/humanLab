// The body the solver works with: the page's own rig and movement data, without graphics
import { read } from '../pack.mjs'; import { fileURLToPath } from 'url'; import { Rig } from '../../site/js/rig.js'; import { Motion } from '../../site/js/motion.js'; import { Mass } from '../../site/js/mass.js';
export const data = read(fileURLToPath(new URL('./recorded.bin', import.meta.url)));       // the clips as they were recorded and retargeted (export_motion.py, stance.mjs)
export function body(scale = null, f = .5) {
  const rig = new Rig(read('rig.bin')), m = new Motion(rig, data), base = new Float32Array(204); if (scale) for (const k in scale) base[rig.P[k]] = scale[k]; rig.fk(base); const J = rig.J, t = rig.t, d = (a, b) => Math.hypot(...[0, 1, 2].map(i => t[J[a] * 3 + i] - t[J[b] * 3 + i])); m.legLen = d('l_upleg', 'l_lowleg') + d('l_lowleg', 'l_foot'); m.scale = m.legLen / 84.03; m.footLen = Math.hypot(t[J.l_foot * 3] - t[J.l_ball * 3], t[J.l_foot * 3 + 2] - t[J.l_ball * 3 + 2]); m.hipFix = 0; m.thick = 0; m.fidget = 0; m.restHead = Array.from(rig.q.subarray(J.c_head * 4, J.c_head * 4 + 4));
  m.sole('l'); const points = ['l', 'r'].flatMap(s => m.soleL[s].map(([j, x, y, z], i) => ({ s, i, j, v: [x, y, z] }))); return { rig, m, base, points, mass: new Mass(rig, base, f) };
}
// how far thigh, shank and foot are turned forward from where they are in the rest pose, in degrees; marks: hip, knee, ankle, ball, left then right
export const MARKS = ['l', 'r'].flatMap(s => ['upleg', 'lowleg', 'foot', 'ball'].map(n => s + '_' + n));
const D = 57.29578; export const pitch = (m, side) => { const o = side * 12, h = m.subarray(o, o + 3), k = m.subarray(o + 3, o + 6), a = m.subarray(o + 6, o + 9), b = m.subarray(o + 9, o + 12); return [Math.atan2(k[2] - h[2], h[1] - k[1]) * D, Math.atan2(a[2] - k[2], k[1] - a[1]) * D, Math.atan2(b[1] - a[1], b[2] - a[2]) * D]; };
export const rest = (() => { const { rig, base } = body(); rig.fk(base); const m = new Float64Array(MARKS.length * 3); MARKS.forEach((n, i) => { for (let c = 0; c < 3; c++) m[i * 3 + c] = rig.t[rig.J[n] * 3 + c]; }); return pitch(m, 0); })();
// a smooth closed curve through values at even steps of a cycle (0..1)
export const cycle = v => { const n = v.length, H = []; for (let k = 0; k <= Math.min(7, n / 2 - 1); k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += v[i] * Math.cos(6.283185 * k * i / n); b += v[i] * Math.sin(6.283185 * k * i / n); } H.push([a * (k ? 2 : 1) / n, b * 2 / n]); } return x => H.reduce((s, [a, b], k) => s + a * Math.cos(6.283185 * k * x) + b * Math.sin(6.283185 * k * x), 0); };
export const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// how far a joint is turned as a whole by every free parameter, about the axes of the lab: [pitch, yaw, roll], each a list [index, radians per unit]; for the small angles of a trunk that is enough
export function turns(rig, base, free, joint) {
  const j = rig.J[joint] * 4, p = Float32Array.from(base), q0 = [], out = [[], [], []]; rig.fk(p); for (let c = 0; c < 4; c++) q0.push(rig.q[j + c]);
  free.forEach((f, i) => { const was = p[f]; p[f] = was + .01; rig.fk(p); p[f] = was; const [ax, ay, az, aw] = q0, bx = rig.q[j], by = rig.q[j + 1], bz = rig.q[j + 2], bw = rig.q[j + 3], w = [-bw * ax + bx * aw - by * az + bz * ay, -bw * ay + bx * az + by * aw - bz * ax, -bw * az - bx * ay + by * ax + bz * aw]; w.forEach((v, c) => { if (Math.abs(v) > 1e-5) out[c].push([i, v * 200]); }); }); rig.fk(base); return out;
}
