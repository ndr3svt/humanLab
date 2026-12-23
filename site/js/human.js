// The character: loads data, owns the recipe state, and turns parameters into meshes every frame.
import { THREE, T, BoneTexture, skinNode } from './gfx.js';
import { unpack } from './data.js';
import { Rig, NP } from './rig.js';
import { Morph } from './morph.js';
import { Part } from './part.js';
import { skinUniforms, headMaterial, armMaterial, loadTex } from './skin.js';
import { Garment, Layer, foldWeights } from './garment.js';
import { clothUniforms, teeMaterial, jeansMaterial, shoeMaterial } from './cloth.js';
import { Eye, EyeWet, eyeUniforms } from './eyes.js';
import { Mouth } from './mouth.js';
import { Motion } from './motion.js';
import { Face } from './face.js';
import { DEFAULT } from './recipe.js';
import { buildHair, FaceHair, hairUniforms } from './hair.js';

export class Human {
  constructor(stage, base = './data/') { this.stage = stage; this.base = base; this.group = new THREE.Group(); stage.scene.add(this.group); this.p = new Float32Array(NP); this.expr = new Float32Array(72); this.coef = new Float32Array(45); this.gaze = { yaw: 0, pitch: 0 }; this.asym = 1; this.neck = 0; this.HW = 14.6; this.useCorrectives = true; }
  async loadAssets(progress = () => {}) {
    const files = { rig: 'rig.bin', head: 'head.bin', arms: 'arms.bin', tee: 'tee.bin', jeans: 'jeans.bin', shoes: 'shoes.bin', motion: 'motion.bin' }, img = { a: 'head_a.jpg', n: 'head_n.jpg', c: 'head_c.jpg', w: 'head_w.jpg', iris: 'iris.png', sclera: 'sclera.jpg', aa: 'arm_a.jpg', an: 'arm_n.jpg', ac: 'arm_c.jpg', jersey: 'jersey.jpg', denim: 'denim.jpg', noise: 'noise.jpg' };
    const total = Object.keys(files).length + Object.keys(img).length; let done = 0; const tick = () => progress(++done / total);
    const buf = async f => { const r = await fetch(this.base + f); if (!r.ok) throw new Error('Could not load ' + f); return r.arrayBuffer(); };
    const D = this.D = {}, X = this.X = {};
    await Promise.all([...Object.entries(files).map(async ([k, f]) => { D[k] = unpack(await buf(f)); tick(); }), ...Object.entries(img).map(async ([k, f]) => { X[k] = await loadTex(this.base + f, { repeat: /iris|jersey|denim|noise/.test(k) }); tick(); })]);
    this.build();
  }
  build() {
    const { D, X, stage } = this, r = this.rig = new Rig(D.rig); this.bones = new BoneTexture(128);
    this.u = skinUniforms(); this.eu = eyeUniforms();
    this.head = new Morph(D.head);
    this.headPart = new Part(this.head, headMaterial(stage, this.bones, X, this.u), { attrs: { wr: [D.head.wr, 4], fld: [D.head.fld, 4] } });
    this.group.add(this.headPart.mesh);
    this.arms = new Morph(D.arms); this.slimSleeves(D.arms); this.armPart = new Part(this.arms, armMaterial(stage, this.bones, X, this.u)); this.group.add(this.armPart.mesh);
    this.cu = clothUniforms(); this.garments = {}; for (const [k, mk] of [['tee', teeMaterial], ['jeans', jeansMaterial], ['shoes', shoeMaterial]]) { const d = D[k], g = new Garment(d); if (k === 'jeans') for (let i = 0; i < g.n; i++) { const S = d.meta.rps, y = d.rp[i * 3 + 1] * S, w = Math.min(1, Math.max(0, (y - 90) / 4)), x = d.rp[i * 3] * S, z = d.rp[i * 3 + 2] * S - .5, l = Math.hypot(x, z) || 1; if (w) { d.pos[i * 3] -= x / l * 3 * w; d.pos[i * 3 + 2] -= z / l * 3 * w; } }     // the waistband sits under the shirt
      if (!d.vmap) d.vmap = Uint16Array.from({ length: g.n }, (_, i) => i); d.uv = new Uint16Array(g.n * 2); const rp = new Float32Array(g.n * 3); for (let i = 0; i < rp.length; i++) rp[i] = d.rp[i] * d.meta.rps; const p = new Part(g, mk(stage, this.bones, d, X, this.cu), { attrs: { rp: [rp, 3], rn: [Float32Array.from(d.rn, v => v / 127), 3], da: [d.da, 4], sz: [Float32Array.from(d.sz, v => v / 127), 1] } }); p.geo.deleteAttribute('uv'); this.garments[k] = p; this.group.add(p.mesh); }
    this.eyes = [new Eye(stage, X, this.eu, -1), new Eye(stage, X, this.eu, 1)]; for (const e of this.eyes) this.group.add(e.mesh);
    this.mouth = new Mouth(stage, this.head); this.group.add(...this.mouth.group);
    this.hu = hairUniforms(); this.hairCfg = { style: 'swept', seed: 11 }; this.head.update(null, null); this.head.normals();
    this.eyes[0].fit(this.pts(D.head.rimR, D.head.pos), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.head.rimL, D.head.pos), [3.21, 162.5, 10.55]);
    this.wet = this.eyes.map((e, i) => new EyeWet(stage, this.head, e, i)); for (const w of this.wet) this.group.add(w.mesh, w.car);
    this.faceHair = new FaceHair(stage, this.bones, this.hu, this.head, this.eyes, this.rig.J); this.group.add(...this.faceHair.group);
    // vertices near the lids, kept outside the eyeball
    const re = D.head.re; this.lidV = [[], []]; for (let i = 0; i < this.head.n; i++) if (re[i] <= 26) this.lidV[D.head.pos[i * 3] < 0 ? 0 : 1].push(i);
    this.motion = new Motion(r, D.motion); this.face = new Face(3); this.setIdentity();
  }
  // the arm under the sleeve is never seen: make it slimmer so that it cannot reach the cloth
  slimSleeves(d) { const P = d.pos, a = [17.59, 141.94, -3.22], b = [34.79, 122.92, -1.85], u = b.map((v, i) => v - a[i]), L = u[0] ** 2 + u[1] ** 2 + u[2] ** 2; for (let i = 0; i < P.length; i += 3) { const s = Math.sign(P[i]), p = [P[i] * s - a[0], P[i + 1] - a[1], P[i + 2] - a[2]], t = (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) / L; let w = Math.min(1, Math.max(0, (.555 - t) / .09)); if (!w) continue; w = w * w * (3 - 2 * w) * .30; const o = p.map((v, k) => v - u[k] * t); P[i] -= o[0] * w * s; P[i + 1] -= o[1] * w; P[i + 2] -= o[2] * w; } }
  pts(rim, src) { return Array.from(rim, i => [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]]); }
  // slight natural asymmetry, a smooth warp shared by everything on the head
  asymWarp(P) { const a = this.asym; if (!a) return; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (y < 145) continue; const f = Math.min(1, Math.max(0, (z - 2) / 6)); P[i] += a * f * (.075 * Math.exp(-(((y - 156) / 4) ** 2)) - .03 * Math.exp(-(((y - 160) / 1.6) ** 2)) * Math.exp(-((x / 2.5) ** 2))); P[i + 1] += a * f * (.045 * Math.tanh(x / 2.5) * Math.exp(-(((y - 163.4) / 2.6) ** 2)) - .055 * Math.tanh(x / 1.6) * Math.exp(-(((y - 155.6) / 1.6) ** 2))); } }
  // neck thickness: a smooth widening around the neck's own axis, shared by skin and collar. The jaw, skull and shoulders keep their shape
  neckAt(x, y, z, o) { const k = this.neck * .15; o[0] = o[1] = o[2] = 0; if (!k || y < 138 || y > 163) return; const S = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, dz = z - ((y - 147) * .4 - .5), r = Math.hypot(x, dz), w = k * S(138, 148, y) * (1 - S(149.5, 156.5, y)) * (1 - S(7.5, 13, r)); o[0] = x * w; o[2] = dz * w; }
  setIdentity(quick) { this.once = false; // quick: while a slider is moving, hair keeps its last shape
    this.measureLegs(); this.head.identity(this.coef); { const B = this.head.base, o = [0, 0, 0]; for (let i = 0; i < B.length; i += 3) { this.neckAt(B[i], B[i + 1], B[i + 2], o); B[i] += o[0]; B[i + 2] += o[2]; } } this.asymWarp(this.head.base);
    const D = this.D.head;
    this.eyes[0].fit(this.pts(D.rimR, this.head.base), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.rimL, this.head.base), [3.21, 162.5, 10.55]);
    for (const e of this.eyes) e.R -= .03;
    this.arms.identity(this.coef); for (const g of Object.values(this.garments)) g.m.identity(this.coef); { const t = this.garments.tee.m; t.hang(DEFAULT.coef); t.warp((x, y, z, o) => this.neckAt(x, y, z, o)); this.motion.wide = Math.min(.42, Math.max(0, (t.halfWidth() - this.HW - (this.shoulderX - 17.6) * .7) / 34)); }
    this.mouth.fit(); this.head.update(null, null); this.head.normals(); if (!quick) this.setHair();
  }
  setHair(cfg) { Object.assign(this.hairCfg, cfg); if (this.hair) { this.group.remove(this.hair.mesh); this.hair.geo.dispose(); this.hair.mesh.material.dispose(); } this.hair = null; if (this.hairCfg.style === 'bald') return; this.hair = buildHair(this.stage, this.bones, this.hu, this.head, this.hairCfg, this.rig.J); this.group.add(this.hair.mesh); }
  // leg length and hip height of the current body, so that the clips fit any stature
  measureLegs() { const r = this.rig, p = new Float32Array(NP); for (let i = 136; i < NP; i++) p[i] = this.p[i]; r.fk(p); const t = r.t, J = r.J, d = (a, b) => Math.hypot(t[J[a] * 3] - t[J[b] * 3], t[J[a] * 3 + 1] - t[J[b] * 3 + 1], t[J[a] * 3 + 2] - t[J[b] * 3 + 2]), m = this.motion; m.legLen = d('l_upleg', 'l_lowleg') + d('l_lowleg', 'l_foot'); m.scale = m.legLen / 84.03; { const a = J.l_foot * 3, b = J.l_ball * 3; m.footLen = Math.hypot(t[a] - t[b], t[a + 2] - t[b + 2]); } m.hipFix = 0; this.shoulderX = t[J.l_uparm * 3]; const j = J.c_head * 4; m.restHead = Array.from(r.q.subarray(j, j + 4)); }
  update(dt) {
    this.live = true; const m = this.motion, f = this.face; m.emo = f.emo; this.actions?.update(dt); m.update(dt, this.p, f); this.expr.set(f.update(dt, m.gaze)); this.gaze.yaw = f.gaze[0]; this.gaze.pitch = f.gaze[1]; this.gaze.verge = .018; this.u.flush.value = f.flush; const w = m.sway; this.cu.sway.value.set(...w); this.cu.swayS.value.set(w[1] * .5, w[1] * .3, w[2] * .5);
    this.group.position.set(m.pos.x, m.pos.y, m.pos.z); this.group.rotation.y = m.yaw; this.group.updateMatrixWorld(true); this.refresh(); if (this.actions?.holding) this.actions.hold();
  }
  boneMatrix(j) { const b = this.rig.bones, o = j * 12; return new THREE.Matrix4().set(b[o], b[o + 1], b[o + 2], b[o + 3], b[o + 4], b[o + 5], b[o + 6], b[o + 7], b[o + 8], b[o + 9], b[o + 10], b[o + 11], 0, 0, 0, 1); }
  refresh() {
    const r = this.rig, H = this.head, E = this.expr;
    r.fk(this.p); this.bones.set(r.updateBones()); const act = this.useCorrectives ? r.activations() : null;
    // far from the camera the face and shoes refresh less often; nobody can see the difference
    this.tick = (this.tick || 0) + 1; const cp = this.stage.camera.position, gp = this.group.position, far = this.live && Math.hypot(cp.x - gp.x, cp.z - gp.z) > 300, skipHead = far && this.tick % 2 === 1 && this.once, skipShoes = this.live && this.tick % 4 !== 0 && this.once; this.once = true;
    if (!skipHead) H.update(E, act);
    if (!skipHead) for (let s = 0; s < 2; s++) { const e = this.eyes[s], c = e.c, re = this.D.head.re, P = H.cur; for (const i of this.lidV[s]) { const x = P[i * 3] - c.x, y = P[i * 3 + 1] - c.y, z = P[i * 3 + 2] - c.z, l = Math.hypot(x, y, z), m = e.R + .02 + .05 * Math.min(1, re[i] / 7); if (l < m) { const k = m / l; P[i * 3] = c.x + x * k; P[i * 3 + 1] = c.y + y * k; P[i * 3 + 2] = c.z + z * k; } } }
    if (!skipHead) { H.normals(); this.headPart.upload(); }
    this.arms.update(null, act); this.arms.normals(); this.armPart.upload(); const fw = this.folds = foldWeights(r); const G = this.garments; for (const k in G) if (k !== 'shoes' || !skipShoes) G[k].m.update(act, fw); { // in a crouch the covered waistband folds inwards, well clear of the shirt
      const j = G.jeans.m, d = j.d; this.waist ||= (() => { const a = []; for (let i = 0; i < j.n; i++) { const y = d.rp[i * 3 + 1] * d.meta.rps, w = Math.min(1, Math.max(0, (y - 90.5) / 5)); if (w) a.push([i * 3, w]); } return a; })(); const k = .55 * Math.min(1, Math.max(fw.D[0], fw.D[1]) * 1.5 + fw.G[0] * .8); if (k > .01) for (const [i, w] of this.waist) { const f = 1 - k * w; j.cur[i] *= f; j.cur[i + 2] = (j.cur[i + 2] - .5) * f + .5; } }
    G.jeans.m.normals(); if (!skipShoes) G.shoes.m.normals(); const fall = (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    if (!this.layers) { const J = r.d, sh = this.sleeve = D => 0; this.layers = [new Layer(G.tee.m, G.jeans.m, (x, y) => y < 116, (x, y, i) => y > 56 && G.jeans.m.d.da[i * 4] > 24, .72, (x, y) => fall(y, 109, 102)), new Layer(G.tee.m, this.arms, (x, y, i) => Math.abs(x) > 18, (x, y) => Math.abs(x) > 19 && y > 112, .42, (x, y, i) => fall(Math.abs(x), 19, 23)), new Layer(G.jeans.m, G.shoes.m, (x, y) => y < 30, (x, y, i) => y > 3.4 && G.shoes.m.d.da[i * 4] === 60, .2, (x, y) => fall(y, 19, 13), .55)]; }
    { const k = Math.min(1, Math.max(fw.D[0], fw.D[1]) * 1.4), l = this.layers[2]; l.gap = .2 + .38 * k; l.reach = .55 + .95 * k; this.layers[0].core = true; this.layers[0].max = 7; }   // a bent ankle needs more room under the hem
    for (const l of this.layers) l.run(r.bones); G.tee.m.normals(); G.jeans.m.normals(); for (const k in G) if (k !== 'shoes' || !skipShoes) G[k].upload();
    const w = (a, b) => Math.max(E[a], E[b]); this.u.wrinkle.value.set(w(66, 67) * .8 + w(22, 23) * .7, w(0, 1) + w(60, 61) * .6, w(4, 5) * .9 + w(12, 13) * .15 + w(28, 29) * .3, w(32, 33) * .75 + w(58, 59) * .8 + w(70, 71) * .4 + E[8] * .4);
    const hm = this.boneMatrix(r.J.c_head), D = this.D.head; this.headM = hm; this.stage.camera.updateMatrixWorld();
    const cam = new THREE.Vector3().setFromMatrixPosition(this.stage.camera.matrixWorld);
    this.eyes[0].lids(this.pts(D.rimR, H.cur)); this.eyes[1].lids(this.pts(D.rimL, H.cur)); this.group.updateMatrixWorld();
    for (const w of this.wet) w.update(hm); this.mouth.update(E, hm); { const near = cam.distanceTo(new THREE.Vector3(...this.motion.toWorld([hm.elements[12], hm.elements[13] + 160 * hm.elements[5], hm.elements[14]]))); this.fh = (this.fh || 0) + 1; if (near < 220 || this.fh % 3 === 1 || !this.live) this.faceHair.update(); } this.hu.px.value = 2 * Math.tan(this.stage.camera.fov * Math.PI / 360) / this.stage.renderer.domElement.height;
    for (const e of this.eyes) e.pose(hm, this.gaze.yaw + (this.gaze.verge || 0) * -e.side, this.gaze.pitch, cam);
  }
}
