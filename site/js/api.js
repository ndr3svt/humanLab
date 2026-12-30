import { outfit } from './wardrobe.js';
/* Human Lab, game-facing API. Distances in centimetres, angles in radians, time in seconds.

   const lab = await HumanLab.create({ canvas, base: './data/', webgl: false, world: true, onProgress })
   lab.load(recipe)            JSON object or string; missing fields fall back to the default person
   lab.setMove([x, z], speed)  world direction and speed (about 142 walks, 350 runs); setMove(null, 0) stops
   lab.play('wave')            true, or a sentence that says why it cannot start; ids: lab.actionList()
   lab.lookAt([x, y, z])       the eyes lead, the head follows; lookAt(null) lets go
   lab.setEmotion('happy')     neutral, happy, sad, angry, afraid, tired: face, posture and gait together
   const t = await lab.animate()   movement from a camera, a video or a recording: t.camera(), t.video(file), t.play(json)
   lab.update(dt)              advance the character and draw; lab.recipe() returns the current JSON
   Register your own action: ACTIONS.salute = { mask: 'arm', dur: 2, label: 'Salute', tick(a, c) { c.reach('r', {...}) } } */
import { Stage, THREE, T } from './gfx.js';
import { Human } from './human.js';
import { World } from './world.js';
import { Actions, ACTIONS } from './actions.js';
import { Measures, normalise, DEFAULT, PATTERNS } from './recipe.js';
import { expand } from './face.js';
import { HANDS } from './hands.js';
export { ACTIONS };
export class HumanLab {
  static async create(o) { const l = new HumanLab(); l.base = o.base || './data/'; l.stage = new Stage(o.canvas, { webgl: o.webgl }); await l.stage.init(); const h = l.human = new Human(l.stage, o.base || './data/'); await h.loadAssets(o.onProgress); l.measures = new Measures(await (await fetch((o.base || './data/') + 'measures.json')).json()); l.world = new World(l.stage, h.X); if (o.world === false) l.world.root.visible = false; h.actions = new Actions(h, l.world); h.motion.ground = (x, z) => l.world.ground(x, z); h.motion.bounds = p => l.world.bounds(p); l.hairQ = o.hairQuality || 1; l.load(DEFAULT); await l.ready; return l; }
  recipe() { return structuredClone(this.r); }
  load(recipe) { const r = normalise(recipe), old = this.r; this.r = r; this.apply(old); return this.recipe(); }
  // push the recipe into the character; only what changed is rebuilt
  apply(old) {
    const { r, human: h, stage: st } = this, same = k => old && JSON.stringify(old[k]) === JSON.stringify(r[k]), sc = r.scale, P = h.rig.P;
    if (!same('coef') || !same('scale') || !same('asym')) {
      h.coef.fill(0); for (const k in r.coef) h.coef[k] = r.coef[k]; h.asym = r.asym; h.neck = r.scale.neck;
      const dh = sc.height - 172.6 - 0, legs = sc.legs * 4; const S = { scale_uplegs: (dh * .27 + legs * .52) / 10, scale_lowlegs: (dh * .25 + legs * .48) / 10, scale_spine_length: (dh * .41 - legs * .85) / 10, scale_neck_length: (dh * .07 - legs * .15) / 10, scale_uparms: (dh * .165 + sc.arms * 1.8) / 10, scale_lowarms: (dh * .13 + sc.arms * 1.5) / 10, scale_shoulder_width: sc.shoulders * .17, scale_r_hands: dh * .0025 + sc.hands * .11, scale_l_hands: dh * .0025 + sc.hands * .11 }; for (const k in S) h.p[P[k]] = S[k];
    }
    const s = r.skin, u = h.u; u.tone.value = s.tone; u.redness.value = s.redness; u.freckles.value = s.freckles; u.stubble.value = s.stubble; u.oil.value = s.oil; u.relief.value = s.relief; u.veins.value = s.veins; u.lipTint.value = s.lips; u.sun.value = s.sun;
    h.physics = r.physics;
    h.cuts = r.cuts;
    if (!same('cuts')) for (const part of [h.garments.top, h.garments.bottom]) {
      if (part && JSON.stringify(old?.cuts?.[part.id]) !== JSON.stringify(r.cuts[part.id])) h.fitGarment(part);
    }
    for (const [key, v] of Object.entries(r.makeup)) {
      if (key === 'gloss') u.wet.value = v;
      else if (typeof v === 'string') u[key].value.set(v);
      else u[key].value = v;
    }
    const e = r.eyes, E = h.eu; E.iris.value.set(e.color); E.iris2.value.set(e.inner); E.pupil.value = e.pupil; E.ring.value = e.ring; E.red.value = e.red;
    const H = r.hair, col = new THREE.Color(H.color); h.hu.col.value.copy(col); h.hu.tip.value.copy(col).multiplyScalar(1.7); h.hu.grey.value = H.grey; h.hu.rough.value = .24 - H.shine*.16; u.hairCol.value.copy(col).lerp(new THREE.Color(.35, .34, .33), H.grey * .5); u.scalpDark.value = ['bob', 'long', 'pony', 'bun'].includes(H.style) ? .07 : .18; u.scalpHair.value = H.style === 'bald' ? .12 : H.style === 'buzz' ? .9 : 1; u.browShade.value = H.brows * .8; h.faceHair.browK = .55 + .45 * H.brows; h.faceHair.lashK = H.lashes;
    const c = r.clothes; for (const k of ['tee', 'tee2', 'jeans', 'shoe', 'accent']) this.dye(h.cu[k].value.set(c[k])); h.cu.wash.value = c.wash; h.cu.pattern.value = PATTERNS.indexOf(c.pattern); if (r.sex === 'f') u.stubble.value = 0;
    const cfg = { style: H.style, clump: H.clump, flyaways: H.flyaways, length: H.length, volume: H.volume, density: H.density, curl: H.curl, side: H.side, tie: H.tie, seed: H.seed, quality: this.hairQ }, hairNew = JSON.stringify(cfg) !== this.hk; this.hk = JSON.stringify(cfg); Object.assign(h.hairCfg, cfg);
    const changed = !same('strokes');
    if (changed) h.setStrokes(r.strokes);
    const shape = !same('coef') || !same('scale') || !same('asym');
    if (shape || changed) {
      const head = strokes => JSON.stringify(strokes?.filter(s=>s[0]==='head'));
      const groom = shape || hairNew || head(old?.strokes)!==head(r.strokes);
      h.setIdentity(this.dragging || !groom);
      this.refitHair = this.dragging && groom;
    } else if (hairNew) {
      // Avoid allocating and disposing a full ribbon mesh on every slider event.
      if (this.dragging) this.refitHair = true;
      else h.setHair();
    }
    // a bare chest is for men with a flat enough one; everyone else keeps the sports top
    const bare = this.bare = r.sex === 'm' && this.measures.get('form', r.coef) < .95, wk = JSON.stringify([c.top, c.bottom, c.feet, c.under, bare, r.sex]);
    if (wk !== this.wk) {
      this.wk = wk;
      this.ready = h.wear({ ...c, sex: r.sex }, bare);
    } else if (!same('clothes')) {
      const colors = { ...c, sex: r.sex };
      if (h.worn === wk) h.dyeWear(colors, outfit(c, r.sex, bare));
      else h.pendingColors = colors;
    }
    h.face.user.set(expand(r.expr)); h.motion.handPose = { l: HANDS[r.hands.l], r: HANDS[r.hands.r] }; h.motion.userHand = { ...h.motion.handPose }; if (h.face.target !== r.mood) h.face.setEmotion(r.mood); if (st.lightName !== r.light) st.light(r.light);
  }
  // real dye is never as pure as a screen colour
  dye(c) { const g = c.r * .3 + c.g * .59 + c.b * .11, k = .16; return c.setRGB(c.r + (g - c.r) * k, c.g + (g - c.g) * k, c.b + (g - c.b) * k); }
  finishDrag() { this.dragging = false; if (this.refitHair) this.human.setHair(); this.refitHair = false; }
  setMove(dir, speed) { this.human.motion.setMove(dir, speed); }
  actionList() { return this.human.actions.list(); }
  play(a) { if (this.human.tracker?.mode === 'play') this.human.tracker.stop(); return this.human.actions.play(a); }
  animate() { return this.tracking ||= import('./track/track.js').then(m => this.human.tracker = new m.Track(this)); }
  lookAt(p, eyesOnly = false) { this.human.motion.look = p; this.human.motion.eyesOnly = eyesOnly; }
  setEmotion(n) { this.r.mood = n; this.human.face.setEmotion(n); }
  step(dt) { this.human.update(dt); this.world.update(this.human); }
  update(dt) { this.step(dt); this.stage.render(); }
  // measured, on the posed-up body: total height in centimetres without shoes
  height() { return this.r.scale.height; }
}
