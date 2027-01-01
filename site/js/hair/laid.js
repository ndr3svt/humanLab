// The strands as they lie in this picture. Where a point of a strand is and how much light gets there takes thirty looks into pictures: its combed shape, three guides, the cloud, both shadows, the sky. That was
// done for every corner of every ribbon, and again in each pass: eight times for a grain of the cloud, twice for the outermost hairs, twice for the next ones, four times for the hairs from close up.
// Now the graphics card does it once for each point, into small pictures with a pixel for every point of every strand, and all passes look there.
//   place: where it is, in the head's space; in front of the point of the last number what scissors have left of the hair, in thousandths, behind it half the width of the ribbon
//   light: how much of the key and the rim lamp arrives, how much of it is seen from the camera through the hair in front of it, and the light of the room
import { THREE, T } from '../gfx.js';
import { reach } from './fibre.js';
const { Fn, vec3, vec4, float, int, ivec2, uniform, textureLoad, mix, smoothstep, normalize, floor } = T, NAMES = ['lamps', 'room'], out = NAMES.map(n => T.property('vec4', 'hl_' + n));
// how far along a strand of g its point k lies, 0 to 1 (pace in groom.js)
export const along = (g, k) => g.pace > 1 ? T.pow(float(k).div(g.seg), g.pace) : float(k).div(g.seg);
export class Laid {
  constructor(stage, s) {
    this.stage = stage; this.s = s; const { g, per } = s, { n, seg, GK } = g, K1 = seg + 1, w = per * K1, h = Math.ceil(n / per), o = { format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false };
    this.place = new THREE.RenderTarget(w, h, { ...o, type: THREE.FloatType }); this.light = new THREE.RenderTarget(w, h, { ...o, type: THREE.HalfFloatType, count: 2 }); this.light.textures.forEach((t, i) => t.name = NAMES[i]); this.mrt = T.mrt(Object.fromEntries(NAMES.map(k => [k, vec4(0)])));
    const who = new Float32Array(per * 3 * h * 4); for (let i = 0; i < n; i++) ['ga', 'gb', 'gc'].forEach((k, q) => who.set(g[k].subarray(i * 4, i * 4 + 4), ((Math.floor(i / per) * per * 3) + (i % per) * 3 + q) * 4));
    this.who = new THREE.DataTexture(who, per * 3, h, THREE.RGBAFormat, THREE.FloatType); this.who.minFilter = this.who.magFilter = THREE.NearestFilter; this.who.needsUpdate = true; this.world = uniform(new THREE.Matrix4()); this.turn = new THREE.Matrix4(); this.eye = uniform(new THREE.Vector3()); this.from = uniform(new THREE.Vector3());      // eye: the camera in the world; from: in the head's space
    // which point of which strand this pixel stands for
    const cell = () => { const x = int(floor(T.screenCoordinate.x)).toVar(), row = int(floor(T.screenCoordinate.y)).toVar(), i = x.div(int(K1)).toVar(), k = x.sub(i.mul(int(K1))).toVar(); return { x, row, k, who: q => textureLoad(this.who, ivec2(i.mul(int(3)).add(int(q)), row)).toVar() }; };
    const quad = (f, mrt) => { const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; if (mrt) { m.colorNode = f(); m.mrtNode = T.mrt(Object.fromEntries(NAMES.map((k, i) => [k, out[i]]))); } else m.fragmentNode = f(); return new THREE.QuadMesh(m); };
    this.lays = quad(Fn(() => {
      const c = cell(), ga = c.who(0), gb = c.who(1), left = i => textureLoad(s.guides, ivec2(int(0), int(ga[i].add(.5)))).w, cut = left('x').mul(gb.x).add(left('y').mul(gb.y)).add(left('z').mul(gb.z)).clamp(.01, 1), r = textureLoad(s.pos, ivec2(c.x, c.row)).toVar(), t = along(g, c.k).toVar(), x = T.select(gb.w.lessThan(1e-3), float(GK - 1), t.mul(seg).mul(gb.w)).toVar(), x0 = floor(x.min(GK - 1.001)).toVar();
      const at = (a, q) => textureLoad(s.guides, ivec2(int(q.add(.5)), int(a.add(.5)))).xyz, went = a => mix(at(a, x0), at(a, x0.add(1)), x.sub(x0).min(1)).toVar(), a = went(ga.x), b = went(ga.y), d = went(ga.z);
      // A strand hangs between three guides, and the nearer the tip, the more it goes with the first of them. Where they part, one before the shoulder and one behind it, it goes with the first alone: the middle between them leads through the chest
      const apart = b.sub(a).length().max(d.sub(a).length()), one = ga.w.mul(smoothstep(.12, .7, t)).max(smoothstep(1.5, 4, apart)).toVar(), w = gb.xyz.mul(one.oneMinus()).add(vec3(one, 0, 0)).toVar();
      return vec4(r.xyz.add(a.mul(w.x)).add(b.mul(w.y)).add(d.mul(w.z)), floor(cut.mul(1000)).add(r.w.clamp(0, .999)));
    }));
    this.lights = quad(Fn(() => {
      const c = cell(), P = q => textureLoad(this.place.texture, ivec2(c.x.add(c.k.add(int(q)).clamp(int(0), int(seg))).sub(c.k), c.row)).xyz, o = textureLoad(s.open, ivec2(c.x, c.row)).toVar(), dir = v => this.world.mul(vec4(v, 0)).xyz, p = P(0).toVar(), at = this.world.mul(vec4(p, 1)).xyz.toVar(), to = P(1).sub(P(-1)).toVar(), sight = normalize(this.from.sub(p)).toVar();
      // Hair shades itself: on a thick head of hair a third of a lamp's light is left at the surface, and half of the sky. Where long hair begins it lies in a thin layer and would get all of it: dark hair turned blond behind the ear and at the nape
      const step = c.who(1).w.mul(c.who(2).w).toVar(), deep = smoothstep(1, 7, along(g, c.k).mul(seg).mul(step)).toVar(), long = smoothstep(6, 14, step.mul(seg)).toVar(), most = a => mix(float(1), deep.mul(1 - a).add(a), long);
      const v = reach(stage, at, normalize(dir(to.add(vec3(0, 1e-6, 0)))).toVar(), normalize(this.eye.sub(at)).toVar(), dir(o.xyz.mul(2).sub(1)), o.w.min(most(.5))); out[0].assign(vec4(v.lamps.min(most(.3)), stage.cloud.seen(p, sight, normalize(T.cross(to.add(vec3(0, 1e-6, 0)), sight)).mul(.9)), 1)); out[1].assign(v.room); return out[0];
    }), true);
  }
  // rows a to b of a picture
  go(quad, target, mrt, a, b) { const r = this.stage.renderer, was = [r.getRenderTarget(), r.getMRT(), r.autoClear]; target.scissor.set(0, a, target.width, b - a); target.scissorTest = true; r.setMRT(mrt); r.autoClear = false; r.setRenderTarget(target); quad.render(r); r.setRenderTarget(was[0]); r.setMRT(was[1]); r.autoClear = was[2]; }
  rows(k) { return Math.min(this.place.height, Math.ceil(k / this.s.per)); }
  // k: how many strands are needed
  lay(k) { this.go(this.lays, this.place, null, 0, this.rows(k)); }
  // group: the person in the world. Light changes slowly: one half of the strands gets it in this picture, the other half in the next, unless the camera or the person is somewhere else all at once
  shine(k, group) {
    const e = this.was ||= new THREE.Vector3(1e9), n = this.rows(k); this.world.value.multiplyMatrices(group, this.s.head.value); this.eye.value.setFromMatrixPosition(this.stage.camera.matrixWorld); this.from.value.copy(this.eye.value).applyMatrix4(this.turn.copy(this.world.value).invert());
    const all = e.distanceTo(this.from.value) > .05 * this.from.value.length() || n > (this.done || 0); e.copy(this.from.value); this.done = n; this.half = !this.half; const m = n >> 1; this.go(this.lights, this.light, this.mrt, all || this.half ? 0 : m, all || !this.half ? n : m);
  }
  dispose() { this.place.dispose(); this.light.dispose(); this.who.dispose(); this.lays.material.dispose(); this.lights.material.dispose(); }
}
