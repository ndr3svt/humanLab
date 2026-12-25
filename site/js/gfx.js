// Renderer, lights, environment, post chain (screen-space subsurface diffusion + film tone mapping),
// GPU skinning node and the custom skin / hair lighting models. Units are centimetres.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, uv, ivec2, int, textureLoad, normalLocal, positionLocal, mix, smoothstep, clamp,
  normalView, positionView, positionViewDirection, positionWorld, cameraViewMatrix, screenUV, mrt, output, pass, property, max, min, dot, normalize, exp, pow, abs, sin, cos, cross, reflect } = T;

export const pSkin = property('vec4', 'hlSkin'), pAlb = property('vec4', 'hlAlb');

// ---------------------------------------------------------------- skinning
export class BoneTexture {
  constructor(n = 128) {
    this.data = new Float32Array(n * 12); this.tex = new THREE.DataTexture(this.data, 3, n, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
  }
  set(b) { this.data.set(b.subarray ? b.subarray(0, this.data.length) : b); this.tex.needsUpdate = true; }
}
export function skinNode(boneTex, offset = null) {
  return Fn(() => {
    const si = attribute('si', 'uvec4').toVar(), sw = attribute('sw', 'vec4').toVar();
    const row = r => {
      const f = c => textureLoad(boneTex.tex, ivec2(int(r), int(si[c]))).mul(sw[c]);
      return f('x').add(f('y')).add(f('z')).add(f('w')).toVar();
    };
    const a = row(0), b = row(1), c = row(2), n = normalLocal.toVar(), p = (offset ? positionLocal.add(offset.isLift ? n.mul(offset.node) : offset) : positionLocal).toVar();
    normalLocal.assign(normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n))));
    const P = vec4(p, 1); return vec3(dot(a, P), dot(b, P), dot(c, P));
  })();
}
// ---------------------------------------------------------------- lighting models
// Skin: diffuse goes to its own buffer (blurred later per colour channel); two GGX lobes for the oil layer.
export class SkinLighting extends THREE.PhysicalLightingModel {
  constructor(o) { super(); this.o = o; }
  direct({ lightDirection, lightColor, reflectedLight }) {
    const r = T.roughness, nl = dot(normalView, lightDirection), irr = nl.clamp().mul(lightColor).toVar();
    // slight wrap in red where the surface is thin
    reflectedLight.directDiffuse.addAssign(irr.mul(T.diffuseColor.rgb).mul(1 / Math.PI));
    const f0 = vec3(.028), l1 = T.BRDF_GGX({ lightDirection, f0, f90: float(1), roughness: r }), l2 = T.BRDF_GGX({ lightDirection, f0, f90: float(1), roughness: r.mul(r).mul(.55).max(.04) });
    reflectedLight.directSpecular.addAssign(irr.mul(mix(l1, l2, .22)).mul(this.o.spec));
  }
  finish({ context }) {
    const { reflectedLight, outgoingLight } = context, d = this.o.extra ? reflectedLight.directDiffuse.add(reflectedLight.indirectDiffuse).add(this.o.extra) : reflectedLight.directDiffuse.add(reflectedLight.indirectDiffuse);
    const a = T.diffuseColor.rgb.max(.002).sqrt();
    const c = this.o.cloth, spec = reflectedLight.directSpecular.add(reflectedLight.indirectSpecular.mul(this.o.cavity));
    if (!c) { pSkin.assign(vec4(d.div(a).max(0).min(6), positionView.z.negate())); pAlb.assign(vec4(a, 1)); outgoingLight.assign(spec.max(0).min(8)); return; }
    // fitted clothes share the skin's mesh but must not glow like skin: they skip the blur
    const k = c.step(.5).oneMinus(); pSkin.assign(vec4(d.div(a).max(0).min(6).mul(k.oneMinus()), positionView.z.negate())); pAlb.assign(vec4(mix(a, vec3(1), k), 1)); outgoingLight.assign(spec.add(d.mul(k)).max(0).min(8));
  }
}
export class SkinMaterial extends THREE.MeshPhysicalNodeMaterial {
  constructor(o) { super(); this.hl = o; this.mrtNode = mrt({ skin: pSkin, alb: pAlb }); this.specularIntensity = .7; }
  setupLightingModel() { return new SkinLighting(this.hl); }
}
// Hair as a coloured glass fibre: light mirrored off its surface (R), through it (TT) and off its far side (TRT), after Marschner et al. 2003
// with the short approximations of Karis (Physically Based Shading course, 2016). Light that wanders from hair to hair is a soft wrap.
// many: how much light is passed on between hairs (a brow has little of it). open: how much of the sky each point sees through the rest of the hair, as a direction (xyz, view space) and a mean (w)
// the colour of light that went through many hairs: brighter than one hair, but not another hue
const paler = c => mix(pow(c, vec3(.72)), c.mul(pow(dot(c, vec3(.2126, .7152, .0722)).max(1e-4), -.28)), .7).mul(1.4);
export class HairLighting extends THREE.LightingModel {
  constructor(o) { super(); this.o = o; }
  direct({ lightDirection: L, lightColor, reflectedLight }) {
    const { tangent: t, color: c, rough: b, shift } = this.o, V = positionViewDirection, sl = dot(t, L).clamp(-1, 1).toVar(), sv = dot(t, V).clamp(-1, 1).toVar(), cl = sl.mul(sl).oneMinus().max(0).sqrt(), cv = sv.mul(sv).oneMinus().max(0).sqrt(), cd = cos(sv.asin().sub(sl.asin()).abs().mul(.5)).max(.1).toVar();
    const lp = L.sub(t.mul(sl)), vp = V.sub(t.mul(sv)), cp = dot(lp, vp).div(cl.mul(cv).max(.02)).clamp(-1, 1).toVar(), ch = cp.mul(.5).add(.5).max(0).sqrt().toVar(), F = x => pow(x.oneMinus().clamp(), 5).mul(.954).add(.046), g = (w, x) => exp(x.mul(x).div(w.mul(w).mul(-2))).div(w.mul(2.5066)), S = sl.add(sv).add(shift), B = b.mul(b).add(.02).toVar();
    const vis = this.visible(L), n1 = float(1.19).div(cd).add(cd.mul(.36)).reciprocal(), h = ch.mul(n1.mul(cp.mul(-.8).add(.6)).add(1)).toVar(), ft = F(cd.mul(h.mul(h).oneMinus().clamp().sqrt())).oneMinus(), fr = F(cd.mul(.5)), tint = p => pow(c.max(1e-4), vec3(p));
    const R = g(B.mul(1.414).mul(ch).max(.02), S.add(.07)).mul(ch).mul(.25).mul(F(dot(V, L).mul(.5).add(.5).max(0).sqrt()));
    const TT = tint(h.mul(n1).pow(2).oneMinus().clamp().sqrt().mul(.5).div(cd)).mul(g(B.mul(.5).add(.02), S.sub(.035)).mul(ft.mul(ft)).mul(exp(cp.mul(-3.65).sub(3.98))));
    const TRT = tint(float(.8).div(cd)).mul(g(B.mul(2), S.sub(.14)).mul(fr.oneMinus().pow(2).mul(fr)).mul(exp(cp.mul(17).sub(16.78))));
    const irr = lightColor.mul(cl).toVar(), fake = normalize(V.sub(t.mul(sv))), wrap = dot(fake, L).add(1).mul(.25).clamp(), lum = dot(c, vec3(.2126, .7152, .0722)).max(1e-4);
    reflectedLight.directSpecular.addAssign(irr.mul(vis).mul(TT.add(TRT).add(vec3(R)))); const soft = mix(c, paler(c), this.o.many ?? 1); reflectedLight.directDiffuse.addAssign(lightColor.mul(soft).mul(pow(c.div(lum), vec3(vis.oneMinus().mul(.8)))).mul(mix(wrap, cl, .33)).mul(vis.mul(vis.mul(.6).add(.4))).mul(.24));
  }
  visible(L) { const o = this.o.open; return o ? pow(o.w.add(dot(o.xyz, L)).clamp(), 1.25).toVar() : this.o.ao; }
  indirect(builder) {
    const { irradiance, radiance, iblIrradiance, reflectedLight } = builder.context, { color: c, open } = this.o, ao = open ? open.w.mul(.85).add(.15) : this.o.ao;
    reflectedLight.indirectDiffuse.addAssign(iblIrradiance.add(irradiance).mul(mix(c, paler(c), this.o.many ?? 1)).mul(ao).mul(.15)); reflectedLight.indirectSpecular.addAssign(radiance.mul(ao).mul(c.sqrt().mul(.13).add(.014)));
  }
}
export class HairMaterial extends THREE.MeshPhysicalNodeMaterial {
  constructor(o) { super(); this.hl = o; this.roughnessNode = float(.55); this.mrtNode = mrt({ skin: vec4(0, 0, 0, positionView.z.negate()), alb: vec4(0) }); }
  setupLightingModel() { return new HairLighting(this.hl); }
}

// Shadows of a light with a real size (percentage-closer soft shadows, Fernando 2005): first the distance to what is in the way, then a
// blur that grows with it. A lash throws a crisp line, a chin a soft one. The turning pattern of taps leaves a fine grain, which the skin
// diffusion and the weave of the cloth swallow. area: tangent of the light's half angle, seen from the subject
const RANGE = 850, disc = (n, k) => { const r = Math.sqrt((k + .5) / n), f = k * 2.39996; return [Math.cos(f) * r, Math.sin(f) * r, r]; };
const areaShadow = (stage, area, look, soft) => Fn(({ depthTexture, shadowCoord }) => {
  depthTexture.compareFunction = null; depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
  const turn = T.interleavedGradientNoise(T.screenCoordinate.xy).mul(6.2832).toVar(), c = cos(turn).toVar(), s = sin(turn).toVar(), uvcm = float(.5).div(stage.uHalf).toVar(), z = shadowCoord.z.mul(RANGE).toVar(), at = ([x, y], r) => texture(depthTexture, shadowCoord.xy.add(vec2(c.mul(x).sub(s.mul(y)), s.mul(x).add(c.mul(y))).mul(r).mul(uvcm))).r.mul(RANGE);
  const R = area.mul(14).clamp(.7, 3.2).toVar(), sum = float(0).toVar(), n = float(0).toVar();
  for (let k = 0; k < look; k++) { const t = disc(look, k), d = at(t, R).toVar(), hit = T.step(d, z.sub(float(.12).add(R.mul(t[2] * .55)))); sum.addAssign(d.mul(hit)); n.addAssign(hit); }
  const pen = z.sub(sum.div(n.max(1))).mul(area).mul(1.6).clamp(.10, 5).toVar(), lit = float(0).toVar();
  for (let k = 0; k < soft; k++) { const t = disc(soft, k); lit.addAssign(T.step(z.sub(float(.08).add(pen.mul(t[2] * .5))), at(t, pen))); }
  return n.greaterThan(0).select(lit.div(soft), float(1));
});
// ---------------------------------------------------------------- stage
// key and rim: position, strength, colour, size of the light; env: the room it stands in; paper: colour of the page
export const LIGHTS = {
  studio: { key: [[-190, 330, 300], 2.35, '#fff3e6', .105], rim: [[210, 330, -230], 1.5, '#eaf1ff', .08], env: 'studio', envI: .82, paper: '#f7f7f7', shade: .42, exp: 1.0 },
  window: { key: [[-420, 170, 150], 3.1, '#f6f8ff', .20], rim: [[260, 240, -200], .7, '#ffeedd', .10], env: 'window', envI: .62, paper: '#f3f2ef', shade: .42, exp: 1.02 },
  daylight: { key: [[210, 360, 190], 4.1, '#fff1dc', .03], rim: [[-220, 200, -200], .9, '#c4dbff', .10], env: 'day', envI: .92, paper: '#f1f5f8', shade: .5, exp: .86 },
  golden: { key: [[330, 130, 70], 4.4, '#ffbd80', .04], rim: [[-250, 210, -200], 1.5, '#ffc793', .10], env: 'golden', envI: .98, paper: '#f8efe4', shade: .42, exp: 1.0 },
  night: { key: [[-190, 250, 170], 3.0, '#a8c2ff', .08], rim: [[160, 190, -190], 3.6, '#ff9a57', .05], env: 'night', envI: .85, paper: '#171b23', shade: .75, exp: 1.3 },
};
function envScene(kind) {
  const s = new THREE.Scene(), box = (w, h, p, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  const dome = (top, mid, bot) => { const g = new THREE.SphereGeometry(50, 32, 24), n = g.attributes.position, col = new Float32Array(n.count * 3), a = new THREE.Color(top), b = new THREE.Color(mid), c = new THREE.Color(bot), o = new THREE.Color(); for (let i = 0; i < n.count; i++) { const y = n.getY(i) / 50; o.copy(b).lerp(y > 0 ? a : c, Math.min(1, Math.abs(y) * 2.2)); col.set([o.r, o.g, o.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); };
  // a white room: large soft boxes, and a floor that throws light back up under the chin
  if (kind === 'studio') { dome('#c9ccd0', '#a9abae', '#b5b1ab'); box(20, 26, [-22, 18, 19], '#fff6ec', 5.2); box(12, 26, [27, 8, 10], '#eaf1ff', 1.9); box(34, 14, [0, 32, 2], '#ffffff', 2.6); box(6, 26, [20, 12, -24], '#eef4ff', 5.5); box(5, 20, [-24, 8, -20], '#ffffff', 1.8); }
  else if (kind === 'window') { dome('#8b8e93', '#77797c', '#8a857d'); for (const y of [2, 15]) for (const z of [-1, 11]) box(10.5, 11.5, [-31, y, z], '#f2f7ff', 10); box(16, 26, [30, 6, 6], '#fff3e4', .85); }
  else if (kind === 'day') { dome('#6fa2e2', '#d9e6f0', '#a39c8f'); box(9, 9, [22, 34, 20], '#fff1d6', 18); box(40, 14, [-20, 18, 26], '#ffffff', 1.5); }
  else if (kind === 'golden') { dome('#6f8fc4', '#ffcf9a', '#a8927c'); box(12, 9, [30, 8, -16], '#ffb469', 20); box(30, 24, [-22, 14, 22], '#c3d4ff', 1.3); }
  else { dome('#0f1829', '#1f2b40', '#101116'); box(10, 14, [-24, 18, 18], '#a9c4ff', 6); box(5, 9, [22, 12, -20], '#ff9a50', 14); box(3, 3, [12, 8, 26], '#ffc58a', 9); }
  return s;
}
// Film: a toe that keeps some light in the shadows, a long shoulder, and colours that pale as they get bright, as they do on a negative
const film = Fn(([c0]) => { const c = c0.max(0).toVar(), l = dot(c, vec3(.2126, .7152, .0722)).toVar(), f = x => x.mul(x.mul(1.72).add(.115)).div(x.mul(x.mul(1.66).add(.70)).add(.155)), whole = c.mul(f(l).div(l.max(1e-4))), each = f(c), m = mix(whole, each, .72), g = dot(m, vec3(.2126, .7152, .0722)); return mix(m, vec3(g), smoothstep(.72, 1.1, g).mul(.35)).clamp(0, 1); });
export class Stage {
  constructor(canvas, opt = {}) {
    this.canvas = canvas; this.opt = opt;
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: !!opt.webgl, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(26, 1, 8, 2500);
    this.clay = uniform(0);
  }
  async init() {
    const r = this.renderer; await r.init();
    this.backend = r.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
    const key = this.key = new THREE.DirectionalLight(0xffffff, 3), rim = this.rim = new THREE.DirectionalLight(0xffffff, 2);
    this.uHalf = uniform(110); this.area = { key: uniform(.1), rim: uniform(.1) };
    for (const l of [key, rim]) { l.castShadow = true; const c = l.shadow.camera; c.left = c.bottom = -110; c.right = c.top = 110; c.near = 50; c.far = 50 + RANGE; l.shadow.bias = 0; l.shadow.normalBias = .10; c.layers.enable(1); this.scene.add(l, l.target); }
    key.shadow.filterNode = areaShadow(this, this.area.key, 10, 16); rim.shadow.filterNode = areaShadow(this, this.area.rim, 6, 9); key.shadow.mapSize.set(2048, 2048); rim.shadow.mapSize.set(1024, 1024);
    // light directions for transmission (unshadowed), in world space
    this.uKeyD = uniform(new THREE.Vector3()); this.uKeyC = uniform(new THREE.Color()); this.uRimD = uniform(new THREE.Vector3()); this.uRimC = uniform(new THREE.Color());
    this.page = uniform(new THREE.Color()); this.shade = uniform(.5); this.scene.background = null; r.setClearColor(0x000000, 0);
    this.pmrem = new THREE.PMREMGenerator(r); this.envs = {};
    this.reach = uniform(13); this.exposure = uniform(1); this.sssOn = uniform(1); this.sss = uniform(1);
    this.post(); this.light('studio');
  }
  light(name) {
    const L = LIGHTS[name] || LIGHTS.studio; this.lightName = name;
    const set = (l, d) => { l.position.set(...d[0]); l.intensity = d[1]; l.color.set(d[2]); };
    set(this.key, L.key); set(this.rim, L.rim);
    this.uKeyD.value.copy(this.key.position).normalize(); this.uRimD.value.copy(this.rim.position).normalize();
    this.uKeyC.value.copy(this.key.color).multiplyScalar(L.key[1]); this.uRimC.value.copy(this.rim.color).multiplyScalar(L.rim[1]);
    this.envs[L.env] ||= this.pmrem.fromScene(envScene(L.env), .02).texture;
    this.scene.environment = this.envs[L.env]; this.scene.environmentIntensity = L.envI;
    this.area.key.value = L.key[3]; this.area.rim.value = L.rim[3]; this.page.value.set(L.paper); this.shade.value = L.shade; this.exposure.value = L.exp;
  }
  // keep the shadow frustum tight around the subject
  focus(x, y, z, half) {
    this.uHalf.value = half; this.reach.value = half < 60 ? 5.5 : 13;
    for (const l of [this.key, this.rim]) { const d = l === this.key ? this.uKeyD.value : this.uRimD.value; l.target.position.set(x, y, z); l.position.copy(d).multiplyScalar(420).add(l.target.position); const c = l.shadow.camera; if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); } }
  }
  post() {
    const r = this.renderer, sp = this.pass = pass(this.scene, this.camera, { samples: 4 }), proj = this.uProj = uniform(1), asp = this.uAsp = uniform(1);
    // Highlights are squeezed before the four samples of a pixel are averaged and opened again afterwards, so that bright edges stay smooth.
    // skin.a carries the distance of everything opaque; alb.a says how much of the pixel is skin; cover how much is covered at all (the alpha
    // of hair is spent on its own coverage, and glass and shadows blend without covering)
    const squeeze = c => c.div(max(c.r, max(c.g, c.b)).add(1)), open = c => c.div(max(c.r, max(c.g, c.b)).oneMinus().max(.02));
    sp.setMRT(mrt({ output: vec4(squeeze(output.rgb.max(0).min(24)), output.a), skin: vec4(0, 0, 0, positionView.z.negate()), alb: vec4(0), cover: vec4(1) }));
    const tO = sp.getTextureNode('output'), tS = sp.getTextureNode('skin'), tA = sp.getTextureNode('alb'), tC = sp.getTextureNode('cover'); for (const [k, f] of [['alb', THREE.RGBAFormat], ['cover', THREE.RedFormat]]) { const x = sp.getTexture(k); x.type = THREE.UnsignedByteType; x.format = f; }
    const covered = q => max(tO.sample(q).a, tC.sample(q).r);
    // light that enters skin comes out again a little further on: a sum of Gaussians, red travels furthest (cm)
    this.jitK = uniform(.9); const K = 9, E = 1.7, X = .62, wd = [.165, .092, .06];
    const blur = (src, dir, first) => Fn(() => {
      const c = src.sample(screenUV).toVar(), a = tA.sample(screenUV).a.toVar(), k = a.max(.02), cov = o => covered(o).max(.02);
      const z = (first ? c.a.div(cov(screenUV)) : c.a).toVar(), sum = (first ? c.rgb.div(k) : c.rgb).toVar(), w = vec3(1).toVar();
      const jit = T.interleavedGradientNoise(T.screenCoordinate.xy.add(first ? 0 : 31)).sub(.5).toVar();
      const st = dir.mul(proj.div(z.max(1)).mul(this.sss).mul(this.sssOn)).toVar();
      for (let i = 1; i <= K; i++) for (const s of [-1, 1]) {
        const m = X * (i / K) ** E, t = m * s, q = screenUV.add(st.mul(float(t).add(jit.mul(this.jitK).mul(1 * (m - X * ((i - 1) / K) ** E))))), o = src.sample(q).toVar(), oa = tA.sample(q).a.toVar(), ok = oa.max(.02), oz = first ? o.a.div(cov(q)) : o.a;
        const dd = (m - X * ((i - 1) / K) ** E) / (X * (1 / K) ** E);          // sample spacing relative to the first ring
        const g = vec3(...wd.map(v => (.72 * Math.exp(-t * t / (2 * v * v)) + .28 * Math.exp(-t * t / (2 * (v * .33) ** 2))) * dd)).mul(oa).mul(exp(abs(oz.sub(z)).mul(-1.6)));
        sum.addAssign((first ? o.rgb.div(ok) : o.rgb).mul(g)); w.addAssign(g);
      }
      return vec4(sum.div(w).mul(T.step(.004, a)), z);
    })();
    const half = { type: THREE.HalfFloatType }, h = T.rtt(blur(tS, vec2(float(1).div(asp), 0), true), null, null, half), v = T.rtt(blur(h, vec2(0, 1), false), null, null, half);
    // contact shade: how much of the space right in front of a surface is taken (scalable ambient obscurance), at half the resolution
    const zAt = q => { const o = covered(q).toVar(); return tS.sample(q).a.div(o.max(.02)).add(T.step(o, .3).mul(5000)); }, eye = (q, z) => vec3(q.x.mul(2).sub(1).mul(asp), q.y.oneMinus().mul(2).sub(1), 0).mul(z).div(proj.mul(2)).add(vec3(0, 0, z.negate()));
    this.shadeK = uniform(1); const AN = 11;
    const ao = Fn(() => {
      const q = screenUV, z = zAt(q).toVar(), P = eye(q, z).toVar(), px = vec2(1).div(T.screenSize), dx = vec2(px.x, 0), dy = vec2(0, px.y), side = d => { const a = eye(q.add(d), zAt(q.add(d))).sub(P).toVar(), b = P.sub(eye(q.sub(d), zAt(q.sub(d)))).toVar(); return T.select(a.z.abs().lessThan(b.z.abs()), a, b); };
      const n = normalize(cross(side(dx), side(dy).negate())).toVar(), turn = T.interleavedGradientNoise(T.screenCoordinate.xy).mul(6.2832).toVar(), rad = this.reach.mul(proj).div(z).toVar(), sum = float(0).toVar();
      for (let i = 0; i < AN; i++) { const t = (i + .5) / AN, f = turn.add(i * 2.39996 * 1.7), o = q.add(vec2(cos(f).div(asp), sin(f)).mul(rad).mul(t)), d = eye(o, zAt(o)).sub(P).toVar(), l = dot(d, d).toVar(), k = float(1).sub(l.div(this.reach.mul(this.reach))).max(0); sum.addAssign(k.mul(k).mul(k).mul(dot(d, n).sub(z.mul(.0009).add(.05)).max(0)).div(l.sqrt().mul(.5).add(.35)).mul(l.sqrt().max(.6).reciprocal())); }
      return vec4(float(1).sub(sum.mul(2.6 / AN * 1.9)).clamp(0, 1), z, 0, 1); })();
    const aoT = T.rtt(ao, null, null, half); aoT._resolutionScale = .5;
    const calm = Fn(() => { const q = screenUV, c = aoT.sample(q).toVar(), px = vec2(1).div(T.screenSize), s = c.x.toVar(), w = float(1).toVar(); for (let x = -2; x <= 1; x++) for (let y = -2; y <= 1; y++) { const o = aoT.sample(q.add(vec2(x + .5, y + .5).mul(px))).toVar(), g = exp(abs(o.y.sub(c.y)).mul(-1.1)); s.addAssign(o.x.mul(g)); w.addAssign(g); } return vec4(s.div(w), c.y, 0, 1); })();
    const aoB = T.rtt(calm, null, null, half); aoB._resolutionScale = .5;
    const out = Fn(() => {
      const al = tA.sample(screenUV).toVar(), o = tO.sample(screenUV).toVar(), a = covered(screenUV).toVar(), k = a.max(.004), c = open(o.rgb.div(k)).add(v.sample(screenUV).rgb.mul(al.rgb).div(k)).toVar();
      // where skin shades skin, the shade is warm: light goes round inside before it comes back
      const s = mix(float(1), aoB.sample(screenUV).x, this.shadeK.mul(.85)).toVar(), sk = al.a.div(k).clamp(); c.mulAssign(mix(vec3(s), vec3(pow(s, float(.72)), s, pow(s, float(1.06))), sk)); c.mulAssign(this.exposure);
      return vec4(mix(this.page, film(c), a), 1);
    })();
    this.pipe = new THREE.RenderPipeline(r); this.pipe.outputNode = out;
  }
  resize(w, h, dpr) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.uAsp.value = w / h; }
  render() { this.uProj.value = .5 / Math.tan(this.camera.fov * Math.PI / 360); this.pipe.render(); }
}
export { THREE, T };
