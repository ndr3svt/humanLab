// The hair of the head: one small ribbon, repeated for every lock of a few hairs. The combed shape sits in a texture; each strand follows
// three simulated guides, so only the guides travel to the graphics card each frame. How a hair looks is in fibre.js.
import { THREE, T } from '../gfx.js';
import { LAYER, fibreMaterial, frontMaterial } from './fibre.js';
const { vec3, vec4, float, int, ivec2, uniform, attribute, textureLoad, mix, smoothstep, normalize, floor, fract, pow } = T;
export const dataTex = (a, w, h, type) => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
// a strip of `n` pieces: x is the side (-1, 1), y how far along
export const strip = (geo, n, per = 1) => { const P = new Float32Array((n + 1) * 6), ix = []; for (let k = 0; k <= n; k++) { P.set([-1, k / per, 0, 1, k / per, 0], k * 6); if (k < n) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(ix); return geo; };
// natural colour, darker at the root if wanted; dye over it, which a brush may have put on; and grey hairs in between
export const hairColor = (u, lite = 1, dyed) => (t, h, h2, cm, dye) => { const old = T.float(1).sub(u.roots.mul(smoothstep(6.5, .8, cm)).mul(.72)), own = c => dyed ? mix(c.mul(old), pow(dye.rgb, vec3(2.2)).mul(h2.mul(h2).mul(.7).add(.65)), dye.a) : c, g = smoothstep(u.grey.sub(.22), u.grey.add(.22), h).oneMinus().mul(u.grey.mul(6).clamp()); return mix(own(mix(u.col, u.tip, t.mul(t).mul(.7).add(h.mul(.35)).clamp()).mul(h2.mul(h2).mul(.95).add(.55)).mul(lite)), vec3(.55, .54, .52), g); };
export class Strands {
  // g: the result of groom(); u: hair colours; stage: lamps and page
  constructor(stage, u, g) {
    const { n, seg, GK } = this.g = g, K1 = seg + 1; this.style = g.style; this.n = n; this.u = u; this.per = Math.floor(4096 / K1); const w = this.per * K1, h = Math.ceil(n / this.per);
    const pos = new Float32Array(w * h * 4), open = new Uint8Array(w * h * 4); pos.set(g.pos); open.set(g.open); this.pos = dataTex(pos, w, h, THREE.FloatType); this.open = dataTex(open, w, h, THREE.UnsignedByteType); this.move = new Float32Array(g.guides * GK * 4); this.guides = dataTex(this.move, GK, g.guides, THREE.FloatType); this.two = [new Float32Array(this.move.length), new Float32Array(this.move.length)]; this.sim = new Float32Array(this.move.length); this.w = 0; this.dye = dataTex(new Uint8Array(g.guides * GK * 4), GK, g.guides, THREE.UnsignedByteType);
    this.head = uniform(new THREE.Matrix4()); this.fat = uniform(1); this.thick = uniform(1);
    const geo = this.geo = strip(new THREE.InstancedBufferGeometry(), seg); for (const k of ['ga', 'gb', 'gc']) geo.setAttribute(k, new THREE.InstancedBufferAttribute(g[k], 4)); geo.instanceCount = n; const share = G => { for (const k of ['ga', 'gb', 'gc']) G.setAttribute(k, geo.attributes[k]); return G; };
    // seen from close up every strand gets more corners, along a smooth curve through the same points
    this.fine = share(strip(new THREE.InstancedBufferGeometry(), seg * 2, 2)); this.fine.instanceCount = n; const V = k => ({ vertex: () => this.vertex(k), hairs: g.hairs, color: hairColor(u, 1, true), root: .22 }), make = (G, m, layer) => { const o = new THREE.Mesh(G, m); o.frustumCulled = false; o.castShadow = false; o.layers.set(layer); return o; };
    this.hairs = make(geo, fibreMaterial(stage, u, V('hair')), LAYER.hair);
    const few = share(strip(new THREE.InstancedBufferGeometry(), seg)); few.instanceCount = Math.ceil(n * .4); this.edge = make(few, frontMaterial(stage, u, V('front')), LAYER.front); this.next = make(few, frontMaterial(stage, u, V('front'), true), LAYER.next);
    this.mesh = new THREE.Group(); this.mesh.add(this.hairs, this.edge, this.next);
    // a few points all over the hair tell how much room it takes, from the roots on: tied up, a hair leaves the nape and ends at the crown
    this.probe = []; for (let i = 0; i < 260; i++) { const s = Math.floor((i + .5) / 260 * n); for (const f of [0, .35, .7, 1]) this.probe.push([s, Math.round(f * seg)]); }
  }
  // where a corner of a ribbon goes, and what the light has to know about it. gb.w: how far it gets along its guides with every corner; next to nothing: it hangs on their tips
  vertex(kind) {
    const { g, per, u } = this, K1 = g.seg + 1, GK = g.GK, seg = g.seg;
    const ga = attribute('ga', 'vec4'), gb = attribute('gb', 'vec4'), gc = attribute('gc', 'vec4'), cn = attribute('position', 'vec3'), k = int(floor(cn.y.add(1e-3))).toVar(), kf = cn.y.sub(float(k)).max(0).toVar(), i = int(T.instanceIndex).toVar(), row = i.div(int(per)).toVar(), col = i.sub(row.mul(int(per))).mul(int(K1)).toVar();
    const R = q => textureLoad(this.pos, ivec2(col.add(q), row)), left = i => textureLoad(this.guides, ivec2(int(0), int(ga[i].add(.5)))).w, cut = left('x').mul(gb.x).add(left('y').mul(gb.y)).add(left('z').mul(gb.z)).max(.01).toVar(), t = cn.y.div(seg), x = T.select(gb.w.lessThan(1e-3), float(GK - 1), cn.y.mul(gb.w)).toVar(), x0 = floor(x.min(GK - 1.001)).toVar(), f = x.sub(x0).min(1), c = ga.w.mul(smoothstep(.12, .7, t)).toVar(), w = gb.xyz.mul(c.oneMinus()).add(vec3(c, 0, 0)).toVar();
    const at = (a, q) => textureLoad(this.guides, ivec2(int(q.add(.5)), int(a.add(.5)))).xyz, all = q => at(ga.x, q).mul(w.x).add(at(ga.y, q).mul(w.y)).add(at(ga.z, q).mul(w.z)).toVar();
    const near = q => R(k.add(int(q)).clamp(int(0), int(seg))), pa = near(-1).xyz.toVar(), pb = R(k).toVar(), pc = near(1).toVar(), pd = near(2).xyz.toVar(), d0 = all(x0), d1 = all(x0.add(1));
    const m0 = pc.xyz.sub(pa).mul(.5).toVar(), m1 = pd.sub(pb.xyz).mul(.5).toVar(), f2 = kf.mul(kf), f3 = f2.mul(kf), h01 = f2.mul(3).sub(f3.mul(2)).toVar(), dh = kf.sub(f2).mul(6).toVar();
    // cut: what scissors have left of a hair since it was laid. Past that point it is not there
    const along = t.div(cut).toVar(); if (kind === 'grain') return { p: pb.xyz.add(mix(d0, d1, f)), area: T.step(along, 1.001).mul(gc.w).mul(gb.w).mul(g.hairs * 2).mul(u.fibre).mul(u.widthK).mul(T.step(gc.y, 1).mul(.85).add(.15)) };
    const r = vec4(mix(pb.xyz, pc.xyz, h01).add(m0.mul(f3.sub(f2.mul(2)).add(kf))).add(m1.mul(f3.sub(f2))), mix(pb.w, pc.w, kf)).toVar(), dr = pc.xyz.sub(pb.xyz).mul(dh).add(m0.mul(f2.mul(3).sub(kf.mul(4)).add(1))).add(m1.mul(f2.mul(3).sub(kf.mul(2))));
    const p = this.head.mul(vec4(r.xyz.add(mix(d0, d1, f)), 1)).xyz.toVar(), tg = normalize(this.head.mul(vec4(dr.div(gb.w.max(.02)).add(d1.sub(d0)), 0)).xyz).toVar(), stray = T.step(1, gc.y), W = r.w.mul(u.widthK).mul(this.fat).toVar();
    if (kind === 'front') return { p, tg, x: cn.x, t: along, w: W.mul(stray.oneMinus()) };
    const o = textureLoad(this.open, ivec2(col.add(k), row)).toVar(), o2 = textureLoad(this.open, ivec2(col.add(k.add(int(1)).min(int(seg))), row)), oo = mix(o, o2, kf).toVar();
    const paint = i => textureLoad(this.dye, ivec2(int(x.min(GK - 1).add(.5)), int(ga[i].add(.5)))), dye = paint('x').mul(w.x).add(paint('y').mul(w.y)).add(paint('z').mul(w.z)).toVar();
    return { p, tg, x: cn.x, t: along, w: W, dye: vec4(dye.rgb.div(dye.a.max(.004)), dye.a), rnd: fract(gc.y), only: mix(float(1), float(-1), stray), len: gc.w.mul(gb.w).mul(seg).mul(cut), open: vec4(this.head.mul(vec4(oo.xyz.mul(2).sub(1), 0)).xyz, oo.w), r: u.fibre.mul(u.widthK).mul(this.thick).mul(smoothstep(0, .55, r.w.div(g.w)).mul(.68).add(.32)) };
  }
  // d: how far the physics has moved the guides. at: in which of the two places this state goes; mix: how much of the second is on show (cloth/client.js)
  take(d, at = 0) { this.two[at].set(d.length === this.sim.length ? d : d.subarray(0, this.sim.length)); if (!this.any) { this.any = true; this.two[1 - at].set(this.two[at]); } this.w = -1; }
  mix(w) { if (w === this.w) return; this.w = w; const [a, b] = this.two, s = this.sim; if (w <= 0) s.set(a); else if (w >= 1) s.set(b); else for (let i = 0; i < s.length; i++) s[i] = a[i] + (b[i] - a[i]) * w; this.lay(); }
  same(at) { this.two[at].set(this.two[1 - at]); this.w = -1; }
  lay() { const { move, sim, g, edits: E } = this, B = g.baked, K = g.GK; if (!E) { move.set(sim); for (let i = 3; i < move.length; i += 4) move[i] = 1; } else for (let i = 0, m = g.guides * K; i < m; i++) { const o = i * 4, q = i * 3; for (let c = 0; c < 3; c++) move[o + c] = sim[o + c] + E.d[q + c] - (B ? B[q + c] : 0); move[o + 3] = i % K ? 1 : E.l[i / K] / (g.left ? g.left[i / K] : 1); } this.guides.needsUpdate = true; }
  // what the brushes have done, seen at once: the strands lean on their guides anyway. Colour as red, green and blue times its amount
  brush(E) { this.edits = E; const P = this.dye.image.data; for (let i = 0; i < P.length; i += 4) { const a = E.c[i + 3]; P[i + 3] = a; for (let c = 0; c < 3; c++) P[i + c] = E.c[i + c] * a / 255; } this.dye.needsUpdate = true; this.lay(); }
  // the box around the hair in the head's space, for the cloud. It grows at once and shrinks slowly
  bounds() {
    const { g, move, room } = this, K1 = g.seg + 1, GK = g.GK, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [s, k] of this.probe) { const o = (s * K1 + k) * 4, u = Math.min(GK - 1, k * g.gb[s * 4 + 3]) | 0; for (let c = 0; c < 3; c++) { let v = g.pos[o + c]; for (let q = 0; q < 3; q++) v += g.gb[s * 4 + q] * move[(g.ga[s * 4 + q] * GK + u) * 4 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
    for (let c = 0; c < 3; c++) { lo[c] -= 2.4; hi[c] += 2.4; if (room) { room[0][c] = lo[c] < room[0][c] ? lo[c] : room[0][c] + (lo[c] - room[0][c]) * .02; room[1][c] = hi[c] > room[1][c] ? hi[c] : room[1][c] + (hi[c] - room[1][c]) * .02; } } return this.room ||= [lo, hi];
  }
  // headM: head joint in the body's frame; far: distance to the camera. Fewer, wider strands when the person is small in the picture
  frame(headM, far) { this.head.value.copy(headM); this.hairs.geometry = far < 130 ? this.fine : this.geo; const f = Math.min(1, Math.max(.22, 150 / Math.max(1, far))); this.geo.instanceCount = this.fine.instanceCount = Math.max(1, Math.round(this.n * f)); this.fat.value = 1 / Math.sqrt(f); this.thick.value = 1 / f; }
  dispose() { for (const m of this.mesh.children) { m.geometry.dispose(); m.material.dispose(); } this.geo.dispose(); this.fine.dispose(); this.pos.dispose(); this.open.dispose(); this.guides.dispose(); this.dye.dispose(); }
}
