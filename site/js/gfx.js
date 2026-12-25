// Renderer, lights, environment, post chain (screen-space subsurface diffusion + film tone mapping),
// GPU skinning node and the custom skin / hair lighting models. Units are centimetres.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, uv, ivec2, int, textureLoad, normalLocal, positionLocal, mix, smoothstep, clamp,
  normalView, positionView, positionViewDirection, positionWorld, cameraViewMatrix, screenUV, mrt, output, pass, property, max, min, dot, normalize, exp, pow, abs, sin, cos, reflect } = T;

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
    const k = c.step(.5).oneMinus(); pSkin.assign(vec4(d.div(a).max(0).min(6), positionView.z.negate()).mul(k.oneMinus())); pAlb.assign(vec4(mix(a, vec3(1), k), 1)); outgoingLight.assign(spec.add(d.mul(k)).max(0).min(8));
  }
}
export class SkinMaterial extends THREE.MeshPhysicalNodeMaterial {
  constructor(o) { super(); this.hl = o; this.mrtNode = mrt({ skin: pSkin, alb: pAlb }); this.specularIntensity = .7; }
  setupLightingModel() { return new SkinLighting(this.hl); }
}
// Hair: Kajiya/Marschner style lobes along the strand tangent.
export class HairLighting extends THREE.LightingModel {
  constructor(o) { super(); this.o = o; }
  direct({ lightDirection: L, lightColor, reflectedLight }) {
    const { tangent: t, color: c, ao, rough, shift } = this.o, V = positionViewDirection;
    const tl = dot(t, L).clamp(-.999, .999), tv = dot(t, V).clamp(-.999, .999), sl = tl.mul(tl).oneMinus().max(0).sqrt(), sv = tv.mul(tv).oneMinus().max(0).sqrt();
    const lp = L.sub(t.mul(tl)).div(sl.max(.03)), vp = V.sub(t.mul(tv)).div(sv.max(.03)), cphi = dot(lp, vp).clamp(-1, 1);
    const th = tl.asin().add(tv.asin()).mul(.5);
    const g = (x, b) => exp(x.mul(x).div(b.mul(b).mul(-2))).div(b.mul(2.5066));
    const R = g(th.sub(shift.mul(-1).sub(.07)), rough).mul(cphi.mul(.5).add(.5).sqrt()).mul(.020);
    const TRT = g(th.sub(shift.add(.12)), rough.mul(1.9)).mul(pow(cphi.max(0), 2).mul(.8).add(.2)).mul(.45);
    const TT = g(th.add(.04), rough.mul(.8)).mul(exp(cphi.add(1).mul(-3.2))).mul(.55);
    const nl = dot(normalView, L).mul(.5).add(.5).clamp(), wrap = nl.mul(nl);
    const irr = lightColor.mul(ao);
    reflectedLight.directDiffuse.addAssign(irr.mul(c).mul(sl.mul(wrap)).mul(.20));
    reflectedLight.directSpecular.addAssign(irr.mul(vec3(R).add(c.sqrt().mul(c).mul(TRT)).mul(wrap.mul(.75).add(.25)).add(c.mul(TT))).mul(sl));
  }
  indirect(builder) {
    const { irradiance, radiance, iblIrradiance, reflectedLight } = builder.context, { color: c, ao } = this.o;
    reflectedLight.indirectDiffuse.addAssign(iblIrradiance.add(irradiance).mul(c).mul(ao).mul(.24));
    reflectedLight.indirectSpecular.addAssign(radiance.mul(ao).mul(.010));
  }
}
export class HairMaterial extends THREE.MeshPhysicalNodeMaterial {
  constructor(o) { super(); this.hl = o; this.roughnessNode = float(.55); }
  setupLightingModel() { return new HairLighting(this.hl); }
}

// soft shadows: 16 disc taps, each a bilinear hardware comparison
const softShadow = Fn(({ depthTexture, shadowCoord, shadow }) => {
  const px = T.reference('radius', 'float', shadow).div(T.reference('mapSize', 'vec2', shadow)), s = float(0).toVar();
  for (let i = 0; i < 16; i++) { const r = Math.sqrt((i + .5) / 16), f = i * 2.39996; s.addAssign(texture(depthTexture, shadowCoord.xy.add(vec2(Math.cos(f) * r, Math.sin(f) * r).mul(px))).compare(shadowCoord.z)); }
  return s.div(16);
});
// ---------------------------------------------------------------- stage
export const LIGHTS = {
  studio: { key: [[-150, 400, 260], 3.4, '#fff1e2'], rim: [[150, 400, -200], 2.6, '#dfe9ff'], env: 'studio', envI: .62, paper: ['#f7f7f7', '#f7f7f7'], shade: .5, exp: 1.0 },
  daylight: { key: [[210, 360, 190], 5.2, '#fff0d8'], rim: [[-220, 200, -200], 1.0, '#bcd6ff'], env: 'day', envI: 1.0, paper: ['#f1f5f8', '#f1f5f8'], shade: .55, exp: .82 },
  night: { key: [[-190, 250, 150], 1.9, '#9fbcff'], rim: [[160, 190, -190], 3.4, '#ff9a57'], env: 'night', envI: .42, paper: ['#171b23', '#171b23'], shade: .75, exp: 1.25 },
};
// the scene colour that comes out of the film curve as exactly this page colour, so that canvas and page are one sheet
function paper(hex, exposure, out) {
  const c = new THREE.Color(hex), f = x => x * (2.2 * x + .05) / (x * (2.1 * x + .62) + .14), inv = y => { let a = 0, b = 60; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (f(m) < y) a = m; else b = m; } return a; };
  const v = [c.r, c.g, c.b].map(inv), l = (v[0] * .2126 + v[1] * .7152 + v[2] * .0722); return out.setRGB(...v.map(x => Math.max(0, l + (x - l) / 1.04) / exposure));
}
function envScene(kind) {
  const s = new THREE.Scene(), box = (w, h, p, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  const dome = (top, mid, bot) => { const g = new THREE.SphereGeometry(50, 32, 24), n = g.attributes.position, col = new Float32Array(n.count * 3), a = new THREE.Color(top), b = new THREE.Color(mid), c = new THREE.Color(bot), o = new THREE.Color(); for (let i = 0; i < n.count; i++) { const y = n.getY(i) / 50; o.copy(b).lerp(y > 0 ? a : c, Math.min(1, Math.abs(y) * 2.2)); col.set([o.r, o.g, o.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); };
  if (kind === 'studio') { dome('#55585d', '#6f7276', '#3a3836'); box(16, 20, [-17, 17, 20], '#fff2e6', 9); box(10, 26, [27, 9, 8], '#dfe8ff', 2.6); box(30, 10, [0, 30, -4], '#ffffff', 3.2); box(5, 24, [20, 10, -24], '#e8f0ff', 7); }
  else if (kind === 'day') { dome('#5f93d8', '#cfe0ee', '#7d766a'); box(9, 9, [22, 34, 20], '#fff1d6', 26); box(40, 14, [-20, 18, 26], '#ffffff', 1.5); }
  else { dome('#0c1424', '#1a2436', '#0a0a0c'); box(9, 12, [-24, 18, 18], '#a9c4ff', 6); box(5, 9, [22, 12, -20], '#ff9a50', 14); box(3, 3, [12, 8, 26], '#ffc58a', 9); }
  return s;
}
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
    for (const l of [key, rim]) { l.castShadow = true; const c = l.shadow.camera; c.left = c.bottom = -110; c.right = c.top = 110; c.near = 50; c.far = 900; l.shadow.filterNode = softShadow; l.shadow.bias = -.0006; l.shadow.normalBias = .12; this.scene.add(l, l.target); }
    key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 3.6; rim.shadow.mapSize.set(1024, 1024); rim.shadow.radius = 2.4;
    // light directions for transmission (unshadowed), in world space
    this.uKeyD = uniform(new THREE.Vector3()); this.uKeyC = uniform(new THREE.Color()); this.uRimD = uniform(new THREE.Vector3()); this.uRimC = uniform(new THREE.Color());
    this.bgA = uniform(new THREE.Color()); this.bgB = uniform(new THREE.Color()); this.shade = uniform(.5);
    this.scene.backgroundNode = Fn(() => { const d = screenUV.sub(vec2(.5, .42)).mul(vec2(1.1, 1)); return vec4(mix(this.bgA, this.bgB, smoothstep(.05, .85, d.length())), 1); })();
    this.pmrem = new THREE.PMREMGenerator(r); this.envs = {};
    this.exposure = uniform(1); this.sssOn = uniform(1); this.sss = uniform(1);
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
    paper(L.paper[0], L.exp, this.bgA.value); paper(L.paper[1], L.exp, this.bgB.value); this.shade.value = L.shade; this.exposure.value = L.exp;
  }
  // keep the shadow frustum tight around the subject
  focus(x, y, z, half) {
    for (const l of [this.key, this.rim]) { const d = l === this.key ? this.uKeyD.value : this.uRimD.value; l.target.position.set(x, y, z); l.position.copy(d).multiplyScalar(420).add(l.target.position); const c = l.shadow.camera; if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); } }
  }
  post() {
    const r = this.renderer, sp = this.pass = pass(this.scene, this.camera, { samples: 4 });
    sp.setMRT(mrt({ output, skin: vec4(0), alb: vec4(0) }));
    const tO = sp.getTextureNode('output'), tS = sp.getTextureNode('skin'), tA = sp.getTextureNode('alb');
    const proj = this.uProj = uniform(1), asp = this.uAsp = uniform(1);
    // sum of Gaussians fitted to a skin diffusion profile; red travels furthest (cm)
    this.jitK = uniform(.9); const K = 9, E = 1.7, X = .62, wd = [.165, .092, .06];
    const blur = (src, dir, first) => Fn(() => {
      const c = src.sample(screenUV).toVar(), a = tA.sample(screenUV).a.toVar(), k = a.max(.02);
      const z = (first ? c.a.div(k) : c.a).toVar(), sum = (first ? c.rgb.div(k) : c.rgb).toVar(), w = vec3(1).toVar();
      const jit = T.interleavedGradientNoise(T.screenCoordinate.xy.add(first ? 0 : 31)).sub(.5).toVar();
      const st = dir.mul(proj.div(z.max(1)).mul(this.sss).mul(this.sssOn)).toVar();
      for (let i = 1; i <= K; i++) for (const s of [-1, 1]) {
        const m = X * (i / K) ** E, t = m * s, q = screenUV.add(st.mul(float(t).add(jit.mul(this.jitK).mul(1 * (m - X * ((i - 1) / K) ** E))))), o = src.sample(q).toVar(), oa = tA.sample(q).a.toVar(), ok = oa.max(.02), oz = first ? o.a.div(ok) : o.a;
        const dd = (m - X * ((i - 1) / K) ** E) / (X * (1 / K) ** E);          // sample spacing relative to the first ring
        const g = vec3(...wd.map(v => (.72 * Math.exp(-t * t / (2 * v * v)) + .28 * Math.exp(-t * t / (2 * (v * .33) ** 2))) * dd)).mul(oa).mul(exp(abs(oz.sub(z)).mul(-1.6)));
        sum.addAssign((first ? o.rgb.div(ok) : o.rgb).mul(g)); w.addAssign(g);
      }
      return vec4(sum.div(w).mul(T.step(.004, a)), z);
    })();
    const h = T.rtt(blur(tS, vec2(float(1).div(asp), 0), true), null, null, { type: THREE.HalfFloatType });
    const v = T.rtt(blur(h, vec2(0, 1), false), null, null, { type: THREE.HalfFloatType });
    const out = Fn(() => {
      const al = tA.sample(screenUV), base = tO.sample(screenUV).rgb;
      let c = base.add(v.sample(screenUV).rgb.mul(al.rgb)).mul(this.exposure).toVar();
      // film curve (fitted ACES, slightly softened); no vignette and no grain, the backdrop has to be exactly the page colour
      const a = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.04);
      const f = a.mul(a.mul(2.2).add(.05)).div(a.mul(a.mul(2.1).add(.62)).add(.14)).clamp();
            return vec4(f, 1);
    })();
    this.pipe = new THREE.RenderPipeline(r); this.pipe.outputNode = out;
  }
  resize(w, h, dpr) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.uAsp.value = w / h; }
  render() { this.uProj.value = .5 / Math.tan(this.camera.fov * Math.PI / 360); this.pipe.render(); }
}
export { THREE, T };
