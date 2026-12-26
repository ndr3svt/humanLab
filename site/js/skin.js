// Procedural skin: colour from melanin and blood, baked relief, expression wrinkles, transmission.
import { THREE, T, SkinMaterial, skinNode } from './gfx.js';
import { wearLift, wearLook } from './wear.js';
import { paintFace } from './makeup.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, uv, mix, smoothstep, exp, dot, normalize, normalView, positionView, positionViewDirection, cameraViewMatrix, normalViewGeometry } = T;
export async function loadTex(url, { srgb = false, repeat = false, aniso = 8 } = {}) {
  const b = await (await fetch(url)).blob(), im = await createImageBitmap(b, { imageOrientation: 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
export function skinUniforms() {
  return { tone: uniform(1.02), redness: uniform(1), freckles: uniform(.35), moles: uniform(1), stubble: uniform(.5), hairRoot: uniform(1), relief: uniform(1.5), oil: uniform(1), sun: uniform(.3), veins: uniform(.6), lipTint: uniform(.45),
    flush: uniform(0), wrinkle: uniform(new THREE.Vector4()), hairCol: uniform(new THREE.Color(.05, .03, .02)), spec: uniform(1), scalpHair: uniform(1), scalpDark: uniform(.18), browShade: uniform(1), wet: uniform(0) };
}
// melanin (m) and blood (b) concentrations -> linear albedo
export const skinColour = Fn(([m, b]) => vec3(.985, .855, .765).mul(exp(m.negate().mul(vec3(.345, .495, .755)))).mul(exp(b.div(m.mul(.22).add(.80)).negate().mul(vec3(.055, .78, .62)))));
// clothes drawn on the skin: shared by head (straps), arms, body and feet
function dress(m, stage, bones, tex, w) {
  const rp = attribute('rp', 'vec3'); m.positionNode = skinNode(bones, { isLift: true, node: wearLift(rp, w) });
  const p = rp.toVarying(), L = wearLook(p, w, texture(tex.noise, p.xy.mul(.55).add(p.z.mul(vec2(.31, .17)))).b), c0 = m.colorNode, r0 = m.roughnessNode, n0 = m.normalNode;
  m.hl.cloth = L.cover; const clay = stage.clay; m.aoNode = mix(m.aoNode, float(1), L.cover); m.hl.cavity = mix(m.hl.cavity, float(1), L.cover);
  m.colorNode = Fn(() => { const c = c0.toVar(); c.assign(vec4(mix(c.rgb.mul(L.shade), L.col, L.cover), 1)); return vec4(mix(c.rgb, vec3(.5), clay), 1); })();
  m.roughnessNode = mix(r0, float(.86), L.cover.mul(clay.oneMinus())); m.normalNode = mix(n0, normalView, L.cover.mul(.92)).normalize(); m.hl.spec = m.hl.spec.mul(L.cover.mul(.55).oneMinus()); return m;
}
// nail varnish covers the nail and nothing else
const polish = (nail, mu) => smoothstep(.35, .62, nail).mul(mu.nails), varnish = (r, nail, mu) => mix(r, mix(float(.5), float(.12), mu.nailGloss), polish(nail, mu));
// Where the relief is finer than a pixel its shine spreads out instead of glittering (Tokuyoshi and Kaplanyan 2019)
const steady = r => Fn(() => { const n = normalView, a = T.dFdx(n), b = T.dFdy(n), k = dot(a, a).add(dot(b, b)).mul(.22).min(.16); return r.mul(r).mul(r).mul(r).add(k).pow(.25); })();
const unp = t => t.xy.mul(2).sub(1);
export function headMaterial(stage, bones, tex, u, w, mu) {
  const m = new SkinMaterial({ spec: u.spec, cavity: float(1) }), st = uv().mul(2);
  m.positionNode = skinNode(bones);
  const low = smoothstep(.980, .998, st.y), sb = vec2(uv().x, uv().y.sub(.46).mul(1400 / 2048 / .48));     // below the neck the body's maps take over
  const A = mix(texture(tex.a, st), texture(tex.ba, sb), low), N = mix(texture(tex.n, st), texture(tex.bn, sb), low), C = mix(texture(tex.c, st), vec4(0, texture(tex.bc, sb).g, 0, 1), low), W = mix(texture(tex.w, st), vec4(.5, .5, 0, 1), low), wr = attribute('wr', 'vec4'), fld = attribute('fld', 'vec4');  // fld: thickness, ear, lip, -
  const act = dot(wr, u.wrinkle).clamp(0, 1.4).toVarying();
  const lip = W.b, rp = attribute('rp', 'vec3').toVarying(), fine = texture(tex.noise, st.mul(5.3)).b.mul(.55).add(texture(tex.noise, st.mul(13.1)).b.mul(.45)), evened = skinColour(u.tone.mul(.94), u.redness.mul(.34)), paint = paintFace(mu, { p: rp, mk: attribute('mk', 'vec4').toVarying(), lip, wet: fld.w, even: evened, fine });
  const hd = attribute('hd', 'float').toVarying();      // cm from the hairline, positive under the hair
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(float(1.9).div(u.tone.max(1).pow(.75))).add(.47).max(.05).mul(2).mul(u.tone).add(C.g.mul(u.freckles).mul(.9).mul(u.tone.mul(.5).add(.5))).add(u.sun.mul(wr.x.mul(.10).add(.05)));
    const pale = act.mul(.10), bl = A.g.sub(.42).mul(1.2).add(.42).max(0).mul(u.redness).add(u.flush.mul(A.g.sub(.25).max(0)).mul(1.1)).sub(pale).add(lip.mul(u.lipTint).mul(1.25)).max(0);
    const c = skinColour(mel.mul(float(1).sub(lip.mul(.25))).add(lip.mul(.34)), bl).toVar();
    // hair just under and at the surface: scalp, brows, stubble
    const root = C.b.mul(smoothstep(151.5, 156, attribute('rp', 'vec3').y.toVarying())).mul(mix(u.browShade.mul(.95).mul(smoothstep(-.8, -1.8, hd)), u.scalpHair.mul(smoothstep(-.1, 2, hd)), smoothstep(.85, .95, C.b))), hc = u.hairCol.mul(1.2).add(.012);
    c.assign(mix(c, c.mul(u.scalpDark).add(hc.mul(u.scalpDark.mul(2.5).add(.10))), root.mul(.9)));
    const s = C.r.mul(u.stubble); c.assign(mix(c, c.mul(vec3(.52, .56, .62)), C.r.min(.25).mul(4).mul(u.stubble).mul(.8)));
    c.assign(mix(c, hc, smoothstep(.10, .5, s).mul(.8)));
    c.mulAssign(mix(vec3(1), vec3(.12, .22, .24), fld.w.mul(.92)));      // wet lid margin and lash line
    c.assign(paint.colour(c)); c.mulAssign(smoothstep(.02, .42, N.b).mul(.85).add(.15));
    return vec4(mix(c, vec3(.5), stage.clay), 1);
  })();
  m.roughnessNode = steady(mix(paint.rough(A.b.mul(1.02).sub(u.oil.sub(1).mul(.12)).sub(lip.mul(u.wet).mul(.2)).add(C.b.mul(smoothstep(.85, .95, C.b)).mul(.28))), float(.6), stage.clay).clamp(.14, 1));
  m.normalNode = Fn(() => { const n = unp(N).mul(u.relief), w = unp(W).mul(act).mul(1.15), xy = n.add(w); return T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))); })();
  const ao = mix(float(1), N.b, .95); // the fold from the inner corner of the eye to the cheek is thin, dry skin: shining like the cheek it would look like a tear
  const mk = attribute('mk', 'vec4').toVarying(), trough = smoothstep(.34, .05, mk.y).mul(smoothstep(.06, .3, mk.x)).mul(smoothstep(2.1, 1.3, mk.x)).mul(smoothstep(.05, -.12, mk.w)); m.hl.spec = u.spec.mul(low.mul(.65).oneMinus()).mul(trough.mul(.8).oneMinus()).mul(paint.spark.add(paint.wetness.mul(.6)).mul(stage.clay.oneMinus()).add(1));
  m.aoNode = ao;
  m.hl.cavity = ao.mul(ao);
  // light through thin parts (ears, nostril wings): Beer-Lambert over the local thickness, red survives
  m.emissiveNode = null;
  const th = fld.x.mul(5).toVarying();
  const trans = (d, c) => { const L = cameraViewMatrix.mul(vec4(d, 0)).xyz, b = dot(normalViewGeometry, L).negate().add(.25).div(1.25).clamp(); return c.mul(b.mul(b)).mul(exp(th.negate().mul(vec3(1.5, 5.2, 8.5)))); };
  m.hl.extra = Fn(() => trans(stage.uKeyD, stage.uKeyC).add(trans(stage.uRimD, stage.uRimC)).mul(vec3(1.0, .42, .30)).mul(.42).mul(smoothstep(.15, .55, N.b)).mul(stage.clay.oneMinus()))();
  return dress(m, stage, bones, tex, w);
}

export function armMaterial(stage, bones, tex, u, w, mu, hand) {
  // Arm and body are two pieces with pictures of their own. The pictures agree where they meet, a few centimetres below the shoulder; near: from there on the arm takes over slowly
  const at = attribute('rp', 'vec3').toVarying(), near = smoothstep(1.2, 11, dot(vec3(T.abs(at.x), at.y, at.z).sub(vec3(24.85, 133.22, -2.42)), vec3(.727, -.681, .083))).oneMinus();
  const m = new SkinMaterial({ spec: u.spec.mul(mix(.7, .4, near)), cavity: float(1) }), st = uv(); m.positionNode = skinNode(bones);
  const A = texture(tex.aa, st), N = texture(tex.an, st), C = texture(tex.ac, st), nail = C.b, rise = hand.relief(at), bent = hand.bent, tight = bent.max(0), creased = bent.negate().max(0);       // skin that is stretched over a joint is smooth, pale and shiny; on the other side it folds
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(mix(float(1.5).div(u.tone.max(1).pow(.5)), float(1.9).div(u.tone.max(1).pow(.75)), near)).add(.47).max(.02).mul(2).mul(u.tone), vein = C.g.mul(u.veins).mul(tight.mul(.5).oneMinus()).mul(near.oneMinus()), bl = A.g.sub(mix(.40, .42, near)).mul(1.25).add(.42).max(0).mul(u.redness).mul(tight.mul(.30).oneMinus()).add(creased.mul(.10));
    const c = skinColour(mel, bl).toVar(); c.mulAssign(mix(vec3(1), vec3(.80, .93, .96), vein.mul(.55))); c.assign(mix(c, u.hairCol.mul(1.4).add(.02), C.r.mul(u.stubble.mul(.5).add(.25)).mul(near.oneMinus()).mul(.55)));
    c.assign(mix(c, c.mul(vec3(1.05, 1.02, 1.0)).add(vec3(.03, .02, .02)), nail)); c.assign(mix(c, mu.nailColor, polish(nail, mu))); c.mulAssign(mix(N.b.mul(.55).add(.45), smoothstep(.02, .42, N.b).mul(.85).add(.15), near).sub(creased.mul(N.b.oneMinus()).mul(.5))); c.mulAssign(rise.w.mul(.7).add(1)); return vec4(mix(c, vec3(.5), stage.clay), 1); })();
  m.roughnessNode = steady(mix(varnish(A.b.add(mix(.09, .17, near)).sub(tight.mul(.09)).sub(u.oil.sub(1).mul(.12)).sub(nail.mul(.12)), nail, mu), float(.6), stage.clay).clamp(.1, 1)); m.hl.spec = m.hl.spec.mul(polish(nail, mu).mul(mu.nailGloss).mul(1.2).add(1));
  m.normalNode = Fn(() => { const xy = unp(N).mul(mix(u.relief.mul(.75), u.relief.mul(.3).add(.5), near)).mul(tight.mul(.8).oneMinus()).mul(creased.mul(.9).add(1)), n = T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))).toVar(); return n.sub(rise.xyz.sub(n.mul(dot(n, rise.xyz)))).normalize(); })();
  const ao = mix(float(1), N.b, .85); m.aoNode = ao; m.hl.cavity = ao; return dress(m, stage, bones, tex, w);
}

export function bodyMaterial(stage, bones, tex, u, w, mu) {
  const m = new SkinMaterial({ spec: u.spec.mul(.4), cavity: float(1) }), st = uv(), y = attribute('rp', 'vec3').y.toVarying();
  const A = texture(tex.ba, st), N = texture(tex.bn, st), C = texture(tex.bc, st), nail = C.b.mul(smoothstep(60, 50, y));
  // Nipples: the pictures have them at one spot of the skin. They are taken from there and put where they belong on this body (Human.placeChest); the old spot becomes plain skin.
  // The numbers are how that corner of the pictures lies on the chest, per centimetre
  const at = attribute('rp', 'vec3').toVarying(), q = vec2(T.abs(at.x).sub(w.spot.x), at.y.sub(w.spot.y)).div(w.spot.z), there = vec2(q.x.mul(.004496).sub(q.y.mul(.001832)).add(.2939), q.x.mul(.000312).sub(q.y.mul(.007343)).add(.2450)), are = texture(tex.bc, there).b.mul(smoothstep(1.5, 2.1, T.length(q)).oneMinus()).mul(smoothstep(0, 3, at.z)).mul(w.chest), rise = unp(texture(tex.bn, there));
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(float(1.9).div(u.tone.max(1).pow(.75))).add(.47).max(.05).mul(2).mul(u.tone).add(C.g.mul(u.freckles).mul(.9).mul(u.tone.mul(.5).add(.5))).add(are.mul(u.tone.mul(.35).add(.35)));
    const bl = A.g.sub(.42).mul(1.2).add(.42).max(0).mul(u.redness).add(are.mul(.38)), c = skinColour(mel, bl).toVar();
    c.assign(mix(c, u.hairCol.mul(1.3).add(.02), C.r.mul(w.bodyHair).mul(.62))); c.assign(mix(c, c.mul(vec3(1.05, 1.02, 1.0)).add(vec3(.03, .02, .02)), nail)); c.assign(mix(c, mu.nailColor, polish(nail, mu)));
    c.mulAssign(smoothstep(.02, .42, N.b).mul(.85).add(.15)); return vec4(c, 1); })();
  m.roughnessNode = steady(mix(varnish(A.b.add(.03).sub(u.oil.sub(1).mul(.12)).sub(nail.mul(.10)), nail, mu), float(.6), stage.clay).clamp(.1, 1)); m.hl.spec = m.hl.spec.mul(polish(nail, mu).mul(mu.nailGloss).mul(1.2).add(1));
  m.normalNode = Fn(() => { const xy = mix(unp(N).mul(smoothstep(60, 70, y).mul(C.b.min(1)).oneMinus()), vec2(rise.x.mul(T.sign(at.x)), rise.y), smoothstep(.04, .4, are)).mul(u.relief.mul(.3).add(.5)); return T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))); })();
  const ao = mix(float(1), N.b, .9); m.aoNode = ao; m.hl.cavity = ao; return dress(m, stage, bones, tex, w);
}
