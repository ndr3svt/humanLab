// The character: loads data, owns the recipe state, and turns parameters into meshes every frame.
import { THREE, T, BoneTexture, skinNode } from './gfx.js';
import { unpack } from './data.js';
import { Rig, NP } from './rig.js';
import { Morph } from './morph.js';
import { Part } from './part.js';
import { skinUniforms, headMaterial, armMaterial, loadTex } from './skin.js';
import { Garment, foldWeights } from './garment.js';
import { clothUniforms, teeMaterial, jeansMaterial, shoeMaterial } from './cloth.js';
import { Eye, EyeWet, eyeUniforms } from './eyes.js';
import { Mouth } from './mouth.js';
import { buildHair, FaceHair, hairUniforms } from './hair.js';

export class Human {
  constructor(stage, base = './data/') { this.stage = stage; this.base = base; this.group = new THREE.Group(); stage.scene.add(this.group); this.p = new Float32Array(NP); this.expr = new Float32Array(72); this.coef = new Float32Array(45); this.gaze = { yaw: 0, pitch: 0 }; this.asym = 1; this.useCorrectives = true; }
  async loadAssets(progress = () => {}) {
    const files = { rig: 'rig.bin', head: 'head.bin', arms: 'arms.bin', tee: 'tee.bin', jeans: 'jeans.bin', shoes: 'shoes.bin' }, img = { a: 'head_a.jpg', n: 'head_n.jpg', c: 'head_c.jpg', w: 'head_w.jpg', iris: 'iris.png', sclera: 'sclera.jpg', aa: 'arm_a.jpg', an: 'arm_n.jpg', ac: 'arm_c.jpg', jersey: 'jersey.jpg', denim: 'denim.jpg', noise: 'noise.jpg' };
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
    this.arms = new Morph(D.arms); this.armPart = new Part(this.arms, armMaterial(stage, this.bones, X, this.u)); this.group.add(this.armPart.mesh);
    this.cu = clothUniforms(); this.garments = {}; for (const [k, mk] of [['tee', teeMaterial], ['jeans', jeansMaterial], ['shoes', shoeMaterial]]) { const d = D[k], g = new Garment(d); if (!d.vmap) d.vmap = Uint16Array.from({ length: g.n }, (_, i) => i); d.uv = new Uint16Array(g.n * 2); const rp = new Float32Array(g.n * 3); for (let i = 0; i < rp.length; i++) rp[i] = d.rp[i] * d.meta.rps; const p = new Part(g, mk(stage, this.bones, d, X, this.cu), { attrs: { rp: [rp, 3], rn: [Float32Array.from(d.rn, v => v / 127), 3], da: [d.da, 4], sz: [Float32Array.from(d.sz, v => v / 127), 1] } }); p.geo.deleteAttribute('uv'); this.garments[k] = p; this.group.add(p.mesh); }
    this.eyes = [new Eye(stage, X, this.eu, -1), new Eye(stage, X, this.eu, 1)]; for (const e of this.eyes) this.group.add(e.mesh);
    this.mouth = new Mouth(stage, this.head); this.group.add(...this.mouth.group);
    this.hu = hairUniforms(); this.hairCfg = { style: 'swept', seed: 11 }; this.head.update(null, null); this.head.normals();
    this.eyes[0].fit(this.pts(D.head.rimR, D.head.pos), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.head.rimL, D.head.pos), [3.21, 162.5, 10.55]);
    this.wet = this.eyes.map((e, i) => new EyeWet(stage, this.head, e, i)); for (const w of this.wet) this.group.add(w.mesh, w.car);
    this.faceHair = new FaceHair(stage, this.bones, this.hu, this.head, this.eyes, this.rig.J); this.group.add(...this.faceHair.group);
    // vertices near the lids, kept outside the eyeball
    const re = D.head.re; this.lidV = [[], []]; for (let i = 0; i < this.head.n; i++) if (re[i] <= 26) this.lidV[D.head.pos[i * 3] < 0 ? 0 : 1].push(i);
    this.setIdentity();
  }
  pts(rim, src) { return Array.from(rim, i => [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]]); }
  // slight natural asymmetry, a smooth warp shared by everything on the head
  asymWarp(P) { const a = this.asym; if (!a) return; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (y < 145) continue; const f = Math.min(1, Math.max(0, (z - 2) / 6)); P[i] += a * f * (.075 * Math.exp(-(((y - 156) / 4) ** 2)) - .03 * Math.exp(-(((y - 160) / 1.6) ** 2)) * Math.exp(-((x / 2.5) ** 2))); P[i + 1] += a * f * (.045 * Math.tanh(x / 2.5) * Math.exp(-(((y - 163.4) / 2.6) ** 2)) - .055 * Math.tanh(x / 1.6) * Math.exp(-(((y - 155.6) / 1.6) ** 2))); } }
  setIdentity() {
    this.head.identity(this.coef); this.asymWarp(this.head.base);
    const D = this.D.head;
    this.eyes[0].fit(this.pts(D.rimR, this.head.base), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.rimL, this.head.base), [3.21, 162.5, 10.55]);
    for (const e of this.eyes) e.R -= .03;
    this.arms.identity(this.coef); for (const g of Object.values(this.garments)) g.m.identity(this.coef);
    this.mouth.fit(); this.head.update(null, null); this.head.normals(); this.setHair();
  }
  setHair(cfg) { Object.assign(this.hairCfg, cfg); if (this.hair) { this.group.remove(this.hair.mesh); this.hair.geo.dispose(); this.hair.mesh.material.dispose(); } this.hair = null; if (this.hairCfg.style === 'bald') return; this.hair = buildHair(this.stage, this.bones, this.hu, this.head, this.hairCfg, this.rig.J); this.group.add(this.hair.mesh); }
  boneMatrix(j) { const b = this.rig.bones, o = j * 12; return new THREE.Matrix4().set(b[o], b[o + 1], b[o + 2], b[o + 3], b[o + 4], b[o + 5], b[o + 6], b[o + 7], b[o + 8], b[o + 9], b[o + 10], b[o + 11], 0, 0, 0, 1); }
  refresh() {
    const r = this.rig, H = this.head, E = this.expr;
    r.fk(this.p); this.bones.set(r.updateBones()); const act = this.useCorrectives ? r.activations() : null;
    H.update(E, act);
    for (let s = 0; s < 2; s++) { const e = this.eyes[s], c = e.c, re = this.D.head.re, P = H.cur; for (const i of this.lidV[s]) { const x = P[i * 3] - c.x, y = P[i * 3 + 1] - c.y, z = P[i * 3 + 2] - c.z, l = Math.hypot(x, y, z), m = e.R + .02 + .05 * Math.min(1, re[i] / 7); if (l < m) { const k = m / l; P[i * 3] = c.x + x * k; P[i * 3 + 1] = c.y + y * k; P[i * 3 + 2] = c.z + z * k; } } }
    H.normals(); this.headPart.upload();
    this.arms.update(null, act); this.arms.normals(); this.armPart.upload(); const fw = this.folds = foldWeights(r); for (const g of Object.values(this.garments)) { g.m.update(act, fw); g.m.normals(); g.upload(); }
    const w = (a, b) => Math.max(E[a], E[b]); this.u.wrinkle.value.set(w(66, 67) * .8 + w(22, 23) * .7, w(0, 1) + w(60, 61) * .6, w(4, 5) * .9 + w(12, 13) * .15 + w(28, 29) * .3, w(32, 33) * .75 + w(58, 59) * .8 + w(70, 71) * .4 + E[8] * .4);
    const hm = this.boneMatrix(r.J.c_head), D = this.D.head; this.headM = hm; this.stage.camera.updateMatrixWorld();
    const cam = new THREE.Vector3().setFromMatrixPosition(this.stage.camera.matrixWorld);
    this.eyes[0].lids(this.pts(D.rimR, H.cur)); this.eyes[1].lids(this.pts(D.rimL, H.cur)); this.group.updateMatrixWorld();
    for (const w of this.wet) w.update(hm); this.mouth.update(E, hm); this.faceHair.update(); this.hu.px.value = 2 * Math.tan(this.stage.camera.fov * Math.PI / 360) / this.stage.renderer.domElement.height;
    for (const e of this.eyes) e.pose(hm, this.gaze.yaw + (this.gaze.verge || 0) * -e.side, this.gaze.pitch, cam);
  }
}
