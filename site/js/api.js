/* Human Lab, game-facing API. Distances in centimetres, angles in radians, time in seconds.

   const lab = await HumanLab.create({ canvas, base: './data/', webgl: false, world: true, onProgress })
   lab.load(recipe)            JSON object or string; missing fields fall back to the default person
   lab.setMove([x, z], speed)  world direction and speed (about 142 walks, 350 runs); setMove(null, 0) stops
   lab.play('wave')            true, or a sentence that says why it cannot start; ids: lab.actionList()
   lab.lookAt([x, y, z])       the eyes lead, the head follows; lookAt(null) lets go
   lab.glance([x, y, z])       only the eyes go there; glance(null) gives them back to lookAt
   lab.setEmotion('happy')     neutral, happy, sad, angry, afraid, tired: face, posture and gait together
   const t = await lab.animate()   movement from a camera, a video or a recording: t.camera(), t.video(file), t.play(json)
   lab.update(dt)              advance the character and draw; lab.recipe() returns the current JSON
   a set of people from the People tab is { version, people: [recipe, ...] }: lab.load(set.people[i])
   Register your own action: ACTIONS.salute = { mask: 'arm', dur: 2, label: 'Salute', tick(a, c) { c.reach('r', {...}) } } */
import { Stage, THREE, T } from './gfx.js';
import { Human } from './human.js';
import { World } from './world.js';
import { Actions, ACTIONS } from './actions.js';
import { Measures, normalise, DEFAULT, PATTERNS } from './recipe.js';
import { COMB } from './hair/groom.js';
import { sewn } from './wardrobe.js';
import { expand } from './face.js';
import { fingered } from './hands.js';
import { setMakeup } from './makeup.js';
export { ACTIONS };
export class HumanLab {
  static async create(o) { const l = new HumanLab(); l.base = o.base || './data/'; l.stage = new Stage(o.canvas, { webgl: o.webgl }); await l.stage.init(); const h = l.human = new Human(l.stage, o.base || './data/', { physics: o.physics, clothQuality: o.clothQuality }); await h.loadAssets(o.onProgress); l.measures = new Measures(await (await fetch((o.base || './data/') + 'measures.json')).json()); l.world = new World(l.stage, h.X); if (o.world === false) l.world.root.visible = false; h.actions = new Actions(h, l.world); h.motion.ground = (x, z) => l.world.ground(x, z); h.motion.bounds = p => l.world.bounds(p); l.hairQ = o.hairQuality || 1; l.load(DEFAULT); h.update(1 / 60); await Promise.all([l.ready, h.combing]); return l; }
  recipe() { return structuredClone(this.r); }
  load(recipe) { const r = normalise(recipe), old = this.r; this.r = r; this.apply(old); return this.recipe(); }
  // push the recipe into the character; only what changed is rebuilt
  apply(old) {
    const { r, human: h, stage: st } = this, same = k => old && JSON.stringify(old[k]) === JSON.stringify(r[k]), sc = r.scale, P = h.rig.P;
    h.faceEdges = r.face; h.form = r.form; if (!same('coef') || !same('scale') || !same('asym')) {
      h.coef.fill(0); for (const k in r.coef) h.coef[k] = r.coef[k]; h.asym = r.asym; h.neck = r.scale.neck;
      const dh = sc.height - 172.6 - 0, legs = sc.legs * 4; const S = { scale_uplegs: (dh * .27 + legs * .52) / 10, scale_lowlegs: (dh * .25 + legs * .48) / 10, scale_spine_length: (dh * .41 - legs * .85) / 10, scale_neck_length: (dh * .07 - legs * .15) / 10, scale_uparms: (dh * .165 + sc.arms * 1.8) / 10, scale_lowarms: (dh * .13 + sc.arms * 1.5) / 10, scale_shoulder_width: sc.shoulders * .17, scale_r_hands: dh * .0025 + sc.hands * .11, scale_l_hands: dh * .0025 + sc.hands * .11 }; for (const q of 'lr') for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) { const t = f === 'thumb' ? .65 : 1; S[`scale_${q}_${f}2_length`] = sc.fingers * .45 * t; S[`scale_${q}_${f}3_length`] = sc.fingers * .35 * t; } for (const k in S) h.p[P[k]] = S[k];
    }
    const s = r.skin, u = h.u; u.tone.value = s.tone; u.redness.value = s.redness; u.freckles.value = s.freckles; u.stubble.value = s.stubble; u.oil.value = s.oil; u.relief.value = s.relief; u.veins.value = s.veins; u.lipTint.value = s.lips; u.sun.value = s.sun; h.placeChest([s.nippleOut, s.nippleUp]);
    const e = r.eyes, E = h.eu; E.iris.value.set(e.color); E.iris2.value.set(e.inner); E.pupil.value = e.pupil; E.ring.value = e.ring; E.red.value = e.red;
    const H = r.hair, col = new THREE.Color(H.color); h.hu.col.value.copy(col); h.hu.tip.value.copy(col).multiplyScalar(1.7); h.hu.grey.value = H.grey; h.hu.roots.value = H.roots; st.hair.tint(col); st.hair.gloss.value = 2 * H.gloss; u.hairCol.value.copy(col).lerp(new THREE.Color(.35, .34, .33), H.grey * .5); u.scalpDark.value = H.style === 'buzz' ? .36 : .06; u.scalpHair.value = H.style === 'bald' ? .12 : H.style === 'buzz' ? .9 : 1; u.browShade.value = H.brows * .8; h.faceHair.browK = .55 + .45 * H.brows; h.faceHair.arch = r.form.face; h.faceHair.lashK = H.lashes * (1 + .2 * r.makeup.mascara); h.hu.mascara.value = r.makeup.mascara; setMakeup(h.mu, r.makeup);
    const c = r.clothes; for (const k of ['tee', 'tee2', 'jeans', 'jeans2', 'coat', 'coat2', 'shoe', 'accent']) this.dye(h.cu[k].value.set(c[k])); h.cu.wash.value = c.wash; h.cu.pattern.value = PATTERNS.indexOf(c.pattern); h.cu.pattern2.value = PATTERNS.indexOf(c.pattern2); h.cu.pattern3.value = PATTERNS.indexOf(c.pattern3); h.tint(c); if (r.sex === 'f') u.stubble.value = 0;
    h.edge({ high: H.high, temples: H.temples, peak: H.peak }); const cfg = { line: [H.high, H.temples, H.peak], style: H.style, length: H.length, volume: H.volume, density: H.density, curl: H.curl, side: H.side, tie: H.tie, front: H.front, fade: H.fade, fringe: H.fringe, tuck: H.tuck, layers: H.layers, clump: H.clump, frizz: H.frizz, hold: H.hold, stiff: H.stiff, seed: H.seed, quality: this.hairQ, brush: null }, touched = H.brush[H.style]?.s === H.seed && H.brush[H.style].v === COMB ? H.brush[H.style] : null, bk = JSON.stringify([H.style, touched]); if (touched?.d || touched?.l) cfg.brush = { d: touched.d, l: touched.l }; if (bk !== this.bk) { this.bk = bk; h.setBrush(touched, H.style); } const hairNew = JSON.stringify(cfg) !== this.hk; this.hk = JSON.stringify(cfg); Object.assign(h.hairCfg, cfg);
    const handNew = !old || old.hand?.thick !== r.hand.thick || old.hand?.joints !== r.hand.joints; h.handCfg = { ...r.hand }; if (!same('nails')) h.nails.shape(r.nails); if (!same('teeth')) h.mouth.shape(r.teeth);
    // how much of the muscles shows: fat hides them. From weight and height, and what was asked for
    { const kg = this.measures.get('weight', r.coef) * (sc.height / 172.6) ** 2, bmi = kg / (sc.height / 100) ** 2, was = [h.lean, h.bosom]; h.lean = r.flesh.muscle * Math.min(1.15, Math.max(.12, (33 - bmi) / 11)) * (r.sex === 'f' ? .42 : .95); h.bosom = r.sex === 'f' ? 1 : 0; this.leanNew = was[0] !== h.lean || was[1] !== h.bosom || h.kg !== kg; this.kg = h.kg = kg; h.female = r.sex === 'f'; h.flesh.sway = r.flesh.soft * Math.min(1.4, Math.max(.35, .5 + (bmi - 18) / 15)); }
    if (!this.dragging) h.shape = JSON.stringify([r.coef, r.scale, r.asym, r.form]);
    if (!same('sculpt')) h.setSculpt(r.sculpt || {}); else if (!same('coef') || !same('scale') || !same('asym') || !same('face') || !same('form') || handNew || this.leanNew) h.setIdentity(this.dragging); else if (hairNew) h.setHair();
    // a bare chest is shown as it is on men with a flat or a muscular one; anybody else without a top gets a plain one
    { const now = this.dragging && (!same('coef') || !same('scale') || !same('form') || !same('sculpt')); if (now && !h.reshaped) { h.reshaped = true; h.cover(); } }
    const bare = this.bare = r.sex === 'm' && h.flat(this.measures.get('waist', r.coef) < .93 * this.measures.get('chest', r.coef)); h.judge(bare && !r.photo); const wk = JSON.stringify([sewn(c), r.sex, bare, r.photo, h.shape]); if (wk !== this.wk && !this.dragging) { this.wk = wk; const job = this.ready = h.wear({ ...c, sex: r.sex, photo: r.photo }, bare).then(() => { if (this.ready === job) { this.sewing = false; this.onSewn?.(true); } }, e => { console.warn('sewing: ' + e.message); if (this.ready === job) { this.sewing = false; this.onSewn?.(false); } }); this.sewing = true; } else if (!this.dragging && h.reshaped && !this.sewing) { h.reshaped = false; h.cover(); }
    h.face.user.set(expand(r.expr)); h.motion.handPose = { l: fingered(r.hands.l, r.fingers.l), r: fingered(r.hands.r, r.fingers.r) }; h.motion.userHand = { ...h.motion.handPose }; if (h.face.target !== r.mood) h.face.setEmotion(r.mood); if (st.lightName !== r.light) st.light(r.light);
  }
  // real dye is never as pure as a screen colour
  dye(c) { const g = c.r * .3 + c.g * .59 + c.b * .11, k = .16; return c.setRGB(c.r + (g - c.r) * k, c.g + (g - c.g) * k, c.b + (g - c.b) * k); }
  finishDrag() { this.dragging = false; this.human.setIdentity(); this.apply(this.r); }
  setMove(dir, speed) { this.human.motion.setMove(dir, speed); }
  actionList() { return this.human.actions.list(); }
  play(a) { if (this.human.tracker?.mode === 'play') this.human.tracker.stop(); return this.human.actions.play(a); }
  animate() { return this.tracking ||= import('./track/track.js').then(m => this.human.tracker = new m.Track(this)); }
  lookAt(p) { this.human.motion.look = p; }
  glance(p) { this.human.motion.glance = p; }
  setEmotion(n) { this.r.mood = n; this.human.face.setEmotion(n); }
  // lead: think one pose ahead, so that page and physics thread work at the same time (what is drawn is then one frame behind)
  step(dt, lead) { const h = this.human; if (this.still) this.moving = h.hold(dt, this.still === 'arms'); else { if (h.held) h.release(); if (lead) h.lead(dt); else h.update(dt); } this.world.update(h); }
  // Time only goes forwards: a page that measures it from picture to picture may begin with a step back, which no spring survives. On the same clock as the editor (clock.js), so that body and clothes
  // stay together however fast the pictures come
  update(dt) { this.step(Math.min(.1, Math.max(0, dt || 0)), true); this.stage.render(); }
  // measured, on the posed-up body: total height in centimetres without shoes
  height() { return this.r.scale.height; }
}
