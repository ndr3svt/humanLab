// What lies under the skin of a hand and moves with it: the tendons on its back, the knuckles, the wrinkles over the finger joints. A stretched
// finger pulls its tendon up under the skin, a fist pushes the knuckles out and smooths the wrinkles. Everything is measured on the average body,
// once, on the left hand; the right one is its mirror image. Centimetres.
import { THREE, T } from './gfx.js';
import { NP } from './rig.js';
const { Fn, If, vec3, vec4, float, attribute, uniformArray, select, smoothstep, exp, int, dot } = T;
const F = ['index', 'middle', 'ring', 'pinky'], S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// thick, joints: -1 to 1; tendons, knuckles: 0 to 2
export const HAND = { thick: 0, joints: 0, tendons: 1, knuckles: 1 };
export class HandForm {
  constructor(arms, rig) {
    this.arms = arms; this.rig = rig; const keep = rig.param.slice(), P = arms.d.pos, n = arms.n, at = m => k => { const j = rig.J['l_' + k] * 3; return [m[j], m[j + 1], m[j + 2]]; }; rig.fk(new Float32Array(NP)); const J = at(rig.t.slice());
    const bent = new Float32Array(NP); for (const f of F) bent[rig.P[`l_${f}1_rz`]] = .5; rig.fk(bent); const B = at(rig.t.slice()); rig.fk(keep); rig.updateBones();
    const W = J('wrist'), mid = J('middle1'), u = unit(sub(mid, W)), curl = sub(B('middle3'), J('middle3')), back = unit(add(curl, u, -dt(curl, u)).map(v => -v)), across = unit(cr(back, u));       // back: out of the back of the hand
    // tendons: from the middle of the wrist to every knuckle, and one to the thumb
    this.lines = F.map((f, i) => { const k = J(f + '1'), o = dt(sub(k, mid), across), a = add(add(W, across, o * .30), u, .8), d = unit(sub(k, a)), nrm = unit(add(back, d, -dt(back, d))); return { a, d, len: Math.hypot(...sub(k, a)), n: nrm, s: cr(nrm, d), w: [.21, .20, .19, .17][i] }; });
    { const a = add(J('thumb0'), back, .2), k = J('thumb2'), d = unit(sub(k, a)), nrm = unit(add(back, d, -dt(back, d))); this.lines.push({ a, d, len: Math.hypot(...sub(k, a)), n: nrm, s: cr(nrm, d), w: .19 }); }
    this.amp = uniformArray(new Array(10).fill(0), 'float'); this.side = uniformArray(Array.from({ length: 10 }, () => new THREE.Vector3()), 'vec3'); this.bend = uniformArray(Array.from({ length: 10 }, () => new THREE.Vector3()), 'vec3');
    // bones of the fingers as chains; every point near them knows how far round and how close to which joint it lies
    const chain = [...F.map(f => [1, 2, 3].map(k => J(f + k)).concat([J(f + '_null')])), [J('thumb1'), J('thumb2'), J('thumb3'), J('thumb_null')]]; this.hj = new Float32Array(n * 4); this.round = []; this.push = []; const nor = this.normals = normals(arms), hand = 48;
    for (let i = 0; i < n; i++) { const right = P[i * 3] < 0, p = [Math.abs(P[i * 3]), P[i * 3 + 1], P[i * 3 + 2]], nn = [right ? -nor[i * 3] : nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]]; this.hj[i * 4] = right ? 5 : 0; if (p[0] < hand) continue; let bd = 1e9, bf = 0, bs = 0, bc = null;
      chain.forEach((C, f) => { for (let s = 0; s < 3; s++) { const d = sub(C[s + 1], C[s]), t = Math.min(1, Math.max(s ? 0 : -.35, dt(sub(p, C[s]), d) / dt(d, d))), c = add(C[s], d, t), e = Math.hypot(...sub(p, c)); if (e < bd) { bd = e; bf = f; bs = s + t; bc = c; } } });
      const C = chain[bf], up = dt(nn, bf === 4 ? unit(cr(cr(unit(sub(C[2], C[1])), across), unit(sub(C[2], C[1]))).map(v => v)) : back), g = (k, r) => Math.exp(-((Math.hypot(...sub(bc, C[k])) / r) ** 2)), w = bd < 2.2 ? (up > 0 ? 1 : -1) * S(.05, .45, Math.abs(up)) : 0;
      this.hj.set([bf + (right ? 5 : 0), w * g(0, .95), w * g(1, .85), w * g(2, .7)], i * 4); const sx = right ? -1 : 1, on = S(-.05, .45, bs);
      if (bd < 1.9 && on > 0) { const r = sub(p, bc), j = g(1, .62) + g(2, .5) - .35; this.round.push([i, on * r[0] * sx, on * r[1], on * r[2], j]); } }
    // knuckles: the heads of the bones that carry the fingers, on the back of the hand, with a hollow between each two of them
    F.forEach((f, q) => { const L = this.lines[q], K = add(add(J(f + '1'), L.n, .85), L.d, .1), dir = unit(add(L.n, L.d, .55)), next = q < 3 ? add(add(J(F[q + 1] + '1'), this.lines[q + 1].n, .7), L.d, .2) : null, dip = next && add(K, sub(next, K), .5); for (let i = 0; i < n; i++) { const sx = P[i * 3] < 0 ? -1 : 1, p = [P[i * 3] * sx, P[i * 3 + 1], P[i * 3 + 2]]; if (p[0] < hand) continue; const a = Math.exp(-((Math.hypot(...sub(p, K)) / .62) ** 2)), b = dip ? .45 * Math.exp(-((Math.hypot(...sub(p, dip)) / .5) ** 2)) : 0, m = a - b; if (Math.abs(m) > .03) this.push.push([i, m * dir[0] * sx, m * dir[1], m * dir[2], q + (sx < 0 ? 5 : 0)]); } });
    this.out = new Float32Array(10);
  }
  // o: { thick, joints } from -1 to 1: rounder or thinner fingers, stronger or finer joints. Part of the shape, so it happens before anything moves
  shape(base, { thick = 0, joints = 0 } = {}) { if (!thick && !joints) return; for (const [i, x, y, z, j] of this.round) { const k = thick * .13 + joints * .17 * j; base[i * 3] += x * k; base[i * 3 + 1] += y * k; base[i * 3 + 2] += z * k; } }
  // every frame: how far each finger is bent, and what that does. p: the body's parameters; o: { tendons, knuckles }
  flex(p, cur, { tendons = 1, knuckles = 1 } = {}) {
    const P = this.rig.P, b = this.rig.bones, A = this.amp.array, D = this.side.array, B = this.bend.array; for (let s = 0; s < 2; s++) { const q = 'lr'[s] + '_', w = this.rig.J[q + 'wrist'] * 12, m = s ? -1 : 1;
      for (let i = 0; i < 5; i++) { const thumb = i === 4, f = F[i], a = thumb ? p[P[q + 'thumb2_rz']] * 1.4 : p[P[q + f + '1_rz']], c = thumb ? p[P[q + 'thumb3_rz']] * 1.3 : p[P[q + f + '2_rz']], e = thumb ? 0 : p[P[q + f + '3_rz']], k = i + s * 5, straight = S(.42, -.06, a) * (.45 + .55 * S(.7, .1, c)), fist = S(.55, 1.25, a);
        A[k] = tendons * (thumb ? .03 + .06 * straight : .018 + .085 * straight + .05 * fist); B[k].set(Math.max(-.3, a / 1.35), Math.max(-.2, c / 1.45), Math.max(-.2, e / 1)); this.out[k] = knuckles * (.05 + .20 * fist);
        const [x, y, z] = this.lines[i].s, X = x * m; D[k].set(b[w] * X + b[w + 1] * y + b[w + 2] * z, b[w + 4] * X + b[w + 5] * y + b[w + 6] * z, b[w + 8] * X + b[w + 9] * y + b[w + 10] * z); } }
    for (const [i, x, y, z, k] of this.push) { const f = this.out[k]; cur[i * 3] += x * f; cur[i * 3 + 1] += y * f; cur[i * 3 + 2] += z * f; }
  }
  // for the material. rp: the point on the average body. Returns the slope of the relief in view space (xyz) and its height (w), and how far the joint below is bent (positive on the back of a finger)
  relief(rp) {
    return Fn(() => { const g = vec3(0).toVar(), h = float(0).toVar(), q = vec3(rp.x.abs(), rp.y, rp.z), right = rp.x.lessThan(0); If(q.x.greaterThan(50), () => { this.lines.forEach((L, i) => { const o = q.sub(vec3(...L.a)), t = dot(o, vec3(...L.d)).div(L.len), l = dot(o, vec3(...L.s)), up = dot(o, vec3(...L.n)), e = exp(l.div(L.w).pow(2).negate()).mul(smoothstep(-.05, .22, t)).mul(smoothstep(1.08, .84, t)).mul(smoothstep(-.1, .55, up)).mul(select(right, this.amp.element(i + 5), this.amp.element(i))).toVar(); h.addAssign(e); g.addAssign(select(right, this.side.element(i + 5), this.side.element(i)).mul(e.mul(l).mul(-2 / (L.w * L.w)))); }); }); return vec4(T.modelViewMatrix.mul(vec4(g, 0)).xyz, h); })();
  }
  get bent() { const a = attribute('hj', 'vec4'); return dot(this.bend.element(int(a.x)), a.yzw).toVarying(); }
}
function normals(m) { const P = m.d.pos, N = new Float32Array(m.n * 3), t = m.triAll || m.tri; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], u = [0, 1, 2].map(q => P[b + q] - P[a + q]), v = [0, 1, 2].map(q => P[c + q] - P[a + q]), x = cr(u, v); for (const k of [a, b, c]) for (let q = 0; q < 3; q++) N[k + q] += x[q]; } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }
