// Motion blur, as a camera has it. While its shutter is open for a hundredth of a second a foot in a step gets three centimetres further, and the eye takes the soft streak for one movement where sixty
// crisp pictures a second would be a row of feet.
//  - Only what really gets away from the eye is soft. The eye goes along with whoever walks, so head and trunk stay crisp; and it rests on a foot that stands, although that falls back against the body.
//  - How fast each place of the picture moves goes into a small picture of its own (an eighth of the size): one soft patch for each limb, far ones first, so that a still limb in front stays crisp.
//    Clothes and hair move with the limb they are at.
//  - Then every pixel gathers what passed over it. When nothing is fast enough to be seen this step is left out altogether.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, If, vec2, vec4, float, attribute, texture, mix, smoothstep, max, length, screenUV } = T;
const OPEN = 1 / 105, STILL = 28, MOST = .045, TAPS = 11, SMALL = 8;       // seconds; cm/s below which nothing blurs; of the height of the picture
// from joint to joint, how thick with clothes on, in centimetres
const LIMBS = [['root', 'c_neck', 21], ['c_neck', 'c_head', 13, 9], ...['l_', 'r_'].flatMap(s => [['uparm', 'lowarm', 9], ['lowarm', 'wrist', 8], ['wrist', 'middle1', 8, 5], ['upleg', 'lowleg', 13], ['lowleg', 'foot', 11], ['foot', 'ball', 9, 6]].map(([a, b, r, more = 0]) => [s + a, s + b, r, more]))];
export class Shutter {
  constructor(stage) {
    this.stage = stage; this.on = false; const n = LIMBS.length, g = this.geo = new THREE.BufferGeometry(), v = this.v = new Float32Array(n * 4 * 10), ib = this.ib = new THREE.InterleavedBuffer(v, 10).setUsage(THREE.DynamicDrawUsage), put = (k, m, o) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, m, o)); put('position', 2, 0); put('st', 2, 2); put('size', 2, 4); put('va', 2, 6); put('vb', 2, 8);
    const ix = []; for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setIndex(ix); const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.vertexNode = vec4(attribute('position', 'vec2'), .5, 1); m.fragmentNode = Fn(() => { const p = attribute('st', 'vec2').toVarying(), q = attribute('size', 'vec2').toVarying(), a = attribute('va', 'vec2').toVarying(), b = attribute('vb', 'vec2').toVarying(), far = length(vec2(max(max(p.x.negate(), p.x.sub(q.x)), 0), p.y)).div(q.y), k = smoothstep(1, .6, far); return vec4(mix(a, b, p.x.div(q.x.max(1)).clamp()).mul(k), 0, k); })();
    this.scene = new THREE.Scene(); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.scene.add(mesh); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.rt = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
    this.at = new Float32Array(n * 6); this.speed = new Float32Array(n * 6); this.path = [0, 0, 0]; this.size = new THREE.Vector2(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3();
  }
  // sharp: the finished picture, as a texture. What comes back is the same with everything fast drawn out
  node(sharp) {
    const speed = texture(this.rt.texture); return Fn(() => {
      const v = speed.sample(screenUV).xy.toVar(), c = sharp.sample(screenUV).toVar(); If(length(v.mul(T.screenSize)).greaterThan(.7), () => { const off = T.interleavedGradientNoise(T.screenCoordinate.xy).sub(.5).toVar(), sum = c.rgb.toVar(); for (let i = 0; i < TAPS; i++) sum.addAssign(sharp.sample(screenUV.add(v.mul(float(i + .5).add(off).div(TAPS).sub(.5)))).rgb); c.assign(vec4(sum.div(TAPS + 1), c.a)); });
      return c;
    })();
  }
  // once for every pose on show: where the limbs are in the room and how fast they go. dt: the time since the last one
  look(h, dt) {
    // The picture waits for the clothes and shows the same moment once more (clock.js): what was fast still is
    if (!this.on || h.live && dt <= 1e-4 && this.seen && this.jumps === h.motion.jumps) return; const J = h.rig.J, t = h.rig.t, E = h.group.matrixWorld.elements, A = this.at, V = this.speed, seen = this.seen && dt > 1e-4 && dt < .1 && this.jumps === h.motion.jumps, k = 1 - Math.exp(-dt * 6); this.jumps = h.motion.jumps;
    LIMBS.forEach(([a, b], i) => [a, b].forEach((name, e) => { const j = (J[name] ?? 0) * 3, x = t[j], y = t[j + 1], z = t[j + 2], o = i * 6 + e * 3; for (let c = 0; c < 3; c++) { const now = E[c] * x + E[c + 4] * y + E[c + 8] * z + E[c + 12], v = (now - A[o + c]) / dt; if (seen) V[o + c] = Math.abs(v) < 1500 ? v : 0; else V[o + c] = 0; A[o + c] = now; } }));
    for (let c = 0; c < 3; c++) this.path[c] = seen ? this.path[c] + (V[c] - this.path[c]) * k : 0; this.seen = true;
  }
  // true when anything is fast enough to be seen; then the small picture is up to date
  draw() {
    if (!this.on || !this.seen) return false; const { stage, v, at: A, speed: V, path: P, a, b } = this, r = stage.renderer, c = stage.camera; r.getDrawingBufferSize(this.size); const W = this.size.x, H = this.size.y, px = c.projectionMatrix.elements[5] * H / 2, L = []; let most = this.ready ? 0 : 2; this.ready = true; // once at the start in any case: the card gets to know the shaders before somebody takes the first step
    for (let i = 0; i < LIMBS.length; i++) {
      const o = i * 6, q = [a, b].map((w, e) => { const s = o + e * 3, x = V[s], y = V[s + 1], z = V[s + 2], rx = x - P[0], ry = y - P[1], rz = z - P[2], u = x * x + y * y + z * z, g = rx * rx + ry * ry + rz * rz, m = u / (u + g + 1e-6), d = [rx * m + x * (1 - m), ry * m + y * (1 - m), rz * m + z * (1 - m)], l = Math.hypot(...d), f = l > STILL ? (l - STILL) / l * OPEN : 0; w.set(A[s], A[s + 1], A[s + 2]); const far = c.position.distanceTo(w), to = w.clone().set(A[s] + d[0] * f, A[s + 1] + d[1] * f, A[s + 2] + d[2] * f).project(c); w.project(c); let vx = (to.x - w.x) / 2 * W, vy = (w.y - to.y) / 2 * H; const n = Math.hypot(vx, vy), k = n > MOST * H ? MOST * H / n : 1; vx *= k; vy *= k; if (w.z < 1) most = Math.max(most, n * k); return { x: (w.x + 1) / 2 * W, y: (1 - w.y) / 2 * H, vx, vy, far, back: w.z >= 1 }; }); if (!q[0].back && !q[1].back) L.push([i, ...q]);
    }
    if (most < 1.2) return false; L.sort((p, q) => q[1].far + q[2].far - p[1].far - p[2].far); v.fill(0);
    L.forEach(([i, p, q], s) => { const [, , R, more = 0] = LIMBS[i], far = (p.far + q.far) / 2, w = R * px / Math.max(20, far) * 1.25 + Math.max(Math.hypot(p.vx, p.vy), Math.hypot(q.vx, q.vy)) * .5; let dx = q.x - p.x, dy = q.y - p.y; const l = Math.hypot(dx, dy) || 1, on = more * px / Math.max(20, far); dx /= l; dy /= l; const len = l + on; for (let e = 0; e < 4; e++) { const u = e & 1 ? len + w : -w, k = e & 2 ? w : -w, x = p.x + dx * u - dy * k, y = p.y + dy * u + dx * k; v.set([x / W * 2 - 1, 1 - y / H * 2, u, k, len, w, p.vx / W, p.vy / H, q.vx / W, q.vy / H], (s * 4 + e) * 10); } });
    this.ib.needsUpdate = true; this.rt.setSize(Math.max(8, W / SMALL | 0), Math.max(8, H / SMALL | 0)); const keep = [r.getRenderTarget(), r.getMRT(), r.autoClear], cc = r.getClearColor(this.cc ||= new THREE.Color()).clone(), ca = r.getClearAlpha(); r.setMRT(null); r.autoClear = true; r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(keep[0]); r.setMRT(keep[1]); r.autoClear = keep[2]; r.setClearColor(cc, ca); return true;
  }
}
