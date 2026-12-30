// How cloth looks up close. Every fabric is a small height field in pattern space (centimetres along and across the grain), so threads run the
// way they were cut, bend with the folds and stop at the seams. Far away the threads fade into the right roughness instead of flickering.
import { THREE, T, skinPair, pair } from '../gfx.js';
import { solidUniforms } from './solid.js';
import { RES, SPAN } from './detail.js';
const { Fn, If, vec2, vec3, vec4, float, uniform, attribute, texture, mix, smoothstep, abs, sin, cos, fract, floor, min, max, exp, mod, step, uv, select, dot } = T;
// crease: how much it wrinkles; weave: which height field; size: threads or stitches in cm; bump: relief; rough, sheen: surface; topstitch: visible seams
export const LOOKS = {
  stretch: { fold: [1.5, .7, .07], crease: .04, weave: 'knit', size: [.062, .05], bump: .3, rough: .74, sheen: .10 },
  jersey: { fold: [3.1, .8, .012], crease: .20, weave: 'knit', size: [.115, .085], bump: .55, rough: .92, sheen: .28, rib: [.40, .045] }, cotton: { fold: [3, .7, .015], crease: .30, weave: 'plain', size: [.055, .055], bump: .35, rough: .82, sheen: .10 }, linen: { fold: [2.7, .9, .01], crease: .42, weave: 'plain', size: [.085, .085], bump: .75, rough: .88, sheen: .12, slub: 1 },
  twill: { fold: [3.2, .75, .012], crease: .26, weave: 'twill', size: [.09, .09], bump: .5, rough: .86, sheen: .14, stitch: .55 }, denim: { fold: [3.6, .8, .012], crease: .22, weave: 'twill', size: [.105, .105], bump: .75, rough: .88, sheen: .08, stitch: 1, indigo: 1 }, wool: { fold: [4, .6, .02], crease: .14, weave: 'felt', size: [.11, .11], bump: .55, rough: .95, sheen: .55 },
  fleece: { fold: [4, .5, .03], crease: .16, weave: 'knit', size: [.13, .1], bump: .5, rough: .96, sheen: .45, melange: 1, rib: [.52, .085] }, coating: { fold: [6, .5, .02], crease: .06, weave: 'felt', size: [.13, .13], bump: .6, rough: .96, sheen: .6 }, cable: { fold: [4.5, .25, .03], weave: 'cable', size: [.56, .42], bump: 1, rough: .94, sheen: .5, aran: .4, rib: [1.12, .2] }, knit: { fold: [4.5, .25, .03], weave: 'cable', size: [.62, .46], bump: 1.25, rough: .94, sheen: .5, rib: [1.24, .2] }, silk: { fold: [2.2, .8, .01], crease: .16, weave: 'satin', size: [.05, .05], bump: .10, rough: .34, sheen: 0, satin: 1 }, crepe: { fold: [2.3, .8, .012], crease: .18, weave: 'crepe', size: [.09, .09], bump: .4, rough: .78, sheen: .12 }, leather: { fold: [2.9, .85, .015], crease: .30, weave: 'grain', size: [.24, .24], bump: .55, rough: .42, sheen: 0, coat: .25, stitch: .4 },
};
// a: the dye of the body of the garment, dyes: of every other part (tailor.js PARTS), b: the second colour of a print
export const NPART = 5;
export function fabricUniforms() { const a = uniform(new THREE.Color('#c9c5bb')); return { a, dyes: [a, ...Array.from({ length: NPART - 1 }, () => uniform(new THREE.Color('#c9c5bb')))], b: uniform(new THREE.Color('#33424a')), pattern: uniform(0), wash: uniform(.5), scale: uniform(1), fit: uniform(0), rough: uniform(0), relief: uniform(1), crease: uniform(1), ...solidUniforms() }; }
export function detailTexture(m) { const t = new THREE.DataTexture(m.data, m.w, m.h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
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
  setupVariants(b) { super.setupVariants(b); const v = pair(this.two, 'weft', 'float', f => { const a = floor(f.div(4096)), o = vec2(a, f.sub(a.mul(4096))).div(4095).mul(2).sub(1), z = float(1).sub(abs(o.x)).sub(abs(o.y)), k = z.negate().max(0); return vec3(o.x.add(select(o.x.greaterThanEqual(0), k.negate(), k)), o.y.add(select(o.y.greaterThanEqual(0), k.negate(), k)), z).normalize(); }).normalize();
    const t = T.modelViewMatrix.mul(vec4(v, 0)).xyz.toVarying(), n = T.normalView, w = t.sub(n.mul(n.dot(t))).normalize().toVar(); T.anisotropyT.assign(w); T.anisotropyB.assign(n.cross(w)); }
}
// Cables: two thick strands that keep changing places, a purl gutter on either side, and moss stitch between them. Returns the height in centimetres (x)
// and the coordinate across a strand that its stitches follow (y), and how much of a cable there is (z)
const aran = q => { const X = mod(q.x.add(5.2), 10.4).sub(5.2), ph = q.y.mul(6.2832 / 7.4), c = sin(ph).mul(1.45).clamp(-.98, .98), k = cos(ph).mul(.3), a = X.sub(c).div(1.02), b = X.add(c).div(1.02), h1 = a.mul(a).oneMinus().max(0).sqrt().mul(k.add(.7)), h2 = b.mul(b).oneMinus().max(0).sqrt().mul(k.negate().add(.7)), on = smoothstep(2.12, 1.96, X.abs()), side = smoothstep(2.5, 2.9, X.abs()), m = sin(q.x.mul(6.2832 / 1.02)).mul(sin(q.y.mul(6.2832 / .84))).mul(.5).add(.5); return vec3(max(h1, h2).mul(on).add(m.mul(.34).mul(side)), select(h1.greaterThan(h2), a, b), on); };
// two: the last two states of the cloth (gfx.js)
export function fabricMaterial(stage, two, X, u, g, map) {
  const L = LOOKS[g.fabric] || LOOKS.jersey, m = new (L.satin ? Satin : THREE.MeshPhysicalNodeMaterial)({ side: THREE.DoubleSide }), da = attribute('da', 'vec4').toVarying(), q = uv(), noise = (s, o = 0) => texture(X.noise, q.mul(s).add(o));
  // da.w: tag + 8 for the folded-in side + 16 times the part. Tags: 0 cloth, 1 ribbing, 2 waistband, 4 ribbing that runs along the piece, 5 what is good on both sides (collar, hood)
  const code = da.w.add(.5), part = code.div(16).floor(), low = code.sub(part.mul(16)), tag = mod(low.floor(), 8), faced = tag.equal(5).select(1, 0), inner = step(8, low).mul(faced.oneMinus()), rib = tag.equal(1).or(tag.equal(4)).select(L.rib ? 1 : 0, 0), size = vec2(...L.size), px = max(q.x.fwidth(), q.y.fwidth());
  m.two = two; m.positionNode = skinPair(two); const hem = da.y, waist = da.z;
  // what is worked into the piece: distance to seams, how far inside a pocket, distance to openings and to plain stitching
  const au = map && attribute('au', 'vec2').toVarying(), mt = map && texture(map, au), seam = map ? da.x.min(mt.r.mul(SPAN)) : da.x, sd = map ? mt.g.sub(.5).mul(SPAN) : null, slit = map ? mt.b.mul(SPAN) : null, sewn = map ? mt.a.mul(SPAN) : null, step1 = map && [1 / (RES * map.image.width), 1 / (RES * map.image.height)];
  const field = FIELD[L.weave], P = L.slub ? q.add(noise(.05).rg.sub(.5).mul(.10)) : L.weave === 'cable' ? tag.equal(4).select(q.yx, q) : q;
  // pattern-space normal from three samples of the height field; it fades once a thread is smaller than a pixel or two
  const see = smoothstep(.55, .16, px.div(size.x.min(size.y))).toVar(), ribW = L.rib?.[0] || .42, seeRib = smoothstep(.6, .2, px.div(ribW)), seeAran = smoothstep(1.1, .4, px);
  const ribH = a => tag.equal(4).select(a.y, a.x).div(ribW).fract().mul(2).sub(1).abs().pow(2.2).oneMinus();
  const H = a => { if (L.aran) { const r = aran(a), k = field(vec2(r.y.mul(1.45).add(.5), a.y.div(size.y))); return vec2(r.x, mix(field(a.div(size)).mul(.5), k, r.z)); } const h = field(a.div(size)); return L.weave === 'cable' ? h.mul(.85).add(texture(X.noise, a.mul(vec2(1.9, .5))).g.mul(.25)) : L.weave === 'felt' ? h.mul(.25).add(texture(X.noise, a.mul(.9)).g.mul(.9)) : L.weave === 'crepe' ? h.mul(.4).add(texture(X.noise, a.mul(1.4)).g.mul(.8)) : L.weave === 'grain' ? texture(X.noise, a.mul(.42)).b.mul(1.1) : h; };
  const e = L.aran ? .07 : Math.min(...L.size) * .22, amp = L.bump * Math.min(...L.size) * .32, plain = rib.oneMinus();
  // where the simulation pushes the cloth together it wrinkles; a trace of it is always there
  const pushed = pair(two, 'normal', 'vec3', n => n.length().sub(1).clamp()).toVarying(), CT = creaseTex(), k1 = texture(CT, q.div(27)), k2 = texture(CT, vec2(q.y, q.x.negate()).div(16.5).add(.37)), much = pushed.mul(2.6).add(noise(.013).r.mul(.7)).mul(u.crease).mul(L.crease || 0).mul(plain).toVar(), cre = k1.xy.sub(.502).mul(1.25).add(k2.xy.sub(.502).mul(.6)).mul(much), dip = k1.z.sub(.3).mul(much).mul(.16);
  // Folds that know where they run. The simulation says how much, and along which way of the pattern, the cloth is squeezed (cloth.c): the folds stand across it. What cannot get shorter goes up and down, in
  // waves of the length that suits the fabric, whose height follows from how much has to be put away (slope = twice the root of the squeeze). Every patch of the pattern has waves of its own, a little longer or shorter, steeper or turned, that turn about its
  // middle and pass over into those next to it (Gabor noise, Lagae 2009): so they branch and end like real ones, and lie still in the cloth while they swell. L.fold: length, how much, what the fabric swallows without a fold
  const sq = pair(two, 'fold', 'float', fd => { const fa = floor(fd.div(4096)); return vec2(fa, fd.sub(fa.mul(4096))).div(4095).sub(.5); }).toVarying(), [LEN, HOW, EASY = 0] = L.fold || [2, .8], sees = smoothstep(.5, .14, px.div(LEN)), bent = vec2(noise(.013).b, noise(.013, .47).b).sub(.5).mul(LEN * 1.6).toVar(), folds = vec3(0).toVar();
  const crumple = Fn(() => {
    const o = vec3(0).toVar(), s = sq.length().sub(EASY).max(0).mul(HOW).mul(sees).mul(plain).mul(u.crease).toVar();
    If(s.greaterThan(.002), () => {
      const b = T.atan(sq.y, sq.x).mul(.5), d = vec2(cos(b), sin(b)).toVar(), C = LEN * 2.7, g = q.div(C).toVar(), c0 = floor(g).toVar(), f0 = g.sub(c0).toVar(), h = float(0).toVar(), k = vec2(0).toVar();
      for (const x of [0, 1]) for (const y of [0, 1]) { const c = c0.add(vec2(x, y)).toVar(), v = f0.sub(vec2(x, y)).abs().oneMinus(), w = v.mul(v).mul(v.mul(-2).add(3)), r = vec2(T.hash(c.x.add(200).add(c.y.add(200).mul(521))), T.hash(c.x.add(200).mul(331).add(c.y.add(200)))).sub(.5).toVar(), along = d.add(vec2(d.y.negate(), d.x).mul(r.y.mul(.55))).mul(r.x.mul(.8).add(1)).toVar(), p = dot(q.add(bent).sub(c.mul(C)).add(r.mul(LEN)), along).mul(6.2832 / LEN).toVar(), W = w.x.mul(w.y).mul(fract(r.x.mul(7.7).add(r.y)).mul(.85).add(.4)).toVar(); h.addAssign(cos(p).mul(W)); k.subAssign(along.mul(sin(p).mul(W))); }
      const a = s.sqrt().mul(3).min(1.4); o.assign(vec3(k.mul(a), h.mul(a)));
    });
    return o; })();
  const N = Fn(() => {
    folds.assign(crumple); const h0 = H(P).toVar(), hx = H(P.add(vec2(e, 0))), hy = H(P.add(vec2(0, e))), n = (L.aran ? vec2(hx.x.sub(h0.x), hy.x.sub(h0.x)).mul(-L.aran / e).mul(seeAran).mul(plain).add(vec2(hx.y.sub(h0.y), hy.y.sub(h0.y)).mul(-amp / e).mul(see)) : vec2(hx.sub(h0), hy.sub(h0)).mul(-amp / e).mul(see)).mul(u.relief).toVar();
    const d = ribW * .08, r0 = ribH(q), rr = vec2(ribH(q.add(vec2(d, 0))).sub(r0), ribH(q.add(vec2(0, d))).sub(r0)).div(d).mul(-(L.rib?.[1] || 0)).mul(rib).mul(seeRib); n.addAssign(rr);
    // cloth puckers along a seam and dips into it
    const near = exp(seam.mul(-1.15)), pk = noise(.33, .2).r.sub(.5).add(noise(.9).g.sub(.5).mul(.5)); n.addAssign(vec2(pk, noise(.33, .6).r.sub(.5)).mul(near).mul(L.weave === 'cable' ? .1 : .22)); n.addAssign(vec2(noise(.045).r.sub(.5), noise(.045, .5).r.sub(.5)).mul(.05)); n.addAssign(cre.mul(.45)); n.addAssign(folds.xy);
    // a pocket stands off by its own thickness; at its mouth it gapes a little
    if (map) { const E = .1, up = o => smoothstep(-.05, .17, texture(map, o).g.sub(.5).mul(SPAN)), a = up(au); n.addAssign(vec2(up(au.add(vec2(E * step1[0], 0))).sub(a), up(au.add(vec2(0, E * step1[1]))).sub(a)).mul(-.13 / E)); }
    return T.normalMap(vec3(n.clamp(-.95, .95).mul(.5).add(.5), 1)); })();
  const hh = H(P), h = (L.aran ? hh.x.mul(.75).mul(seeAran).mul(plain).add(hh.y.mul(.35).mul(see)).add(float(.5).mul(rib)).add(.12) : hh.mul(see).add(float(.62).mul(see.oneMinus()))), fine = smoothstep(.34, .12, px), dash = a => mix(float(.55), smoothstep(.72, .5, tri(a.mul(2.7))), fine);
  // a line thinner than a pixel is drawn a pixel wide and that much fainter, instead of breaking into dashes
  const along = q.x.add(q.y), st = (d, at, w = .045) => { const W = max(float(w), px.mul(.6)); return gs(d.sub(at), W).mul(float(w).div(W)); }, groove = st(seam, 0, .09).mul(1.35).min(1), knit = L.weave === 'cable' ? 0 : 1;
  let thread = L.stitch ? st(seam, .28).add(st(seam, .85)).add(st(hem, 1.9)).add(st(waist, .3)) : st(hem, 1.7, .035).add(st(hem, 2.05, .035)); if (map) thread = thread.add(st(sewn, 0, .04)).add(st(sd, .24, .04)); if (map && L.stitch === 1) thread = thread.add(st(sd, .8)); const stitches = thread.min(1).mul(dash(along)).mul(knit * (L.stitch || .5));
  // stripes and blocks are printed on the flat pieces: they follow the grain and meet at the side seams
  const soft = q.y.fwidth().max(.012), band = (per, w) => { const c = fract(q.y.div(per).div(u.scale)).sub(.5).abs().mul(per).mul(u.scale); return smoothstep(float(w / 2).mul(u.scale).add(soft), float(w / 2).mul(u.scale).sub(soft), c); }, bandX = (per, w) => { const c = fract(q.x.div(per).div(u.scale)).sub(.5).abs().mul(per).mul(u.scale); return smoothstep(float(w / 2).mul(u.scale).add(soft), float(w / 2).mul(u.scale).sub(soft), c); };
  const print = Fn(() => {
    const k = u.pattern.toVar(), r = float(0).toVar(), put = x => () => { r.assign(x); }, c = fract(q.div(3.2).div(u.scale).add(vec2(floor(q.y.div(3.2).div(u.scale)).mul(.5), 0))).sub(.5).length();
    If(k.equal(1), put(band(3.4, .9))).ElseIf(k.equal(2), put(band(9, 4.5))).ElseIf(k.equal(3), put(smoothstep(-26.05, -25.95, q.y).oneMinus())).ElseIf(k.equal(4), put(band(6, 3).add(bandX(6, 3)).mul(.5))).ElseIf(k.equal(5), put(max(band(8, .35), bandX(8, .35)).mul(.9).add(band(8, 3.2).mul(bandX(8, 3.2)).mul(.45)))).ElseIf(k.equal(6), put(smoothstep(.17, .2, c).oneMinus()));
    return r.clamp().mul(plain); })();
  m.colorNode = Fn(() => {
    const dye = select(part.equal(1), u.dyes[1], select(part.equal(2), u.dyes[2], select(part.equal(3), u.dyes[3], u.a))), own = map ? mix(dye, u.dyes[4], smoothstep(-.03, .03, sd)) : dye;
    const base = mix(own, u.b, print).toVar(), big = noise(.031).r.sub(.5).mul(.12).add(noise(.21).g.sub(.5).mul(L.weave === 'felt' ? .22 : .08)).add(1); if (L.melange) base.assign(mix(base, base.mul(.72).add(.045), noise(1.7).r.mul(noise(.9, .3).g).mul(2.2).sub(.35).clamp(0, 1).mul(.45)));
    if (L.indigo) { // indigo wears off where denim bends, rubs and is stitched; the white core and weft show through
      const ax = abs(q.x.sub(4)), y = q.y, body = g.slot === 'bottom' ? gs(ax.sub(6), 6.5).mul(gs(y.add(30), 15)).mul(.62).add(gs(ax.sub(4), 6).mul(gs(y.add(54), 7)).mul(.42)).add(k1.z.mul(gs(y.add(9), 7)).mul(.34)) : noise(.007, .4).g.mul(.26).add(k1.z.mul(.08)), edge = map ? exp(sd.abs().mul(-3)).mul(.30).add(exp(slit.mul(-1.6)).mul(.22)) : float(0), wear = body.add(pushed.mul(.35)).add(exp(seam.sub(.5).abs().mul(-2.4)).mul(.32)).add(exp(hem.mul(-.9)).mul(.3)).add(edge).mul(noise(.09).r.mul(.9).add(.55)).mul(u.wash.mul(1.25)), streak = texture(X.noise, vec2(q.x.mul(.5), q.y.mul(.035))).g.sub(.5).mul(.30);
      base.assign(mix(base.mul(.62), mix(base, vec3(.62, .68, .74), .6), wear.add(streak).clamp(0, 1))); const weft = step(mod(floor(P.x.div(size.x)).add(floor(P.y.div(size.y))), 3), .5).mul(see); base.assign(mix(base, vec3(.50, .54, .58), weft.mul(.35))); base.assign(mix(base, vec3(.42, .24, .09), stitches.mul(.85)));
    } else base.assign(mix(base, base.mul(1.18).add(.012), stitches.mul(.55)));
    base.mulAssign(big); base.mulAssign(dip.add(1)); base.mulAssign(crumple.z.mul(.07).add(1)); base.mulAssign(L.aran ? h.mul(.72).add(.42) : h.mul(L.weave === 'cable' ? .62 : .30).add(L.weave === 'cable' ? .52 : .80)); base.mulAssign(mix(float(1), ribH(q).mul(L.weave === 'cable' ? .55 : .42).add(L.weave === 'cable' ? .56 : .68), rib.mul(seeRib))); base.mulAssign(groove.mul(.42).oneMinus());
    if (map) { base.mulAssign(exp(sd.min(0).mul(5)).mul(step(sd, 0)).mul(.26).oneMinus()); base.mulAssign(st(slit, 0, .1).mul(.8).add(exp(slit.mul(-1.5)).mul(.16)).min(1).oneMinus()); }
    base.mulAssign(mix(float(1), T.faceDirection.mul(.17).add(.83), inner.oneMinus().mul(faced.oneMinus()))); base.mulAssign(inner.mul(.12).oneMinus());
    const k = pair(two, 'normal', 'vec3', n => n.length().sub(1)).toVarying(), fit = mix(vec3(.62, .62, .60), k.greaterThan(0).select(vec3(.10, .24, .62), vec3(.72, .08, .03)), smoothstep(.03, .5, k.abs())); base.assign(mix(base, fit, u.fit));
    return vec4(mix(base, vec3(.5), stage.clay), 1); })();
  m.normalNode = mix(N, T.normalView, stage.clay); m.roughnessNode = mix(float(L.rough).add(u.rough), float(.6), stage.clay).clamp(.12, 1); m.specularIntensity = L.satin ? .9 : .38; if (L.sheen) { m.sheen = 1; m.sheenRoughness = .5; m.sheenNode = u.a.mul(.6).add(.25).mul(L.sheen).mul(stage.clay.oneMinus()); } if (L.coat) { m.clearcoat = L.coat; m.clearcoatRoughness = .35; }
  if (L.satin) { m.anisotropy = .75; m.anisotropyNode = vec2(.75, 0); } m.aoNode = groove.mul(.5).oneMinus(); return m;
}
