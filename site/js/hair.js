// Brows and lashes: single hairs that are planted anew on the moving face every frame. The hair on the head lives in hair/.
import { THREE, T } from './gfx.js';
import { rng, V, S, Roots } from './hair/grow.js';
import { LAYER, fibreMaterial } from './hair/fibre.js';
import { strip, hairColor } from './hair/strands.js';
const { vec3, vec4, float, uniform, attribute, mix, normalize } = T;
export function hairUniforms() { return { col: uniform(new THREE.Color(.05, .028, .016)), tip: uniform(new THREE.Color(.09, .05, .028)), grey: uniform(0), roots: uniform(0), widthK: uniform(1), fibre: uniform(.0055), px: uniform(.001), mascara: uniform(0) }; }
// hairs that are one bend each: where they start and how long they are, the direction they leave in and how thick they are, the direction they end in and a number of their own
export class Arcs {
  constructor(stage, u, count, seg, o) {
    this.count = count; const g = this.geo = strip(new THREE.InstancedBufferGeometry(), seg); g.instanceCount = count; this.d = ['aa', 'ab', 'ac'].map(k => { const b = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }); this.head = uniform(new THREE.Matrix4());
    const vertex = () => { const a = attribute('aa', 'vec4'), b = attribute('ab', 'vec4'), c = attribute('ac', 'vec4'), cn = attribute('position', 'vec3'), t = cn.y.div(seg).toVar(), H = this.head, bend = c.xyz.sub(b.xyz); return { p: H.mul(vec4(a.xyz.add(b.xyz.mul(t).add(bend.mul(t.mul(t).mul(.5))).mul(a.w)), 1)).xyz.toVar(), tg: normalize(H.mul(vec4(b.xyz.add(bend.mul(t)), 0)).xyz).toVar(), x: cn.x, t, w: float(0), rnd: c.w, only: 1, len: a.w, open: vec4(0, 0, 0, o.open), r: b.w.mul(o.thick || 1) }; };
    this.mesh = new THREE.Mesh(g, fibreMaterial(stage, u, { ...o, vertex, hairs: 1, clear: .25, many: .12 })); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.hair);
  }
  put(i, p, L, a, r, b, z) { const [A, B, C] = this.d; i *= 4; A.array.set(p, i); A.array[i + 3] = L; B.array.set(a, i); B.array[i + 3] = r; C.array.set(b, i); C.array[i + 3] = z; }
  done() { for (const b of this.d) b.needsUpdate = true; }
}
export class FaceHair {
  constructor(stage, u, head, eyes) {
    this.head = head; this.eyes = eyes; const R = rng(5), roots = this.roots = new Roots(head.d, 1), n = 1900, ink = hairColor(u); this.list = [];
    this.br = new Arcs(stage, u, n, 5, { open: .85, alpha: .92, rough: [.34, .38], shift: .05, shine: .7, color: hairColor({ ...u, grey: u.grey.mul(1.2).sub(.45).max(0) } /* brows turn grey years after the head */, .6), tip: t => float(1).sub(t).mul(1.35).clamp().pow(.7) });
    for (let i = 0; i < n; i++) { const r = roots.pick(R), p = roots.at(r, head.d.pos), s = Math.sign(p[0]), x = (Math.abs(p[0]) - 1.35) / 4.2, up = Math.max(0, 1 - x * 2.4) * .95 + .12, below = (p[1] - (164.05 + .85 * Math.sin(Math.min(1, Math.max(0, x)) * 2.25) - .55 * x ** 3)) * 1.3;
      this.list.push({ r, d: V.norm([s * (.35 + .75 * Math.min(1, x * 2.6)), up - below * .9 - .25 * Math.max(0, x - .55) + (R() - .5) * .22, -.12 - .45 * x]), L: (.42 + .42 * R()) * (1 - .38 * Math.max(0, x - .4)) * (1 - .45 * S(.78, 1.08, x)), w: (.0043 + .0026 * R()) * (1 - .4 * S(.78, 1.08, x)), h: .02 + .05 * R(), z: R(),
        // the skin's own map draws a high arch, as if somebody was surprised: the hairs lie a third flatter, and the brow is a little fuller at its lower edge. A woman's keeps more of the arch and is narrower (arch)
        flat: .32 * Math.max(0, .85 * Math.sin(Math.min(1, Math.max(0, x)) * 2.25) - .55 * x ** 3 - .11 * x), edge: below < 0 ? below * .18 : below * .06, off: below / 1.3 }); }
    this.lash = []; const d = head.d, re = d.re; for (const s of [0, 1]) { const c = eyes[s].c, side = eyes[s].side, P = []; for (let i = 0; i < head.n; i++) if ((re[i] === 5) && Math.sign(d.pos[i * 3]) === side) { const x = d.pos[i * 3] - c.x, y = d.pos[i * 3 + 1] - c.y, z = d.pos[i * 3 + 2] - c.z; P.push([Math.atan2(x, z), Math.asin(y / Math.hypot(x, y, z)), i]); }
      P.sort((a, b) => a[0] - b[0]); const a0 = P[0], a1 = P[P.length - 1], line = a => a0[1] + (a1[1] - a0[1]) * (a - a0[0]) / (a1[0] - a0[0]); const U = P.filter(p => p[1] > line(p[0]) + .02), Lo = P.filter(p => p[1] < line(p[0]) - .02);
      const add = (Q, cnt, upper) => { let cj = 0; for (let i = 0; i < cnt; i++) { if (R() < .38) cj = (R() - .5) * .5; const f = (upper ? .08 : .12) + (upper ? .90 : .84) * (i + R() * .9) / cnt, o = side < 0 ? 1 - f : f, x = o * (Q.length - 1), k = Math.min(Q.length - 2, Math.floor(x)); this.lash.push({ s, upper, a: Q[k][2], b: Q[k + 1][2], f: x - k, out: f, L: (upper ? .36 + .26 * f + .16 * R() : .18 + .14 * R()) * (upper ? S(0, .25, f) * .5 + .5 : 1), j: [cj + (R() - .5) * .2, (R() - .5) * .22], z: R() }); } }; add(U, 135, true); add(Lo, 60, false); }
    this.la = new Arcs(stage, u, this.lash.length, 8, { open: .75, rough: [.32, .34], shift: .05, shine: .35, thick: u.mascara.mul(.8).add(1), color: (t, h, h2, cm) => mix(ink(t, h, h2, cm).mul(.45), vec3(.004), u.mascara.mul(.95)), tip: t => float(1).sub(t).mul(1.12).clamp().pow(.8) });
    this.group = [this.br.mesh, this.la.mesh]; this.lashK = 1; this.browK = 1; this.arch = 0;
  }
  update() {
    const C = this.head.cur, N = this.head.nrm, a = this.arch;
    this.list.forEach((b, i) => { const p = this.roots.at(b.r, C), n = V.norm(this.roots.at(b.r, N)), d = V.norm(V.add(b.d, n, -V.dot(b.d, n))), L = b.L * this.browK, up = V.norm(V.add([0, 1, 0], n, -n[1])); this.br.put(i, V.add(V.add(p, up, b.edge * (1 - a) - b.flat * (1 - .7 * a) - b.off * .33 * a), n, .012), L, V.add(d, n, b.h * 3.3 / L), b.w, V.add(d, n, -b.h * 3 / L - .2), b.z); });
    this.lash.forEach((l, i) => { const c = this.eyes[l.s].c, a = l.a * 3, b = l.b * 3, p = [C[a] + (C[b] - C[a]) * l.f, C[a + 1] + (C[b + 1] - C[a + 1]) * l.f, C[a + 2] + (C[b + 2] - C[a + 2]) * l.f], o = V.norm([p[0] - c.x, p[1] - c.y, p[2] - c.z]), sd = this.eyes[l.s].side, u2 = V.norm(V.add([0, 1, 0], o, -o[1])), lat = [sd * (l.out - .38) * 1.05 + l.j[0], 0, 0], K = l.upper ? 1 : -1, way = c => V.norm(V.add(V.add(o, u2, K * (c + l.j[1])), lat)); this.la.put(i, p, l.L * this.lashK, way(l.upper ? -.42 : .3), l.upper ? .0098 : .0058, way(l.upper ? 1.05 : 1.05), l.z); });
    this.br.done(); this.la.done();
  }
  frame(headM) { this.br.head.value.copy(headM); this.la.head.value.copy(headM); }
}

// The down on the forearms: short, fine hairs that lie along the arm. They hang on the skeleton like the skin does and are laid anew only while the camera is near
export class ArmHair {
  constructor(stage, u, arms, rig) {
    this.arms = arms; this.rig = rig; const d = arms.d, tri = arms.triAll || arms.tri, P = d.pos, n = arms.n, hr = new Uint8Array(n * 4), R = rng(17), S01 = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    // from the elbow to the back of the hand, thick on the outer side, sparse on the inner one
    const N = new Float32Array(n * 3); for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], e = [0, 1, 2].map(k => P[b + k] - P[a + k]), f = [0, 1, 2].map(k => P[c + k] - P[a + k]), q = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += q[k]; }
    for (let i = 0; i < n; i++) { const x = Math.abs(P[i * 3]), l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1, out = (N[i * 3 + 1] * .75 - N[i * 3 + 2] * .45) / l; hr[i * 4] = 255 * S01(36, 40, x) * (1 - S01(56, 60, x)) * (.14 + .86 * S01(-.35, .5, out)); }
    const roots = new Roots({ face: tri, vmap: Uint32Array.from({ length: n }, (_, i) => i), pos: P, hr }, 0); this.count = 2600; this.list = Array.from({ length: this.count }, () => { const r = roots.pick(R), s = Math.sign(P[r.v[0] * 3]); return { r, d: V.norm([s * (.80 + .2 * R()), -.62 + (R() - .5) * .5, .10 + (R() - .5) * .5]), L: .45 + .75 * R() ** 1.4, h: .10 + .16 * R(), w: .0019 + .0015 * R(), z: R(), v: r.v[r.b.indexOf(Math.max(...r.b))] }; });
    this.hair = new Arcs(stage, u, this.count, 4, { open: .5, alpha: .8, rough: [.36, .4], shift: .05, shine: .5, color: hairColor(u, 1.25), tip: t => float(1).sub(t).mul(1.25).clamp().pow(.8) }); this.mesh = this.hair.mesh; this.k = 1; this.mesh.visible = false;
  }
  // k: 1 for a man's, about .5 for a woman's: fewer, shorter, thinner
  update(near) {
    const on = near < 190 && this.k > .02; this.mesh.visible = on && this.shown !== false; if (!this.mesh.visible) return; const { cur: C, nrm: N, d } = this.arms, B = this.rig.bones, M = this.M ||= new Float32Array(12), n = Math.round(this.count * Math.min(1, .35 + .65 * this.k)), put = v => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[4] * v[0] + M[5] * v[1] + M[6] * v[2], M[8] * v[0] + M[9] * v[1] + M[10] * v[2]]; this.hair.geo.instanceCount = n;
    for (let i = 0; i < n; i++) { const b = this.list[i], a = b.v * 4, [v0, v1, v2] = b.r.v, [f0, f1, f2] = b.r.b; if (this.keep && !this.keep[b.v]) { this.hair.put(i, [0, 0, 0], 0, [0, 1, 0], 0, [0, 1, 0], 0); continue; } M.fill(0); for (let q = 0; q < 4; q++) { const w = d.sw[a + q] / 65535; if (w) { const o = d.si[a + q] * 12; for (let e = 0; e < 12; e++) M[e] += w * B[o + e]; } }
      const p = put([0, 1, 2].map(c => f0 * C[v0 * 3 + c] + f1 * C[v1 * 3 + c] + f2 * C[v2 * 3 + c])), nn = V.norm(put([N[b.v * 3], N[b.v * 3 + 1], N[b.v * 3 + 2]])), dir = put(b.d), t = V.norm(V.add(dir, nn, -V.dot(dir, nn))); this.hair.put(i, [p[0] + M[3], p[1] + M[7], p[2] + M[11]], b.L * (.45 + .55 * this.k), V.add(t, nn, b.h * 2.2), b.w * (.6 + .4 * this.k), V.add(t, nn, -b.h * 1.1), b.z); }
    this.hair.done();
  }
}
