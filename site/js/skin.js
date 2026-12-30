// Procedural skin: colour from melanin and blood, baked relief, expression wrinkles, transmission.
import { THREE, T, SkinMaterial, skinNode } from './gfx.js';
import { wearLift, wearLook } from './wear.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, uv, mix, smoothstep, exp, dot, normalize, normalView, positionView, positionViewDirection, cameraViewMatrix, normalViewGeometry } = T;
export async function loadTex(url, { srgb = false, repeat = false, aniso = 8 } = {}) {
  const b = await (await fetch(url)).blob(), im = await createImageBitmap(b, { imageOrientation: 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
export function skinUniforms() {
  return { lipColor: uniform(new THREE.Color()), cheekColor: uniform(new THREE.Color()), lidColor: uniform(new THREE.Color()), lineColor: uniform(new THREE.Color()),
    lips: uniform(0), blush: uniform(0), shadow: uniform(0), liner: uniform(0), highlight: uniform(0), tone: uniform(1.02), redness: uniform(1), freckles: uniform(.35), moles: uniform(1), stubble: uniform(.5), hairRoot: uniform(1), relief: uniform(1.5), oil: uniform(1), sun: uniform(.3), veins: uniform(.6), lipTint: uniform(.45),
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
const unp = t => t.xy.mul(2).sub(1);
export function headMaterial(stage, bones, tex, u, w) {
  const m = new SkinMaterial({ spec: u.spec, cavity: float(1) }), st = uv().mul(2);
  m.positionNode = skinNode(bones);
  const low = smoothstep(.980, .998, st.y), sb = vec2(uv().x, uv().y.sub(.46).mul(1400 / 2048 / .48));     // below the neck the body's maps take over
  const A = mix(texture(tex.a, st), texture(tex.ba, sb), low), N = mix(texture(tex.n, st), texture(tex.bn, sb), low), C = mix(texture(tex.c, st), vec4(0, texture(tex.bc, sb).g, 0, 1), low), W = mix(texture(tex.w, st), vec4(.5, .5, 0, 1), low), wr = attribute('wr', 'vec4'), fld = attribute('fld', 'vec4');  // fld: thickness, ear, lip, -
  const act = dot(wr, u.wrinkle).clamp(0, 1.4).toVarying();
  // In the reference face, so the pigments move with expressions and changes of identity.
  const lip = W.b, p = attribute('rp', 'vec3').toVarying(), x = p.x.abs(), y = p.y;
  const front = smoothstep(6, 10, p.z);
  const oval = (cx, cy, w, h, slope) => {
    const d = vec2(x.sub(cx).div(w), y.sub(cy).sub(x.sub(cx).mul(slope)).div(h));
    return smoothstep(1, 0, d.dot(d)).mul(front);
  };
  const cheek = oval(4.65, 159.4, 3.2, 2.1, .38).mul(u.blush);
  const shine = oval(4.6, 160.35, 2.2, .65, .25).add(oval(0, 160.8, .54, 2.1, 0)).mul(u.highlight);
  const lid = oval(3.6, 162.84, 2.2, 1.19, .08).mul(smoothstep(162.04,162.55,y)).mul(u.shadow);
  const edge = attribute('liner', 'float').toVarying().mul(u.liner);
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(float(1.9).div(u.tone.max(1).pow(.75))).add(.47).max(.05).mul(2).mul(u.tone).add(C.g.mul(u.freckles).mul(.9).mul(u.tone.mul(.5).add(.5))).add(u.sun.mul(wr.x.mul(.10).add(.05)));
    const pale = act.mul(.10), bl = A.g.sub(.42).mul(1.2).add(.42).max(0).mul(u.redness).add(u.flush.mul(A.g.sub(.25).max(0)).mul(1.1)).sub(pale).add(lip.mul(u.lipTint).mul(1.25)).max(0);
    const c = skinColour(mel.mul(float(1).sub(lip.mul(.25))).add(lip.mul(.34)), bl).toVar();
    // hair just under and at the surface: scalp, brows, stubble
    const root = C.b.mul(mix(u.browShade.mul(.95), u.scalpHair, smoothstep(.85, .95, C.b))), hc = u.hairCol.mul(1.2).add(.012);
    c.assign(mix(c, c.mul(u.scalpDark).add(hc.mul(u.scalpDark.mul(2).add(.19))), root.mul(.9)));
    const s = C.r.mul(u.stubble); c.assign(mix(c, c.mul(vec3(.52, .56, .62)), C.r.min(.25).mul(4).mul(u.stubble).mul(.8)));
    c.assign(mix(c, hc, smoothstep(.10, .5, s).mul(.8)));
    // Retain the skin's local tonal variation beneath the pigment.
    const pigment = (color, mask) => c.assign(mix(c, color.mul(c.g.mul(.55).add(.81)), mask.clamp(0,1)));
    pigment(u.cheekColor, cheek.mul(.5));
    pigment(u.lidColor, lid.mul(.89));
    pigment(u.lineColor, edge);
    pigment(u.lipColor, smoothstep(.07,.77,lip).mul(u.lips));
    c.addAssign(shine.mul(.055));
    c.mulAssign(smoothstep(.02, .42, N.b).mul(.85).add(.15));
    c.mulAssign(mix(vec3(1), vec3(.12, .22, .24), fld.w.mul(.92)));      // wet lid margin and lash line
    return vec4(mix(c, vec3(.5), stage.clay), 1);
  })();
  m.roughnessNode = mix(A.b.mul(1.02).sub(u.oil.sub(1).mul(.12)).sub(lip.mul(u.wet).mul(.38)).sub(shine.mul(.24)).add(C.b.mul(smoothstep(.85, .95, C.b)).mul(.28)), float(.6), stage.clay).clamp(.18, 1);
  m.normalNode = Fn(() => { const n = unp(N).mul(u.relief), w = unp(W).mul(act).mul(1.15), xy = n.add(w); return T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))); })();
  const ao = mix(float(1), N.b, .95); m.hl.spec = u.spec.mul(low.mul(.65).oneMinus());
  m.aoNode = ao;
  m.hl.cavity = ao.mul(ao);
  // light through thin parts (ears, nostril wings): Beer-Lambert over the local thickness, red survives
  m.emissiveNode = null;
  const th = fld.x.mul(5).toVarying();
  const trans = (d, c) => { const L = cameraViewMatrix.mul(vec4(d, 0)).xyz, b = dot(normalViewGeometry, L).negate().add(.25).div(1.25).clamp(); return c.mul(b.mul(b)).mul(exp(th.negate().mul(vec3(1.5, 5.2, 8.5)))); };
  m.hl.extra = Fn(() => trans(stage.uKeyD, stage.uKeyC).add(trans(stage.uRimD, stage.uRimC)).mul(vec3(1.0, .42, .30)).mul(.42).mul(smoothstep(.15, .55, N.b)).mul(stage.clay.oneMinus()))();
  return dress(m, stage, bones, tex, w);
}

export function armMaterial(stage, bones, tex, u, w) {
  const m = new SkinMaterial({ spec: u.spec.mul(.7), cavity: float(1) }), st = uv(); m.positionNode = skinNode(bones);
  const A = texture(tex.aa, st), N = texture(tex.an, st), C = texture(tex.ac, st), nail = C.b;
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(float(1.5).div(u.tone.max(1).pow(.5))).add(.47).max(.02).mul(2).mul(u.tone), vein = C.g.mul(u.veins), bl = A.g.sub(.40).mul(1.25).add(.42).max(0).mul(u.redness);
    const c = skinColour(mel, bl).toVar(); c.mulAssign(mix(vec3(1), vec3(.80, .93, .96), vein.mul(.55))); c.assign(mix(c, u.hairCol.mul(1.4).add(.02), C.r.mul(u.stubble.mul(.5).add(.25)).mul(.55)));
    c.assign(mix(c, c.mul(vec3(1.05, 1.02, 1.0)).add(vec3(.03, .02, .02)), nail)); c.mulAssign(N.b.mul(.55).add(.45)); return vec4(mix(c, vec3(.5), stage.clay), 1); })();
  m.roughnessNode = mix(A.b.add(.09).sub(u.oil.sub(1).mul(.12)).sub(nail.mul(.12)), float(.6), stage.clay).clamp(.2, 1);
  m.normalNode = Fn(() => { const xy = unp(N).mul(u.relief.mul(.75)); return T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))); })();
  const ao = mix(float(1), N.b, .85); m.aoNode = ao; m.hl.cavity = ao; return dress(m, stage, bones, tex, w);
}

export function bodyMaterial(stage, bones, tex, u, w) {
  const m = new SkinMaterial({ spec: u.spec.mul(.4), cavity: float(1) }), st = uv(), y = attribute('rp', 'vec3').y.toVarying();
  const A = texture(tex.ba, st), N = texture(tex.bn, st), C = texture(tex.bc, st), nail = C.b.mul(smoothstep(60, 50, y)), are = C.b.mul(smoothstep(60, 70, y)).mul(w.chest);
  m.colorNode = Fn(() => {
    const mel = A.r.sub(.47).mul(float(1.9).div(u.tone.max(1).pow(.75))).add(.47).max(.05).mul(2).mul(u.tone).add(C.g.mul(u.freckles).mul(.9).mul(u.tone.mul(.5).add(.5))).add(are.mul(u.tone.mul(.35).add(.35)));
    const bl = A.g.sub(.42).mul(1.2).add(.42).max(0).mul(u.redness).add(are.mul(.38)), c = skinColour(mel, bl).toVar();
    c.assign(mix(c, u.hairCol.mul(1.3).add(.02), C.r.mul(w.bodyHair).mul(.62))); c.assign(mix(c, c.mul(vec3(1.05, 1.02, 1.0)).add(vec3(.03, .02, .02)), nail));
    c.mulAssign(smoothstep(.02, .42, N.b).mul(.85).add(.15)); return vec4(c, 1); })();
  m.roughnessNode = mix(A.b.add(.03).sub(u.oil.sub(1).mul(.12)).sub(nail.mul(.10)), float(.6), stage.clay).clamp(.2, 1);
  m.normalNode = Fn(() => { const xy = unp(N).mul(u.relief.mul(.3).add(.5)).mul(mix(float(1), w.chest, smoothstep(60, 70, y).mul(C.b.min(1)))); return T.normalMap(vec3(xy.mul(.5).add(.5), xy.dot(xy).oneMinus().max(.05).sqrt().mul(.5).add(.5))); })();
  const ao = mix(float(1), N.b, .9); m.aoNode = ao; m.hl.cavity = ao; return dress(m, stage, bones, tex, w);
}

// Upper lash line from the actual rim vertices. Only computed at asset load.
export function lashMask({ pos, rimL, rimR }) {
  const mask = new Float32Array(pos.length / 3);
  for (const rim of [rimL,rimR]) {
    const upper = rim.slice(Math.floor(rim.length * .46));
    for (let i=0; i<pos.length; i+=3) {
      if (pos[i+1]<162 || pos[i+1]>163.2 || pos[i+2]<10) continue;
      let d = 1;
      for (const v of upper) {
        const j = v*3;
        if (pos[i+1] < pos[j+1]-.04) continue;
        d = Math.min(d, (pos[i]-pos[j])**2 + (pos[i+1]-pos[j+1])**2 + (pos[i+2]-pos[j+2])**2);
      }
      mask[i/3] = Math.max(mask[i/3], Math.exp(-d/.024));
    }
  }
  return mask;
}
