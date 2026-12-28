// Eyeballs: sclera + domed cornea in one mesh, refracted iris with depth, limbal ring, lid shadow that
// follows the real lid rims, tear line. Fitted to the lid rims of the current face.
import { THREE, T, pSkin, pAlb } from './gfx.js';
const { Fn, vec2, vec3, vec4, float, uniform, uniformArray, texture, mix, smoothstep, dot, normalize, positionLocal, normalLocal, positionViewDirection, cameraPosition, cross, atan, acos, abs, max, min, sin, cos, exp, pow, mrt } = T;
const LIMB = .40;                                  // limbus angle (rad)
// the eyeball's radius (1) at an angle from the line of sight: the cornea stands out like a watch glass
export const DOME = LIMB * 1.12, prof = a => { const t = Math.max(0, 1 - a / DOME); return 1 + .075 * t * t * (3 - 2 * t) * (1 - .25 * t); };
function ballGeometry() {
  const nr = 48, ns = 64, p = [], n = [], ix = [];
  for (let i = 0; i <= nr; i++) { const a = (i / nr) ** 1.35 * 1.9; for (let j = 0; j <= ns; j++) { const f = j / ns * 2 * Math.PI, r = prof(a); p.push(Math.sin(a) * Math.cos(f) * r, Math.sin(a) * Math.sin(f) * r, Math.cos(a) * r); const e = 1e-3, r2 = prof(a + e), dx = Math.sin(a + e) * r2 - Math.sin(a) * r, dz = Math.cos(a + e) * r2 - Math.cos(a) * r, l = Math.hypot(dx, dz); n.push(-dz / l * Math.cos(f), -dz / l * Math.sin(f), dx / l); } }
  for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) { const a = i * (ns + 1) + j, b = a + ns + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
}
export function eyeUniforms() { return { iris: uniform(new THREE.Color('#50605b')), iris2: uniform(new THREE.Color('#6f5a3c')), ring: uniform(.75), pupil: uniform(.36), irisR: uniform(.372), red: uniform(.25), scl: uniform(new THREE.Color(.66, .595, .555)), wet: uniform(0), bare: uniform(0) }; }      // bare: no lids around it, as in the views under the skin
export class Eye {
  constructor(stage, tex, u, side) {           // side: -1 right, +1 left (character's own)
    this.side = side; this.c = new THREE.Vector3(); this.R = 1.5; this.q = new THREE.Quaternion();
    this.up = uniformArray(new Array(5).fill(0).map(() => new THREE.Vector4()), 'vec4');          // quartic coefficients: x upper, y lower
    this.azr = uniform(new THREE.Vector4()); this.rot = uniform(new THREE.Matrix3()); this.camL = uniform(new THREE.Vector3());
    const m = this.mat = new THREE.MeshPhysicalNodeMaterial(), P = positionLocal.toVarying(), N = normalLocal.toVarying();
    const cl = normalize(P), rad = float(1).toVar;
    const iris = Fn(() => {                       // returns rgb + iris mask
      const V = normalize(this.camL.sub(P)), n = normalize(N), eta = 1 / 1.35, c = dot(n, V).max(.05);
      const k = float(1).sub(float(eta * eta).mul(float(1).sub(c.mul(c)))).max(0).sqrt(), R = V.negate().mul(eta).add(n.mul(c.mul(eta).sub(k))).toVar();
      const z0 = float(Math.cos(LIMB) - .035), t = z0.sub(P.z).div(R.z.min(-.05)), h = P.add(R.mul(t)).toVar(), r = h.xy.length().div(u.irisR).toVar(), a = atan(h.y, h.x).mul(1 / (2 * Math.PI)).add(.5);
      const s = tex.iris.isTexture ? texture(tex.iris, vec2(a.add(side * .21), r.clamp(0, .995))) : vec3(.5);
      // the strands are a relief: light from above picks out one side of each, and the openings lie deep
      const e1 = tex.iris.isTexture ? texture(tex.iris, vec2(a.add(side * .21).add(cos(a.sub(.5).mul(2 * Math.PI)).mul(.0042)), r.sub(sin(a.sub(.5).mul(2 * Math.PI)).mul(.016)).clamp(0, .995))).r : s.r, relief = s.r.sub(e1).mul(1.5).clamp(-.55, .7);
      const base = mix(u.iris, u.iris2, smoothstep(.62, .30, r.add(s.b.sub(.5).mul(.30))).mul(.75));
      const col = base.mul(s.r.mul(s.r).mul(.75).add(s.r.mul(.75)).add(.13)).mul(relief.add(1)).mul(float(1).sub(s.g.mul(.62))).toVar(); col.assign(mix(col, col.mul(vec3(1.35, 1.12, .82)), smoothstep(u.pupil.add(.16), u.pupil.add(.02), r).mul(.55)));
      col.mulAssign(mix(float(1), float(.16), smoothstep(.80, 1.0, r).mul(u.ring)));
      const pup = smoothstep(u.pupil, u.pupil.add(.045), r.add(s.r.sub(.5).mul(.05))); col.mulAssign(pup.mul(.985).add(.015));
      return vec4(col, smoothstep(1.07, .95, r));
    })().toVar();
    // lid shadow and pink corners in the head frame
    const lid = Fn(() => {
      const d = normalize(this.rot.mul(P)), az = atan(d.x, d.z), el = d.y.clamp(-1, 1).asin(), x = az.sub(this.azr.x).div(this.azr.y);
      const q = T.array ? null : null; let U = this.up.element(4), acc = U; for (let i = 3; i >= 0; i--) acc = acc.mul(x).add(this.up.element(i));
      const du = acc.x.sub(el), dl = el.sub(acc.y), open = acc.x.sub(acc.y).max(.02);
      const inner = x.mul(side).mul(-1);                         // +1 towards the nose
      const sh = smoothstep(-.03, .34, du).mul(smoothstep(-.03, .10, du).mul(.5).add(.5)).mul(smoothstep(-.03, .13, dl)).mul(smoothstep(1.12, .72, abs(x)));
      return vec4(mix(sh, 1, u.bare), mix(inner, 0, u.bare), du, dl);
    })().toVar();
    const vein = tex.sclera?.isTexture ? texture(tex.sclera, vec2(atan(P.x, P.z).mul(.45).add(.5), P.y.mul(.45).add(.5))).r : float(0);
    m.colorNode = Fn(() => {
      const edge = smoothstep(.45, 1.05, abs(lid.y)), pink = smoothstep(.62, 1.0, lid.y);
      let s = u.scl.mul(mix(vec3(1), vec3(.96, .72, .66), edge.mul(.55).add(u.red.mul(.25)))).mul(mix(vec3(1), vec3(.86, .30, .26), vein.mul(edge.mul(.8).add(1.15)).mul(u.red.mul(1.8).add(1.0)).min(.92)))
        // the white is not white: bluish where it is thinnest, around the iris, and a little yellow towards the corners
        .mul(mix(vec3(1.0, .975, .93), vec3(.93, .975, 1.03), smoothstep(.60, .40, acos(cl.z.clamp(-1, 1)))));
      s = mix(s, vec3(.70, .30, .25), pink.mul(.9));
      const c = mix(s, iris.rgb, iris.a);
      const oc = lid.x.mul(.80).add(.20).add(pink.mul(.25));
      return vec4(mix(c.mul(mix(vec3(oc, oc.mul(.93), oc.mul(.90)), vec3(oc), iris.a)), vec3(.62), stage.clay), 1);
    })();
    m.roughnessNode = mix(float(.42), float(.6), iris.a); m.clearcoat = 1; m.clearcoatRoughness = .035; m.specularIntensity = .25;
    m.clearcoatNode = lid.x.mul(.65).add(.35);
    m.aoNode = lid.x.mul(.75).add(.25);
    // a window-shaped catchlight that is always there, high on the side of the key light
    m.emissiveNode = Fn(() => {
      const r = T.reflect(positionViewDirection.negate(), T.normalView), d = new THREE.Vector3(-.40, .52, .76).normalize(), rt = new THREE.Vector3(0, 1, 0).cross(d).normalize(), u3 = d.clone().cross(rt);
      const x = abs(dot(r, vec3(rt))), y = abs(dot(r, vec3(u3))), w = smoothstep(.17, .12, x).mul(smoothstep(.24, .18, y)).mul(T.step(0, dot(r, vec3(d)))).mul(smoothstep(.008, .03, x).mul(.5).add(.5)).mul(smoothstep(.008, .03, y).mul(.5).add(.5));
      return vec3(1, .97, .93).mul(w).mul(lid.x.mul(.8).add(.2)).mul(1.1).mul(stage.clay.oneMinus());
    })();
    this.mesh = new THREE.Mesh(ballGeometry(), m); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  // least-squares sphere through the lid rim of the un-posed face
  fit(rim, start, R = null) {
    const c = start.slice(); let r = R || 1.55;
    for (let it = 0; it < 30; it++) { const A = new Float64Array(9), b = [0, 0, 0]; let rs = 0; for (const p of rim) { const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...d); rs += l; for (let i = 0; i < 3; i++) { b[i] += (l - r) * d[i] / l; for (let j = 0; j < 3; j++) A[i * 3 + j] += d[i] * d[j] / l / l; } }
      if (!R) r = Math.min(1.62, Math.max(1.35, rs / rim.length)); for (let i = 0; i < 3; i++) { A[i * 4] += 2; b[i] += (start[i] - c[i]) * 2 * .02; } solve3(A, b).forEach((v, i) => c[i] += v * .9); }
    this.c.set(...c); this.R = r; return this;
  }
  // rims: current lid rim points minus the centre, in the head's rest frame
  lids(rim) {
    const c = this.c; let a0 = 9, a1 = -9; const P = rim.map(p => { const x = p[0] - c.x, y = p[1] - c.y, z = p[2] - c.z, l = Math.hypot(x, y, z), a = Math.atan2(x, z); a0 = Math.min(a0, a); a1 = Math.max(a1, a); return [a, Math.asin(y / l)]; });
    const m = (a0 + a1) / 2, h = (a1 - a0) / 2, pa = P.reduce((q, p) => p[0] < q[0] ? p : q), pb = P.reduce((q, p) => p[0] > q[0] ? p : q);
    const U = [], L = []; for (const p of P) { const x = (p[0] - m) / h, line = pa[1] + (pb[1] - pa[1]) * (x + 1) / 2; (p[1] >= line - 1e-6 ? U : L).push([x, p[1]]); }
    const u = polyfit([...U, [-1, pa[1]], [1, pb[1]]]), l = polyfit([...L, [-1, pa[1]], [1, pb[1]]]); for (let i = 0; i < 5; i++) this.up.array[i].set(u[i], l[i], 0, 0); this.azr.value.set(m, h, 0, 0);
    this.open = u[0] - l[0];
  }
  pose(headM, yaw, pitch, camWorld) {
    this.q.setFromEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ')); const M = new THREE.Matrix4().makeRotationFromQuaternion(this.q); this.rot.value.setFromMatrix4(M);
    this.mesh.matrix.copy(headM).multiply(new THREE.Matrix4().makeTranslation(this.c.x, this.c.y, this.c.z)).multiply(M).scale(new THREE.Vector3(this.R, this.R, this.R));
    this.mesh.matrixWorldNeedsUpdate = true; const w = new THREE.Matrix4(); if (this.mesh.parent) w.multiplyMatrices(this.mesh.parent.matrixWorld, this.mesh.matrix); else w.copy(this.mesh.matrix);
    this.camL.value.copy(camWorld).applyMatrix4(w.invert());
  }
}
function solve3(A, b) { const [a, c, d, e, f, g, h, i, j] = A, D = a * (f * j - g * i) - c * (e * j - g * h) + d * (e * i - f * h); return [(b[0] * (f * j - g * i) - c * (b[1] * j - g * b[2]) + d * (b[1] * i - f * b[2])) / D, (a * (b[1] * j - g * b[2]) - b[0] * (e * j - g * h) + d * (e * b[2] - b[1] * h)) / D, (a * (f * b[2] - b[1] * i) - c * (e * b[2] - b[1] * h) + b[0] * (e * i - f * h)) / D]; }
export function polyfit(P, n = 5) {
  const M = Array.from({ length: n }, () => new Float64Array(n + 1)); for (const [x, y] of P) { const w = [1]; for (let i = 1; i < n; i++) w.push(w[i - 1] * x); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) M[i][j] += w[i] * w[j]; M[i][n] += w[i] * y; } }
  for (let i = 0; i < n; i++) M[i][i] += 1e-6;
  for (let i = 0; i < n; i++) { const p = M[i][i]; for (let j = i; j <= n; j++) M[i][j] /= p; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; } }
  return M.map(r => r[n]);
}

// tear meniscus on the lower lid margin and the pink corner (caruncle)
export class EyeWet {
  constructor(stage, head, eye, i) {
    this.head = head; this.eye = eye; const d = head.d, c = eye.c, side = eye.side, P = [];
    for (let k = 0; k < head.n; k++) if (d.re[k] === 2 && Math.sign(d.pos[k * 3]) === side) { const x = d.pos[k * 3] - c.x, y = d.pos[k * 3 + 1] - c.y, z = d.pos[k * 3 + 2] - c.z; P.push([Math.atan2(x, z), Math.asin(y / Math.hypot(x, y, z)), k]); }
    P.sort((a, b) => a[0] - b[0]); const a = P[0], b = P.at(-1), line = q => a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0]); this.v = P.filter(p => p[1] < line(p[0]) - .01).map(p => p[2]);
    const n = this.v.length, g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 9); this.nn = new Float32Array(n * 9); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nn, 3)); const ix = []; for (let k = 0; k < n - 1; k++) for (let r = 0; r < 2; r++) { const u = k * 3 + r; ix.push(u, u + 1, u + 3, u + 1, u + 4, u + 3); } g.setIndex(ix);
    const m = new THREE.MeshPhysicalNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }); m.colorNode = vec4(vec3(.30, .17, .15), .30); m.roughness = .08; m.specularIntensity = 1; m.mrtNode = mrt({ skin: vec4(0), alb: vec4(0), cover: vec4(0) }); this.mesh = new THREE.Mesh(g, m); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    this.rim = Array.from(i ? d.rimL : d.rimR); const nose = this.rim.slice().sort((q, r) => side * (d.pos[q * 3] - d.pos[r * 3])).slice(0, 5); this.nose = nose;
    const s = new THREE.SphereGeometry(1, 20, 16), cm = new THREE.MeshPhysicalNodeMaterial(); cm.colorNode = vec4(mix(vec3(.46, .125, .105), vec3(.5), stage.clay), 1); cm.roughness = .3; cm.clearcoat = .35; cm.clearcoatRoughness = .2; this.car = new THREE.Mesh(s, cm); this.car.matrixAutoUpdate = false; this.car.frustumCulled = false; this.car.receiveShadow = true;
  }
  update(headM) {
    const C = this.head.cur, c = this.eye.c, R = this.eye.R; this.v.forEach((v, k) => { const p = [C[v * 3], C[v * 3 + 1], C[v * 3 + 2]], d = [p[0] - c.x, p[1] - c.y, p[2] - c.z], l = Math.hypot(...d), o = d.map(x => x / l), e = Math.asin(o[1]) + .042, h = Math.hypot(o[0], o[2]) || 1, q = [o[0] / h * Math.cos(e), Math.sin(e), o[2] / h * Math.cos(e)]; const r0 = Math.max(l, R) + .004, r1 = R + .004;
      for (let j = 0; j < 3; j++) { const mid = o[j] * r0 * .42 + q[j] * r1 * .58 - o[j] * .006, cc = [c.x, c.y, c.z][j]; this.p[k * 9 + j] = cc + o[j] * r0; this.p[k * 9 + 3 + j] = cc + mid; this.p[k * 9 + 6 + j] = cc + q[j] * r1; const up = j === 1 ? 1 : 0; this.nn[k * 9 + j] = o[j] * .5 + up * .85; this.nn[k * 9 + 3 + j] = o[j] * .85 + up * .5; this.nn[k * 9 + 6 + j] = o[j]; } });
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.normal.needsUpdate = true; this.mesh.matrix.copy(headM); this.mesh.matrixWorldNeedsUpdate = true;
    const m = [0, 0, 0]; for (const v of this.nose) for (let j = 0; j < 3; j++) m[j] += C[v * 3 + j] / this.nose.length; const d = [m[0] - c.x, m[1] - c.y, m[2] - c.z], l = Math.hypot(...d);
    this.car.matrix.copy(headM).multiply(new THREE.Matrix4().makeTranslation(m[0] - this.eye.side * -.02, m[1] + .015, m[2] - .16)).multiply(new THREE.Matrix4().makeRotationY(this.eye.side * -.5)).scale(new THREE.Vector3(.27, .20, .155)); this.car.matrixWorldNeedsUpdate = true;
  }
}
