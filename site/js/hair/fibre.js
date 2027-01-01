// Hair as single fibres: the hair of the head, brows and lashes all go through here.
//  - Every ribbon of the mesh carries a few hairs that wander, cross and end in points of their own. Each is drawn with its real thickness, as the
//    share of the pixel it covers, so that a hair finer than a pixel gets paler instead of jagged.
//  - Such half-covered pixels only look right in the right order. The hairs are not sorted one by one: two small pictures tell how far away the
//    outermost hair is, and the next one well behind it (a loose lock in front of the rest). Everything goes into one of four sheets: the skin of
//    the first, its depth, the skin of the second, and the rest. The sheets are then laid over each other and over the person.
//  - Light: a coloured glass fibre mirrors on its surface (R), lets light through (TT) and throws it back off its far side (TRT), after Marschner et
//    al. 2003 with the short approximations of Karis (Physically Based Shading course, 2016). What wanders from hair to hair is a soft wrap.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, vec2, vec3, vec4, float, int, ivec2, uniform, texture, textureLoad, mix, smoothstep, dot, normalize, cross, fract, floor, sin, cos, exp, pow, min, max, positionViewDirection, positionView, cameraViewMatrix } = T;
export const LAYER = { hair: 2, front: 3, next: 4 };       // what a camera with this layer sees: the hairs; the outermost hair; the next behind it
const SKIN = [.045, .2], GAP = .3, names = ['s0', 's1', 's2', 's3'], sheet = names.map(n => T.property('vec4', 'hl' + n)), one = new THREE.BlendMode(THREE.CustomBlending); one.blendSrc = one.blendDst = THREE.OneFactor;   // cm: how deep the two skins are, and how far behind the first the second begins
const add = m => { m.transparent = true; m.blending = THREE.CustomBlending; m.blendSrc = m.blendDst = THREE.OneFactor; m.depthWrite = false; return m; };
export class HairLayer {
  constructor(stage) {
    this.stage = stage; const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true };
    this.front = new THREE.RenderTarget(4, 4, o); this.next = new THREE.RenderTarget(4, 4, o); this.sheets = new THREE.RenderTarget(4, 4, { ...o, count: 4 }); this.sheets.textures.forEach((t, i) => t.name = names[i]); this.ref = uniform(100); this.gloss = uniform(2); this.depth = uniform(1.35); this.body = uniform(.8);      // how strong the light on the surface is, how dark it gets between the locks, how much light wanders on from hair to hair
    this.mrt = T.mrt(Object.fromEntries(names.map(n => [n, vec4(0)]))); for (const n of names) this.mrt.setBlendMode(n, one).setClearColor(n, 0, 0);
    this.solid = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); this.solid.colorWrite = false; this.size = new THREE.Vector2();
    // the four sheets as one: colour times cover, and cover. In the last one what lies further in counts less, so it needs a second number for its cover; there red
    // and blue are kept, and green is guessed from the colour of the hair
    this.tone = uniform(1); this.node = T.rtt(Fn(() => { const v = this.sheets.textures.map(t => texture(t).sample(T.screenUV).toVar()), c = vec3(0).toVar(), a = float(0).toVar(), lay = (rgb, t) => { const k = exp(t.negate()).oneMinus().toVar(); c.assign(mix(c, rgb, k)); a.assign(a.add(a.oneMinus().mul(k))); }, d = v[3], rb = d.xy.div(d.z.max(1e-5)).toVar(); lay(vec3(rb.x, rb.x.mul(rb.y).max(0).sqrt().mul(this.tone), rb.y), d.w); for (const q of [v[2], v[1], v[0]]) lay(q.rgb.div(q.a.max(1e-4)), q.a); return vec4(c, a); })(), null, null, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  }
  tint(c) { this.tone.value = Math.min(4, Math.max(.2, (Math.max(c.g, .002) / Math.sqrt(Math.max(c.r, .002) * Math.max(c.b, .002))) ** .85)); }
  // far: distance to the head. Shadows on hair come from the lamps' maps, which exist once the scene has been drawn
  draw() {
    const { renderer: r, scene, camera: c } = this.stage; if (!this.stage.key.shadow.map) return; this.stage.cloud.strands?.shine(); r.getDrawingBufferSize(this.size); const w = this.size.x, h = this.size.y; this.sheets.setSize(w, h); for (const t of [this.front, this.next]) t.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    const mask = c.layers.mask, keep = [r.getRenderTarget(), r.getMRT(), r.autoClear, r.transparent]; r.autoClear = true;
    c.layers.set(LAYER.front); r.setMRT(null); r.setRenderTarget(this.front); r.render(scene, c); c.layers.set(LAYER.next); r.setRenderTarget(this.next); r.render(scene, c);
    c.layers.set(0); scene.overrideMaterial = this.solid; r.transparent = false; r.setMRT(this.mrt); r.setRenderTarget(this.sheets); r.render(scene, c); scene.overrideMaterial = null;
    c.layers.set(LAYER.hair); r.transparent = true; r.autoClear = false; r.render(scene, c);
    c.layers.mask = mask; r.setRenderTarget(keep[0]); r.setMRT(keep[1]); r.autoClear = keep[2]; r.transparent = keep[3];
  }
}
// ---------------------------------------------------------------- light
const lum = c => dot(c, vec3(.2126, .7152, .0722)), paler = c => mix(pow(c, vec3(.72)), c.mul(pow(lum(c).max(1e-4), float(-.28))), .7).mul(1.4);      // the colour of light that went through many hairs: brighter than one hair, but not another hue
// light of the room from a direction: averaged over the half sphere (dull), or only blurred (shiny)
const sky = (stage, n, k1, k2) => { const c = i => stage.sky.element(i), { x, y, z } = n; return c(0).mul(.282095).add(c(1).mul(y).add(c(2).mul(z)).add(c(3).mul(x)).mul(.488603 * k1)).add(c(4).mul(x.mul(y)).add(c(5).mul(y.mul(z))).add(c(7).mul(x.mul(z))).mul(1.092548 * k2)).add(c(6).mul(z.mul(z).mul(3).sub(1)).mul(.315392 * k2)).add(c(8).mul(x.mul(x).sub(y.mul(y))).mul(.546274 * k2)).max(0); };
// how much of a lamp's light a point gets past everything else, asked at a point only
export const lit = (stage, light, uHalf, world, area) => { const m = light.shadow.map?.depthTexture; if (!m) return float(1); const q = T.lightShadowMatrix(light).mul(vec4(world, 1)).xyz.toVar(), S = light.shadow.mapSize.x, uv = vec2(q.x, q.y.oneMinus()), k = float(.5).div(uHalf).mul(area.mul(9).clamp(.5, 1.6)), z = q.z.mul(850); let s = float(0); for (const [x, y] of [[0, .3], [.8, -.1], [-.6, .6], [-.5, -.75], [.35, .95]]) s = s.add(T.step(z.sub(.35), textureLoad(m, ivec2(uv.add(vec2(x, y).mul(k)).clamp(0, .999).mul(S))).r.mul(850))); return s.mul(.2); };
// what reaches a point of a hair at wp, which runs along tw and is seen from V: both lamps, through the other hair and past everything else, and the room. open: how much of the sky is seen through the other hair, as a direction and a mean
export const reach = (stage, wp, tw, V, open, mean) => { const L = stage.hair, fake = normalize(V.sub(tw.mul(dot(tw, V)))).toVar(), out = wp.add(V.mul(.2)).toVar(), past = stage.cloud.through(wp).toVar(), deep = L.depth, room = pow(mean, deep.mul(1.3)).mul(.92).add(.08);
  return { lamps: vec2(pow(past.x, deep).mul(lit(stage, stage.key, stage.uHalf, out, stage.area.key)), pow(past.y, deep).mul(lit(stage, stage.rim, stage.uHalf, out, stage.area.rim))), room: vec4(sky(stage, normalize(fake.mul(.6).add(open)), .6667, .25), lum(sky(stage, normalize(fake.add(tw.mul(-.25))), .92, .66))).mul(room) }; };
// o.vertex() gives { p, tg, w, x, t, rnd, open, ao, r }: place and direction in the body's frame, width of the ribbon, where across it (-1..1) and along it (0..1), a number of its own,
// how much of the sky is seen through the other hair as a direction and a mean, thickness of one hair, and its dye if it has any. Instead of open: what reaches it (reached), if that is known. o.hairs: on every ribbon.
// o.color(t, h, h2, cm, dye, lot): colour of one hair t along its way, cm from the root; h and h2 are its own two numbers, lot that of its lock if o.lots says that rnd carries one: sixteen times it, in front of the point
export function fibreMaterial(stage, u, o) {
  const m = add(new THREE.NodeMaterial()), A = T.varyingProperty('vec4', 'hlFa'), B = T.varyingProperty('vec4', 'hlFb'), D = T.varyingProperty('vec4', 'hlFd'), E = T.varyingProperty('vec4', 'hlFe'), Q = T.varyingProperty('vec4', 'hlFq'), L = stage.hair; m.side = THREE.DoubleSide; m.forceSinglePass = true; const W2 = T.modelWorldMatrix, H = o.hairs || 1;
  m.positionNode = Fn(() => {
    const v = o.vertex(), cam = T.modelWorldMatrixInverse.mul(vec4(T.cameraPosition, 1)).xyz, view = cam.sub(v.p).toVar(), far = view.length().toVar(), px = far.mul(u.px).toVar(), sd = normalize(cross(v.tg, view)), w = v.w.toVar(), hw = w.mul(H > 1 ? .62 : 0).add(v.r).add(px.mul(.7)).toVar(), wp = W2.mul(vec4(v.p, 1)).xyz.toVar(), tw = normalize(W2.mul(vec4(v.tg, 0)).xyz).toVar(), V = normalize(T.cameraPosition.sub(wp)).toVar();
    const by = v.reached || reach(stage, wp, tw, V, W2.mul(vec4(v.open.xyz, 0)).xyz.toVar(), v.open.w);
    if (v.dye) Q.assign(v.dye); A.assign(vec4(v.x.mul(hw), v.t, px, w)); B.assign(vec4(cameraViewMatrix.mul(vec4(tw, 0)).xyz, v.rnd)); D.assign(vec4(by.lamps, v.r.mul(v.only), v.len)); E.assign(by.room);
    return v.p.add(sd.mul(v.x).mul(hw));
  })();
  m.colorNode = Fn(() => {
    const x = A.x, t = A.y, f = A.z.mul(1.35).toVar(), w = A.w, r0 = D.z.abs().toVar(), rnd = fract(B.w).toVar(), lot = floor(B.w).div(15).toVar(), taper = float(4.2).div(D.w.max(4)).clamp(.05, .22).toVar(), cm = t.mul(D.w).toVar(), alone = D.z.lessThan(0), root = min(D.w.mul(.05), float(o.root || 0)).toVar(), clear = float(1).toVar(), sum = float(0).toVar(), hue = float(0).toVar(), tone = float(0).toVar();
    // each hair of the ribbon: where it runs, how thick it is here, and how much of the pixel it covers
    for (let i = 0; i < H; i++) { const h = fract(rnd.mul(91.7 + i * 13.31).add(i * .377)).toVar(), h2 = fract(h.mul(57.31)), h3 = fract(h.mul(173.7)), mid = H > 1 ? w.mul(sin(t.mul(h2.mul(o.curls ?? 9).add(2)).add(h.mul(6.28))).mul(.62 / H + .05).add((i + .5) / H - .5)) : float(0), r = r0.mul(h3.mul(.6).add(.7)).mul(o.tip ? o.tip(t, h2) : h2.sub(1).mul(taper).add(1).sub(t).div(taper).clamp().sqrt()), d = x.sub(mid), c = min(d.add(f.mul(.5)), r).sub(max(d.sub(f.mul(.5)), r.negate())).div(f).clamp(0, .97).mul(o.root ? smoothstep(h3.mul(root), h3.mul(root).add(.04), cm) : 1).toVar(); if (i) c.mulAssign(alone.select(0, 1)); clear.mulAssign(c.oneMinus()); sum.addAssign(c); hue.addAssign(c.mul(h)); tone.addAssign(c.mul(h2)); }
    const al = clear.oneMinus().mul(o.alpha ?? 1).toVar(); T.Discard(al.lessThan(.004)); hue.divAssign(sum); tone.divAssign(sum);
    const c = mix(o.color(t, hue, tone, cm, Q, o.lots ? lot : null), vec3(.45), stage.clay).toVar(), b = mix(float(o.rough?.[0] ?? .30), float(o.rough?.[1] ?? .42), tone), shift = hue.sub(.5).mul(.16).add(o.shift ?? 0), V = positionViewDirection, g = normalize(B.xyz).toVar(), sv = dot(g, V).clamp(-1, 1).toVar(), cv = sv.mul(sv).oneMinus().max(0).sqrt().toVar(), many = float(o.many ?? 1).mul(L.body), soft = mix(c, paler(c), many).toVar(), gl = L.gloss, pure = c.div(lum(c).max(1e-4)).toVar(), N = normalize(V.sub(g.mul(sv))).toVar(), K = b.mul(b).add(.02).toVar(), tint = p => pow(c.max(1e-4), vec3(p)), F = q => pow(q.oneMinus().clamp(), float(5)).mul(.954).add(.046), bell = (s, q) => exp(q.mul(q).div(s.mul(s).mul(-2))).div(s.mul(2.5066));
    const lamp = (dir, col, vis) => {
      const Lv = cameraViewMatrix.mul(vec4(dir, 0)).xyz.toVar(), sl = dot(g, Lv).clamp(-1, 1).toVar(), cl = sl.mul(sl).oneMinus().max(0).sqrt().toVar(), cd = cos(sv.asin().sub(sl.asin()).abs().mul(.5)).max(.1).toVar(), cp = dot(Lv.sub(g.mul(sl)), V.sub(g.mul(sv))).div(cl.mul(cv).max(.02)).clamp(-1, 1).toVar(), ch = cp.mul(.5).add(.5).max(0).sqrt().toVar(), S = sl.add(sv).add(shift).toVar();
      const n1 = float(1.19).div(cd).add(cd.mul(.36)).reciprocal(), h = ch.mul(n1.mul(cp.mul(-.8).add(.6)).add(1)).toVar(), ft = F(cd.mul(h.mul(h).oneMinus().clamp().sqrt())).oneMinus(), fr = F(cd.mul(.5));
      const R = float(o.shine ?? 1).mul(bell(K.mul(1.414).mul(ch).max(.02), S.add(.07)).mul(ch).mul(.25).mul(F(dot(V, Lv).mul(.5).add(.5).max(0).sqrt()))), TT = tint(h.mul(n1).pow(2).oneMinus().clamp().sqrt().mul(.5).div(cd)).mul(bell(K.mul(.5).add(.02), S.sub(.035)).mul(ft.mul(ft)).mul(exp(cp.mul(-3.65).sub(3.98)))), TRT = tint(float(.8).div(cd)).mul(bell(K.mul(2), S.sub(.14)).mul(fr.oneMinus().pow(2).mul(fr)).mul(exp(cp.mul(17).sub(16.78))));
      return col.mul(cl.mul(vis).mul(TT.add(TRT.mul(gl)).add(vec3(R.mul(gl)))).add(soft.mul(pow(pure, vec3(vis.oneMinus().mul(.8)))).mul(mix(dot(N, Lv).add(1).mul(.25).clamp(), cl, .33)).mul(vis.mul(vis.mul(.6).add(.4))).mul(.24)));
    };
    const col = lamp(stage.uKeyD, stage.uKeyC, D.x).add(lamp(stage.uRimD, stage.uRimC, D.y)).add(E.xyz.mul(soft).mul(Math.PI * .15)).add(c.sqrt().mul(.13).add(.014).mul(E.w).mul(gl)).max(0).min(12).toVar();
    // which sheet: how far behind the outermost hair, and behind the next. The small pictures are a little too generous along the edge of a lock, so
    // a hair that lies on the surface right beside the lock counts as well, unless that is much further back
    const at = T.screenCoordinate.xy.mul(.5).sub(.5).floor().toVar(), z = positionView.z.negate().sub(L.ref).toVar(), four = [[0, 0], [1, 0], [0, 1], [1, 1]].map(o => ivec2(at.add(vec2(...o))).max(ivec2(0, 0)).toVar());
    const behind = (tex, none) => { const v = four.map(q => { const v = textureLoad(tex, q).toVar(); return mix(float(900), v.x, v.a).toVar(); }), first = v.reduce((p, q) => min(p, q)).toVar(), s = max(z.sub(first), 0).toVar(); for (const q of v) s.assign(min(s, mix(z.sub(q).abs(), float(900), T.step(.3, q.sub(first))))); return [T.select(first.lessThan(500), s, float(none)).toVar(), first]; };
    const [s1] = behind(L.front.texture, 0), [s2, z2] = behind(L.next.texture, 9), in1 = smoothstep(SKIN[0] * .5, SKIN[0] * 1.5, s1).toVar(), at2 = smoothstep(-.25, -.05, z.sub(z2)).toVar(), in2 = smoothstep(SKIN[1] * .5, SKIN[1] * 1.5, s2).toVar();
    const wt = [in1.oneMinus(), in1.mul(at2.oneMinus()), in1.mul(at2).mul(in2.oneMinus()), in1.mul(at2).mul(in2)], tau = al.min(.985).oneMinus().log().negate().toVar();
    wt.slice(0, 3).forEach((k, i) => sheet[i].assign(vec4(col, 1).mul(tau.mul(k)))); const deep = tau.mul(wt[3]).toVar(), near = exp(s2.mul(-4)).max(.003).mul(deep).toVar(); sheet[3].assign(vec4(col.r.mul(near), col.b.mul(near), near, deep)); return vec4(col, al);
  })();
  m.mrtNode = T.mrt(Object.fromEntries(names.map((n, i) => [n, sheet[i]]))); for (const n of names) m.mrtNode.setBlendMode(n, one); return m;
}
// how far away the outermost hair is, seen at half the size with wider ribbons and without strays: a single hair that hovers over the others would put
// all of them into its shade and draw a dotted dark line beside itself. behind: only what lies well behind that
export function frontMaterial(stage, u, o, behind) {
  const m = new THREE.NodeMaterial(), t = T.varyingProperty('float', 'hlFt'); m.side = THREE.DoubleSide;
  m.positionNode = Fn(() => { const v = o.vertex(), cam = T.modelWorldMatrixInverse.mul(vec4(T.cameraPosition, 1)).xyz, view = cam.sub(v.p).toVar(), sd = normalize(cross(v.tg, view)); t.assign(v.t); return v.p.add(sd.mul(v.x).mul(T.select(v.w.greaterThan(0), v.w.mul(.7).max(view.length().mul(u.px).mul(1.4)), float(0)))); })();
  m.fragmentNode = Fn(() => { const z = positionView.z.negate().sub(stage.hair.ref).toVar(); T.Discard(t.greaterThan(.88)); if (behind) { const f = textureLoad(stage.hair.front.texture, ivec2(T.screenCoordinate.xy)); T.Discard(z.lessThan(f.x.add(GAP))); } return vec4(z, 0, 0, 1); })(); return m;
}
