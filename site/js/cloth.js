// Fabric and shoe materials. Patterns live in the garment's own rest space, so they never swim or stretch.
import { THREE, T, skinNode } from './gfx.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, mix, smoothstep, abs, dot, normalize, normalView, positionViewDirection, fract, sin, max, min, step } = T;
export function clothUniforms() { return { tee: uniform(new THREE.Color('#c9c5bb')), jeans: uniform(new THREE.Color('#2f4360')), wash: uniform(.5), shoe: uniform(new THREE.Color('#d8d5cd')), accent: uniform(new THREE.Color('#33424a')), sway: uniform(new THREE.Vector3()), swayS: uniform(new THREE.Vector3()) }; }
const gs = (x, w) => T.exp(x.div(w).pow(2).negate());
function tri(tex, p, n, k) { const w = abs(n).pow(4), s = w.x.add(w.y).add(w.z), u = p.mul(k); return { x: texture(tex, u.zy), y: texture(tex, u.xz), z: texture(tex, u.xy), w: w.div(s) }; }
function base(stage, bones, d, u, swayNode) {
  const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide }); const rp = attribute('rp', 'vec3'), rn = attribute('rn', 'vec3').toVarying(), da = attribute('da', 'vec4').toVarying(), sz = attribute('sz', 'float').mul(8).toVarying(); m.positionNode = skinNode(bones, swayNode); return { m, p: rp.toVarying(), n: rn, da, sz };
}
// bump from a scalar height in cm, using screen derivatives of the view position
const bump = Fn(([h, k]) => { const P = T.positionView, dx = P.dFdx(), dy = P.dFdy(), N = normalView, r1 = T.cross(dy, N), r2 = T.cross(N, dx), det = dot(dx, r1), g = r1.mul(h.dFdx()).add(r2.mul(h.dFdy())).mul(T.sign(det)).mul(k); return normalize(abs(det).mul(N).sub(g)); });
export function teeMaterial(stage, bones, d, X, u) {
  const da = attribute('da', 'vec4'), { m, p, n, da: a, sz } = base(stage, bones, d, u, u.sway.mul(smoothstep(4.5, 0, da.z.mul(8))).add(u.swayS.mul(smoothstep(3.5, 0, da.y.mul(8))).mul(T.sign(attribute('rp', 'vec3').x))));
  const dc = a.x.mul(8), ds = a.y.mul(8), dh = a.z.mul(8), t = tri(X.jersey, p, n, 1 / 1.7), h = t.x.b.mul(t.w.x).add(t.y.b.mul(t.w.y)).add(t.z.b.mul(t.w.z)), nz = texture(X.noise, p.xy.mul(.045).add(p.z.mul(.031)));
  const st = x => fract(x.mul(3.2)).sub(.5).abs().mul(2), along = p.x.add(p.z).mul(1), stitch = (dist, at) => gs(dist.sub(at), .045).mul(smoothstep(.75, .55, st(along))), groove = (dist, at, w) => gs(dist.sub(at), w);
  const rib = smoothstep(1.95, 1.85, dc), ribL = sin(T.atan(p.x, p.z.add(1.5)).mul(118)).mul(.5).add(.5);
  const line = groove(dc, 1.95, .07).add(groove(ds, 2.0, .06).mul(.8)).add(groove(dh, 2.2, .06).mul(.8)), sideSeam = gs(sz, .07).mul(smoothstep(.35, .6, abs(n.x))), stitches = stitch(ds, 1.75).add(stitch(ds, 1.4)).add(stitch(dh, 1.95)).add(stitch(dh, 1.6)).add(stitch(dc, 2.2));
  m.colorNode = Fn(() => { const c = u.tee.mul(h.mul(.30).add(.80)).mul(nz.r.sub(.5).mul(.16).add(1)).toVar(); c.mulAssign(float(1).sub(line.mul(.34)).sub(sideSeam.mul(.18))); c.mulAssign(mix(float(1), ribL.mul(.30).add(.78), rib)); c.assign(mix(c, u.tee.mul(1.08), stitches.min(1).mul(.35))); return vec4(mix(c.mul(a.w.mul(.45).add(.55)), vec3(.5), stage.clay), 1); })();
  m.normalNode = bump(h.mul(.022).add(stitches.mul(.02)).sub(line.mul(.05)).add(ribL.mul(rib).mul(.045)).add(nz.b.mul(.004)), float(1).sub(stage.clay)); m.roughnessNode = float(.92); m.specularIntensity = .3; m.sheen = .35; m.sheenRoughness = .55; m.sheenColor = new THREE.Color('#ffffff'); m.aoNode = a.w.mul(.8).add(.2); return m;
}
export function jeansMaterial(stage, bones, d, X, u) {
  const { m, p, n, da: a, sz } = base(stage, bones, d, u, null), dw = a.x.mul(8), dk = a.y.mul(8), t = tri(X.denim, p, n, 1 / 1.9), h = t.x.b.mul(t.w.x).add(t.y.b.mul(t.w.y)).add(t.z.b.mul(t.w.z)), nz = texture(X.noise, p.xy.mul(.035).add(p.z.mul(.027))), slub = texture(X.noise, vec2(p.x.add(p.z).mul(.55), p.y.mul(.05)));
  const ax = abs(p.x), front = smoothstep(.0, .35, n.z), backF = smoothstep(.0, .35, n.z.negate()), y = p.y;
  const out = gs(sz, .10).mul(smoothstep(.3, .6, n.x.mul(T.sign(p.x)))), inn = gs(sz, .10).mul(smoothstep(.3, .6, n.x.mul(T.sign(p.x)).negate())).mul(smoothstep(84, 78, y));
  const dash = x => smoothstep(.72, .5, fract(x.mul(2.6)).sub(.5).abs().mul(2)), s2 = (dist, w = .05) => gs(dist, w);
  // waistband, fly, pocket openings, back yoke and patch pockets as distances in rest space
  const band = s2(dw.sub(3.7), .09), bandSt = s2(dw.sub(3.45)).add(s2(dw.sub(.35))), fly = s2(p.x.sub(2.6), .05).mul(front).mul(smoothstep(84.5, 86, y)).mul(smoothstep(95.6, 95.2, y)), flyE = s2(p.x.sub(.25), .07).mul(front).mul(smoothstep(81, 83, y)).mul(smoothstep(95.6, 95.2, y));
  const pr = vec2(ax.sub(14.4).div(6.4), y.sub(96.2).div(8.2)).length().sub(1).mul(6.8), pk = front.mul(smoothstep(95.7, 95.3, y)).mul(smoothstep(6.5, 8.5, ax)), pkE = s2(pr, .08).mul(pk), pkS = s2(pr.sub(.35)).add(s2(pr.sub(.95))).mul(pk);
  const yo = y.sub(ax.mul(-.28).add(93.8)), yoke = s2(yo, .08).mul(backF), yokeS = s2(yo.add(.3)).add(s2(yo.add(.9))).mul(backF);
  const bx = abs(ax.sub(8.4)), by = y.sub(82.3), pw = float(6.4), low = by.add(6.2).sub(float(6.4).sub(bx).mul(-.22).add(1.4)), pd = max(bx.sub(pw), max(by.sub(6.0), low.negate())), bp = s2(pd, .09).mul(backF), bpS = s2(pd.add(.3)).add(s2(pd.add(.9))).mul(backF).mul(smoothstep(6.3, 5.5, by));
  const edges = band.add(flyE).add(pkE).add(yoke).add(bp).add(out).add(inn).add(s2(dk.sub(1.5), .08)).min(1.4), dir = p.x.add(p.y).add(p.z), thread = bandSt.add(fly).add(pkS).add(yokeS).add(bpS).add(s2(sz.sub(.35)).mul(out.greaterThan(0).select(1, 0)).mul(smoothstep(.3, .6, n.x.mul(T.sign(p.x))))).add(s2(dk.sub(1.25))).min(1).mul(dash(dir));
  const loops = [0, 7.5, 14].map(x0 => s2(ax.sub(x0), .55)).reduce((q, r) => q.add(r)).mul(smoothstep(3.9, 3.7, dw)).mul(.0);
  m.colorNode = Fn(() => {
    const fade = front.mul(gs(ax.sub(12.5), 4.6)).mul(gs(y.sub(66), 17)).add(front.mul(gs(ax.sub(13.5), 4)).mul(gs(y.sub(47), 7)).mul(.7)).add(backF.mul(gs(ax.sub(8.5), 5)).mul(gs(y.sub(82), 8)).mul(.6)).add(gs(sz.abs().sub(.9), .4).mul(.12)).mul(nz.r.mul(.7).add(.65));
    const w = fade.mul(u.wash).add(slub.g.sub(.5).mul(.10)).add(nz.g.sub(.5).mul(.18)).add(edges.mul(.10)).clamp(0, 1);
    const c = mix(u.jeans.mul(.72), mix(u.jeans, vec3(.62, .68, .74), .55), w).mul(h.mul(.62).add(.62)).toVar(); c.mulAssign(float(1).sub(edges.mul(.42).min(.6))); c.assign(mix(c, vec3(.50, .27, .10), thread.mul(.85))); return vec4(mix(c.mul(a.w.mul(.45).add(.55)), vec3(.5), stage.clay), 1);
  })();
  m.normalNode = bump(h.mul(.035).add(thread.mul(.035)).sub(edges.mul(.07)).add(smoothstep(3.75, 3.6, dw).mul(.05)).add(smoothstep(.05, -.05, pd).mul(backF).mul(.05)).add(nz.b.mul(.006)), float(1).sub(stage.clay)); m.roughnessNode = float(.86); m.specularIntensity = .35; m.aoNode = a.w.mul(.8).add(.2); m.sheen = .12; m.sheenRoughness = .6; return m;
}
export function shoeMaterial(stage, bones, d, X, u) {
  const { m, p, n, da: a, sz } = base(stage, bones, d, u, null), id = a.x.mul(255 / 30), ao = a.y, dt = a.z.sub(.5).mul(8), s = a.w.mul(32).sub(8), hy = sz.div(8).mul(14), is = k => smoothstep(.45, .3, abs(id.sub(k)));
  const mesh = tri(X.jersey, p, n, 1 / 2.6), h = mesh.x.b.mul(mesh.w.x).add(mesh.y.b.mul(mesh.w.y)).add(mesh.z.b.mul(mesh.w.z)), nz = texture(X.noise, p.xz.mul(.06).add(p.y.mul(.05)));
  // overlays: heel counter, toe cap and side stripes
  const heel = smoothstep(.12, -.12, s.add(1.4).sub(hy.mul(.16))), toe = smoothstep(-.12, .12, s.sub(14.6).add(abs(dt).mul(-.28))), eye = smoothstep(.12, -.12, abs(dt).sub(3.0)).mul(smoothstep(2.0, 3.0, s)).mul(smoothstep(14, 13, s)).mul(is(2)), str = smoothstep(.10, -.10, abs(s.sub(6.4).add(hy.sub(4).mul(-.9)).add(sin(hy.mul(.9)).mul(.5))).sub(hy.mul(-.16).add(1.9))).mul(smoothstep(6.8, 6.4, hy)).mul(smoothstep(2.9, 3.2, abs(dt)));     // one tapered side panel
  const ov = max(max(heel, toe), eye).mul(is(2)), stp = str.mul(is(2)).mul(float(1).sub(ov)), edge = ov.mul(float(1).sub(ov)).mul(4).add(stp.mul(float(1).sub(stp)).mul(4)), tread = sin(s.mul(5.2)).mul(.5).add(.5).mul(is(0)), midl = gs(hy.add(.62), .06).mul(is(1));
  m.colorNode = Fn(() => {
    const knit = u.shoe.mul(h.mul(.35).add(.75)), c = vec3(0).toVar(); c.addAssign(vec3(.13, .10, .075).mul(tread.mul(.5).add(.6)).mul(is(0))); c.addAssign(vec3(.70, .69, .655).mul(nz.r.sub(.5).mul(.14).add(1)).mul(float(1).sub(midl.mul(.4))).mul(is(1)));
    c.addAssign(mix(mix(knit, u.shoe.mul(1.03).min(.85), ov), u.accent, stp).mul(float(1).sub(edge.mul(.28))).mul(is(2))); c.addAssign(knit.mul(.86).mul(is(3))); c.addAssign(u.accent.mul(h.mul(.4).add(.7)).mul(is(5))); c.addAssign(vec3(.74, .73, .70).mul(sin(p.x.mul(40).add(p.z.mul(34))).mul(.08).add(.94)).mul(is(6))); c.addAssign(vec3(.60, .59, .57).mul(sin(T.atan(p.x.sub(T.sign(p.x).mul(17.5)), p.z.add(6)).mul(70)).mul(.10).add(.88)).mul(is(7)));
    return vec4(mix(c.mul(ao.mul(.55).add(.45)), vec3(.5), stage.clay), 1); })();
  m.normalNode = bump(h.mul(.05).mul(is(2).mul(float(1).sub(ov)).add(is(3)).add(is(5))).add(ov.add(stp).mul(.09)).add(tread.mul(.12)).sub(midl.mul(.06)), float(1).sub(stage.clay)); m.roughnessNode = mix(float(.82), float(.55), max(ov, is(1))); m.specularIntensity = .5; m.aoNode = ao.mul(.8).add(.2); return m;
}
