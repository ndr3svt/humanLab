// What every exercise is said with: a body with what it holds, where its joints are, and the words for wishes about them
import { body, data, S } from './body.mjs'; import { turn } from '../../site/js/mass.js';
export const FREE = data.meta.params, D = 57.29578, KG = 75, MK = [...['l', 'r'].flatMap(s => ['upleg', 'lowleg', 'foot', 'ball', 'uparm', 'lowarm', 'wrist', 'middle1', 'index1', 'pinky1'].map(n => s + '_' + n)), 'root', 'c_spine1', 'c_spine3', 'c_neck', 'c_head', 'c_head_null'], AT = Object.fromEntries(MK.map((n, i) => [n, i * 3]));
export const mj = u => { u = Math.min(1, Math.max(0, u)); return u * u * u * (10 - 15 * u + 6 * u * u); };       // from rest to rest with the least jerk (Flash and Hogan 1985)
// a value that goes through marks [time, value], resting at each
export const path = (...k) => t => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * mj((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return k.at(-1)[1]; };
// a body with what it holds, on its soles and, if they are needed, its palms: heel of the hand and the pads under index and little finger, as deep below the bones as site/js/floor.js finds them on the skin of this body
export function person(kg = 0, hands = false) {
  const b = body(null, .5), { rig, base, mass, points } = b, J = rig.J; if (kg) { for (const g of mass.seg) if (g.name === 'lha' || g.name === 'rha') g.m += kg / KG; const t = mass.seg.reduce((a, g) => a + g.m, 0); for (const g of mass.seg) g.m /= t; }
  if (hands) { rig.fk(base); const at = n => [0, 1, 2].map(c => rig.t[J[n] * 3 + c]), sub = (a, v) => a.map((x, i) => x - v[i]); for (const s of 'lr') { const w = at(s + '_wrist'), i = at(s + '_index1'), p = at(s + '_pinky1'), a = sub(i, w), c = sub(p, w), n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], l = Math.hypot(...n) * (s === 'l' ? -1 : 1), j = J[s + '_wrist'], q = rig.q, inv = v => turn([-q[j * 4], -q[j * 4 + 1], -q[j * 4 + 2], q[j * 4 + 3]], v).map(x => x / rig.s[j]); [[.12, .5, 3.15], [.98, .1, 1.65], [.98, .9, 1.39]].forEach(([u, v, d], k) => points.push({ s, i: 6 + k, j, v: inv([0, 1, 2].map(q => (a[q] * (1 - v) + c[q] * v) * u + n[q] / l * d)) })); } }
  const row = new Float32Array(FREE.length); b.m.sample('stance', 0, row); b.stance = Float64Array.from(row); b.names = FREE.map(i => rig.params[i]); b.at = Object.fromEntries(b.names.map((n, i) => [n, i])); return b;
}
export const out = (o, i, v, sd, r) => r.push((o.m[i] - v) / sd);
// how far a direction from joint a to joint b leans forward (or back), degrees from upright
export const lean = (o, a, b) => Math.atan2(o.m[b + 2] - o.m[a + 2], o.m[b + 1] - o.m[a + 1]) * D, tilt = (o, a, b) => Math.atan2(o.m[b] - o.m[a], o.m[b + 1] - o.m[a + 1]) * D;
// both feet stay where they are: side is how far the ankle is from the middle, turned how far the toes point out
export const standing = (o, r, side = 8.4, turned = 8) => { for (const [k, s] of ['l', 'r'].entries()) { const g = k ? -1 : 1, f = AT[s + '_foot'], b = AT[s + '_ball'], a = turned / D; r.push((o.m[f] * g - side) / .25, (o.m[f + 2] + 7) / .25, (o.m[b] * g - side - 13.8 * Math.sin(a)) / .3); for (let i = 0; i < 6; i++) r.push(o.p[(k * 6 + i) * 3 + 1] / .12); } };
// the weight over the middle of the feet, as somebody who takes no risks would keep it
export const over = (o, r, z = -1, sd = 2, x = 0) => r.push((o.all[0] - x) / 1, (o.all[2] - z) / sd);
// left and right do the same
export const both = b => { const L = b.names.map((n, i) => n[0] === 'l' && n[1] === '_' ? [i, b.at['r' + n.slice(1)]] : null).filter(Boolean), M = b.names.map((n, i) => /root_(tx|ry|rz)|(spine|neck|head)_(twist|lean)/.test(n) ? i : -1).filter(i => i >= 0); return (q, r) => { for (const [i, j] of L) r.push((q[i] - q[j]) / .05); for (const i of M) r.push(q[i] / .03); }; };
// a curve through marks [time, value, speed]
export const curve = (...k) => t => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const [a, p, v] = k[i - 1], [b, q, w] = k[i], h = b - a, u = (t - a) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * v + (-2 * u3 + 3 * u2) * q + (u3 - u2) * h * w; } return k.at(-1)[1]; };
// Hands on the floor. BENT: the elbow's angle while the arm carries (straight is -.5): nobody leans on an arm that is quite straight, and one that leaves that point does it with a jerk.
// INWARD: where the middle of the knuckles lies, cm from the middle of the body, with the heel of the hand at 21: fingers turned in by ten degrees leave the forearm room to turn when the elbows go out
export const BENT = -.27, INWARD = 19.5;
