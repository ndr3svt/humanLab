// Colours of the clothes, and the material of the shoes. Fabrics are in cloth/material.js.
import { THREE, T, skinNode } from './gfx.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, mix, smoothstep, abs, dot, normalize, normalView, positionViewDirection, fract, sin, max, min, step } = T;
export function clothUniforms() { return { coat: uniform(new THREE.Color('#6d6a5e')), coat2: uniform(new THREE.Color('#2f3136')), pattern3: uniform(0), tee2: uniform(new THREE.Color('#33424a')), jeans2: uniform(new THREE.Color('#33424a')), pattern: uniform(0), pattern2: uniform(0), tee: uniform(new THREE.Color('#c9c5bb')), jeans: uniform(new THREE.Color('#2f4360')), wash: uniform(.5), shoe: uniform(new THREE.Color('#d8d5cd')), accent: uniform(new THREE.Color('#33424a')), sway: uniform(new THREE.Vector3()), swayS: uniform(new THREE.Vector3()) }; }
const gs = (x, w) => T.exp(x.div(w).pow(2).negate());
function tri(tex, p, n, k) { const w = abs(n).pow(4), s = w.x.add(w.y).add(w.z), u = p.mul(k); return { x: texture(tex, u.zy), y: texture(tex, u.xz), z: texture(tex, u.xy), w: w.div(s) }; }
function base(stage, bones, d, u, swayNode) {
  const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide }); const rp = attribute('rp', 'vec3'), rn = attribute('rn', 'vec3').toVarying(), da = attribute('da', 'vec4').toVarying(), sz = attribute('sz', 'float').mul(8).toVarying(); m.positionNode = skinNode(bones, swayNode); return { m, p: rp.toVarying(), n: rn, da, sz };
}
// bump from a scalar height in cm, using screen derivatives of the view position
const bump = Fn(([h, k]) => { const P = T.positionView, dx = P.dFdx(), dy = P.dFdy(), N = normalView, r1 = T.cross(dy, N), r2 = T.cross(N, dx), det = dot(dx, r1), g = r1.mul(h.dFdx()).add(r2.mul(h.dFdy())).mul(T.sign(det)).mul(k); return normalize(abs(det).mul(N).sub(g)).mul(T.faceDirection); });
export function shoeMaterial(stage, bones, d, X, u) {
  const { m, p, n, da: a, sz } = base(stage, bones, d, u, null), id = a.x.mul(255 / 30), ao = a.y, dt = a.z.sub(.5).mul(8), s = a.w.mul(32).sub(8), hy = sz.div(8).mul(14), is = k => smoothstep(.52, .44, abs(id.sub(k)));
  const mesh = tri(X.jersey, p, n, 1 / 2.6), h = mesh.x.b.mul(mesh.w.x).add(mesh.y.b.mul(mesh.w.y)).add(mesh.z.b.mul(mesh.w.z)), nz = texture(X.noise, p.xz.mul(.06).add(p.y.mul(.05)));
  // overlays: heel counter, toe cap and side stripes
  const heel = smoothstep(.12, -.12, s.add(1.4).sub(hy.mul(.16))), toe = smoothstep(-.12, .12, s.sub(14.6).add(abs(dt).mul(-.28))), eye = smoothstep(.12, -.12, abs(dt).sub(3.0)).mul(smoothstep(2.0, 3.0, s)).mul(smoothstep(14, 13, s)).mul(is(2)), str = smoothstep(.10, -.10, abs(s.sub(6.4).add(hy.sub(4).mul(-.9)).add(sin(hy.mul(.9)).mul(.5))).sub(hy.mul(-.16).add(1.9))).mul(smoothstep(6.8, 6.4, hy)).mul(smoothstep(2.9, 3.2, abs(dt)));     // one tapered side panel
  const ov = max(max(heel, toe), eye).mul(is(2)), stp = str.mul(is(2)).mul(float(1).sub(ov)), edge = ov.mul(float(1).sub(ov)).mul(4).add(stp.mul(float(1).sub(stp)).mul(4)), tread = sin(s.mul(5.2)).mul(.5).add(.5).mul(is(0)), midl = gs(hy.add(.62), .06).mul(is(1));
  m.colorNode = Fn(() => {
    const knit = u.shoe.mul(h.mul(.35).add(.75)), any = [0, 1, 2, 3, 5, 6, 7].map(is).reduce((a, b) => a.add(b)).clamp(0, 1), c = u.shoe.mul(.8).mul(any.oneMinus()).toVar(); c.addAssign(vec3(.13, .10, .075).mul(tread.mul(.5).add(.6)).mul(is(0))); c.addAssign(vec3(.70, .69, .655).mul(nz.r.sub(.5).mul(.14).add(1)).mul(float(1).sub(midl.mul(.4))).mul(is(1)));
    c.addAssign(mix(mix(knit, u.shoe.mul(1.03).min(.85), ov), u.accent, stp).mul(float(1).sub(edge.mul(.28))).mul(is(2))); c.addAssign(knit.mul(.86).mul(is(3))); c.addAssign(u.accent.mul(h.mul(.4).add(.7)).mul(is(5))); c.addAssign(vec3(.74, .73, .70).mul(sin(p.x.mul(40).add(p.z.mul(34))).mul(.08).add(.94)).mul(is(6))); c.addAssign(vec3(.60, .59, .57).mul(sin(T.atan(p.x.sub(T.sign(p.x).mul(17.5)), p.z.add(6)).mul(70)).mul(.10).add(.88)).mul(is(7)));
    return vec4(mix(c.mul(ao.mul(.55).add(.45)), vec3(.5), stage.clay), 1); })();
  m.normalNode = bump(h.mul(.05).mul(is(2).mul(float(1).sub(ov)).add(is(3)).add(is(5))).add(ov.add(stp).mul(.09)).add(tread.mul(.12)).sub(midl.mul(.06)), float(1).sub(stage.clay)); m.roughnessNode = mix(float(.82), float(.55), max(ov, is(1))); m.specularIntensity = .5; m.aoNode = ao.mul(.8).add(.2); return m;
}

// plain woven cotton: chinos, shorts, skirt
