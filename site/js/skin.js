// Procedural skin: colour from melanin and blood, baked relief, expression wrinkles, transmission.
import { THREE, T, SkinMaterial, skinNode } from './gfx.js';
import { wearLift, wearLook } from './wear.js';
import { paintFace } from './makeup.js';
import { HOLE } from './carve.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, uv, mix, smoothstep, exp, max, dot, normalize, normalView, positionView, positionViewDirection, cameraViewMatrix, normalViewGeometry } = T;
export async function loadTex(url, { srgb = false, repeat = false, aniso = 8 } = {}) {
  const b = await (await fetch(url)).blob(), im = await createImageBitmap(b, { imageOrientation: 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
export function skinUniforms() {
  return { tone: uniform(1.02), redness: uniform(1), freckles: uniform(.35), moles: uniform(1), stubble: uniform(.5), hairRoot: uniform(1), relief: uniform(1.5), oil: uniform(1), sun: uniform(.3), veins: uniform(.6), lipTint: uniform(.45),
    flush: uniform(0), wrinkle: uniform(new THREE.Vector4()), heat: uniform(0), sweat: uniform(0), hairCol: uniform(new THREE.Color(.05, .03, .02)), spec: uniform(1), scalpHair: uniform(1), scalpDark: uniform(.18), browShade: uniform(1), wet: uniform(0), hole: uniform(1) };
}
// melanin (m) and blood (b) concentrations -> linear albedo
export const skinColour = Fn(([m, b]) => vec3(.985, .855, .765).mul(exp(m.negate().mul(vec3(.345, .495, .755)))).mul(exp(b.div(m.mul(.22).add(.80)).negate().mul(vec3(.055, .78, .62)))));
// clothes drawn on the skin: shared by head (straps), arms, body and feet
// at: the place on the skin at rest, handed from the points to the pixels. A WebGPU card takes sixteen such values for a surface and draws nothing at all with seventeen, so everything shares one
function dress(m, stage, bones, tex, w, at) {
  const rp = attribute('rp', 'vec3'); m.positionNode = skinNode(bones, { isLift: true, node: wearLift(rp, w) });
  const p = at, L = wearLook(p, w, texture(tex.noise, p.xy.mul(.55).add(p.z.mul(vec2(.31, .17)))).b), c0 = m.colorNode, r0 = m.roughnessNode, n0 = m.normalNode;
  m.hl.cloth = L.cover; const clay = stage.clay; m.aoNode = mix(m.aoNode, float(1), L.cover); m.hl.cavity = mix(m.hl.cavity, float(1), L.cover);
  m.colorNode = Fn(() => { const c = c0.toVar(); c.assign(vec4(mix(c.rgb.mul(L.shade), L.col, L.cover), 1)); return vec4(mix(c.rgb, vec3(.5), clay), 1); })();
  m.roughnessNode = mix(r0, float(.86), L.cover.mul(clay.oneMinus())); m.normalNode = mix(n0, normalView, L.cover.mul(.92)).normalize(); m.hl.spec = m.hl.spec.mul(L.cover.mul(.55).oneMinus()); return m;
}
// nail varnish covers the nail and nothing else
const polish = (nail, mu) => smoothstep(.35, .62, nail).mul(mu.nails), varnish = (r, nail, mu) => mix(r, mix(float(.5), float(.12), mu.nailGloss), polish(nail, mu));
// Where the relief is finer than a pixel its shine spreads out instead of glittering (Tokuyoshi and Kaplanyan 2019)
const steady = r => Fn(() => { const n = normalView, a = T.dFdx(n), b = T.dFdy(n), k = dot(a, a).add(dot(b, b)).mul(.22).min(.16); return r.mul(r).mul(r).mul(r).add(k).pow(.25); })();
const unp = t => t.xy.mul(2).sub(1);
// How the skin lies at each point: the length of a normal says how much larger it is there than at rest (mesh.c). Stretched skin is smooth and pale, the blood pressed out of it and the pigment spread
// thinner; where it folds it is darker, redder and creased
const lie = () => { const s = attribute('normal', 'vec3').length().clamp(.45, 1.9).toVarying(), fold = s.oneMinus().max(0), pull = s.sub(1).max(0); return { mel: s.pow(-.45), blood: s.pow(-.8).clamp(.62, 1.35), crease: fold.mul(1.8).add(1).mul(pull.mul(.75).oneMinus().max(.35)), fold }; };
// light from behind, coming out of a part th centimetres thick: Beer-Lambert, red survives
const through = (stage, th, open) => { const trans = (d, c) => { const L = cameraViewMatrix.mul(vec4(d, 0)).xyz, b = dot(normalViewGeometry, L).negate().add(.25).div(1.25).clamp(); return c.mul(b.mul(b)).mul(exp(th.negate().mul(vec3(1.5, 5.2, 8.5)))); }; return Fn(() => trans(stage.uKeyD, stage.uKeyC).add(trans(stage.uRimD, stage.uRimC)).mul(vec3(1.0, .42, .30)).mul(.42).mul(open).mul(stage.clay.oneMinus()))(); };
const velvet = (stage, k) => Fn(() => { const e = dot(normalViewGeometry, positionViewDirection).clamp().oneMinus(), l = (d, c, w) => c.mul(dot(normalViewGeometry, cameraViewMatrix.mul(vec4(d, 0)).xyz).add(w).div(1 + w).max(0)); return l(stage.uKeyD, stage.uKeyC, .6).add(l(stage.uRimD, stage.uRimC, .4)).mul(vec3(1, .86, .74)).mul(e.mul(e).mul(e).mul(e.mul(.6).add(.4))).mul(k).mul(stage.clay.oneMinus()); })();
const spot = (p, c, r) => { const q = vec3(T.abs(p.x), p.y, p.z).sub(vec3(...c)).div(vec3(...r)); return T.exp(dot(q, q).negate()); };
// sweat: a film, and beads a millimetre or two across. c: a place on the skin in centimetres
const beads = (tex, c) => smoothstep(.60, .73, texture(tex.noise, c.mul(.029)).r).mul(smoothstep(.40, .56, texture(tex.noise, c.mul(.011).add(.37)).g));
// ---- While muscles are looked at the skin stays on face, hands and feet, and ends in a torn line. How far a place at rest lies on the side where it stays, in centimetres
const STAYS = {
  neck: p => [p.y.sub(149.2).add(p.z.max(0).mul(.2)), T.atan(p.x, p.z.add(1)).mul(6), p.y],
  wrist: p => { const q = vec3(T.abs(p.x), p.y, p.z).sub(vec3(54, 111.3, 13.2)), l = dot(q, vec3(.711, -.430, .559)); return [l.add(1.8), T.atan(dot(q, vec3(.339, .903, .264)), dot(q, vec3(-.616, 0, .787))).mul(2.6), l]; },
  ankle: p => [float(10.4).sub(p.y), T.atan(T.abs(p.x).sub(18), p.z.add(5)).mul(3.6), p.y],
};
export const stays = (kind, p, tex) => { const [d, round, along] = STAYS[kind](p), n = (a, b) => texture(tex.noise, vec2(round.mul(a), along.mul(b))).r.sub(.5); return d.add(n(.035, .006).mul(2.6)).add(n(.13, .012).mul(1.7)).add(n(.5, .05).mul(.7)); };
function torn(m, kind, tex, at) {
  const e = stays(kind, at, tex), c0 = m.colorNode, r0 = m.roughnessNode; m.maskNode = e.greaterThan(0);
  m.colorNode = Fn(() => { const c = c0.toVar(); return vec4(mix(mix(vec3(.36, .13, .09), vec3(.66, .45, .34), smoothstep(0, .28, e)), c.rgb, smoothstep(.12, 1.0, e)), 1); })(); m.roughnessNode = mix(float(.42), r0, smoothstep(.1, .8, e)); return m;
}
// And where it is taken off, a breath of it along the outline. It is drawn as if it stood two metres behind the body, in the same place of the picture: so it shows beside the flesh and never
// on it, where it would swallow the light that comes out of the flesh
export function ghostMaterial(stage, bones, tex, kind) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), rim = dot(T.normalView, positionViewDirection).clamp().oneMinus(), light = dot(stage.page, vec3(.3, .59, .11));
  m.positionNode = Fn(() => { const p = skinNode(bones).toVar(); return p.add(normalize(p.sub(T.modelWorldMatrixInverse.mul(vec4(T.cameraPosition, 1)).xyz)).mul(220)); })(); if (kind) m.maskNode = stays(kind, attribute('rp', 'vec3').toVarying(), tex).lessThan(0);
  m.colorNode = mix(vec3(.86, .78, .72), vec3(.42, .24, .19), smoothstep(.15, .6, light)); m.opacityNode = smoothstep(.25, 1, rim).pow(1.6).mul(mix(float(.32), float(.55), smoothstep(.15, .6, light))); m.mrtNode = T.mrt({ skin: vec4(0), alb: vec4(0), cover: vec4(0) }); return m;
}
// left: the skin that is left while muscles are looked at
export function headMaterial(stage, bones, tex, u, w, mu, left) {
  const m = new SkinMaterial({ spec: u.spec, cavity: float(1) }), st = uv().mul(2);
  m.positionNode = skinNode(bones);
  const low = smoothstep(.980, .998, st.y), sb = vec2(uv().x, uv().y.sub(.46).mul(1400 / 2048 / .48));     // below the neck the body's maps take over
  const A = mix(texture(tex.a, st), texture(tex.ba, sb), low), N = mix(texture(tex.n, st), texture(tex.bn, sb), low), C = mix(texture(tex.c, st), vec4(0, texture(tex.bc, sb).g, 0, 1), low), W = mix(texture(tex.w, st), vec4(.5, .5, 0, 1), low), wr = attribute('wr', 'vec4'), fld = attribute('fld', 'vec4');  // fld: thickness, ear, lip, -
  const few = vec4(dot(wr, u.wrinkle).clamp(0, 1.4), attribute('hd', 'float'), attribute('nd', 'float'), fld.x.mul(5)).toVarying(), act = few.x, mk = attribute('mk', 'vec4').toVarying();
  // pores: openings a fifth of a millimetre wide, largest on the nose, the cheeks beside it and the chin. They fade before they get smaller than a pixel
  const at = attribute('rp', 'vec3').toVarying(), px = T.max(T.length(T.dFdx(at)), T.length(T.dFdy(at))), oily = spot(at, [0, 159, 14], [1.9, 2.6, 3]).add(spot(at, [2.7, 158.6, 11.8], [1.6, 1.9, 2.2]).mul(.8)).add(spot(at, [0, 153, 12.5], [1.7, 1.3, 2]).mul(.45)).add(spot(at, [0, 166.5, 12], [3.6, 1.8, 3]).mul(.35)).min(1), hole = q => { const c = q.floor(), f = q.fract(), k = c.dot(vec2(127.1, 311.7)).sin().mul(43758.5453).fract(), k2 = c.dot(vec2(269.5, 183.3)).sin().mul(43758.5453).fract(), d = f.sub(vec2(k, k2).mul(.5).add(.25)); return vec4(d, smoothstep(.30, .06, T.length(d)).mul(k.mul(.7).add(.3)), 0); }, pq = vec2(at.x.add(at.z.mul(.55)), at.y.add(at.z.mul(.12))), h1 = hole(pq.mul(9.5)).toVar(), h2 = hole(pq.mul(vec2(13.5, 12.7)).add(.37)).toVar(), near = smoothstep(.030, .009, px).mul(oily).mul(u.relief.mul(.5).add(.25)), pit = h1.z.add(h2.z.mul(.7)).min(1).mul(near).toVar();
  const lip = W.b, rp = at, fine = texture(tex.noise, st.mul(5.3)).b.mul(.55).add(texture(tex.noise, st.mul(13.1)).b.mul(.45)), evened = skinColour(u.tone.mul(.94), u.redness.mul(.34)), paint = paintFace(mu, { p: rp, mk, lip, wet: fld.w, even: evened, fine });
  const hd = few.y, scalp = smoothstep(-.3, 1.5, hd.add(fine.sub(.5).mul(.9))).toVar();      // cm from the hairline, positive under the hair
  // the inside of the nose: dark, because hardly any light finds its way back out, and what does is red. Drawn for every pixel, so that its rim is clean however coarse the skin is there
  const into = Fn(() => { const dx = T.abs(at.x).sub(HOLE.x), dz = at.z.sub(HOLE.z), k = u.hole.max(.2).mul(.25).add(.75), a = dx.mul(HOLE.ax).add(dz.mul(HOLE.az)).div(k.mul(HOLE.long)), b = dx.mul(-HOLE.az).add(dz.mul(HOLE.ax)).div(k.mul(HOLE.wide)), e = T.sqrt(a.mul(a).add(b.mul(b))), here = smoothstep(157.1, 157.6, at.y).mul(smoothstep(160.3, 159.8, at.y)).mul(smoothstep(-.12, .14, few.z)); return vec2(smoothstep(1.10, .72, e).mul(here), smoothstep(1.9, .9, e).mul(here)); })().toVar();
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(float(1.9).div(u.tone.max(1).pow(.75))).add(.47).max(.05).mul(2).mul(u.tone).add(C.g.mul(u.freckles).mul(.9).mul(u.tone.mul(.5).add(.5))).add(u.sun.mul(wr.x.mul(.10).add(.05)));
    const pale = act.mul(.10), bl = A.g.sub(.42).mul(1.2).add(.42).max(0).mul(u.redness).add(low.mul(u.heat).mul(.14)).add(u.flush.mul(A.g.sub(.25).max(0)).mul(1.1)).sub(pale).add(lip.mul(u.lipTint).mul(1.25)).max(0);
    const c = skinColour(mel.mul(float(1).sub(lip.mul(.25))).add(lip.mul(.34)), bl).toVar();
    // hair just under and at the surface: scalp, brows, stubble
    // (the picture knows the brows; where the scalp begins says the hairline of this person, hair/hairline.js)
    const brows = C.b.mul(smoothstep(167.6, 166.9, at.y)).mul(smoothstep(162.4, 163, at.y)).mul(smoothstep(5, 7, at.z)).mul(smoothstep(6.9, 6.3, T.abs(at.x))).mul(smoothstep(.85, .95, C.b).oneMinus()).mul(u.browShade.mul(.95)).mul(smoothstep(-.3, -.9, hd)), root = max(brows, scalp.mul(u.scalpHair)), hc = u.hairCol.mul(1.2).add(.012);
    c.assign(mix(c, c.mul(u.scalpDark).add(hc.mul(u.scalpDark.mul(2.5).add(.10))), root.mul(.9)));
    const s = C.r.mul(u.stubble); c.assign(mix(c, c.mul(vec3(.52, .56, .62)), C.r.min(.25).mul(4).mul(u.stubble).mul(.8)));
    c.assign(mix(c, hc, smoothstep(.10, .5, s).mul(.8)));
    c.mulAssign(mix(vec3(1), vec3(.12, .22, .24), fld.w.mul(.92)));      // wet lid margin and lash line
    c.mulAssign(mix(vec3(1), vec3(.66, .52, .47), pit.mul(.75))); c.assign(paint.colour(c)); c.mulAssign(smoothstep(.02, .42, N.b).mul(.85).add(.15)); c.mulAssign(mix(vec3(1), vec3(.62, .50, .47), into.y)); c.assign(mix(c, vec3(.020, .0055, .004), into.x));
    return vec4(mix(c, vec3(.5), stage.clay), 1);
  })();
  const damp = u.sweat.mul(max(smoothstep(160.2, 163.5, rp.y).mul(smoothstep(3, 8, rp.z)), max(smoothstep(153, 149, rp.y).mul(.8), spot(rp, [2, 157.6, 12.2], [2.6, .8, 1.6])))).toVar(), bead = beads(tex, vec2(rp.x.add(rp.z.mul(.7)), rp.y).mul(1.25)).mul(damp);
  m.roughnessNode = steady(mix(paint.rough(A.b.mul(1.02).sub(damp.mul(.15)).sub(bead.mul(.35)).sub(u.oil.sub(1).mul(.12)).sub(lip.mul(u.wet).mul(.2)).add(scalp.mul(.28))), float(.6), stage.clay).clamp(.14, 1));
  m.normalNode = Fn(() => { const n = unp(N).mul(u.relief), w = unp(W).mul(act).mul(1.15), xy = n.add(w).add(h1.xy.mul(h1.z).add(h2.xy.mul(h2.z).mul(.7)).mul(near).mul(3.6)); return T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))); })();
  const ao = mix(float(1), N.b, .95).mul(into.x.mul(.95).oneMinus()); // the fold from the inner corner of the eye to the cheek is thin, dry skin: shining like the cheek it would look like a tear
  const trough = smoothstep(.34, .05, mk.y).mul(smoothstep(.06, .3, mk.x)).mul(smoothstep(2.1, 1.3, mk.x)).mul(smoothstep(.05, -.12, mk.w)); m.hl.spec = u.spec.mul(into.y.mul(.95).oneMinus()).mul(bead.mul(2.4).add(damp.mul(.5)).add(1)).mul(low.mul(.65).oneMinus()).mul(trough.mul(.8).oneMinus()).mul(paint.spark.add(paint.wetness.mul(.6)).mul(stage.clay.oneMinus()).add(1));
  m.aoNode = ao;
  m.hl.cavity = ao.mul(ao);
  // ears and the wings of the nose let light through
  m.emissiveNode = null;
  const th = few.w;
  m.hl.extra = through(stage, th, smoothstep(.15, .55, N.b)).mul(into.x.oneMinus()).add(velvet(stage, float(.055).mul(lip.oneMinus()).mul(fld.w.oneMinus()).mul(smoothstep(1.5, 0, hd)).mul(smoothstep(.2, .6, N.b)).mul(into.y.oneMinus())));
  dress(m, stage, bones, tex, w, at); return left ? torn(m, 'neck', tex, at) : m;
}

export function armMaterial(stage, bones, tex, u, w, mu, hand, left) {
  // Arm and body are two pieces with pictures of their own. The pictures agree where they meet, a few centimetres below the shoulder; near: from there on the arm takes over slowly
  const at = attribute('rp', 'vec3').toVarying(), near = smoothstep(1.2, 11, dot(vec3(T.abs(at.x), at.y, at.z).sub(vec3(24.85, 133.22, -2.42)), vec3(.727, -.681, .083))).oneMinus();
  const m = new SkinMaterial({ spec: u.spec.mul(mix(.7, .4, near)), cavity: float(1) }), st = uv(); m.positionNode = skinNode(bones);
  const how = lie(), elbow = spot(at, [34.4, 123.4, -7.6], [4.2, 4.2, 3.6]), damp = u.sweat.mul(smoothstep(54, 40, T.abs(at.x))), bead = beads(tex, vec2(T.abs(at.x).add(at.z.mul(.8)), at.y)).mul(damp), A = texture(tex.aa, st), N = texture(tex.an, st), C = texture(tex.ac, st), nail = C.b, rise = hand.relief(at), bent = hand.bent, tight = bent.max(0), creased = bent.negate().max(0);       // skin that is stretched over a joint is smooth, pale and shiny; on the other side it folds
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(mix(float(1.5).div(u.tone.max(1).pow(.5)), float(1.9).div(u.tone.max(1).pow(.75)), near)).add(.47).max(.02).mul(2).mul(u.tone), vein = C.g.mul(u.veins).mul(tight.mul(.5).oneMinus()).mul(near.oneMinus()), bl = A.g.sub(mix(.40, .42, near)).mul(1.25).add(.42).max(0).mul(u.redness).mul(tight.mul(.30).oneMinus()).mul(how.blood).add(creased.mul(.10)).add(elbow.mul(.16)).add(u.heat.mul(.07));
    const c = skinColour(mel.mul(how.mel), bl).toVar(); c.mulAssign(mix(vec3(1), vec3(.70, .88, .94), vein.mul(vein.mul(.35).add(.65)).mul(1.15).min(1))); c.assign(mix(c, u.hairCol.mul(1.4).add(.02), C.r.mul(u.stubble.mul(.5).add(.25)).mul(near.oneMinus()).mul(.55)));
    c.assign(mix(c, c.mul(vec3(1.05, 1.02, 1.0)).add(vec3(.03, .02, .02)), nail)); c.assign(mix(c, mu.nailColor, polish(nail, mu))); c.mulAssign(mix(N.b.mul(.55).add(.45), smoothstep(.02, .42, N.b).mul(.85).add(.15), near).sub(creased.mul(N.b.oneMinus()).mul(.5))); c.mulAssign(rise.w.mul(.7).add(1)); return vec4(mix(c, vec3(.5), stage.clay), 1); })();
  m.roughnessNode = steady(mix(varnish(A.b.add(mix(.09, .17, near)).sub(damp.mul(.14)).sub(bead.mul(.35)).sub(tight.mul(.09)).sub(u.oil.sub(1).mul(.12)).sub(nail.mul(.12)), nail, mu), float(.6), stage.clay).clamp(.1, 1)); m.hl.spec = m.hl.spec.mul(polish(nail, mu).mul(mu.nailGloss).mul(1.2).add(bead.mul(2.6)).add(damp.mul(.5)).add(1));
  m.normalNode = Fn(() => { const xy = unp(N).mul(how.crease).mul(mix(u.relief.mul(.75), u.relief.mul(.3).add(.5), near)).mul(tight.mul(.8).oneMinus()).mul(creased.mul(.9).add(1)), n = T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))).toVar(); return n.sub(rise.xyz.sub(n.mul(dot(n, rise.xyz)))).normalize(); })();
  // fingers are thin enough for the light, their tips most of all
  m.hl.extra = through(stage, mix(float(1.35), float(.85), smoothstep(62, 70, T.abs(at.x))).toVarying(), smoothstep(60.5, 63.5, T.abs(at.x)).toVarying()).add(velvet(stage, float(.045).mul(nail.oneMinus())));
  const ao = mix(float(1), N.b, .85); m.aoNode = ao; m.hl.cavity = ao; dress(m, stage, bones, tex, w, at); return left ? torn(m, 'wrist', tex, at) : m;
}

export function bodyMaterial(stage, bones, tex, u, w, mu, left) {
  const m = new SkinMaterial({ spec: u.spec.mul(.4), cavity: float(1) }), st = uv(), at = attribute('rp', 'vec3').toVarying(), y = at.y;
  const A = texture(tex.ba, st), N = texture(tex.bn, st), C = texture(tex.bc, st), nail = C.b.mul(smoothstep(60, 50, y)); const how = lie();
  // Nipples: the pictures have them at one spot of the skin. They are taken from there and put where they belong on this body (Human.placeChest); the old spot becomes plain skin.
  // The numbers are how that corner of the pictures lies on the chest, per centimetre
  const q = vec2(T.abs(at.x).sub(w.spot.x), at.y.sub(w.spot.y)).div(w.spot.z), there = vec2(q.x.mul(.004496).sub(q.y.mul(.001832)).add(.2939), q.x.mul(.000312).sub(q.y.mul(.007343)).add(.2450)), are = texture(tex.bc, there).b.mul(smoothstep(1.5, 2.1, T.length(q)).oneMinus()).mul(smoothstep(0, 3, at.z)).mul(w.chest), rise = unp(texture(tex.bn, there));
  // knees, heels and the balls of the feet are redder than the rest. When somebody exerts himself the chest and the upper back warm up first
  const rub = spot(at, [11.4, 49, 4], [5, 6, 4]).mul(.17).add(spot(at, [7.9, 2, -11.5], [3.6, 3.4, 3.4]).mul(.24)).add(spot(at, [9.5, 1, 7], [6, 2.6, 7]).mul(.12)), warm = u.heat.mul(smoothstep(112, 132, at.y).mul(.15).add(.04)), damp = u.sweat.mul(smoothstep(104, 122, at.y).mul(.75).add(.25)), flat = vec2(at.x.add(at.z.mul(.7)), at.y), bead = beads(tex, flat).mul(damp);
  // pores and fine lines, which the pictures of the body are too coarse for: they fade before they get smaller than a pixel
  const px = T.max(T.length(T.dFdx(at)), T.length(T.dFdy(at))), pores = texture(tex.noise, flat.mul(.31)).rg.sub(.5).mul(smoothstep(.055, .014, px)).mul(.34);
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(float(1.9).div(u.tone.max(1).pow(.75))).add(.47).max(.05).mul(2).mul(u.tone).add(C.g.mul(u.freckles).mul(.9).mul(u.tone.mul(.5).add(.5))).add(are.mul(u.tone.mul(.35).add(.35)));
    const bl = A.g.sub(.42).mul(1.2).add(.42).max(0).mul(u.redness).mul(how.blood).add(rub).add(warm).add(are.mul(.38)), c = skinColour(mel.mul(how.mel), bl).toVar();
    c.assign(mix(c, u.hairCol.mul(1.3).add(.02), C.r.mul(w.bodyHair).mul(.62))); c.assign(mix(c, c.mul(vec3(1.05, 1.02, 1.0)).add(vec3(.03, .02, .02)), nail)); c.assign(mix(c, mu.nailColor, polish(nail, mu)));
    c.mulAssign(smoothstep(.02, .42, N.b).mul(.85).add(.15)); return vec4(c, 1); })();
  m.roughnessNode = steady(mix(varnish(A.b.add(.03).sub(damp.mul(.14)).sub(bead.mul(.35)).sub(u.oil.sub(1).mul(.12)).sub(nail.mul(.10)), nail, mu), float(.6), stage.clay).clamp(.1, 1)); m.hl.spec = m.hl.spec.mul(polish(nail, mu).mul(mu.nailGloss).mul(1.2).add(bead.mul(2.6)).add(damp.mul(.5)).add(1));
  m.normalNode = Fn(() => { const xy = mix(unp(N).mul(how.crease).add(pores).mul(smoothstep(60, 70, y).mul(C.b.min(1)).oneMinus()), vec2(rise.x.mul(T.sign(at.x)), rise.y), smoothstep(.04, .4, are)).mul(u.relief.mul(.3).add(.5)); return T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))); })();
  const ao = mix(float(1), N.b, .9); m.aoNode = ao; m.hl.cavity = ao; dress(m, stage, bones, tex, w, at); return left ? torn(m, 'ankle', tex, at) : m;
}
