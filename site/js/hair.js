// Brows and lashes: small ribbons that are rebuilt on the moving face. The hair on the head lives in hair/.
import { THREE, T, HairMaterial } from './gfx.js';
import { rng, V, S, Roots } from './hair/grow.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, mix, smoothstep, dot, normalize, cross, positionLocal, normalLocal, cameraPosition, modelWorldMatrix, modelWorldMatrixInverse, cameraViewMatrix, positionViewDirection, fract, floor, sin, abs, fwidth, exp } = T;
export function hairUniforms() { return { col: uniform(new THREE.Color(.05, .028, .016)), tip: uniform(new THREE.Color(.09, .05, .028)), grey: uniform(0), sway: uniform(new THREE.Vector3()), widthK: uniform(1), px: uniform(.001), mascara: uniform(0) }; }
function hairMaterial(stage, bones, u, o) {
  const aux = attribute('aux', 'vec4'), tan = attribute('tan', 'vec4'), side = aux.x, t = aux.y.toVarying(), rnd = aux.z.toVarying(), us = side.mul(.5).add(.5).toVarying();
  const tv = T.varyingProperty('vec3', 'hlHairT'), light = {};
  const m = new HairMaterial(light);
  m.positionNode = Fn(() => {
    // reuse the skinning maths for centre, tangent and normal
    const si = attribute('si', 'uvec4'), sw = attribute('sw', 'vec4');
    const row = r => { const f = c => T.textureLoad(bones.tex, T.ivec2(T.int(r), T.int(si[c]))).mul(sw[c]); return f('x').add(f('y')).add(f('z')).add(f('w')).toVar(); };
    const a = row(0), b = row(1), c = row(2), r3 = v => vec3(dot(a.xyz, v), dot(b.xyz, v), dot(c.xyz, v));
    const p = vec4(positionLocal, 1), P = vec3(dot(a, p), dot(b, p), dot(c, p)).add(u.sway.mul(aux.y.mul(aux.y)).mul(o.swayK || 0)).toVar(), tg = normalize(r3(tan.xyz)).toVar();
    normalLocal.assign(normalize(r3(normalLocal)));
    const cam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, view = cam.sub(P).toVar(), sd = normalize(cross(tg, view));
    // never thinner than a fraction of a pixel, so hair does not shimmer at a distance
    const w = aux.w.mul(o.lash ? u.mascara.mul(.8).add(1) : 1).mul(float(1).sub(aux.y.mul(o.taper ?? .35))).mul(u.widthK).max(view.length().mul(u.px).mul(o.minPx || .55));
    tv.assign(cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(tg, 0))).xyz);
    return P.add(sd.mul(side).mul(w.mul(.5)));
  })();
  const ns = float(o.strands || 1), x = us.mul(ns).add(rnd.mul(17)), id = floor(x).add(floor(rnd.mul(997))).add(1.37), h1 = fract(sin(id.mul(12.9898)).mul(43758.5453)), h2 = fract(sin(id.mul(78.233)).mul(24634.6345));
  const fw = fwidth(us.mul(ns)), prof = smoothstep(.5, .5 - .34, abs(fract(x).sub(.5)).mul(1.0).add(0)), cov = mix(prof, float(.62), smoothstep(.45, 1.1, fw));
  const tip = smoothstep(1.0, .86, t.add(h1.mul(.28)));
  const al = cov.mul(tip).mul(smoothstep(0, .02, t.add(.01)));
  m.colorNode = Fn(() => vec4(mix(vec3(.5), vec3(.5), stage.clay), al.mul(o.alpha ?? 1)))();
  const base = mix(u.col, u.tip, t.mul(t).mul(.7).add(h1.mul(.35)).clamp()).mul(h2.mul(.7).add(.62)).mul(o.lite || 1), greyM = T.step(h2, u.grey).mul(T.step(.002, u.grey));
  light.color = mix(mix(o.lash ? mix(base, vec3(.004), u.mascara.mul(.95)) : base, vec3(.55, .54, .52), greyM), vec3(.45), stage.clay); light.ao = tan.w.toVarying(); light.tangent = normalize(tv); light.many = .12; light.rough = float(.36); light.shift = h1.sub(.5).mul(.14).add(.05);
  m.alphaToCoverage = true; m.alphaTest = .04; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  return m;
}
// strands: list of { p:[[x,y,z]..], n:[..], w, ao:fn|number, si:[4], sw:[4], r }
export class Ribbons {
  constructor(stage, bones, u, count, seg, o = {}) {
    this.count = count; this.seg = seg; const nv = count * (seg + 1) * 2, g = this.geo = new THREE.BufferGeometry();
    this.P = new Float32Array(nv * 3); this.Tn = new Float32Array(nv * 4); this.N = new Float32Array(nv * 3); this.A = new Float32Array(nv * 4); this.si = new Uint16Array(nv * 4); this.sw = new Uint16Array(nv * 4);
    const ix = new Uint32Array(count * seg * 6); let q = 0; for (let i = 0; i < count; i++) for (let s = 0; s < seg; s++) { const a = (i * (seg + 1) + s) * 2; ix.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], q); q += 6; }
    const at = (n, a, k, norm) => { const b = new THREE.BufferAttribute(a, k, norm); if (o.dynamic) b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
    this.at = [at('position', this.P, 3), at('normal', this.N, 3), at('tan', this.Tn, 4), at('aux', this.A, 4), at('si', this.si, 4), at('sw', this.sw, 4, true)]; g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mesh = new THREE.Mesh(g, hairMaterial(stage, bones, u, o)); this.mesh.frustumCulled = false; this.mesh.castShadow = o.shadow !== false; this.mesh.receiveShadow = true;
  }
  put(i, pts, n, w, ao, r, si, sw) {
    const K = this.seg + 1;
    for (let k = 0; k < K; k++) {
      const p = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(K - 1, k + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const aa = typeof ao === 'function' ? ao(k / this.seg, p) : ao;
      for (let s = 0; s < 2; s++) { const v = (i * K + k) * 2 + s; this.P.set(p, v * 3); this.N.set(n, v * 3); this.Tn[v * 4] = tx; this.Tn[v * 4 + 1] = ty; this.Tn[v * 4 + 2] = tz; this.Tn[v * 4 + 3] = aa; this.A[v * 4] = s ? 1 : -1; this.A[v * 4 + 1] = k / this.seg; this.A[v * 4 + 2] = r; this.A[v * 4 + 3] = w; if (si) { this.si.set(si, v * 4); this.sw.set(sw, v * 4); } }
    }
  }
  done(all = true) { this.at.forEach((a, i) => { if (all || i < 3) a.needsUpdate = true; }); }
}
// ---------------------------------------------------------------- brows and lashes: rebuilt on the moving face every frame
export class FaceHair {
  constructor(stage, bones, u, head, eyes, J, cfg = {}) {
    this.head = head; this.eyes = eyes; const R = rng(5), roots = this.roots = new Roots(head.d, 1), n = 1400; this.J = J;
    this.br = new Ribbons(stage, bones, u, n, 4, { dynamic: true, minPx: .3, shadow: false, taper: .8, alpha: .8, lite: 1.25 }); this.list = [];
    for (let i = 0; i < n; i++) { const r = roots.pick(R), p = roots.at(r, head.d.pos), s = Math.sign(p[0]), x = (Math.abs(p[0]) - 1.35) / 4.2, up = Math.max(0, 1 - x * 2.4) * .95 + .12, below = (p[1] - (164.05 + .85 * Math.sin(Math.min(1, Math.max(0, x)) * 2.25) - .55 * x ** 3)) * 1.3;
      this.list.push({ r, s, d: V.norm([s * (.35 + .75 * Math.min(1, x * 2.6)), up - below * .9 - .25 * Math.max(0, x - .55) + (R() - .5) * .22, -.12 - .45 * x]), L: (.42 + .42 * R()) * (1 - .38 * Math.max(0, x - .4)), w: .011 + .007 * R(), h: .02 + .05 * R(), z: R() }); }
    this.lash = []; const d = head.d, re = d.re; for (const s of [0, 1]) { const c = eyes[s].c, side = eyes[s].side, P = []; for (let i = 0; i < head.n; i++) if ((re[i] === 5) && Math.sign(d.pos[i * 3]) === side) { const x = d.pos[i * 3] - c.x, y = d.pos[i * 3 + 1] - c.y, z = d.pos[i * 3 + 2] - c.z; P.push([Math.atan2(x, z), Math.asin(y / Math.hypot(x, y, z)), i]); }
      P.sort((a, b) => a[0] - b[0]); const a0 = P[0], a1 = P[P.length - 1], line = a => a0[1] + (a1[1] - a0[1]) * (a - a0[0]) / (a1[0] - a0[0]); const U = P.filter(p => p[1] > line(p[0]) + .02), Lo = P.filter(p => p[1] < line(p[0]) - .02);
      const add = (Q, cnt, upper) => { let cj = 0; for (let i = 0; i < cnt; i++) { if (R() < .38) cj = (R() - .5) * .5; const f = (upper ? .08 : .12) + (upper ? .90 : .84) * (i + R() * .9) / cnt, o = side < 0 ? 1 - f : f, x = o * (Q.length - 1), k = Math.min(Q.length - 2, Math.floor(x)); this.lash.push({ s, upper, a: Q[k][2], b: Q[k + 1][2], f: x - k, out: f, L: (upper ? .36 + .26 * f + .16 * R() : .18 + .14 * R()) * (upper ? S(0, .25, f) * .5 + .5 : 1), j: [cj + (R() - .5) * .2, (R() - .5) * .22], z: R() }); } }; add(U, 120, true); add(Lo, 54, false); }
    this.la = new Ribbons(stage, bones, u, this.lash.length, 5, { dynamic: true, minPx: .3, shadow: false, taper: .85, lash: true }); this.group = [this.br.mesh, this.la.mesh]; this.first = true; this.lashK = 1; this.browK = 1;
  }
  update() {
    const H = this.head, C = H.cur, N = H.nrm, si = [this.J.c_head, 0, 0, 0], sw = [65535, 0, 0, 0], f = this.first;
    this.list.forEach((b, i) => { const p = this.roots.at(b.r, C), n = V.norm(this.roots.at(b.r, N)), d = V.norm(V.add(b.d, n, -V.dot(b.d, n))), L = b.L * this.browK, P = []; for (let k = 0; k <= 4; k++) { const t = k / 4; P.push(V.add(V.add(p, d, L * t), n, b.h * Math.sin(t * 2.6) * 1.3 + .012 - .10 * t * t * L)); } this.br.put(i, P, n, b.w, .85, b.z, f ? si : null, sw); });
    this.lash.forEach((l, i) => { const c = this.eyes[l.s].c, a = l.a * 3, b = l.b * 3, p = [C[a] + (C[b] - C[a]) * l.f, C[a + 1] + (C[b + 1] - C[a + 1]) * l.f, C[a + 2] + (C[b + 2] - C[a + 2]) * l.f], o = V.norm([p[0] - c.x, p[1] - c.y, p[2] - c.z]), sd = this.eyes[l.s].side, up = [0, 1, 0], u2 = V.norm(V.add(up, o, -o[1])), lat = [sd * (l.out - .38) * 1.05 + l.j[0], 0, 0], P = [p], K = l.upper ? 1 : -1; let q = p; const L = l.L * this.lashK;
      for (let k = 1; k <= 5; k++) { const t = k / 5, curl = (l.upper ? -.55 + 1.45 * t : .25 + .75 * t) + l.j[1]; const dir = V.norm(V.add(V.add(o, u2, K * curl), lat)); q = V.add(q, dir, L / 5); P.push(q); } this.la.put(i, P, o, l.upper ? .017 : .011, .75, l.z, f ? si : null, sw); });
    this.first = false; this.br.done(f); this.la.done(f); if (f) return;
  }
}
