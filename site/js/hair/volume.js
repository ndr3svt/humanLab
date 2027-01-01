// The hair as a cloud. Every frame a part of the strands is poured into a box of small cells around the head, and from there light is followed towards
// both lamps and to all sides. One look into the box then tells any point, on a hair, on the skin or on a collar, how much of a lamp it still sees
// through the hair. The box turns with the head and lies in a flat picture, slice beside slice, because that is what every graphics card can draw into.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, texture, mix, floor, fract, min, max, exp, abs, clamp } = T;
const N = [64, 96, 64], TX = 8, TY = 8, W = N[0] * TX, H = N[1] * TY, n3 = vec3(...N);
export class HairVolume {
  constructor(stage) {
    this.stage = stage; const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false };
    this.dense = new THREE.RenderTarget(W, H, { ...o, format: THREE.RedFormat }); this.light = new THREE.RenderTarget(W, H, { ...o, format: THREE.RGBAFormat });
    this.lo = uniform(new THREE.Vector3()); this.size = uniform(new THREE.Vector3(30, 40, 30)); this.home = uniform(new THREE.Matrix4()); this.key = uniform(new THREE.Vector3()); this.rim = uniform(new THREE.Vector3()); this.on = uniform(0);      // home: from the world into the head's space, where the box is
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.m = new THREE.Matrix4(); this.v = new THREE.Vector3();
    const m = new THREE.NodeMaterial(); m.fragmentNode = this.spread(); this.quad = new THREE.QuadMesh(m);
  }
  // a picture of the box at a place in it (0..1), smoothly between the slices too
  look(tex, q, lod) { const g = q.mul(n3).toVar(), z = clamp(g.z.sub(.5), 0, N[2] - 1.001).toVar(), s = floor(z).toVar(), f = z.sub(s), xy = clamp(g.xy, vec2(.5, .5), vec2(N[0] - .5, N[1] - .5)).toVar(), at = k => { const t = texture(tex, vec2(k.mod(TX), floor(k.div(TX))).mul(vec2(N[0], N[1])).add(xy).div(vec2(W, H))); return lod ? t.level(0) : t; }; return mix(at(s), at(s.add(1)), f); }
  // from every cell towards the lamps, then to eight sides: how much gets through (key lamp, rim lamp, room), and how much hair is here
  spread() {
    return Fn(() => {
      const px = T.screenCoordinate.xy.floor().toVar(), tile = floor(px.div(vec2(N[0], N[1]))), p = vec3(px.sub(tile.mul(vec2(N[0], N[1]))).add(.5), tile.y.mul(TX).add(tile.x).add(.5)).div(n3).toVar(), inv = vec3(1).div(this.size).toVar();
      const hair = (d, t) => { const q = p.add(d.mul(t)).toVar(), I = q.sub(.5).abs(), inside = T.step(max(I.x, max(I.y, I.z)), .5); return this.look(this.dense.texture, q, true).r.mul(inside); };
      const way = (dir, steps) => { const d = dir.mul(inv).toVar(), sum = float(0).toVar(); let a = steps[0]; for (let i = 1; i < steps.length; i++) { const b = steps[i]; sum.addAssign(hair(d, (a + b) / 2).mul(b - a)); a = b; } return sum; };
      const lamp = d => exp(way(d, [.22, .6, 1.05, 1.6, 2.3, 3.2, 4.4, 6, 8.2, 11]).mul(-.62)), side = [];
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) side.push(exp(way(vec3(x, y * .8, z).mul(.61), [.2, 1, 2.3, 4.5]).mul(-.55)));
      return vec4(lamp(this.key), lamp(this.rim), side.reduce((a, b) => a.add(b)).div(8), hair(vec3(0), 0));
    })();
  }
  // strands: what is poured in. Every sample point of a strand becomes two little squares, one in each of the slices it lies between
  fill(strands) {
    if (this.pour) { this.scene.remove(this.pour); this.pour.geometry.dispose(); this.pour.material.dispose(); this.pour = null; } this.on.value = strands ? 1 : 0; this.strands = strands; if (!strands) return; const g = strands.g, K1 = g.seg + 1, P = [], ix = [];
    for (let k = 0; k < K1; k++) for (let s = 0; s < 2; s++) { const a = P.length / 3; for (let c = 0; c < 4; c++) P.push(c, k, s); ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const G = new THREE.InstancedBufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); G.setIndex(ix); for (const k of ['ga', 'gb', 'gc']) G.setAttribute(k, strands.geo.attributes[k]); const m = G.instanceCount = Math.min(g.n, Math.ceil(110000 / K1));
    const M = new THREE.NodeMaterial(), d = T.varyingProperty('vec3', 'hlPour'), cn = attribute('position', 'vec3'); M.transparent = true; M.blending = THREE.CustomBlending; M.blendSrc = M.blendDst = THREE.OneFactor; M.depthTest = M.depthWrite = false; M.side = THREE.DoubleSide;
    M.vertexNode = Fn(() => {
      const v = strands.vertex('grain'), at = v.p.sub(this.lo).div(this.size).mul(n3).toVar(), c = vec2(cn.x.mod(2), floor(cn.x.div(2))), xy = floor(at.xy.sub(.5)).add(c.mul(2)).toVar(), s = floor(at.z.sub(.5)).add(cn.z).toVar(), cell = this.size.x.mul(this.size.y).mul(this.size.z).div(N[0] * N[1] * N[2]);
      d.assign(vec3(xy.sub(at.xy), float(1).sub(abs(s.add(.5).sub(at.z))).max(0).mul(v.area).mul(g.n / m).div(cell))); const ok = at.x.greaterThan(1.6).and(at.x.lessThan(N[0] - 1.6)).and(at.y.greaterThan(1.6)).and(at.y.lessThan(N[1] - 1.6)).and(s.greaterThanEqual(0)).and(s.lessThan(N[2])), px = vec2(s.mod(TX), floor(s.div(TX))).mul(vec2(N[0], N[1])).add(xy).div(vec2(W, H));
      return ok.select(vec4(px.x.mul(2).sub(1), px.y.mul(2).oneMinus(), .5, 1), vec4(4, 4, .5, 1)); })();
    M.fragmentNode = Fn(() => vec4(float(1).sub(abs(d.x)).max(0).mul(float(1).sub(abs(d.y)).max(0)).mul(d.z), 0, 0, 1))(); this.pour = new THREE.Mesh(G, M); this.pour.frustumCulled = false; this.scene.add(this.pour);
  }
  // headM: the head's joint in the body's frame; group: the body in the world; box: [lo, hi] of the hair in the head's space
  draw(headM, group, box) {
    if (!this.pour) return; this.strands.settle(); const r = this.stage.renderer, s = this.stage, k = [r.getRenderTarget(), r.getMRT(), r.autoClear]; this.lo.value.set(...box[0]); this.size.value.set(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]); this.home.value.multiplyMatrices(group, headM).invert(); for (const [u, d] of [[this.key, s.uKeyD], [this.rim, s.uRimD]]) u.value.copy(d.value).transformDirection(this.home.value);
    r.setMRT(null); r.autoClear = true; r.setRenderTarget(this.dense); r.render(this.scene, this.cam); r.setRenderTarget(this.light); this.quad.render(r); r.setRenderTarget(k[0]); r.setMRT(k[1]); r.autoClear = k[2];
  }
  // how much of a point p of the head's space is still seen from the direction dir, through the hair in front of it. Looked for straight ahead and on both sides, along `side` (cm), and more than half of the weight is on the clearest way:
  // the cells are coarse, and along the outline of the hair, or through a gap in it, one look alone would end in them. All of it would be too kind, since between two locks there is always a clearer way
  seen(p, dir, side) { const d = dir.div(this.size).toVar(), S = [.15, .6, 1.2, 2.1, 3.6], way = o => { const q = p.add(o).sub(this.lo).div(this.size).toVar(), sum = float(0).toVar(); for (let i = 1; i < S.length; i++) { const at = q.add(d.mul((S[i] + S[i - 1]) / 2)).toVar(), I = at.sub(.5).abs(); sum.addAssign(this.look(this.dense.texture, at, true).r.mul(T.step(max(I.x, max(I.y, I.z)), .5)).mul(S[i] - S[i - 1])); } return sum; }; const ahead = way(vec3(0)).toVar(); return exp(mix(ahead, min(ahead, min(way(side), way(side.negate()))), .6).mul(-.62)); }
  // for a point of the world: what the hair lets through (key, rim, room). Points outside the box look at where their way to the lamp enters it. lamp: 'key' or 'rim'
  through(world, lamp) {
    const q = this.home.mul(vec4(world, 1)).xyz.sub(this.lo).div(this.size).toVar(); if (!lamp) { const I = q.sub(.5).abs(), inside = T.step(max(I.x, max(I.y, I.z)), .5); return mix(vec4(1, 1, 1, 0), this.look(this.light.texture, q, true), inside.mul(this.on)); }
    const d = this[lamp].div(this.size).toVar(), i = vec3(1).div(T.select(d.abs().lessThan(1e-5), vec3(1e-5), d)), a = q.negate().mul(i), b = q.oneMinus().mul(i), lo = min(a, b), hi = max(a, b), t0 = max(max(lo.x, lo.y), max(lo.z, 0)).toVar(), t1 = min(min(hi.x, hi.y), hi.z), v = this.look(this.light.texture, q.add(d.mul(t0)), true); return T.select(t1.greaterThan(t0).and(this.on.greaterThan(.5)), lamp === 'key' ? v.x : v.y, float(1));
  }
}
