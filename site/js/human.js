// The character: loads data, owns the recipe state, and turns parameters into meshes every frame.
import { THREE, T, BoneTexture, skinNode } from './gfx.js';
import { unpack, inflate, bytes } from './data.js';
import { Rig, NP } from './rig.js';
import { Morph } from './morph.js';
import { Part } from './part.js';
import { skinUniforms, headMaterial, armMaterial, bodyMaterial, ghostMaterial, loadTex } from './skin.js';
import { makeupUniforms, eyeField } from './makeup.js';
import { wearUniforms, TOPS, BOTTOMS } from './wear.js';
import { HandForm, HAND } from './hand.js';
import { Nails } from './nails.js';
import { TOP, BOTTOM, OUTER, FEET, outfit, sewn, plainTop } from './wardrobe.js';
import { PARTS as CLOTH_PARTS } from './cloth/tailor.js';
import { METAL } from './cloth/solid.js';
import { Garment } from './garment.js';
import { Fine, spread } from './fine.js';
import { Flesh } from './flesh.js';
import { Effort } from './effort.js';
import { Clothes } from './cloth/client.js';
import { Give } from './cloth/give.js';
import { LIMB, restNormals } from './cloth/collider.js';
import { clothUniforms } from './cloth.js';
import { Posed } from './posed.js';
import { Eye, EyeWet, eyeUniforms, prof, DOME } from './eyes.js';
import { Mouth } from './mouth.js';
import { Motion, ANKLE } from './motion.js';
import { Face } from './face.js';
import { DEFAULT } from './recipe.js';
import { FaceHair, ArmHair, hairUniforms } from './hair.js';
import { Strands } from './hair/strands.js';
import { Edits } from './hair/edits.js';
import { V } from './hair/grow.js';
import { shape, features } from './form.js';
import { Hairline } from './hair/hairline.js';
import { PARTS, unpack as unpackShape } from './sculpt.js';
import { Ways, SHAPES } from './ways.js';
import { Carve } from './carve.js';
import { Clock, STEP, blend } from './clock.js';
import { touch, inner } from './pose.js';
import { lay } from './floor.js';

// the band that holds a tail or a bun
function elastic(stage, bones, { T: O, N, ax, ay, bun }, joint) {
  const m = new THREE.MeshPhysicalNodeMaterial(), at = V.add(O, N, .15), g = new THREE.TorusGeometry(bun ? 1.25 : 1.12, .30, 10, 28), p = g.attributes.position, q = g.attributes.normal, n = p.count, si = new Uint16Array(n * 4), sw = new Uint16Array(n * 4), e = v => V.add(V.add(V.mul(ax, v[0]), ay, v[1]), N, v[2]); m.positionNode = skinNode(bones); m.colorNode = T.mix(T.vec3(.018, .017, .02), T.vec3(.5), stage.clay); m.roughnessNode = T.float(.8);
  for (let i = 0; i < n; i++) { p.setXYZ(i, ...V.add(at, e([p.getX(i), p.getY(i), p.getZ(i)]))); q.setXYZ(i, ...e([q.getX(i), q.getY(i), q.getZ(i)])); si[i * 4] = joint; sw[i * 4] = 65535; } g.setAttribute('si', new THREE.BufferAttribute(si, 4)); g.setAttribute('sw', new THREE.BufferAttribute(sw, 4, true)); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; return o;
}
export class Human {
  constructor(stage, base = './data/', opt = {}) { this.stage = stage; this.base = base; this.opt = opt; this.group = new THREE.Group(); stage.scene.add(this.group); this.p = new Float32Array(NP); this.expr = new Float32Array(72); this.coef = new Float32Array(SHAPES); this.gaze = { yaw: 0, pitch: 0 }; this.asym = 1; this.neck = 0; this.spread = 0; this.useCorrectives = true; }
  async loadAssets(progress = () => {}) {
    const files = { rig: 'rig.bin', head: 'head.bin', arms: 'arms.bin', body: 'body.bin', feet: 'feet.bin', motion: 'motion.bin', ways: 'ways.bin', flesh: 'flesh.bin' }, img = { a: 'head_a.jpg', n: 'head_n.jpg', c: 'head_c.jpg', w: 'head_w.jpg', iris: 'iris.png', sclera: 'sclera.jpg', ba: 'body_a.jpg', bn: 'body_n.jpg', bc: 'body_c.jpg', aa: 'arm_a.jpg', an: 'arm_n.jpg', ac: 'arm_c.jpg', jersey: 'jersey.jpg', noise: 'noise.jpg' };
    const total = Object.keys(files).length + Object.keys(img).length; let done = 0; const tick = () => progress(++done / total);
    this.buf = async f => inflate(await bytes(this.base + f));
    const D = this.D = {}, X = this.X = {};
    await Promise.all([...Object.entries(files).map(async ([k, f]) => { D[k] = unpack(await this.buf(f)); tick(); }), ...Object.entries(img).map(async ([k, f]) => { X[k] = await loadTex(this.base + f, { repeat: /iris|jersey|denim|noise/.test(k) }); tick(); }), this.buf('mesh.bin').then(async b => { this.posing = await Posed.load(b); })]);
    this.make(); await this.take(this.head, this.arms, this.body, this.fine, this.feet); this.build(); this.clothes = new Clothes(this, this.stage, { base: this.base, mode: this.opt.physics, quality: this.opt.clothQuality }); await this.clothes.init(); { const x = await this.posing.bare(); this.give = new Give(this, () => x); } this.motion.touch = () => touch(this.rig, this.clothes.col, LIMB); this.motion.inner = () => inner(this.rig, this.clothes.col, LIMB); this.motion.lay = () => lay(this); await this.clothes.set({});
  }
  // the meshes come first: their numbers move into the memory of the module that works on them, and everything built afterwards finds them there
  make() { const D = this.D; this.line = new Hairline(D.head); this.line.draw({}); this.head = new Morph(D.head); this.arms = new Morph(D.arms); this.body = new Morph(D.body); this.fine = new Fine(this.body); const d = D.feet; d.face0 = d.face; this.feet = new Garment(d); this.arms.feels = this.fine.feels = true; this.skins = []; }
  async take(...meshes) { this.skins.push(await this.posing(...meshes)); }
  build() {
    const { D, X, stage } = this, r = this.rig = new Rig(D.rig); this.bones = new BoneTexture(128);
    this.u = skinUniforms(); this.mu = makeupUniforms(); this.w = wearUniforms(); this.eu = eyeUniforms();
    this.ways = new Ways(D.ways); this.reach = this.ways.near(D.head.pos);
    const down = restNormals(D.head.pos, this.head.triAll || this.head.tri, this.head.n); this.headPart = new Part(this.head, headMaterial(stage, this.bones, X, this.u, this.w, this.mu), { attrs: { rp: [D.head.pos, 3], nd: [Float32Array.from({ length: this.head.n }, (_, i) => -down[i * 3 + 1]), 1], hd: [this.edgeWay(), 1], mk: [eyeField(D.head, [D.head.rimR, D.head.rimL]), 4], wr: [D.head.wr, 4], fld: [D.head.fld, 4] } });
    this.group.add(this.headPart.mesh);
    this.hand = new HandForm(this.arms, r); this.handCfg = { ...HAND }; this.armPart = new Part(this.arms, armMaterial(stage, this.bones, X, this.u, this.w, this.mu, this.hand), { attrs: { rp: [D.arms.pos, 3], hj: [this.hand.hj, 4] } }); this.nails = new Nails(stage, this.bones, this.u, this.mu, this.arms); this.group.add(this.armPart.mesh, this.nails.mesh);
    const skin = bodyMaterial(stage, this.bones, X, this.u, this.w, this.mu); this.bodyPart = new Part(this.fine, skin, { attrs: { rp: [this.fine.pos, 3] } }); this.group.add(this.bodyPart.mesh);
    { const d = D.feet, rp = Float32Array.from(d.rp, v => v * d.meta.rps); this.feetPart = new Part(this.feet, skin, { attrs: { rp: [rp, 3] } }); this.group.add(this.feetPart.mesh); }
    this.cu = clothUniforms(); this.closet = {}; this.files = {}; this.garments = {}; this.layers = []; this.cur = {};
    this.eyes = [new Eye(stage, X, this.eu, -1), new Eye(stage, X, this.eu, 1)]; for (const e of this.eyes) this.group.add(e.mesh);
    this.mouth = new Mouth(stage, this.head); this.group.add(...this.mouth.group);
    this.sized = 0; this.sculpt = {}; this.sculptAt = 0; this.hu = hairUniforms(); this.hairCfg = { style: 'swept', seed: 11 }; this.head.update(null, null); this.head.normals();
    this.eyes[0].fit(this.pts(D.head.rimR, D.head.pos), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.head.rimL, D.head.pos), [3.21, 162.5, 10.55]);
    this.wet = this.eyes.map((e, i) => new EyeWet(stage, this.head, e, i)); for (const w of this.wet) this.group.add(w.mesh, w.car);
    this.faceHair = new FaceHair(stage, this.hu, this.head, this.eyes); this.group.add(...this.faceHair.group); this.armHair = new ArmHair(stage, this.hu, this.arms, this.rig); this.group.add(this.armHair.mesh);
    // vertices near the lids, kept outside the eyeball
    const re = D.head.re; this.lidV = [[], []]; for (let i = 0; i < this.head.n; i++) if (re[i] <= 26) this.lidV[D.head.pos[i * 3] < 0 ? 0 : 1].push(i);
    this.flesh = new Flesh(this); this.effort = new Effort(r, D.flesh.meta.muscles); this.motion = new Motion(r, D.motion); this.face = new Face(3); this.setIdentity();
  }
  pts(rim, src) { return Array.from(rim, i => [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]]); }
  // slight natural asymmetry, a smooth warp shared by everything on the head
  asymWarp(P) { const a = this.asym; if (!a) return; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (y < 145) continue; const f = Math.min(1, Math.max(0, (z - 2) / 6)); P[i] += a * f * (.075 * Math.exp(-(((y - 156) / 4) ** 2)) - .03 * Math.exp(-(((y - 160) / 1.6) ** 2)) * Math.exp(-((x / 2.5) ** 2))); P[i + 1] += a * f * (.045 * Math.tanh(x / 2.5) * Math.exp(-(((y - 163.4) / 2.6) ** 2)) - .055 * Math.tanh(x / 1.6) * Math.exp(-(((y - 155.6) / 1.6) ** 2))); } }
  // neck thickness: a smooth widening around the neck's own axis, shared by skin and collar. The jaw, skull and shoulders keep their shape
  neckAt(x, y, z, o) { const k = this.neck * .15; o[0] = o[1] = o[2] = 0; if (!k || y < 138 || y > 163) return; const S = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, dz = z - ((y - 147) * .4 - .5), r = Math.hypot(x, dz), w = k * S(138, 148, y) * (1 - S(149.5, 156.5, y)) * (1 - S(7.5, 13, r)); o[0] = x * w; o[2] = dz * w; }
  setIdentity(quick) { this.once = false; this.skins[0].stale = true; this.headAt = (this.headAt || 0) + 1; // quick: while a slider is moving, hair keeps its last shape
    this.measureLegs(); this.effort.fit(this.p, this.kg || 70, this.female ? 1 : 0); this.flesh.sex = this.female ? 'f' : 'm'; this.head.identity(this.coef); this.ways.move(this.coef, this.reach, this.head.base); (this.carve ||= new Carve(this.D.head, this.head.triAll || this.head.tri)).apply(this.head.base, this.faceEdges); this.u.hole.value = this.faceEdges?.holes ?? 1; { const B = this.head.base, o = [0, 0, 0]; for (let i = 0; i < B.length; i += 3) { this.neckAt(B[i], B[i + 1], B[i + 2], o); B[i] += o[0]; B[i + 2] += o[2]; } } shape(this.head.base, this.form, this.D.head.pos); if (this.form?.face) { const B = this.head.base, F = this.her ||= features(this.D.head.pos), k = this.form.face; for (let i = 0; i < B.length; i++) B[i] += k * F[i]; } this.asymWarp(this.head.base); this.shaped('head');
    const D = this.D.head;
    this.eyes[0].fit(this.pts(D.rimR, this.head.base), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.rimL, this.head.base), [3.21, 162.5, 10.55]);
    for (const e of this.eyes) e.R -= .03;
    // closing the eyes is one fixed movement, made for lids 9.4 mm apart: whoever opens them wider closes them by that much more
    this.face.lids = [D.rimL, D.rimR].map(r => { let a = -1e9, b = 1e9; for (const i of r) { const y = this.head.base[i * 3 + 1]; a = Math.max(a, y); b = Math.min(b, y); } return Math.max(1, (a - b) / .94); });
    const warp = P => { const o = [0, 0, 0]; for (let i = 0; i < P.length; i += 3) { this.neckAt(P[i], P[i + 1], P[i + 2], o); P[i] += o[0]; P[i + 2] += o[2]; } };
    this.arms.identity(this.coef); shape(this.arms.base, this.form); this.hand.shape(this.arms.base, this.handCfg); this.nails.sink(this.arms.base, this.hand.normals); this.body.identity(this.coef); warp(this.body.base); shape(this.body.base, this.form); this.asymWarp(this.body.base); this.raise(this.body.base); this.feet.identity(this.coef); this.feet.pos.set(this.feet.d.pos); for (const k of ['arms', 'body', 'feet']) this.shaped(k); for (const k in this.garments) this.fitGarment(this.garments[k]);
    this.restArms(quick);
    this.motion.refit(this.p); this.mouth.fit(); this.head.update(null, null); this.head.normals(); this.placeChest(); if (!quick) this.setHair();
  }
  // Arms hang beside the body, not inside it. How far they are held out follows from hips, waist, shoulders, arms and what is worn: the arm of
  // the standing body is moved outwards until forearm and hand only just touch. The upper forearm may press in a little, as flesh does
  restArms(quick) {
    const C = this.clothes?.col, m = this.motion; if (!C) return; const r = this.rig, keep = r.param.slice(), R = C.gather('base', new Float32Array(C.n * 4)), room = .3 + (this.spread || 0) * .4, A = [], B = []; for (let i = 0; i < C.n; i++) { const l = C.label[i], x = R[i * 4], y = R[i * 4 + 1]; if ((l === LIMB.armL || l === LIMB.hand) && x > 34) A.push(i); else if ((l === LIMB.torso || l === LIMB.legL) && x > 3 && y > 50 && y < 122) B.push(i); }
    const at = i => { const b = r.bones, o = [0, 0, 0]; for (let q = 0; q < 4; q++) { const w = C.sw[i * 4 + q]; if (!w) continue; const k = C.si[i * 4 + q] * 12; for (let c = 0; c < 3; c++) o[c] += w * (b[k + c * 4] * R[i * 4] + b[k + c * 4 + 1] * R[i * 4 + 1] + b[k + c * 4 + 2] * R[i * 4 + 2] + b[k + c * 4 + 3]); } return o; }; let w = m.wide || 0;
    for (let it = 0; it < (quick ? 2 : 5); it++) { r.fk(m.standing(this.p, w)); r.updateBones(); const side = new Map(); for (const i of B) { const [x, y, z] = at(i), k = Math.round(y / 1.6) * 1000 + Math.round(z / 1.6); if (!(side.get(k) >= x)) side.set(k, x); } let gap = 9; for (const i of A) { const [x, y, z] = at(i), a = Math.round(y / 1.6), b = Math.round(z / 1.6); let s = -1; for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) s = Math.max(s, side.get(u * 1000 + v) ?? -1); if (s > 0) gap = Math.min(gap, x - s - room + 1.1 * Math.max(0, 1 - (R[i * 4] - 34) / 15)); } const n = Math.min(.42, Math.max(0, w - gap / 56)); if (Math.abs(n - w) < .003) { w = n; break; } w = n; }
    m.wide = w; r.fk(keep); r.updateBones();
  }
  // muscles, tendons and bones that lie close under the skin stand out by a few millimetres, the leaner the person the more
  raise(B) {
    const F = this.fine, m = this.body, R0 = this.D.flesh.relief, R = F.relief ||= new Float32Array(F.n), k = this.lean ?? .8, f = this.bosom ?? 0, P = F.pos, N = restNormals(B, m.triAll || m.tri, m.n), S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    for (let i = 0; i < F.n; i++) { const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2], breast = f * S((z - 3) / 4) * S((y - 112) / 5) * S((137 - y) / 5) * S((17 - x) / 3); R[i] = R0[i] / 127 * .55 * k * (1 - breast * .92); }       // nothing of the ribs shows through a breast
    for (let i = 0; i < m.n; i++) for (let c = 0; c < 3; c++) B[i * 3 + c] += N[i * 3 + c] * R[i];
  }
  // what was shaped by hand lies on top of every measurement
  shaped(k) { const S = this.sculpt[k]; if (!S) return; const m = this[k], B = m.base || m.pos; for (let i = 0; i < B.length; i++) B[i] += S[i]; }
  setSculpt(o) { this.sculpt = {}; for (const k of PARTS) if (o[k]) this.sculpt[k] = unpackShape(o[k], this[k].n); this.sculptAt++; this.setIdentity(); }
  // after a stroke on the face: eyes, teeth and lashes find their place again
  refit() { const D = this.D.head; this.eyes[0].fit(this.pts(D.rimR, this.head.base), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.rimL, this.head.base), [3.21, 162.5, 10.55]); for (const e of this.eyes) e.R -= .03; this.mouth.fit(); }
  // stand still for the sculptor. arms: also hold them away from the body
  hold(dt, arms) { this.settle(); this.held ||= Float32Array.from(this.p.subarray(0, 136)); const k = this.heldK = Math.min(1, Math.max(0, (this.heldK || 0) + (arms ? 1 : -1) * dt * 2.5)), e = k * k * (3 - 2 * k); for (let i = 0; i < 136; i++) this.p[i] = this.held[i] * (1 - e); this.live = true; this.passed = this.dt = dt; this.refresh(); return k > 0 && k < 1; }
  release() { this.held = null; this.heldK = 0; this.motion.resume(this.p); }
  fitGarment(p) { const m = p.m; m.src = p.item.tuck ? m.d.posT : m.d.pos; m.identity(this.coef); m.pos.set(m.src); }
  // ---- wardrobe. Shoes are loaded, everything else is cut, sewn and draped for this body; until it is ready the old outfit stays on
  async wear(c, bareOK) {
    const key = this.want = JSON.stringify([sewn(c), bareOK, c.sex, c.photo, this.shape]), paint = this.paint?.key === key ? this.paint.slots : null, f = outfit(c, c.sex, bareOK, paint), tI = f.T, bI = f.B, oI = OUTER[f.outer], fI = FEET[f.feet];
    if (fI.file && !this.files[fI.file]) { const d = this.prepare(fI.file, unpack(await this.buf(fI.file + '.bin'))); if (!this.files[fI.file]) { d.garment = new Garment(d); await this.take(d.garment); this.files[fI.file] ||= d; } }
    if (this.want !== key) return; const auto = v => v && v !== 'auto' ? v : undefined, list = [], add = (slot, I) => { if (!I.cut) return; const parts = {}; for (const k in c[slot + 'Parts'] || {}) if (c[slot + 'Parts'][k].f) parts[k] = c[slot + 'Parts'][k].f; list.push({ slot, snug: !!I.snug, id: I.cut, cut: c[slot + 'Cut'], moves: c[slot + 'Moves'], acts: c[slot + 'Acts'], fabric: auto(c[slot + 'Fabric']), parts, covered: slot === 'top' && !!oI.cut || undefined }); };
    add('bottom', bI); add('top', tI); if (bI.full && !c.tuck && list.length > 1) list[1].cut = { ...list[1].cut, length: Math.max(-26, (list[1].cut?.length || 0) - 6) };       // over the gathers of a full skirt a long top would bunch up
    if (c.tuck && list.length > 1) { list.reverse(); list[0].cut = { ...list[0].cut, length: Math.max(-26, (list[0].cut?.length || 0) - 8) }; } // tucked in: worn underneath, and short enough to stay above the legs
    add('outer', oI);
   
    // the arms make room for the new clothes just before these are put on: moved apart afterwards, the hands would take a coat along
    await this.person(); if (this.want !== key) return; const worn = await this.clothes.wear(list, () => { this.spread = this.room(f); this.restArms(); }); if (worn === false || this.want !== key) return;
    if (Array.isArray(worn)) { console.warn('sewing: ' + worn.join(', ') + ' does not sit well on this body and is drawn on the skin'); this.paint = { key, slots: [...new Set([...(paint || []), ...worn])] }; return this.wear(c, bareOK); } this.dress(c, bareOK, paint); this.tint();
  }
  prepare(file, d) {
    const S = d.meta.rps, n = d.meta.nv, P = d.pos; d.rp1 = Float32Array.from(d.rp, v => v * S); d.vmap ||= Uint16Array.from({ length: n }, (_, i) => i); d.uv ||= new Uint16Array(n * 2); { const seen = new Map(), I = d.inner = new Uint8Array(n), F = []; for (let i = 0; i < n; i++) { const k = d.rp[i * 3] + '|' + d.rp[i * 3 + 1] + '|' + d.rp[i * 3 + 2]; if (seen.has(k)) { I[i] = 1; F.push(i * 3, seen.get(k) * 3); } else seen.set(k, i); } d.fold = Int32Array.from(F); } // the folded-in side of each hem
    if (file === 'shoes') { const T = d.posT = new Float32Array(P), S = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }; for (let i = 0; i < n; i++) if (d.da[i * 4] === 210) { d.da[i * 4 + 1] = 240; const w = .75 * S(8.5, 12, d.rp1[i * 3 + 1]) + .30 * S(9.8, 11.8, d.rp1[i * 3 + 1]); for (let q = 0; q < 3; q++) T[i * 3 + q] += d.rn[i * 3 + q] / 127 * w; } } // the sock is full when no trouser leg covers it
    return d;
  }
  piece(slot, id, item) {
    let p = this.closet[slot + id]; if (!p) { const d = this.files[item.file], g = d.garment; p = this.closet[slot + id] = new Part(g, item.mat(this.stage, this.bones, d, this.X, this.cu, item.opt), { attrs: { rp: [d.rp1, 3], rn: [Float32Array.from(d.rn, v => v / 127), 3], da: [d.da, 4], sz: [Float32Array.from(d.sz, v => v / 127), 1] } }); p.geo.deleteAttribute('uv'); p.slot = slot; p.id = id; p.def = item; p.item = {}; this.group.add(p.mesh); }
    return p;
  }
  dress(c, bareOK, paint) {
    const f = outfit(c, c.sex, bareOK, paint), tI = f.T, bI = f.B, oI = OUTER[f.outer], fI = FEET[f.feet], w = this.w, G = {}, fem = c.sex === 'f'; this.on = f; this.bareOK = bareOK; this.photo = !!c.photo;
    if (fI.file) G.feet = this.piece('feet', c.feet, fI); for (const k in this.closet) this.closet[k].mesh.visible = Object.values(G).includes(this.closet[k]); if (G.feet) G.feet.item = { tuck: !(bI.cut && bI.long) };
    // fitted wear; underwear is always there
    const fitT = tI.fit || (tI.cut || f.top !== 'bare' ? 'sports' : null), under = tI.cut;
    if (fitT && !under) { w.top.value.set(...TOPS[fitT][0]); w.top2.value.set(...TOPS[fitT][1]); } else w.top.value.set(0, 0, 0, 0); w.bot.value.set(...BOTTOMS[f.cut]); this.sock = fI.sock || -9;
    if (f.swim && f.over) { w.top.value.y = BOTTOMS[f.cut][1] - .8; w.top2.value.w = 0; } // leggings go over the swimsuit
    const dye = (u, v) => { const q = u.value.set(v), g = q.r * .3 + q.g * .59 + q.b * .11; q.setRGB(q.r + (g - q.r) * .16, q.g + (g - q.g) * .16, q.b + (g - q.b) * .16); }; this.paintFit = c => { dye(w.cTop, this.on.T.fit ? c.tee : c.base); dye(w.cBot, f.cut === 'swim' ? c.tee : f.over ? c.jeans : c.base); }; this.paintFit(this.paints = c); w.chest.value = f.top === 'bare' && !f.plain ? 1 : 0; this.clay(); this.placeChest(); w.bodyHair.value = fem ? 0 : .42; this.armHair.k = fem ? .28 : .9;
    this.garments = G; this.spread = this.room(f); this.soles = fI.sole || 0; this.stand();
    this.reshaped = false; this.cover(); this.setIdentity(true); this.clothes.col.shod(G.feet?.m); if (this.bare) { if (this.photo) this.strip(false); else { this.bare = false; this.strip(true); } }
  }
  // ---- under the skin. what: 'muscles', 'bones' or null. Fetched the first time it is wanted
  async inside(what) {
    this.inner = what; if (what && !this.anatomy) { this.anatomy = 'on its way'; const [{ Anatomy }, d] = await Promise.all([import('./anatomy.js'), this.buf('anatomy.bin')]); this.anatomy = new Anatomy(this, this.stage, unpack(d)); } if (typeof this.anatomy === 'string' || this.inner !== what) return; this.anatomy?.show(what); this.peel();
  }
  // Clothes step aside while bones or muscles are looked at. Somebody stays somebody (keepFace): face and hair, hands and feet keep their skin, which ends in a torn line, and of the rest a breath
  // is left along the outline. Without that only eyes and teeth stay. Of somebody from a photo nothing is shown that could be taken for them undressed: no face, and no outline of a body
  get faced() { return !this.photo && (this.keepFace?.[this.inner] ?? this.inner === 'muscles'); }
  peel() {
    const off = !!this.inner && typeof this.anatomy === 'object', face = off && this.faced, away = [...(face ? [] : [this.headPart.mesh, this.armPart.mesh, this.bodyPart.mesh, this.feetPart.mesh, this.nails.mesh, ...this.wet.flatMap(w => [w.mesh, w.car]), ...this.faceHair.group, ...this.mouth.group, this.hair?.mesh, this.hairTie, this.jewels]), ...Object.values(this.garments).map(g => g.mesh), ...Object.values(this.clothes?.parts || {}).flatMap(p => [p.mesh, p.hard?.mesh])].filter(Boolean), gone = new Set(off ? away : []);
    for (const m of this.unseen ||= new Set()) if (!gone.has(m)) { m.layers.mask = m.userData.seen; delete m.userData.seen; this.unseen.delete(m); } for (const m of gone) if (!this.unseen.has(m)) { m.userData.seen = m.layers.mask; m.layers.set(5); this.unseen.add(m); }
    this.stage.camera.layers.disable(5); this.eu.bare.value = off && !face ? 1 : 0; const now = off ? face ? 'to the neck' : this.photo ? 'photo' : 'all' : ''; if (now === (this.peeled || '')) return; this.peeled = now; this.left(face); this.haunt(off && !this.photo, face); this.stand(); this.cover(); this.shear();
  }
  // no hair while the head is without its skin, or drawn as wires
  shear() { this.hideHair = !!this.wired || (!!this.peeled && this.peeled !== 'to the neck'); if (this.hair) this.hair.mesh.visible = !this.hideHair; }
  // the skin that is left has materials of its own, made when they are first wanted
  left(on) {
    if (on && !this.torn) { const { stage, bones, X, u, w, mu, hand } = this; this.torn = [[this.headPart, headMaterial(stage, bones, X, u, w, mu, true)], [this.armPart, armMaterial(stage, bones, X, u, w, mu, hand, true)]]; const b = bodyMaterial(stage, bones, X, u, w, mu, true); this.torn.push([this.bodyPart, b], [this.feetPart, b]); for (const q of this.torn) q.push(q[0].mesh.material); }
    for (const [part, m, whole] of this.torn || []) { m.wireframe = false; part.mesh.material = on ? m : whole; }
  }
  haunt(on, face) {
    const G = this.ghosts ||= { }, key = face ? 'left' : 'all'; if (on && !G[key]) { const { stage, bones, X } = this; G[key] = [[this.headPart, 'neck'], [this.armPart, 'wrist'], [this.bodyPart, 'ankle'], ...(face ? [] : [[this.feetPart, 'ankle']])].map(([part, kind]) => { const m = new THREE.Mesh(part.geo, ghostMaterial(stage, bones, X, face ? kind : null)); m.frustumCulled = false; m.renderOrder = -1; this.group.add(m); return m; }); }
    for (const k in G) for (const m of G[k]) m.visible = on && k === key;
  }
  // on soles, or on bare feet
  stand() { this.w.sock.value = this.peeled ? -9 : this.sock ?? -9; const thick = this.peeled ? 0 : this.soles || 0; if (this.motion.thick !== thick) { this.motion.thick = thick; this.motion.soleL = null; } }
  // everything in matt clay, when it was chosen as the view
  clay(on) { if (on !== undefined) this.inClay = on; this.stage.clay.value = this.inClay ? 1 : 0; }
  // Is this a flat chest? Measured on the body itself, so that a sculpted one counts as well: how far it stands out against the breastbone and over the fold below it, in centimetres.
  // Of 1200 random people, men lie at -1.1 in the middle and women at +.35; nearly all the women and the men with a soft, full chest are above the limit
  // lean: a slim waist under a broad chest. There a man's chest stands out because of muscle, which casts a fold below it but does not reach past the breastbone as a soft, full one does
  flat(lean) {
    const B = this.body, P = B.base, D = B.d.pos, S = this.sculpt.body, sides = this.chestMap ||= [1, -1].map(s => [[10.2, 125.2, 1.6], [1.2, 125.2, 1.4], [10, 119, 1.3]].map(([x, y, r]) => { const L = []; for (let i = 0; i < B.n; i++) if (D[i * 3 + 2] > 3 && Math.hypot(D[i * 3] - s * x, D[i * 3 + 1] - y) < r) L.push(i); return L; }));
    if (S) for (let i = 0; i < B.n; i++) if (S[i * 3 + 2] > 1.2 && D[i * 3 + 2] > 3 && Math.abs(D[i * 3]) < 16 && D[i * 3 + 1] > 118 && D[i * 3 + 1] < 133) return false;
    const z = L => L.reduce((q, i) => q + P[i * 3 + 2], 0) / L.length; return sides.every(([top, bone, fold]) => { const q = z(top), out = q - z(bone); return out + .25 * (q - z(fold)) < -.55 || (lean && out < -.7); });
  }
  // may this body show a bare chest? Asked at every change, so that it also holds while a slider is moving and while new clothes are being sewn
  judge(ok) { const f = this.on; this.bareOK = ok; if (!f || f.top !== 'bare' || f.plain === !ok) return; f.plain = !ok; const w = this.w, t = plainTop(this.female ? 'f' : 'm'); f.T = { ...TOP.bare, ...(ok ? {} : { fit: t }) }; if (ok) w.top.value.set(0, 0, 0, 0); else { w.top.value.set(...TOPS[t][0]); w.top2.value.set(...TOPS[t][1]); } w.chest.value = ok ? 1 : 0; this.paintFit?.(this.paints); this.placeChest(); }
  // Nipples belong where the chest stands out most to the front and a little to the side, not at one spot of the skin: on a slim man that is higher and farther out than on a heavy one.
  // at: moved by hand, cm outwards and up
  placeChest(at) {
    if (at) this.chestAt = at; if (!this.w || !(this.w.chest.value > 0 || this.bareOK)) return; const P = this.body.base, D = this.body.d.pos, [dx, dy] = this.chestAt || [0, 0], c = Math.cos(.5), s = Math.sin(.5), L = []; let best = -1e9; for (let i = 0; i < this.body.n; i++) { const x = P[i * 3], y = P[i * 3 + 1]; if (x < 5 || x > 18 || y < 118 || y > 134 || D[i * 3 + 2] < 2) continue; const v = P[i * 3 + 2] * c + x * s - .02 * (y - 126.5) ** 2; L.push([v, i]); if (v > best) best = v; }
    let W = 0, X = 0, Y = 0; for (const [v, i] of L) { const w = Math.exp((v - best) / .12); W += w; X += w * D[i * 3]; Y += w * D[i * 3 + 1]; } if (W) this.w.spot.value.set(Math.min(20, Math.max(3, X / W + dx)), Math.min(140, Math.max(112, Y / W - .4 + dy)), 1.45);
  }
  // how far the arms are held off for these clothes
  room(f) { const a = f.T.spread || 0, o = OUTER[f.outer]; return Math.max(o.cut ? a * .5 + o.spread : a, f.B.spread || 0); }
  // colours and prints change without sewing anything again
  tint(c) {
    if (c) { this.paintFit?.(c); this.dyes = c; } const u = this.cu, P = this.clothes.parts, q = this.dyes, K = Object.keys(CLOTH_PARTS), C = this.dyeing ||= new THREE.Color(), soft = v => { C.set(v); const g = C.r * .3 + C.g * .59 + C.b * .11; return C.setRGB(C.r + (g - C.r) * .16, C.g + (g - C.g) * .16, C.b + (g - C.b) * .16); };
    for (const [slot, a, b, pattern] of [['top', u.tee, u.tee2, u.pattern], ['bottom', u.jeans, u.jeans2, u.pattern2], ['outer', u.coat, u.coat2, u.pattern3]]) { const p = P[slot]; if (!p) continue; const o = p.u, own = q?.[slot + 'Parts'] || {}; o.a.value.copy(a.value); o.b.value.copy(b.value); o.pattern.value = pattern.value; o.wash.value = u.wash.value; K.forEach((k, i) => { if (i) o.dyes[i].value.copy(own[k]?.a ? soft(own[k].a) : a.value); });
      // cords and buttons go with the cloth: light on dark, dark on light
      const l = a.value.r * .3 + a.value.g * .59 + a.value.b * .11; o.cord.value.copy(own.trim?.a ? soft(own.trim.a) : a.value).multiplyScalar(l > .5 ? .86 : 1.25).addScalar(l > .5 ? 0 : .05); o.knob.value.copy(a.value).multiplyScalar(l > .35 ? .42 : .55).addScalar(l > .35 ? .01 : .02); if (p.id === 'blouse') o.knob.value.setRGB(.72, .70, .66); o.metal.value.set(p.id === 'zip' ? METAL.silver : METAL.brass); } }
  // which skin can be seen: everything that does not lie well inside a piece of cloth
  // reshaped: a slider has changed the body and the clothes are not sewn anew yet. Until then no skin is drawn more than a finger's breadth inside them, or it would come through where the body has grown
  cover() {
    const G = this.garments, all = this.showAll || (!!this.peeled && !this.photo), keep = this.clothes.keep; for (const [k, part] of [['body', this.bodyPart], ['arms', this.armPart]]) { const n = this[k].n, K = Uint8Array.from({ length: n }, (_, i) => all || !keep ? 1 : keep[k][i] && !(this.reshaped && keep[k + 'Deep'][i])); if (!all && k === 'body' && G.feet) { const P = this.D.body.pos; for (let i = 0; i < n; i++) if (P[i * 3 + 1] < 13) K[i] = 0; } this[k].need ||= this.clothes.col.uses(this[k]); const L = K.every(v => v) ? null : K; if (k === 'arms' && this.armHair) this.armHair.keep = L; if (part.m !== this[k]) this[k].limit(L); part.limit(L); }
    for (const k of ['body', 'arms', 'head']) this[k].tuck = all || !keep ? null : keep[k + 'Tuck'];
    this.fine.tuck = this.body.tuck && spread(this.fine.T, this.body.tuck);
    this.feetPart.mesh.visible = all || !G.feet;
  }
  // one surface where two skin parts meet: same place, same normal
  join(a, b, ring, ia, ib) { const A = a.cur, B = b.cur, n = a.nrm, m = b.nrm; for (let i = 0; i < ring.length; i += 2) { const p = ring[i + ia] * 3, q = ring[i + ib] * 3; B[q] = A[p]; B[q + 1] = A[p + 1]; B[q + 2] = A[p + 2]; } return () => { for (let i = 0; i < ring.length; i += 2) { const p = ring[i + ia] * 3, q = ring[i + ib] * 3, x = n[p] + m[q], y = n[p + 1] + m[q + 1], z = n[p + 2] + m[q + 2], l = Math.hypot(x, y, z); if (l < .2) continue; n[p] = m[q] = x / l; n[p + 1] = m[q + 1] = y / l; n[p + 2] = m[q + 2] = z / l; } }; }
  // without the clothes, for shaping the body; underwear stays on
  strip(on) {
    if (this.photo) on = false; if (!!this.bare === on || !this.on) return; this.bare = on; this.showAll = on; this.clothes.show(!on); const w = this.w; if (on) { w.chest.value = this.bareOK ? 1 : w.chest.value; if (this.bareOK) this.placeChest(); this.wore = [w.top.value.clone(), w.top2.value.clone()]; if (this.on.top !== 'bare' && !TOP[this.on.top].fit && !this.bareOK) { w.top.value.set(...TOPS.sports[0]); w.top2.value.set(...TOPS.sports[1]); } } else { w.top.value.copy(this.wore[0]); w.top2.value.copy(this.wore[1]); }
    for (const k in this.closet) this.closet[k].mesh.visible = !on && Object.values(this.garments).includes(this.closet[k]); this.cover();
  }
  // how far every point of the head lies above the hairline, in cm, for the skin
  edgeWay() { const hr = this.D.head.hr; return Float32Array.from({ length: this.head.n }, (_, i) => (hr[i * 4 + 3] / 255 - .5) * 8); }
  // where the hair begins (hair/hairline.js): the skin is shaded up to there, and the next combing starts from there
  edge(o) { if (!this.line.draw(o)) return; this.headAt = (this.headAt || 0) + 1; this.headPart.renew('hd', this.edgeWay()); }
  // after the scalp was shaped: hair grows from the new surface
  reroot() { this.headAt++; this.setHair(); }
  // ---- hair is combed in the physics thread; the old style stays on until the new one is ready
  setHair(cfg) { Object.assign(this.hairCfg, cfg); return this.comb(); }
  comb() {
    if (!this.clothes) return; this.combs = (this.combs || 0) + 1; return this.combing ||= (async () => { try { let at; do { at = this.combs; await this.person(); if (this.headAt !== this.headSent) { this.headSent = this.headAt; await this.clothes.head(); } const c = { ...this.hairCfg }, g = c.style === 'bald' ? null : await this.clothes.groom(c); if (at === this.combs) this.putHair(g); } while (at !== this.combs); } catch (e) { console.warn('hair: ' + e.message); } finally { this.combing = null; } })();
  }
  putHair(g) { if (this.hair) { this.group.remove(this.hair.mesh); this.hair.dispose(); } this.hair = this.clothes.strands = null; this.stage.cloud.fill(null); if (this.hairTie) { this.group.remove(this.hairTie); this.hairTie.geometry.dispose(); this.hairTie = null; } if (!g) return; this.hair = this.clothes.strands = new Strands(this.stage, this.hu, g); this.hair.mesh.visible = !this.hideHair; this.hair.frame(this.headM || new THREE.Matrix4(), 100); this.group.add(this.hair.mesh); this.stage.cloud.fill(this.hair); this.brushed(); if (g.tie) this.group.add(this.hairTie = elastic(this.stage, this.bones, g.tie, this.rig.J.c_head)); }
  // what the hair brushes did to this style, as kept in the recipe: { d, l, c } or nothing. Shown at once, and laid into the strands by the next groom
  setBrush(o, style) { this.brushText = o || null; this.brushStyle = style; this.edits = null; this.brushed(); }
  brushed() { const H = this.hair; if (!H) return; if (H.style !== this.brushStyle) { H.lay(); return; } const { guides: n, GK: K } = H.g; if (this.edits?.n !== n || this.edits.K !== K || this.edits.style !== H.style) { this.edits = Edits.read(this.brushText, n, K); this.edits.style = H.style; } H.brush(this.edits); }
  // the tailor and the hairdresser both work on the body in its neutral pose
  async person() { const k = this.shape + '|' + this.sculptAt; if (this.sized !== k) { this.sized = k; await this.clothes.person(); } }
  // leg length and hip height of the current body, so that the clips fit any stature
  measureLegs() { const r = this.rig, p = new Float32Array(NP); for (let i = 136; i < NP; i++) p[i] = this.p[i]; r.fk(p); const t = r.t, J = r.J, d = (a, b) => Math.hypot(t[J[a] * 3] - t[J[b] * 3], t[J[a] * 3 + 1] - t[J[b] * 3 + 1], t[J[a] * 3 + 2] - t[J[b] * 3 + 2]), m = this.motion, leg = d('l_upleg', 'l_lowleg') + d('l_lowleg', 'l_foot'); if (m.build(leg, (1 - leg / 84.03) * ANKLE, [this.p, this.held, this.later?.p, ...(this.clock?.kept || []).map(k => k.o.p)])) this.flesh.still(); { const a = J.l_foot * 3, b = J.l_ball * 3; m.footLen = Math.hypot(t[a] - t[b], t[a + 2] - t[b + 2]); } this.shoulderX = t[J.l_uparm * 3]; const j = J.c_head * 4; m.restHead = Array.from(r.q.subarray(j, j + 4)); }
  update(dt) { this.settle(); this.think(dt); this.passed = dt; this.show(); }
  // the next moment: actions, movement, face. Nothing is drawn yet
  // resting: a slider of the editor is in use. Eyes, weight and fidgeting come to rest for that long
  think(dt) { { const r = this.rested = (this.rested || 0) + ((this.resting ? 1 : 0) - (this.rested || 0)) * (1 - Math.exp(-dt * 5)); this.motion.rest = this.face.rest = r; } this.live = true; this.dt = dt; const m = this.motion, f = this.face; m.emo = f.emo; this.actions?.update(dt); this.tracker?.update(dt); m.update(dt, this.p, f); this.expr.set(f.update(dt, m.gaze)); this.gaze.yaw = f.gaze[0]; this.gaze.pitch = f.gaze[1]; this.gaze.verge = .018; this.flush = f.flush; this.swing = [...m.sway]; }
  show(led) {
    const m = this.motion, w = this.swing; { const x = this.effort.strain, u = this.u; u.flush.value = this.flush + .5 * x; u.heat.value = x; u.sweat.value = Math.min(1, Math.max(0, (x - .3) / .55)) * (this.sweats ?? 1); } this.cu.sway.value.set(...w); this.cu.swayS.value.set(w[1] * .5, w[1] * .3, w[2] * .5);
    this.group.position.set(m.pos.x, m.pos.y, m.pos.z); this.group.rotation.y = m.yaw; this.group.updateMatrixWorld(true); this.led = led; this.refresh(); this.led = false; this.stage.shutter.look(this, this.passed); if (this.actions?.holding) this.actions.hold(); { const A = this.actions, on = !!A?.cur?.def.weights; if (on || this.armed) A.bells(on ? A.cur : null); this.armed = on; }
  }
  // ---- Two moments at once: while the physics thread works out the clothes for the pose after this one, the page builds and draws this one, and neither waits for the other.
  // Body and clothes advance in equal steps (clock.js), and what is on show lies between two of them. What is on show and what was thought of last differ in little: the pose, where
  // the person is, face and eyes. That little is put aside and taken out again
  lead(dt) {
    const C = this.clothes, m = this.motion, led = !!(C?.w && !C.claims && (C.any || C.strands)), K = this.clock ||= new Clock(), same = o => o.jumps === m.jumps; if (this.later) { this.put(this.later); K.drop(same); } else { K.reset(); C?.rebase(); }
    K.room = led ? C.room : Infinity; K.known = led ? C.known : Infinity; K.wait(led ? C.late || 0 : 0, Math.min(dt, .1), led ? C.ms / 1000 / STEP : 0); K.run(dt, h => { this.think(h); const r = this.rig; r.fk(this.p); r.updateBones(); this.effort.update(h, m); this.flesh.move(h, m, this.effort); if (led) { C.send(h, this.useCorrectives ? r.activations() : null, K.done + h); } }, o => this.aside(o)); if (K.over) { C?.rebase(K.over); K.over = 0; } K.drop(same);
    this.later = this.aside(this.laterAt ||= {}); this.put(this.amid(...K.pair)); this.live = true; this.passed = this.dt = K.dt; this.swung = true; this.show(led); this.swung = false;
  }
  // what is on show between two steps
  amid(a, b, k) { this.flesh.show(a.flesh, b.flesh, k); const o = blend(a, b, k, this.mid ||= { p: new Float32Array(136), e: new Float32Array(this.expr.length) }); if (o !== this.mid) return o; const q = k < .5 ? a : b, w = (x, y) => x + (y - x) * k; o.gaze = { ...q.gaze, yaw: w(a.gaze.yaw, b.gaze.yaw), pitch: w(a.gaze.pitch, b.gaze.pitch) }; o.flush = q.flush; o.swing = a.swing.map((v, i) => w(v, b.swing[i])); o.jumps = q.jumps; return o; }
  aside(o) { const m = this.motion; o.p ||= new Float32Array(136); o.e ||= new Float32Array(this.expr.length); o.p.set(this.p.subarray(0, 136)); o.e.set(this.expr); o.x = m.pos.x; o.y = m.pos.y; o.z = m.pos.z; o.yaw = m.yaw; o.gaze = { ...this.gaze }; o.flush = this.flush; o.swing = this.swing; o.jumps = m.jumps; o.flesh = this.flesh.keep(o.flesh); return o; }
  put(o) { const m = this.motion; if (o.jumps !== m.jumps) return; this.p.set(o.p); this.expr.set(o.e); m.pos.x = o.x; m.pos.y = o.y; m.pos.z = o.z; m.yaw = o.yaw; Object.assign(this.gaze, o.gaze); this.flush = o.flush; this.swing = o.swing; }
  // back to one moment, the latest one
  settle() { if (this.later) { this.put(this.later); this.later = null; } }
  boneMatrix(j) { const b = this.rig.bones, o = j * 12; return new THREE.Matrix4().set(b[o], b[o + 1], b[o + 2], b[o + 3], b[o + 4], b[o + 5], b[o + 6], b[o + 7], b[o + 8], b[o + 9], b[o + 10], b[o + 11], 0, 0, 0, 1); }
  // how large the skin is around every point while nobody moves: against that it is stretched or folded later
  atRest() { const q = this.skins[0], { arms: A, body: B, fine: F } = this, I = this.still ||= (() => { const b = new Float32Array(1536); for (let j = 0; j < 128; j++) b[j * 12] = b[j * 12 + 5] = b[j * 12 + 10] = 1; return b; })(); q.stale = false; q.set(I, null); A.update(null, null); A.normals(); q.keep(A); B.update(null, null); B.normals(); F.update(); F.normals(); q.keep(F); }
  refresh() {
    const r = this.rig, H = this.head, E = this.expr;
    if (this.skins[0].stale) this.atRest();
    r.fk(this.p); this.bones.set(r.updateBones()); const act = this.useCorrectives ? r.activations() : null; for (const q of this.skins) q.set(this.bones.data, act); if (act) (this.actShown ||= new Float32Array(3000)).set(act);
    const Ef = this.effort, step = this.live ? this.dt || 0 : 0; if (!this.swung) { if (step) Ef.update(step, this.motion); if (this.live) this.flesh.move(step, this.motion, Ef); this.flesh.seen = this.flesh.keep(this.flesh.seen); }      // with a clock the steps have done that (lead)
    // far from the camera face and shoes take turns; nobody can see the difference
    this.tick = (this.tick || 0) + 1; const cp = this.stage.camera.position, gp = this.group.position, lens = this.stage.lens || 1, far = this.live && Math.hypot(cp.x - gp.x, cp.y - 90, cp.z - gp.z) / lens > 300, skipHead = far && this.tick % 2 === 1 && this.once, skipShoes = far && this.tick % 2 === 0 && this.once; this.once = true;
    if (!skipHead) H.update(E, act);
    if (!skipHead) for (let s = 0; s < 2; s++) { const e = this.eyes[s], c = e.c, re = this.D.head.re, P = H.cur, gy = this.gaze.yaw - (this.gaze.verge || 0) * e.side, gp = this.gaze.pitch, gx = Math.sin(gy) * Math.cos(gp), gu = Math.sin(gp), gz = Math.cos(gy) * Math.cos(gp), near = Math.cos(DOME); for (const i of this.lidV[s]) { const x = P[i * 3] - c.x, y = P[i * 3 + 1] - c.y, z = P[i * 3 + 2] - c.z, l = Math.hypot(x, y, z), q = (x * gx + y * gu + z * gz) / l, m = (q > near ? e.R * prof(Math.acos(Math.min(1, q))) + .012 : e.R) + .02 + .05 * Math.min(1, re[i] / 7); if (l < m) { const k = m / l; P[i * 3] = c.x + x * k; P[i * 3 + 1] = c.y + y * k; P[i * 3 + 2] = c.z + z * k; } } }
    if (!skipHead) H.normals();
    const G = this.garments, B = this.body, A = this.arms, F = this.feet, foot = this.feetPart.mesh.visible, D_ = this.D, skip = k => k === 'feet' && skipShoes;
    A.update(null, act); this.flesh.apply('arms', Ef); this.hand.flex(this.p, A.cur, this.handCfg); if (!this.live || !far || this.tick % 3 === 0) this.nails.update(); if (A.shown !== 0) A.normals(); let joins = [];
    B.update(null, act); this.flesh.apply('body', Ef); if (B.shown !== 0) { joins.push(this.join(H, B, D_.body.headr, 0, 1), this.join(A, B, D_.body.armr, 0, 1)); B.normals(); }
    if (foot) { F.update(act); if (B.shown !== 0) joins.push(this.join(B, F, D_.feet.ring, 0, 1)); F.normals(); }
    for (const j of joins) j(); if (B.shown !== 0) { this.fine.update(); this.fine.normals(); } if (!skipHead || B.shown) this.headPart.upload(); if (A.shown !== 0) this.armPart.upload(); if (B.shown !== 0) this.bodyPart.upload(); if (foot) this.feetPart.upload();
    for (const k in G) if (!skip(k)) G[k].m.update(act);
    if (G.feet && !skip('feet')) { G.feet.m.normals(); G.feet.upload(); }
    if (this.led) this.clothes.follow(this.clock.shown); else this.clothes?.step(this.dt || 0); this.give?.run();
    const w = (a, b) => Math.max(E[a], E[b]); this.u.wrinkle.value.set(w(66, 67) * .8 + w(22, 23) * .7, w(0, 1) + w(60, 61) * .6, w(4, 5) * .9 + w(12, 13) * .15 + w(28, 29) * .3, w(32, 33) * .75 + w(58, 59) * .8 + w(70, 71) * .4 + E[8] * .4);
    this.dt = 0;
    const hm = this.boneMatrix(r.J.c_head), D = this.D.head; this.headM = hm; this.stage.camera.updateMatrixWorld();
    const cam = new THREE.Vector3().setFromMatrixPosition(this.stage.camera.matrixWorld);
    this.eyes[0].lids(this.pts(D.rimR, H.cur)); this.eyes[1].lids(this.pts(D.rimL, H.cur)); this.group.updateMatrixWorld();
    for (const w of this.wet) w.update(hm); this.mouth.update(E, hm); { const near = cam.distanceTo(new THREE.Vector3(...this.motion.toWorld([hm.elements[12], hm.elements[13] + 160 * hm.elements[5], hm.elements[14]]))) / lens; this.fh = (this.fh || 0) + 1; if (near < 220 || this.fh % 3 === 1 || !this.live) this.faceHair.update(); this.faceHair.frame(hm); this.stage.hair.ref.value = near; }
    { const e = r.J.l_wrist * 3, f = r.J.r_wrist * 3, t = r.t, d = i => cam.distanceTo(new THREE.Vector3(...this.motion.toWorld([t[i], t[i + 1], t[i + 2]]))) / lens; this.armHair.shown = A.shown !== 0 && !this.photo && !this.peeled && !this.stage.clay.value; this.armHair.update(Math.min(d(e), d(f))); } this.hu.px.value = 2 * Math.tan(this.stage.camera.fov * Math.PI / 360) / this.stage.renderer.domElement.height;
    if (this.hairTie && this.hair?.g.tie?.bun) { const { sim: q, g } = this.hair, o = (g.GK - 1) * 4, e = hm.elements; this.hairTie.position.set(...[0, 1, 2].map(i => e[i] * q[o] + e[4 + i] * q[o + 1] + e[8 + i] * q[o + 2])); }       // it goes along with the bun (hair/engine.js knot)
    this.hair?.frame(hm, (this.near = cam.distanceTo(new THREE.Vector3(...this.motion.toWorld([hm.elements[12] + hm.elements[4] * 165, hm.elements[13] + hm.elements[5] * 165, hm.elements[14] + hm.elements[6] * 165])))) / lens);
    { const on = !!this.hair?.mesh.visible, C = this.stage.cloud; C.on.value = on ? 1 : 0; C.due = on ? [hm, this.group.matrixWorld, this.hair.bounds()] : null; }       // poured when the picture is drawn, not for every step in between
    if (this.inner && typeof this.anatomy === 'object') { this.peel(); this.anatomy.update(); }
    for (const e of this.eyes) e.pose(hm, this.gaze.yaw + (this.gaze.verge || 0) * -e.side, this.gaze.pitch, cam);
  }
}
