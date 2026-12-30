import { sculpt } from './sculpt.js';
import { Drape, tailor } from './drape.js';
// The character: loads data, owns the recipe state, and turns parameters into meshes every frame.
import { THREE, T, BoneTexture, skinNode } from './gfx.js';
import { unpack, inflate } from './data.js';
import { Rig, NP } from './rig.js';
import { Morph } from './morph.js';
import { Part } from './part.js';
import { skinUniforms, lashMask, headMaterial, armMaterial, bodyMaterial, loadTex } from './skin.js';
import { wearUniforms, TOPS, BOTTOMS } from './wear.js';
import { TOP, BOTTOM, FEET, outfit } from './wardrobe.js';
import { Garment, Layer, foldWeights, Ease } from './garment.js';
import { clothUniforms } from './cloth.js';
import { Eye, EyeWet, eyeUniforms } from './eyes.js';
import { Mouth } from './mouth.js';
import { Motion } from './motion.js';
import { Face } from './face.js';
import { DEFAULT } from './recipe.js';
import { buildHair, FaceHair, hairUniforms } from './hair.js';
import { Collider } from './hairsim.js';

export class Human {
  constructor(stage, base = './data/') { this.physics = DEFAULT.physics; this.cuts = {}; this.strokes = []; this.stage = stage; this.base = base; this.group = new THREE.Group(); stage.scene.add(this.group); this.p = new Float32Array(NP); this.expr = new Float32Array(72); this.coef = new Float32Array(45); this.gaze = { yaw: 0, pitch: 0 }; this.asym = 1; this.neck = 0; this.spread = 0; this.useCorrectives = true; }
  async loadAssets(progress = () => {}) {
    const files = { rig: 'rig.bin', head: 'head.bin', arms: 'arms.bin', body: 'body.bin', feet: 'feet.bin', motion: 'motion.bin' }, img = { a: 'head_a.jpg', n: 'head_n.jpg', c: 'head_c.jpg', w: 'head_w.jpg', iris: 'iris.png', sclera: 'sclera.jpg', ba: 'body_a.jpg', bn: 'body_n.jpg', bc: 'body_c.jpg', aa: 'arm_a.jpg', an: 'arm_n.jpg', ac: 'arm_c.jpg', jersey: 'jersey.jpg', denim: 'denim.jpg', noise: 'noise.jpg' };
    const total = Object.keys(files).length + Object.keys(img).length; let done = 0; const tick = () => progress(++done / total);
    this.buf = async f => { const r = await fetch(this.base + f); if (!r.ok) throw new Error('Could not load ' + f); return inflate(await r.arrayBuffer()); };
    const D = this.D = {}, X = this.X = {};
    await Promise.all([...Object.entries(files).map(async ([k, f]) => { D[k] = unpack(await this.buf(f)); tick(); }), ...Object.entries(img).map(async ([k, f]) => { X[k] = await loadTex(this.base + f, { repeat: /iris|jersey|denim|noise/.test(k) }); tick(); })]);
    this.build();
  }
  build() {
    const { D, X, stage } = this, r = this.rig = new Rig(D.rig); this.bones = new BoneTexture(128);
    this.u = skinUniforms(); this.w = wearUniforms(); this.eu = eyeUniforms();
    this.head = new Morph(D.head);
    this.headPart = new Part(this.head, headMaterial(stage, this.bones, X, this.u, this.w), { attrs: { liner: [lashMask(D.head), 1], rp: [D.head.pos, 3], wr: [D.head.wr, 4], fld: [D.head.fld, 4] } });
    this.group.add(this.headPart.mesh);
    this.arms = new Morph(D.arms); this.armPart = new Part(this.arms, armMaterial(stage, this.bones, X, this.u, this.w), { attrs: { rp: [D.arms.pos, 3] } }); this.group.add(this.armPart.mesh); this.slim = this.slimSleeves(D.arms);
    const skin = bodyMaterial(stage, this.bones, X, this.u, this.w); this.body = new Morph(D.body); this.bodyPart = new Part(this.body, skin, { attrs: { rp: [D.body.pos, 3] } }); this.group.add(this.bodyPart.mesh);
    { const d = D.feet, rp = Float32Array.from(d.rp, v => v * d.meta.rps); d.face0 = d.face; this.feet = new Garment(d); this.feetPart = new Part(this.feet, skin, { attrs: { rp: [rp, 3] } }); this.group.add(this.feetPart.mesh); }
    this.cu = clothUniforms(); this.closet = {}; this.files = {}; this.garments = {}; this.layers = []; this.cur = {};
    this.eyes = [new Eye(stage, X, this.eu, -1), new Eye(stage, X, this.eu, 1)]; for (const e of this.eyes) this.group.add(e.mesh);
    this.mouth = new Mouth(stage, this.head); this.group.add(...this.mouth.group);
    this.hu = hairUniforms(); this.hairCfg = { style: 'swept', seed: 11 }; this.head.update(null, null); this.head.normals();
    this.eyes[0].fit(this.pts(D.head.rimR, D.head.pos), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.head.rimL, D.head.pos), [3.21, 162.5, 10.55]);
    this.wet = this.eyes.map((e, i) => new EyeWet(stage, this.head, e, i)); for (const w of this.wet) this.group.add(w.mesh, w.car);
    this.faceHair = new FaceHair(stage, this.bones, this.hu, this.head, this.eyes, this.rig.J); this.group.add(...this.faceHair.group);
    // vertices near the lids, kept outside the eyeball
    const re = D.head.re; this.lidV = [[], []]; for (let i = 0; i < this.head.n; i++) if (re[i] <= 26) this.lidV[D.head.pos[i * 3] < 0 ? 0 : 1].push(i);
    this.motion = new Motion(r, D.motion); this.face = new Face(3); this.setIdentity(true);
  }
  // the arm under a short sleeve is never seen: a slimmer copy cannot reach the cloth
  slimSleeves(d) { const P = new Float32Array(d.pos), a = [17.59, 141.94, -3.22], b = [34.79, 122.92, -1.85], u = b.map((v, i) => v - a[i]), L = u[0] ** 2 + u[1] ** 2 + u[2] ** 2; for (let i = 0; i < P.length; i += 3) { const s = Math.sign(P[i]), p = [P[i] * s - a[0], P[i + 1] - a[1], P[i + 2] - a[2]], t = (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) / L; let w = Math.min(1, Math.max(0, (.555 - t) / .09)); if (!w) continue; w = w * w * (3 - 2 * w) * .30; const o = p.map((v, k) => v - u[k] * t); P[i] -= o[0] * w * s; P[i + 1] -= o[1] * w; P[i + 2] -= o[2] * w; } return P; }
  pts(rim, src) { return Array.from(rim, i => [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]]); }
  // slight natural asymmetry, a smooth warp shared by everything on the head
  asymWarp(P) { const a = this.asym; if (!a) return; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (y < 145) continue; const f = Math.min(1, Math.max(0, (z - 2) / 6)); P[i] += a * f * (.075 * Math.exp(-(((y - 156) / 4) ** 2)) - .03 * Math.exp(-(((y - 160) / 1.6) ** 2)) * Math.exp(-((x / 2.5) ** 2))); P[i + 1] += a * f * (.045 * Math.tanh(x / 2.5) * Math.exp(-(((y - 163.4) / 2.6) ** 2)) - .055 * Math.tanh(x / 1.6) * Math.exp(-(((y - 155.6) / 1.6) ** 2))); } }
  // neck thickness: a smooth widening around the neck's own axis, shared by skin and collar. The jaw, skull and shoulders keep their shape
  neckAt(x, y, z, o) { const k = this.neck * .15; o[0] = o[1] = o[2] = 0; if (!k || y < 138 || y > 163) return; const S = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, dz = z - ((y - 147) * .4 - .5), r = Math.hypot(x, dz), w = k * S(138, 148, y) * (1 - S(149.5, 156.5, y)) * (1 - S(7.5, 13, r)); o[0] = x * w; o[2] = dz * w; }
  setStrokes(strokes) {
    this.strokes = strokes;
    for (const id of ['head','body','arms']) {
      const m=this[id];
      m.extra = null;
      if (!strokes.some(s=>s[0]===id)) continue;
      m.extra = new Float32Array(m.n*3);
      sculpt(m,id,strokes,m.extra);
    }
  }
  setIdentity(quick) { this.once = false; this.solidOld = true; // quick: while a slider is moving, hair keeps its last shape
    this.measureLegs(); this.head.identity(this.coef); { const B = this.head.base, o = [0, 0, 0]; for (let i = 0; i < B.length; i += 3) { this.neckAt(B[i], B[i + 1], B[i + 2], o); B[i] += o[0]; B[i + 2] += o[2]; } } this.asymWarp(this.head.base);
    const D = this.D.head;
    this.eyes[0].fit(this.pts(D.rimR, this.head.base), [-3.21, 162.5, 10.55]); this.eyes[1].fit(this.pts(D.rimL, this.head.base), [3.21, 162.5, 10.55]);
    for (const e of this.eyes) e.R -= .03;
    const warp = P => { const o = [0, 0, 0]; for (let i = 0; i < P.length; i += 3) { this.neckAt(P[i], P[i + 1], P[i + 2], o); P[i] += o[0]; P[i + 2] += o[2]; } };
    this.arms.identity(this.coef); this.body.identity(this.coef); warp(this.body.base); this.asymWarp(this.body.base); this.feet.identity(this.coef); this.feet.pos.set(this.feet.d.pos); sculpt(this.feet,'feet',this.strokes,this.feet.pos); for (const k in this.garments) this.fitGarment(this.garments[k]);
    { const half = () => { const P = this.body.base; let m = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > 84 && P[i + 1] < 104) m = Math.max(m, Math.abs(P[i])); return m; }; this.HW ??= half(); this.motion.wide = Math.min(.42, Math.max(0, (half() + (this.spread || 0) - this.HW - (this.shoulderX - 17.6) * .7) / 34)); }
    this.mouth.fit(); this.head.update(null, null); this.head.normals(); if (!quick) this.setHair();
  }
  fitGarment(p) { const m = p.m, it = p.item; m.src = it.tuck ? m.d.posT : m.d.pos; m.identity(this.coef); if (p.slot === 'top') { m.hang(DEFAULT.coef, it.low || 0); m.warp((x, y, z, o) => this.neckAt(x, y, z, o)); } else m.pos.set(m.src);
    if (p.slot !== 'feet') {
      tailor(p, this.cuts[p.id]);
      sculpt(m,p.id,this.strokes,m.pos);
    }
  }
  // ---- wardrobe. Pieces load the first time they are worn; until then the old outfit stays on
  wear(c, bareOK) {
    this.pendingColors = null;
    const key = this.want = JSON.stringify([c.top, c.bottom, c.feet, c.under, bareOK, c.sex]), f = outfit(c, c.sex, bareOK), need = [TOP[f.top], BOTTOM[f.bottom], FEET[f.feet]].filter(i => i.file && !this.files[i.file]);
    if (!need.length) { this.dress(c, bareOK); return Promise.resolve(); }
    return Promise.all(need.map(async i => { this.files[i.file] = this.prepare(i.file, unpack(await this.buf(i.file + '.bin'))); })).then(() => { if (this.want === key) this.dress(this.pendingColors || c, bareOK); });
  }
  prepare(file, d) {
    const S = d.meta.rps, n = d.meta.nv, P = d.pos; d.rp1 = Float32Array.from(d.rp, v => v * S); d.vmap ||= Uint16Array.from({ length: n }, (_, i) => i); d.uv ||= new Uint16Array(n * 2); { const seen = new Map(), I = d.inner = new Uint8Array(n), F = []; for (let i = 0; i < n; i++) { const k = d.rp[i * 3] + '|' + d.rp[i * 3 + 1] + '|' + d.rp[i * 3 + 2]; if (seen.has(k)) { I[i] = 1; F.push(i * 3, seen.get(k) * 3); } else seen.set(k, i); } d.fold = Int32Array.from(F); } // the folded-in side of each hem
    if (file === 'jeans' || file === 'shorts' || file === 'skirt') { const T = d.posT = new Float32Array(P); for (let i = 0; i < n; i++) { const y = d.rp1[i * 3 + 1], w = Math.min(1, Math.max(0, (y - 90) / 4)), x = d.rp1[i * 3], z = d.rp1[i * 3 + 2] - .5, l = Math.hypot(x, z) || 1; if (w) { T[i * 3] -= x / l * 3 * w; T[i * 3 + 2] -= z / l * 3 * w; } } } // the waistband can go under a shirt
    if (file === 'shoes') { const T = d.posT = new Float32Array(P), S = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }; for (let i = 0; i < n; i++) if (d.da[i * 4] === 210) { d.da[i * 4 + 1] = 240; const w = .75 * S(8.5, 12, d.rp1[i * 3 + 1]) + .30 * S(9.8, 11.8, d.rp1[i * 3 + 1]); for (let q = 0; q < 3; q++) T[i * 3 + q] += d.rn[i * 3 + q] / 127 * w; } } // the sock is full when no trouser leg covers it
    return d;
  }
  piece(slot, id, item) {
    let p = this.closet[slot + id]; if (!p) { const d = this.files[item.file], g = new Garment(d); p = this.closet[slot + id] = new Part(g, item.mat(this.stage, this.bones, d, this.X, this.cu, item.opt), { attrs: { rp: [d.rp1, 3], rn: [Float32Array.from(d.rn, v => v / 127), 3], da: [d.da, 4], sz: [Float32Array.from(d.sz, v => v / 127), 1] } }); p.geo.deleteAttribute('uv'); p.slot = slot; p.id = id; p.def = item; p.item = {};
      if (slot !== 'feet') p.mesh.material.roughnessNode = p.roughness = T.uniform(.86);
      this.group.add(p.mesh); }
    return p;
  }
  dress(c, bareOK) {
    this.worn = this.want;
    const f = outfit(c, c.sex, bareOK), tI = TOP[f.top], bI = BOTTOM[f.bottom], fI = FEET[f.feet], G = {};
    if (tI.file) G.top = this.piece('top', c.top, tI); if (bI.file) G.bottom = this.piece('bottom', f.bottom, bI); if (fI.file) G.feet = this.piece('feet', c.feet, fI);
    for (const k in this.closet) { const on = Object.values(G).includes(this.closet[k]); this.closet[k].mesh.visible = on; }
    if (G.top) G.top.item = { low: tI.low }; if (G.bottom) G.bottom.item = { tuck: !!tI.covers }; if (G.feet) G.feet.item = { tuck: !(G.bottom && bI.long) };
    this.dyeWear(c,f,G);
    this.garments = G; this.spread = Math.max(tI.spread || 0, G.bottom ? bI.spread || 0 : 0); const thick = fI.sole || 0; if (this.motion.thick !== thick) { this.motion.thick = thick; this.motion.soleL = null; }
    this.arms.pos0 = tI.sleeve === 'short' ? this.slim : null; this.cover(); this.link(); this.setIdentity(true);
  }
  dyeWear(c, f, G = this.garments) {
    const tI = TOP[f.top], fI = FEET[f.feet], w = this.w, fem = c.sex === 'f';
    // fitted wear; underwear is always there
    const fitT = tI.fit || (G.top || f.top !== 'bare' ? 'sports' : null), under = G.top && !tI.fit;
    if (fitT && !under) { w.top.value.set(...TOPS[fitT][0]); w.top2.value.set(...TOPS[fitT][1]); } else w.top.value.set(0, 0, 0, 0); w.bot.value.set(...BOTTOMS[f.cut]); w.sock.value = fI.sock || -9;
    if (f.swim && f.over) { w.top.value.y = BOTTOMS[f.cut][1] - .8; w.top2.value.w = 0; } // leggings go over the swimsuit
    const dye = (u, v) => { const q = u.value.set(v), g = q.r * .3 + q.g * .59 + q.b * .11; q.setRGB(q.r + (g - q.r) * .16, q.g + (g - q.g) * .16, q.b + (g - q.b) * .16); }; dye(w.cTop, tI.fit ? c.tee : c.base); dye(w.cBot, f.cut === 'swim' ? c.tee : f.over ? c.jeans : c.base); w.chest.value = f.top === 'bare' ? 1 : 0; w.bodyHair.value = fem ? 0 : .42;
  }
  // which skin can be seen: everything that is not at least 3 cm inside a piece of cloth
  cover() {
    const G = this.garments, D = this.D, all = this.showAll; this.keep = {};
    const def = this.restD ||= Object.fromEntries(['body', 'arms'].map(k => { const m = this[k], b = new Float32Array(D[k].pos), { id, ids } = D[k], N = m.n * 3; for (const q in DEFAULT.coef) { const w = DEFAULT.coef[q] * ids[q]; for (let i = 0; i < N; i++) b[i] += w * id[q * N + i]; } return [k, b]; })); const nor = this.restN ||= Object.fromEntries(['body', 'arms'].map(k => { const m = this[k], c = m.cur, n0 = m.nrm, t = m.tri; m.cur = def[k]; m.nrm = new Float32Array(m.n * 3); m.tri = m.triAll || t; m.normals(); const o = m.nrm; m.cur = c; m.nrm = n0; m.tri = t; return [k, o]; }));
    const C = 6, cell = (x, y, z) => (Math.floor(x / C) + 64) * 16384 + (Math.floor(y / C) + 8) * 128 + Math.floor(z / C) + 64, near = p => { if (p.hash) return p.hash; const h = p.hash = new Map(), r = p.m.d.rp1; for (let i = 0; i < p.m.n; i++) { const k = cell(r[i * 3], r[i * 3 + 1], r[i * 3 + 2]); (h.get(k) || h.set(k, []).get(k)).push(i); } return h; };
    for (const k of ['body', 'arms']) { const P = def[k], Nn = nor[k], n = this[k].n, keep = new Uint8Array(n).fill(1); if (!all) for (const g of [G.top, G.bottom]) if (g) { const h = near(g), r = g.m.d.rp1, da = g.m.d.da, rn = g.m.d.rn;
        for (let i = 0; i < n; i++) { if (!keep[i]) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (g.def.open && y < 100) continue; const pit = ['short', 'long'].includes(g.def.sleeve) && Math.abs(x) > 13 && Math.abs(x) < 27 && y > 116; let bd = 36, bi = -1; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const l = h.get(cell(x + a * C, y + b * C, z + c * C)); if (l) for (const j of l) { const e = (r[j * 3] - x) ** 2 + (r[j * 3 + 1] - y) ** 2 + (r[j * 3 + 2] - z) ** 2; if (e < bd && (pit || rn[j * 3] * Nn[i * 3] + rn[j * 3 + 1] * Nn[i * 3 + 1] + rn[j * 3 + 2] * Nn[i * 3 + 2] > 25)) { bd = e; bi = j; } } }
          if (bi >= 0) { const o = bi * 4, dep = Math.min(da[o], da[o + 1], da[o + 2]) * 8 / 255; if (dep > (pit ? 1.5 : 3)) keep[i] = 0; } } }
      if (!all && k === 'body' && G.feet) for (let i = 0; i < n; i++) if (P[i * 3 + 1] < 13) keep[i] = 0; this.keep[k] = keep; const full = all || keep.every(v => v); this[k === 'body' ? 'bodyPart' : 'armPart'].limit(full ? null : keep); }
    this.feetPart.mesh.visible = all || !G.feet;
  }
  // pairs of surfaces where the outer one is kept off the inner one
  link() {
    const G = this.garments, { top: t, bottom: b, feet: f } = G, fall = (x, a, c) => { x = Math.min(1, Math.max(0, (x - a) / (c - a))); return x * x * (3 - 2 * x); }, L = this.layers = [], add = (o, l, dyn) => { Object.assign(l, o); l.dyn = dyn; L.push(l); }, body = this.body, arms = this.arms, kb = this.body.use, P = this.D.body.pos;
    const by = (g, ok) => { const r = g.m.d.rp1, near = new Set(), C = 5, key = (x, y, z) => Math.round(x / C) * 1e6 + Math.round(y / C) * 1e3 + Math.round(z / C), Q = this.restD.body; for (let i = 0; i < body.n; i++) if (kb[i] && ok(Q[i * 3 + 1])) near.add(key(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2])); const o = new Uint8Array(g.m.n); for (let i = 0; i < g.m.n; i++) { const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2]; if (ok(y)) for (let a = -1; a < 2 && !o[i]; a++) for (let c = -1; c < 2 && !o[i]; c++) for (let e = -1; e < 2; e++) if (near.has(key(x + a * C, y + c * C, z + e * C))) { o[i] = 1; break; } } return o; };
    const skin = (g, ok, gap, fade = null) => { const s = g.def.open || g.slot === 'bottom' ? Uint8Array.from({ length: g.m.n }, (_, i) => +ok(g.m.d.rp1[i * 3 + 1])) : by(g, ok), g0 = gap; if (s.some(v => v)) add({ ky: 1, max: 6 }, new Layer(g.m, body, (x, y, i) => s[i], (x, y, i) => kb[i] && ok(y) && (Math.abs(x) < 18 || y < 105 || Math.sign(x) * this.restN.body[i * 3] * .74 + this.restN.body[i * 3 + 1] * .67 < -.45) && (!g.def.open || y > 82 || Math.sign(x) * this.restN.body[i * 3] > -.15), gap, fade, 2.4), g.slot === 'bottom' || g.def.open ? l => { const D = this.folds.D; l.gap = g0 + (g.def.open ? .6 : .3) * Math.min(1, Math.max(D[0], D[1]) * 1.3); } : null); };
    if (t && ['short', 'long'].includes(t.def.sleeve)) add({}, new Ease(t.m, (x, y) => Math.abs(x) > 9 && Math.abs(x) < 34 && y > 112 && y < 147, (x, y) => { x = Math.abs(x); return fall(x, 10, 14) * (1 - fall(x, 26, 32)) * fall(y, 113, 119) * (1 - fall(y, 138, 146)); }));
    if (b) skin(b, y => y < 104, b.def.open ? .45 : .32); if (t) skin(t, y => y < (t.def.one ? 104 : 140), .34, ['short', 'long'].includes(t.def.sleeve) ? (x, y) => 1 - fall(Math.abs(x), 12.5, 16) * fall(y, 112, 120) : null); // the armpit folds into itself: nothing to push there
    if (t && b && !t.def.one) add({ core: true, max: 7 }, new Layer(t.m, b.m, (x, y) => y < 116, (x, y, i) => y > 56 && b.m.d.da[i * 4] > 24, .72, (x, y) => fall(y, 109, 102)));
    if (t && t.def.sleeve === 'short') add({}, new Layer(t.m, arms, (x, y) => Math.abs(x) > 15, (x, y) => Math.abs(x) > 17 && y > 112, .42, x => fall(Math.abs(x), 15.5, 19.5)));
    if (t && t.def.sleeve === 'none') add({ max: 3 }, new Layer(t.m, arms, (x, y) => Math.abs(x) > 12 && y > 98 && y < 136, (x, y, i) => Math.abs(x) < 48 && Math.sign(x) * this.restN.arms[i * 3] * .74 + this.restN.arms[i * 3 + 1] * .67 < -.45, .15, null, 2.2));
    if (t && t.def.sleeve === 'long') add({}, new Layer(t.m, arms, x => Math.abs(x) > 38, x => Math.abs(x) > 40, .3, x => fall(Math.abs(x), 38, 44)));
    if (b && b.def.long) add({}, f ? new Layer(b.m, f.m, (x, y) => y < 30, (x, y, i) => y > 3.4 && f.m.d.da[i * 4] === 60, .2, (x, y) => fall(y, 19, 13), .55) : new Layer(b.m, this.feet, (x, y) => y < 26, (x, y) => y > 3, .3, (x, y) => fall(y, 22, 16), .7), l => { const D = this.folds.D, k = Math.min(1, Math.max(D[0], D[1]) * 1.4); l.gap = .2 + .38 * k; l.reach = .55 + .95 * k; });
  }
  // one surface where two skin parts meet: same place, same normal
  join(a, b, ring, ia, ib) { const A = a.cur, B = b.cur, n = a.nrm, m = b.nrm; for (let i = 0; i < ring.length; i += 2) { const p = ring[i + ia] * 3, q = ring[i + ib] * 3; B[q] = A[p]; B[q + 1] = A[p + 1]; B[q + 2] = A[p + 2]; } return () => { for (let i = 0; i < ring.length; i += 2) { const p = ring[i + ia] * 3, q = ring[i + ib] * 3, x = n[p] + m[q], y = n[p + 1] + m[q + 1], z = n[p + 2] + m[q + 2], l = Math.hypot(x, y, z); if (l < .2) continue; n[p] = m[q] = x / l; n[p + 1] = m[q + 1] = y / l; n[p + 2] = m[q + 2] = z / l; } }; }
  setHair(cfg) { Object.assign(this.hairCfg, cfg); if (this.hair) { this.group.remove(this.hair.mesh); (this.hair.texture || this.hair.sim?.tex)?.dispose(); this.hair.geo.dispose(); this.hair.mesh.material.dispose(); } this.hair = null; if (this.hairCfg.style === 'bald') return; this.hair = buildHair(this.stage, this.bones, this.hu, this.head, this.hairCfg, this.rig.J); this.group.add(this.hair.mesh); }
  // what hair can touch: neck, shoulders, chest, back and upper arms, plus the thickness of the cloth on them
  moveHair(dt) {
    const h = this.hair?.sim; if (!h) return; const b = h.short ? (this.scalp ||= {}) : this.solid ||= new Collider([{ m: this.body, use: (x, y) => y > 84 }, { m: this.arms, use: (x, y, z, i) => y > 116 }, { m: this.head, use: (x, y, z, i) => i % 3 === 0 && y < 159 && z < (y > 151 ? 3 : 8) && Math.abs(x) < 14 }]);
    if (!h.short && this.solidOld !== false) { b.shape(); this.solidOld = false; h.fresh = true; } const t = this.garments.top; b.gap = t ? ({ sweater: 1.9 }[t.id] || 1.25) : .8;
    h.step(dt, this.rig.bones, { x: this.motion.pos.x, y: this.motion.pos.y, z: this.motion.pos.z, yaw: this.motion.yaw }, b, this.physics);
  }
  // leg length and hip height of the current body, so that the clips fit any stature
  measureLegs() { const r = this.rig, p = new Float32Array(NP); for (let i = 136; i < NP; i++) p[i] = this.p[i]; r.fk(p); const t = r.t, J = r.J, d = (a, b) => Math.hypot(t[J[a] * 3] - t[J[b] * 3], t[J[a] * 3 + 1] - t[J[b] * 3 + 1], t[J[a] * 3 + 2] - t[J[b] * 3 + 2]), m = this.motion; m.legLen = d('l_upleg', 'l_lowleg') + d('l_lowleg', 'l_foot'); m.scale = m.legLen / 84.03; { const a = J.l_foot * 3, b = J.l_ball * 3; m.footLen = Math.hypot(t[a] - t[b], t[a + 2] - t[b + 2]); } m.hipFix = 0; this.shoulderX = t[J.l_uparm * 3]; const j = J.c_head * 4; m.restHead = Array.from(r.q.subarray(j, j + 4)); }
  update(dt) {
    this.live = true; this.dt = dt; const m = this.motion, f = this.face; m.emo = f.emo; this.actions?.update(dt); this.tracker?.update(dt); m.update(dt, this.p, f); this.expr.set(f.update(dt, m.gaze)); this.gaze.yaw = f.gaze[0]; this.gaze.pitch = f.gaze[1]; this.gaze.verge = .018; this.u.flush.value = f.flush; const w = this.physics.cloth === 'off' ? m.sway : [0,0,0]; this.cu.sway.value.set(...w); this.cu.swayS.value.set(w[1] * .5, w[1] * .3, w[2] * .5);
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
    if (!skipHead) H.normals();
    const fw = this.folds = foldWeights(r), G = this.garments, B = this.body, A = this.arms, F = this.feet, foot = this.feetPart.mesh.visible, D_ = this.D, skip = k => k === 'feet' && skipShoes;
    if (A.shown !== 0) { A.update(null, act); A.normals(); } let joins = [];
    if (B.shown !== 0) { B.update(null, act); joins.push(this.join(H, B, D_.body.headr, 0, 1), this.join(A, B, D_.body.armr, 0, 1)); B.normals(); }
    if (foot) { F.update(act); if (B.shown !== 0) joins.push(this.join(B, F, D_.feet.ring, 0, 1)); F.normals(); }
    for (const j of joins) j(); if (!skipHead || B.shown) this.headPart.upload(); if (A.shown !== 0) this.armPart.upload(); if (B.shown !== 0) this.bodyPart.upload(); if (foot) this.feetPart.upload();
    for (const k in G) if (!skip(k)) G[k].m.update(act, fw);
    if (G.bottom?.item.tuck) { // in a crouch the covered waistband folds inwards, well clear of the shirt
      const j = G.bottom.m, d = j.d, W = d.waist ||= (() => { const a = []; for (let i = 0; i < j.n; i++) { const w = Math.min(1, Math.max(0, (d.rp1[i * 3 + 1] - 90.5) / 5)); if (w) a.push([i * 3, w]); } return a; })(), k = .55 * Math.min(1, Math.max(fw.D[0], fw.D[1]) * 1.5 + fw.G[0] * .8); if (k > .01) for (const [i, w] of W) { const f = 1 - k * w; j.cur[i] *= f; j.cur[i + 2] = (j.cur[i + 2] - .5) * f + .5; } }
    for (const g of [G.top, G.bottom]) if (g) {
      if (this.physics.cloth === 'off') { if (g.sim) g.sim.fresh = true; }
      else (g.sim ||= new Drape(g)).step(this.dt || 0, r.bones, this.motion, g.fabric, this.physics);
    }
    for (const k of ['bottom', 'feet']) if (G[k] && !skip(k)) G[k].m.normals();
    // the folded-in side of a hem goes wherever its outer side is pushed
    for (const k of ['top', 'bottom']) G[k]?.m.mark();
    for (const l of this.layers) { l.dyn?.(l); l.run(r.bones); } for (const g of [G.top, G.bottom]) if (g) { g.m.calm(); const F = g.m.d.fold, c = g.m.cur, O = g.m.tucked(); for (let i = 0, k = 0; i < F.length; i += 2) { const a = F[i], b = F[i + 1]; for (let q = 0; q < 3; q++) c[a + q] = c[b + q] + O[k++]; } } for (const k of ['top', 'bottom']) G[k]?.m.normals(); for (const k in G) if (!skip(k)) G[k].upload();
    const w = (a, b) => Math.max(E[a], E[b]); this.u.wrinkle.value.set(w(66, 67) * .8 + w(22, 23) * .7, w(0, 1) + w(60, 61) * .6, w(4, 5) * .9 + w(12, 13) * .15 + w(28, 29) * .3, w(32, 33) * .75 + w(58, 59) * .8 + w(70, 71) * .4 + E[8] * .4);
    this.moveHair(this.dt || 1 / 60); this.dt = 0;
    const hm = this.boneMatrix(r.J.c_head), D = this.D.head; this.headM = hm; this.stage.camera.updateMatrixWorld();
    const cam = new THREE.Vector3().setFromMatrixPosition(this.stage.camera.matrixWorld);
    this.eyes[0].lids(this.pts(D.rimR, H.cur)); this.eyes[1].lids(this.pts(D.rimL, H.cur)); this.group.updateMatrixWorld();
    for (const w of this.wet) w.update(hm); this.mouth.update(E, hm); { const near = cam.distanceTo(new THREE.Vector3(...this.motion.toWorld([hm.elements[12], hm.elements[13] + 160 * hm.elements[5], hm.elements[14]]))); this.fh = (this.fh || 0) + 1; if (near < 220 || this.fh % 3 === 1 || !this.live) this.faceHair.update(); } this.hu.px.value = 2 * Math.tan(this.stage.camera.fov * Math.PI / 360) / this.stage.renderer.domElement.height;
    for (const e of this.eyes) e.pose(hm, this.gaze.yaw + (this.gaze.verge || 0) * -e.side, this.gaze.pitch, cam);
  }
}
