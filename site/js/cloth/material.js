// How cloth looks up close. Every fabric is a small height field in pattern space (centimetres along and across the grain), so threads run the
// way they were cut, bend with the folds and stop at the seams. Far away the threads fade into the right roughness instead of flickering.
import { THREE, T, skinNode } from '../gfx.js';
const { Fn, If, vec2, vec3, vec4, float, uniform, attribute, texture, mix, smoothstep, abs, sin, cos, fract, floor, min, max, exp, mod, step, uv, select } = T;
// crease: how much it wrinkles; weave: which height field; size: threads or stitches in cm; bump: relief; rough, sheen: surface; topstitch: visible seams
export const LOOKS = {
  jersey: { crease: .20, weave: 'knit', size: [.115, .085], bump: .55, rough: .92, sheen: .28 }, cotton: { crease: .30, weave: 'plain', size: [.055, .055], bump: .35, rough: .82, sheen: .10 }, linen: { crease: .42, weave: 'plain', size: [.085, .085], bump: .75, rough: .88, sheen: .12, slub: 1 },
  twill: { crease: .26, weave: 'twill', size: [.09, .09], bump: .5, rough: .86, sheen: .14, stitch: .55 }, denim: { crease: .22, weave: 'twill', size: [.105, .105], bump: .75, rough: .88, sheen: .08, stitch: 1, indigo: 1 }, wool: { crease: .14, weave: 'felt', size: [.11, .11], bump: .55, rough: .95, sheen: .55 },
  knit: { weave: 'cable', size: [.62, .46], bump: 1.25, rough: .94, sheen: .5 }, silk: { crease: .16, weave: 'satin', size: [.05, .05], bump: .10, rough: .34, sheen: 0, satin: 1 }, crepe: { crease: .18, weave: 'crepe', size: [.09, .09], bump: .4, rough: .78, sheen: .12 }, leather: { crease: .30, weave: 'grain', size: [.24, .24], bump: .55, rough: .42, sheen: 0, coat: .25, stitch: .4 },
};
export function fabricUniforms() { return { a: uniform(new THREE.Color('#c9c5bb')), b: uniform(new THREE.Color('#33424a')), pattern: uniform(0), wash: uniform(.5), scale: uniform(1), fit: uniform(0), rough: uniform(0), relief: uniform(1), crease: uniform(1) }; }
// Creases: ridges of folded noise that repeat without a seam. Red and green: slope, blue: height
let creases = null;
function creaseTex() {
  if (creases) return creases; const n = 256, H = new Float32Array(n * n), rnd = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634777) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 * 6.28318; }, f = t => t * t * t * (t * (t * 6 - 15) + 10);
  const noise = (x, y, per, s) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, g = (i, j) => { const r = rnd(((a + i) % per + per) % per, ((b + j) % per + per) % per, s); return Math.cos(r) * (u - i) + Math.sin(r) * (v - j); }, U = f(u), V = f(v); return (g(0, 0) * (1 - U) + g(1, 0) * U) * (1 - V) + (g(0, 1) * (1 - U) + g(1, 1) * U) * V; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, wx = noise(x * 3, y * 3, 3, 9) * .22, wy = noise(x * 3, y * 3, 3, 10) * .22; let h = 0, a = 1; for (let o = 0, p = 4; o < 3; o++, p *= 2) { const r = 1 - Math.min(1, Math.abs(noise((x + wx) * p, (y + wy) * p, p, o)) * 2.1); h += a * r * r * (3 - 2 * r); a *= .34; } H[j * n + i] = h; }
  const D = new Uint8Array(n * n * 4), at = (i, j) => H[(j + n) % n * n + (i + n) % n]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (j * n + i) * 4; D[o] = 128 + Math.max(-127, Math.min(127, (at(i - 1, j) - at(i + 1, j)) * 420)); D[o + 1] = 128 + Math.max(-127, Math.min(127, (at(i, j - 1) - at(i, j + 1)) * 420)); D[o + 2] = Math.min(255, at(i, j) * 150); D[o + 3] = 255; }
  const t = creases = new THREE.DataTexture(D, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const gs = (x, w) => exp(x.div(w).pow(2).negate()), tri = x => fract(x).sub(.5).abs().mul(2);
// height fields. p: thread coordinates. Return 0..1
const FIELD = {
  // over and under in both directions
  plain: p => { const c = mod(floor(p.x).add(floor(p.y)), 2), x = fract(p.x).sub(.5), y = fract(p.y).sub(.5), warp = cos(x.mul(3.1416)).mul(cos(y.mul(2.2)).mul(.6).add(.4)), weft = cos(y.mul(3.1416)).mul(cos(x.mul(2.2)).mul(.6).add(.4)); return mix(warp, weft, c); },
  twill: p => { const row = floor(p.y), s = mod(floor(p.x).add(row), 3), x = fract(p.x).sub(.5), y = fract(p.y).sub(.5), warp = cos(x.mul(3.1416)).mul(cos(y.mul(1.3)).mul(.35).add(.65)), weft = cos(y.mul(3.1416)).mul(cos(x.mul(2.4)).mul(.6).add(.4)).mul(.55); return mix(warp, weft, step(s, .5)); },
  // stocking stitch: two leaning legs per loop
  knit: p => { const x = fract(p.x).sub(.5), side = x.sign(), leg = abs(x).sub(.25).mul(4), v = p.y.add(abs(x).mul(1.5)), y = fract(v).sub(.5); return cos(leg.mul(1.45)).max(0).mul(cos(y.mul(2.7)).mul(.55).add(.45)).mul(side.mul(0).add(1)); },
  satin: p => { const x = fract(p.x).sub(.5), f = step(mod(floor(p.x).mul(2).add(floor(p.y)), 5), .5); return cos(x.mul(3.1416)).mul(f.mul(-.4).add(1)); },
};
FIELD.cable = FIELD.knit; FIELD.crepe = FIELD.plain; FIELD.felt = FIELD.plain; FIELD.grain = FIELD.plain;
// Silk satin shines in streaks across its floating threads. three.js would take their direction from the slope of the texture in each triangle,
// which shows every triangle as a facet; here it comes from the simulation, smoothly from point to point
class Satin extends THREE.MeshPhysicalNodeMaterial {
  setupVariants(b) { super.setupVariants(b); const f = attribute('weft', 'float'), a = floor(f.div(4096)), o = vec2(a, f.sub(a.mul(4096))).div(4095).mul(2).sub(1), z = float(1).sub(abs(o.x)).sub(abs(o.y)), k = z.negate().max(0), v = vec3(o.x.add(select(o.x.greaterThanEqual(0), k.negate(), k)), o.y.add(select(o.y.greaterThanEqual(0), k.negate(), k)), z).normalize();
    const t = T.modelViewMatrix.mul(vec4(v, 0)).xyz.toVarying(), n = T.normalView, w = t.sub(n.mul(n.dot(t))).normalize().toVar(); T.anisotropyT.assign(w); T.anisotropyB.assign(n.cross(w)); }
}
export function fabricMaterial(stage, bones, X, u, g) {
  const L = LOOKS[g.fabric] || LOOKS.jersey, m = new (L.satin ? Satin : THREE.MeshPhysicalNodeMaterial)({ side: THREE.DoubleSide }), da = attribute('da', 'vec4').toVarying(), q = uv(), noise = (s, o = 0) => texture(X.noise, q.mul(s).add(o));
  m.positionNode = skinNode(bones); const seam = da.x, hem = da.y, waist = da.z, tag = mod(da.w.add(.5).floor(), 8), inner = step(7.5, da.w), rib = tag.greaterThan(.5).and(tag.lessThan(1.5)).select(1, 0).mul(['knit', 'jersey'].includes(g.fabric) || L.weave === 'cable' ? 1 : 0), size = vec2(...L.size), px = max(q.x.fwidth(), q.y.fwidth());
  const field = FIELD[L.weave], P = L.slub ? q.add(noise(.05).rg.sub(.5).mul(.10)) : q;
  // pattern-space normal from three samples of the height field; it fades once a thread is smaller than a pixel or two
  const see = smoothstep(.55, .16, px.div(size.x.min(size.y))).toVar(), seeRib = smoothstep(.5, .15, px.div(.55));
  const ribH = a => cos(a.x.mul(6.2832 / (L.weave === 'cable' ? 1.35 : .42))).mul(.5).add(.5);
  const H = a => { const h = field(a.div(size)); return L.weave === 'cable' ? h.mul(.8).add(texture(X.noise, a.mul(vec2(1.9, .5))).g.mul(.25)) : L.weave === 'felt' ? h.mul(.25).add(texture(X.noise, a.mul(.9)).g.mul(.9)) : L.weave === 'crepe' ? h.mul(.4).add(texture(X.noise, a.mul(1.4)).g.mul(.8)) : L.weave === 'grain' ? texture(X.noise, a.mul(.42)).b.mul(1.1) : h; };
  const e = Math.min(...L.size) * .22, amp = L.bump * Math.min(...L.size) * .32;
  // where the simulation pushes the cloth together it wrinkles; a trace of it is always there
  const pushed = attribute('normal', 'vec3').length().sub(1).clamp().toVarying(), CT = creaseTex(), k1 = texture(CT, q.div(27)), k2 = texture(CT, vec2(q.y, q.x.negate()).div(16.5).add(.37)), much = pushed.mul(2.6).add(noise(.013).r.mul(.7)).mul(u.crease).mul(L.crease || 0).mul(rib.oneMinus()).toVar(), cre = k1.xy.sub(.502).mul(1.25).add(k2.xy.sub(.502).mul(.6)).mul(much), dip = k1.z.sub(.3).mul(much).mul(.16);
  const N = Fn(() => {
    const h0 = H(P), gx = H(P.add(vec2(e, 0))).sub(h0).div(e), gy = H(P.add(vec2(0, e))).sub(h0).div(e), n = vec2(gx, gy).mul(-amp).mul(see).mul(u.relief).toVar();
    n.x.subAssign(ribH(q.add(vec2(.04, 0))).sub(ribH(q)).div(.04).mul(L.weave === 'cable' ? .16 : .05).mul(rib).mul(seeRib));
    // cloth puckers along a seam and dips into it
    const near = exp(seam.mul(-1.15)), pk = noise(.33, .2).r.sub(.5).add(noise(.9).g.sub(.5).mul(.5)); n.addAssign(vec2(pk, noise(.33, .6).r.sub(.5)).mul(near).mul(L.weave === 'cable' ? .1 : .22)); n.addAssign(vec2(noise(.045).r.sub(.5), noise(.045, .5).r.sub(.5)).mul(.05)); n.addAssign(cre);
    return T.normalMap(vec3(n.clamp(-.9, .9).mul(.5).add(.5), 1)); })();
  const h = H(P).mul(see).add(float(.62).mul(see.oneMinus())), dash = a => smoothstep(.72, .5, tri(a.mul(2.7)));
  const along = q.x.add(q.y), st = (d, at, w = .045) => gs(d.sub(at), w), groove = st(seam, 0, .09), stitches = L.stitch ? st(seam, .28).add(st(seam, .85)).add(st(hem, 1.9)).add(st(waist, .3)).min(1).mul(dash(along)).mul(L.stitch) : st(hem, 1.7, .035).add(st(hem, 2.05, .035)).min(1).mul(dash(along)).mul(L.weave === 'cable' ? 0 : .5);
  // stripes and blocks are printed on the flat pieces: they follow the grain and meet at the side seams
  const soft = q.y.fwidth().max(.012), band = (per, w) => { const c = fract(q.y.div(per).div(u.scale)).sub(.5).abs().mul(per).mul(u.scale); return smoothstep(float(w / 2).mul(u.scale).add(soft), float(w / 2).mul(u.scale).sub(soft), c); }, bandX = (per, w) => { const c = fract(q.x.div(per).div(u.scale)).sub(.5).abs().mul(per).mul(u.scale); return smoothstep(float(w / 2).mul(u.scale).add(soft), float(w / 2).mul(u.scale).sub(soft), c); };
  const print = Fn(() => {
    const k = u.pattern.toVar(), r = float(0).toVar(), put = x => () => { r.assign(x); }, c = fract(q.div(3.2).div(u.scale).add(vec2(floor(q.y.div(3.2).div(u.scale)).mul(.5), 0))).sub(.5).length();
    If(k.equal(1), put(band(3.4, .9))).ElseIf(k.equal(2), put(band(9, 4.5))).ElseIf(k.equal(3), put(smoothstep(-26.05, -25.95, q.y).oneMinus())).ElseIf(k.equal(4), put(band(6, 3).add(bandX(6, 3)).mul(.5))).ElseIf(k.equal(5), put(max(band(8, .35), bandX(8, .35)).mul(.9).add(band(8, 3.2).mul(bandX(8, 3.2)).mul(.45)))).ElseIf(k.equal(6), put(smoothstep(.17, .2, c).oneMinus()));
    return r.clamp().mul(rib.oneMinus()); })();
  m.colorNode = Fn(() => {
    const base = mix(u.a, u.b, print).toVar(), big = noise(.031).r.sub(.5).mul(.12).add(noise(.21).g.sub(.5).mul(L.weave === 'felt' ? .22 : .08)).add(1);
    if (L.indigo) { // indigo wears off where denim bends, rubs and is stitched; the white core and weft show through
      const ax = abs(q.x.sub(4)), y = q.y, wear = gs(ax.sub(6), 6.5).mul(gs(y.add(30), 15)).mul(.62).add(gs(ax.sub(4), 6).mul(gs(y.add(54), 7)).mul(.42)).add(k1.z.mul(gs(y.add(9), 7)).mul(.34)).add(pushed.mul(.35)).add(exp(seam.sub(.5).abs().mul(-2.4)).mul(.32)).add(exp(hem.mul(-.9)).mul(.3)).mul(noise(.09).r.mul(.9).add(.55)).mul(u.wash.mul(1.25)), streak = texture(X.noise, vec2(q.x.mul(.5), q.y.mul(.035))).g.sub(.5).mul(.30);
      base.assign(mix(base.mul(.62), mix(base, vec3(.62, .68, .74), .6), wear.add(streak).clamp(0, 1))); const weft = step(mod(floor(P.x.div(size.x)).add(floor(P.y.div(size.y))), 3), .5).mul(see); base.assign(mix(base, vec3(.50, .54, .58), weft.mul(.35))); base.assign(mix(base, vec3(.42, .24, .09), stitches.mul(.85)));
    } else base.assign(mix(base, base.mul(1.18).add(.012), stitches.mul(.55)));
    base.mulAssign(big); base.mulAssign(dip.add(1)); base.mulAssign(h.mul(L.weave === 'cable' ? .62 : .30).add(L.weave === 'cable' ? .52 : .80)); base.mulAssign(mix(float(1), ribH(q).mul(.42).add(.68), rib.mul(seeRib))); base.mulAssign(groove.mul(.42).oneMinus()); base.mulAssign(mix(float(1), T.faceDirection.mul(.17).add(.83), inner.oneMinus())); base.mulAssign(inner.mul(.12).oneMinus());
    const k = attribute('normal', 'vec3').length().sub(1).toVarying(), map = mix(vec3(.62, .62, .60), k.greaterThan(0).select(vec3(.10, .24, .62), vec3(.72, .08, .03)), smoothstep(.03, .5, k.abs())); base.assign(mix(base, map, u.fit));
    return vec4(mix(base, vec3(.5), stage.clay), 1); })();
  m.normalNode = mix(N, T.normalView, stage.clay); m.roughnessNode = mix(float(L.rough).add(u.rough), float(.6), stage.clay).clamp(.12, 1); m.specularIntensity = L.satin ? .9 : .38; if (L.sheen) { m.sheen = 1; m.sheenRoughness = .5; m.sheenNode = u.a.mul(.6).add(.25).mul(L.sheen).mul(stage.clay.oneMinus()); } if (L.coat) { m.clearcoat = L.coat; m.clearcoatRoughness = .35; }
  if (L.satin) { m.anisotropy = .75; m.anisotropyNode = vec2(.75, 0); } m.aoNode = groove.mul(.5).oneMinus(); return m;
}
