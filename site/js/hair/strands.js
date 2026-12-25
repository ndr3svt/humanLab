// Draws the hair: one small ribbon, repeated for every lock of a few hairs. The combed shape sits in a texture; each strand follows
// three simulated guides, so only the guides travel to the graphics card each frame.
import { THREE, T, HairMaterial } from '../gfx.js';
const { Fn, vec2, vec3, vec4, float, int, ivec2, uniform, attribute, texture, textureLoad, mix, smoothstep, dot, normalize, cross, cameraPosition, modelWorldMatrix, modelWorldMatrixInverse, cameraViewMatrix, positionViewDirection, positionWorld, fract, floor, sin, abs, fwidth } = T;
const dataTex = (a, w, h, type) => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
export class Strands {
  // g: the result of groom(); u: hair colours; stage: lamps and page
  constructor(stage, u, g) {
    const { n, seg, GK } = this.g = g, K1 = seg + 1; this.style = g.style; this.n = n; this.per = Math.floor(4096 / K1); const w = this.per * K1, h = Math.ceil(n / this.per);
    const pos = new Float32Array(w * h * 4), open = new Uint8Array(w * h * 4); pos.set(g.pos); open.set(g.open); this.pos = dataTex(pos, w, h, THREE.FloatType); this.open = dataTex(open, w, h, THREE.UnsignedByteType); this.move = new Float32Array(g.guides * GK * 4); this.guides = dataTex(this.move, GK, g.guides, THREE.FloatType);
    this.head = uniform(new THREE.Matrix4()); this.fat = uniform(1);
    const geo = this.geo = new THREE.InstancedBufferGeometry(), strip = (G, sub) => { const m = seg * sub, P = new Float32Array((m + 1) * 6), ix = []; for (let k = 0; k <= m; k++) { P.set([-1, k / sub, 0, 1, k / sub, 0], k * 6); if (k < m) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setIndex(ix); };
    strip(geo, 1); for (const k of ['ga', 'gb', 'gc']) geo.setAttribute(k, new THREE.InstancedBufferAttribute(g[k], 4)); geo.instanceCount = n;
    // seen from close up every strand gets more corners, along a smooth curve through the same points
    const fine = this.fine = new THREE.InstancedBufferGeometry(); strip(fine, g.seg > 20 ? 2 : 3); for (const k of ['ga', 'gb', 'gc']) fine.setAttribute(k, geo.attributes[k]); fine.instanceCount = n;
    this.mesh = new THREE.Mesh(geo, this.material(stage, u)); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    // the shadow comes from every fourth strand, drawn wider; it lives on a layer that only lamps see
    const sg = new THREE.InstancedBufferGeometry(); sg.index = geo.index; for (const k in geo.attributes) sg.setAttribute(k, geo.attributes[k]); sg.instanceCount = Math.ceil(n * .26); const sm = new THREE.MeshBasicNodeMaterial(); sm.positionNode = this.place(u, float(3.2), .02); sm.side = THREE.DoubleSide; this.shade = new THREE.Mesh(sg, sm); this.shade.frustumCulled = false; this.shade.castShadow = true; this.shade.layers.set(1); this.mesh.add(this.shade);
  }
  // where a corner of a ribbon goes. tv, ov: tangent and openness for the light, handed on to the pixels
  place(u, fat, minPx, tv, ov) {
    const { g, per } = this, K1 = g.seg + 1, GK = g.GK, seg = g.seg;
    return Fn(() => {
      const ga = attribute('ga', 'vec4'), gb = attribute('gb', 'vec4'), gc = attribute('gc', 'vec4'), cn = attribute('position', 'vec3'), k = int(floor(cn.y.add(1e-3))).toVar(), kf = cn.y.sub(float(k)).max(0).toVar(), i = int(T.instanceIndex).toVar(), row = i.div(int(per)).toVar(), col = i.sub(row.mul(int(per))).mul(int(K1)).toVar();
      const R = q => textureLoad(this.pos, ivec2(col.add(q), row)), t = cn.y.div(seg), x = cn.y.mul(gb.w), x0 = floor(x.min(GK - 1.001)).toVar(), f = x.sub(x0).min(1), c = ga.w.mul(smoothstep(.12, .7, t)).toVar(), w = gb.xyz.mul(c.oneMinus()).add(vec3(c, 0, 0)).toVar();
      const at = (a, q) => textureLoad(this.guides, ivec2(int(q.add(.5)), int(a.add(.5)))).xyz, all = q => at(ga.x, q).mul(w.x).add(at(ga.y, q).mul(w.y)).add(at(ga.z, q).mul(w.z)).toVar();
      const at_ = q => R(k.add(int(q)).clamp(int(0), int(seg))), pa = at_(-1).xyz.toVar(), pb = R(k).toVar(), pc = at_(1).toVar(), pd = at_(2).xyz.toVar(), d0 = all(x0), d1 = all(x0.add(1));
      const m0 = pc.xyz.sub(pa).mul(.5).toVar(), m1 = pd.sub(pb.xyz).mul(.5).toVar(), f2 = kf.mul(kf), f3 = f2.mul(kf), h01 = f2.mul(3).sub(f3.mul(2)).toVar(), dh = kf.sub(f2).mul(6).toVar();
      const r = vec4(mix(pb.xyz, pc.xyz, h01).add(m0.mul(f3.sub(f2.mul(2)).add(kf))).add(m1.mul(f3.sub(f2))), mix(pb.w, pc.w, kf)).toVar(), dr = pc.xyz.sub(pb.xyz).mul(dh).add(m0.mul(f2.mul(3).sub(kf.mul(4)).add(1))).add(m1.mul(f2.mul(3).sub(kf.mul(2))));
      const p = this.head.mul(vec4(r.xyz.add(mix(d0, d1, f)), 1)).xyz.toVar(), tg = normalize(this.head.mul(vec4(dr.div(gb.w.max(.02)).add(d1.sub(d0)), 0)).xyz).toVar();
      const cam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, view = cam.sub(p).toVar(), sd = normalize(cross(tg, view));
      if (tv) { tv.assign(cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(tg, 0))).xyz); const o = textureLoad(this.open, ivec2(col.add(k), row)).toVar(); ov.assign(vec4(cameraViewMatrix.mul(modelWorldMatrix.mul(this.head.mul(vec4(o.xyz.mul(2).sub(1), 0)))).xyz, o.w)); }
      // never thinner than a fraction of a pixel, so hair does not shimmer at a distance
      return p.add(sd.mul(cn.x).mul(r.w.mul(u.widthK).mul(fat).max(view.length().mul(u.px).mul(minPx)).mul(.5)));
    })();
  }
  material(stage, u) {
    const g = this.g, light = {}, m = new HairMaterial(light), tv = T.varyingProperty('vec3', 'hlHairT'), ov = T.varyingProperty('vec4', 'hlHairO'), gc = attribute('gc', 'vec4'), cn = attribute('position', 'vec3'), t = cn.y.div(g.seg).toVarying(), us = cn.x.mul(.5).add(.5).toVarying(), rnd = gc.y.toVarying();
    m.positionNode = this.place(u, this.fat, .6, tv, ov);
    const ns = float(g.hairs), x = us.mul(ns).add(rnd.mul(17)), id = floor(x).add(floor(rnd.mul(997))).add(1.37), h1 = fract(sin(id.mul(12.9898)).mul(43758.5453)), h0 = fract(sin(id.mul(78.233)).mul(24634.6345)), fw = fwidth(us.mul(ns)), many = smoothstep(.5, 1.4, fw), h2 = mix(h0, float(.5), many.mul(.6)), prof = smoothstep(.5, .14, abs(fract(x).sub(.5))), cov = mix(prof, float(.66), smoothstep(.45, 1.1, fw));
    const tip = smoothstep(1.0, .84, t.add(h1.mul(.30))), al = cov.mul(tip);
    m.colorNode = vec4(vec3(.5), al);
    const base = mix(u.col, u.tip, t.mul(t).mul(.7).add(h1.mul(.35)).clamp()).mul(h2.mul(.55).add(.70)), grey = mix(T.step(h0, u.grey).mul(T.step(.002, u.grey)), u.grey, many);      // several hairs in one pixel show their average, not one of them
    light.color = mix(mix(base, vec3(.55, .54, .52), grey), vec3(.45), stage.clay); light.tangent = normalize(tv); light.open = ov; light.rough = mix(float(.30), float(.42), h2); light.shift = h1.sub(.5).mul(.10);
    m.normalNode = normalize(positionViewDirection.sub(light.tangent.mul(dot(positionViewDirection, light.tangent)))); m.roughnessNode = float(.46);
    // what the hair shades by itself is in its openness; the lamps' shadows only have to tell about everything else
    m.receivedShadowPositionNode = positionWorld.add(T.cameraWorldMatrix.mul(vec4(normalize(ov.xyz.add(vec3(0, 0, .02))), 0)).xyz.mul(2.6));
    m.alphaToCoverage = true; m.alphaTest = .04; m.side = THREE.DoubleSide; m.forceSinglePass = true; return m;
  }
  take(d) { this.move.set(d.length === this.move.length ? d : d.subarray(0, this.move.length)); this.guides.needsUpdate = true; }
  // headM: head joint in the body's frame; far: distance to the camera. Fewer, wider strands when the person is small in the picture
  frame(headM, far) { this.head.value.copy(headM); this.mesh.geometry = far < 100 ? this.fine : this.geo; const f = Math.min(1, Math.max(.22, 150 / Math.max(1, far))); this.geo.instanceCount = this.fine.instanceCount = Math.max(1, Math.round(this.n * f)); this.fat.value = 1 / Math.sqrt(f) * (1 + .25 * (1 - f)); }
  dispose() { this.geo.dispose(); this.fine.dispose(); this.shade.geometry.dispose(); this.mesh.material.dispose(); this.shade.material.dispose(); this.pos.dispose(); this.open.dispose(); this.guides.dispose(); }
}
