// The hair of the head: one small ribbon, repeated for every lock of a few hairs. The combed shape sits in a texture; each strand follows
// three simulated guides, so only the guides travel to the graphics card each frame. How a hair looks is in fibre.js.
import { THREE, T } from '../gfx.js';
import { LAYER, fibreMaterial, frontMaterial } from './fibre.js';
import { Laid, along as upTo } from './laid.js';
const { vec3, vec4, float, int, ivec2, uniform, attribute, textureLoad, mix, smoothstep, normalize, floor, fract, pow } = T;
export const dataTex = (a, w, h, type) => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
// a strip of `n` pieces: x is the side (-1, 1), y how far along
export const strip = (geo, n, per = 1) => { const P = new Float32Array((n + 1) * 6), ix = []; for (let k = 0; k <= n; k++) { P.set([-1, k / per, 0, 1, k / per, 0], k * 6); if (k < n) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(ix); return geo; };
// natural colour, darker at the root if wanted; dye over it, which a brush may have put on; and grey hairs in between. lot: a number of the lock it belongs to. Nobody's hair is of one colour: a lock that
// has seen more sun than the next is lighter and warmer
export const hairColor = (u, lite = 1, dyed) => (t, h, h2, cm, dye, lot) => { const old = T.float(1).sub(u.roots.mul(smoothstep(6.5, .8, cm)).mul(.72)), own = c => dyed ? mix(c.mul(old), pow(dye.rgb, vec3(2.2)).mul(h2.mul(h2).mul(.7).add(.65)), dye.a) : c, g = smoothstep(u.grey.sub(.22), u.grey.add(.22), h).oneMinus().mul(u.grey.mul(6).clamp()); return mix(own(mix(u.col, u.tip, t.mul(t).mul(.7).add(h.mul(.35)).clamp()).mul(h2.mul(h2).mul(.95).add(.55)).mul(lot ? mix(vec3(.80, .79, .78), vec3(1.42, 1.34, 1.24), lot.mul(lot)).mul(lite) : lite)), vec3(.55, .54, .52), g); };
export class Strands {
  // g: the result of groom(); u: hair colours; stage: lamps and page
  constructor(stage, u, g) {
    const { n, seg, GK } = this.g = g, K1 = seg + 1; this.style = g.style; this.n = n; this.u = u; this.per = Math.floor(4096 / K1); const w = this.per * K1, h = Math.ceil(n / this.per);
    const pos = new Float32Array(w * h * 4), open = new Uint8Array(w * h * 4); pos.set(g.pos); open.set(g.open); this.pos = dataTex(pos, w, h, THREE.FloatType); this.open = dataTex(open, w, h, THREE.UnsignedByteType); this.move = new Float32Array(g.guides * GK * 4); this.guides = dataTex(this.move, GK, g.guides, THREE.FloatType); this.two = [new Float32Array(this.move.length), new Float32Array(this.move.length)]; this.sim = new Float32Array(this.move.length); this.w = 0; this.dye = dataTex(new Uint8Array(g.guides * GK * 4), GK, g.guides, THREE.UnsignedByteType);
    this.head = uniform(new THREE.Matrix4()); this.fat = uniform(1); this.thick = uniform(1); this.dyed = uniform(0); this.least = uniform(.02); this.laid = new Laid(stage, this);
    const geo = this.geo = strip(new THREE.InstancedBufferGeometry(), seg); for (const k of ['ga', 'gb', 'gc']) geo.setAttribute(k, new THREE.InstancedBufferAttribute(g[k], 4)); geo.instanceCount = n; const share = G => { for (const k of ['ga', 'gb', 'gc']) G.setAttribute(k, geo.attributes[k]); return G; };
    // seen from close up every strand gets more corners, along a smooth curve through the same points
    this.fine = share(strip(new THREE.InstancedBufferGeometry(), seg * 2, 2)); this.fine.instanceCount = n; const V = k => ({ vertex: () => this.vertex(k), hairs: g.hairs, color: hairColor(u, 1, true), root: .22, lots: true }), make = (G, m, layer) => { const o = new THREE.Mesh(G, m); o.frustumCulled = false; o.castShadow = false; o.layers.set(layer); return o; };
    this.hairs = make(geo, fibreMaterial(stage, u, V('hair')), LAYER.hair);
    // and far away half of them do: a piece is no longer than three pixels there
    const half = Math.ceil(seg / 2); this.rough = share(strip(new THREE.InstancedBufferGeometry(), half, half / seg));
    this.few = share(strip(new THREE.InstancedBufferGeometry(), seg)); this.fewer = share(strip(new THREE.InstancedBufferGeometry(), half, half / seg)); this.edge = make(this.few, frontMaterial(stage, u, V('front')), LAYER.front); this.next = make(this.few, frontMaterial(stage, u, V('front'), true), LAYER.next);
    this.mesh = new THREE.Group(); this.mesh.add(this.hairs, this.edge, this.next);
    // a few points all over the hair tell how much room it takes, from the roots on: tied up, a hair leaves the nape and ends at the crown
    this.probe = []; for (let i = 0; i < 320; i++) { const s = Math.floor((i + .5) / 320 * n); for (const f of [0, .35, .7, .88, 1]) this.probe.push([s, Math.round(f * seg)]); }
    // and so do the outermost ones of the combed shape: two dozen on each of its six sides
    const far = Array.from({ length: 144 }, () => [-1e9, null]); for (let s = 0; s < n; s += 2) for (let k = 1; k <= seg; k++) { const o = (s * K1 + k) * 4; for (let c = 0; c < 6; c++) { const v = c & 1 ? g.pos[o + (c >> 1)] : -g.pos[o + (c >> 1)], f = far[c * 24 + s / 2 % 24]; if (v > f[0]) { f[0] = v; f[1] = [s, k]; } } } this.probe.push(...far.map(f => f[1]).filter(Boolean));
  }
  // where a corner of a ribbon goes, and what the light has to know about it. Where its points are and what light they get is known already (laid.js); between them runs a smooth curve
  vertex(kind) {
    const { g, per, u, laid: L } = this, K1 = g.seg + 1, seg = g.seg, gb = attribute('gb', 'vec4'), gc = attribute('gc', 'vec4'), cn = attribute('position', 'vec3'), k = int(floor(cn.y.add(1e-3))).toVar(), kf = cn.y.sub(float(k)).max(0).toVar(), i = int(T.instanceIndex).toVar(), row = i.div(int(per)).toVar(), col = i.sub(row.mul(int(per))).mul(int(K1)).toVar();
    const look = (tex, q) => textureLoad(tex, ivec2(col.add(k.add(int(q)).clamp(int(0), int(seg))), row)).toVar(), P = q => look(L.place.texture, q), pb = P(0), cut = floor(pb.w).div(1000).toVar(), t = upTo(g, cn.y).toVar(), along = t.div(cut).toVar();
    // cut: what scissors have left of a hair since it was laid. Past that point it is not there
    if (kind === 'grain') return { p: pb.xyz, area: T.step(along, 1.001).mul(gc.w).mul(gb.w).mul(g.pace > 1 ? upTo(g, cn.y.add(.5)).sub(upTo(g, cn.y.sub(.5).max(0))).mul(seg) : 1).mul(g.hairs * 2).mul(u.fibre).mul(u.widthK).mul(T.step(gc.y, 1).mul(.85).add(.15)) };
    const pa = P(-1), pc = P(1), pd = P(2), m0 = pc.xyz.sub(pa.xyz).mul(.5).toVar(), m1 = pd.xyz.sub(pb.xyz).mul(.5).toVar(), f2 = kf.mul(kf), f3 = f2.mul(kf), h01 = f2.mul(3).sub(f3.mul(2)).toVar(), dh = kf.sub(f2).mul(6).toVar(), wide = mix(fract(pb.w), fract(pc.w), kf).toVar();
    const r = mix(pb.xyz, pc.xyz, h01).add(m0.mul(f3.sub(f2.mul(2)).add(kf))).add(m1.mul(f3.sub(f2))), dr = pc.xyz.sub(pb.xyz).mul(dh).add(m0.mul(f2.mul(3).sub(kf.mul(4)).add(1))).add(m1.mul(f2.mul(3).sub(kf.mul(2))));
    const p = this.head.mul(vec4(r, 1)).xyz.toVar(), tg = normalize(this.head.mul(vec4(dr, 0)).xyz).toVar(), stray = T.step(1, gc.y), W = wide.mul(u.widthK).mul(this.fat).toVar();
    if (kind === 'front') return { p, tg, x: cn.x, t: along, w: W.mul(stray.oneMinus()) };
    const by = L.light.textures.map(v => mix(look(v, 0), look(v, 1), kf)), ga = attribute('ga', 'vec4'), x = T.select(gb.w.lessThan(1e-3), float(g.GK - 1), t.mul(seg).mul(gb.w)), one = ga.w.mul(smoothstep(.12, .7, t)), dye = vec4(0).toVar();
    // dye is rare: only who has been under the brush looks it up
    T.If(this.dyed.greaterThan(.5), () => { const c = one.toVar(), w = gb.xyz.mul(c.oneMinus()).add(vec3(c, 0, 0)).toVar(), paint = q => textureLoad(this.dye, ivec2(int(x.min(g.GK - 1).add(.5)), int(ga[q].add(.5)))); const d = paint('x').mul(w.x).add(paint('y').mul(w.y)).add(paint('z').mul(w.z)).toVar(); dye.assign(vec4(d.rgb.div(d.a.max(.004)), d.a)); });
    // Hair is opaque after less than a centimetre, and most of it lies deeper than that. Where neither a point nor those beside it can be seen, the ribbon has no width, and there is nothing to draw
    const shown = T.step(this.least, look(L.light.textures[0], -1).z.max(look(L.light.textures[0], 0).z).max(look(L.light.textures[0], 1).z)).toVar();
    return { p, tg, x: cn.x.mul(shown), t: along, w: W, dye, rnd: floor(fract(ga.x.mul(.61803).add(.37)).mul(15.99)).add(fract(gc.y).mul(.998).add(.001)), only: mix(float(1), float(-1), stray), len: gc.w.mul(gb.w).mul(seg).mul(cut), reached: { lamps: by[0].xy, room: by[1] }, r: u.fibre.mul(u.widthK).mul(this.thick).mul(smoothstep(0, .55, wide.div(g.w)).mul(.68).add(.32)) };
  }
  // once for every picture, before anything else looks at the hair: where it is, and after the cloud has been poured, what light it gets
  settle() { this.laid.lay(Math.max(this.geo.instanceCount, Math.ceil(110000 / (this.g.seg + 1)))); }
  shine() { this.laid.shine(this.geo.instanceCount, this.mesh.parent.matrixWorld); }
  // d: how far the physics has moved the guides. at: in which of the two places this state goes; mix: how much of the second is on show (cloth/client.js)
  take(d, at = 0) { this.two[at].set(d.length === this.sim.length ? d : d.subarray(0, this.sim.length)); if (!this.any) { this.any = true; this.two[1 - at].set(this.two[at]); } this.w = -1; }
  mix(w) { if (w === this.w) return; this.w = w; const [a, b] = this.two, s = this.sim; if (w <= 0) s.set(a); else if (w >= 1) s.set(b); else for (let i = 0; i < s.length; i++) s[i] = a[i] + (b[i] - a[i]) * w; this.lay(); }
  same(at) { this.two[at].set(this.two[1 - at]); this.w = -1; }
  lay() { const { move, sim, g, edits: E } = this, B = g.baked, K = g.GK; if (!E) { move.set(sim); for (let i = 3; i < move.length; i += 4) move[i] = 1; } else for (let i = 0, m = g.guides * K; i < m; i++) { const o = i * 4, q = i * 3; for (let c = 0; c < 3; c++) move[o + c] = sim[o + c] + E.d[q + c] - (B ? B[q + c] : 0); move[o + 3] = i % K ? 1 : E.l[i / K] / (g.left ? g.left[i / K] : 1); } this.guides.needsUpdate = true; }
  // what the brushes have done, seen at once: the strands lean on their guides anyway. Colour as red, green and blue times its amount
  brush(E) { this.edits = E; const P = this.dye.image.data; for (let i = 0; i < P.length; i += 4) { const a = E.c[i + 3]; P[i + 3] = a; for (let c = 0; c < 3; c++) P[i + c] = E.c[i + c] * a / 255; } this.dye.needsUpdate = true; this.dyed.value = P.some(v => v) ? 1 : 0; this.lay(); }
  // the box around the hair in the head's space, for the cloud. It grows at once and shrinks slowly
  bounds() {
    const { g, move, room } = this, K1 = g.seg + 1, GK = g.GK, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [s, k] of this.probe) { const o = (s * K1 + k) * 4, u = Math.min(GK - 1, (k / g.seg) ** g.pace * g.seg * g.gb[s * 4 + 3]) | 0; for (let c = 0; c < 3; c++) { let v = g.pos[o + c]; for (let q = 0; q < 3; q++) v += g.gb[s * 4 + q] * move[(g.ga[s * 4 + q] * GK + u) * 4 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
    for (let c = 0; c < 3; c++) { lo[c] -= 3; hi[c] += 3; if (room) { room[0][c] = lo[c] < room[0][c] ? lo[c] : room[0][c] + (lo[c] - room[0][c]) * .02; room[1][c] = hi[c] > room[1][c] ? hi[c] : room[1][c] + (hi[c] - room[1][c]) * .02; } } return this.room ||= [lo, hi];
  }
  // headM: head joint in the body's frame; far: distance to the camera. Fewer, wider strands with fewer corners when the person is small in the picture
  frame(headM, far) {
    this.head.value.copy(headM); const f = Math.min(1, Math.max(.22, 150 / Math.max(1, far))), small = far > 240; this.hairs.geometry = far < 130 ? this.fine : small ? this.rough : this.geo; this.edge.geometry = this.next.geometry = small ? this.fewer : this.few;
    for (const g of [this.geo, this.fine, this.rough]) g.instanceCount = Math.max(1, Math.round(this.n * f)); for (const g of [this.few, this.fewer]) g.instanceCount = Math.ceil(this.n * Math.min(.4, f * .7)); this.fat.value = 1 / Math.sqrt(f); this.thick.value = 1 / f;
  }
  dispose() { for (const m of this.mesh.children) { m.geometry.dispose(); m.material.dispose(); } for (const g of [this.geo, this.fine, this.rough, this.few, this.fewer]) g.dispose(); this.pos.dispose(); this.open.dispose(); this.guides.dispose(); this.dye.dispose(); this.laid.dispose(); }
}
