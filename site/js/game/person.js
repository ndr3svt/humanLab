// One person in the room: body, recipe, what they are doing, how they get there, and what they do when nobody tells them.
import { THREE } from '../gfx.js';
import { Human } from '../human.js';
import { HumanLab } from '../api.js';
import { Actions } from '../actions.js';
import { HANDS } from '../hands.js';
import { ACTIONS, POSED } from './acts.js';
import { Poser } from './poser.js';
import { expand } from '../face.js';
// A Human that shares its downloads with everyone else, and that can take a cheap turn: the skeleton moves every frame
// on the GPU, while folds, muscle correctives and skin contact (most of the work) are refreshed when it is their turn.
let pool = null;
export class GameHuman extends Human {
  async loadAssets(progress) { if (!pool) return super.loadAssets(progress); this.X = pool.X; this.D = pool.D; this.buf = pool.buf; this.build(); }
  build() { pool ||= { D: this.D, X: this.X, buf: this.buf, files: {} }; this.D = Object.fromEntries(Object.entries(pool.D).map(([k, d]) => [k, { ...d, pos: d.pos?.slice() }])); super.build(); this.files = pool.files; }       // building edits the rest positions; clothes are fetched once for everybody
  refresh() {
    if (!this.cheap || !this.warm) { this.warm = true; return super.refresh(); }
    const r = this.rig; r.fk(this.p); this.bones.set(r.updateBones()); const hm = this.headM = this.boneMatrix(r.J.c_head); this.group.updateMatrixWorld(); for (const w of this.wet) w.update(hm); this.mouth.update(this.expr, hm); const cam = new THREE.Vector3().setFromMatrixPosition(this.stage.camera.matrixWorld); for (const e of this.eyes) e.pose(hm, this.gaze.yaw + (this.gaze.verge || 0) * -e.side, this.gaze.pitch, cam);
  }
  update(dt) { super.update(dt); const a = this.actions, c = a?.cur; if (c?.posed) { this.group.updateMatrixWorld(true); c.def.after?.(c, a, dt); } }
  dispose() { this.stage.scene.remove(this.group); this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose(); } }); this.bones.tex.dispose(); }
}
const FEED = [['#c96f52', '#f0d3b8'], ['#3b6f78', '#cfe0dc'], ['#d6a545', '#5b4630'], ['#55486b', '#d9cfe3'], ['#7a9a6a', '#f2ead2'], ['#2c3f5e', '#9fb7d4']];
class Phone {      // a feed that really scrolls
  constructor(group) { const c = this.c = document.createElement('canvas'); c.width = 180; c.height = 380; this.g = c.getContext('2d'); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; const o = this.o = new THREE.Group(), s = new THREE.Shape(), w = 3.6, h = 7.5, r = .9; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5); const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .6, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 2 }).translate(0, 0, -.35), new THREE.MeshStandardNodeMaterial({ color: '#15171a', roughness: .3, metalness: .5 })), m = new THREE.MeshBasicNodeMaterial({ map: this.tex }), f = new THREE.Mesh(new THREE.PlaneGeometry(6.7, 14.2), m); f.position.z = .37; b.castShadow = true; o.add(b, f); o.visible = false; group.add(o); this.wait = 0; this.last = -1; }
  draw(y, dt) { this.wait -= dt; if (this.wait > 0 || y === this.last) return; this.wait = .04; this.last = y; const g = this.g; g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, 180, 380); const H = 210; for (let i = Math.floor(y / H); i * H - y < 380; i++) { const t = i * H - y + 26, [a, b] = FEED[((i * 7) % 6 + 6) % 6]; g.fillStyle = b; g.beginPath(); g.arc(20, t + 18, 10, 0, 7); g.fill(); g.fillStyle = '#33363c'; g.fillRect(36, t + 11, 58 + (i * 13) % 40, 6); g.fillStyle = '#a9acb1'; g.fillRect(36, t + 21, 40, 4); g.fillStyle = a; g.fillRect(8, t + 36, 164, 128); g.fillStyle = b; if (i % 3 === 0) { g.beginPath(); g.arc(120, t + 78, 26, 0, 7); g.fill(); } else if (i % 3 === 1) { g.beginPath(); g.moveTo(8, t + 164); g.lineTo(66, t + 78); g.lineTo(104, t + 126); g.lineTo(130, t + 98); g.lineTo(172, t + 164); g.fill(); } else for (let k = 0; k < 4; k++) g.fillRect(22 + k * 36, t + 146 - (30 + (i * k * 17) % 70), 24, 30 + (i * k * 17) % 70); g.fillStyle = '#c9cbce'; g.fillRect(10, t + 172, 120, 5); g.fillRect(10, t + 182, 84, 5); } g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, 180, 24); g.fillStyle = '#33363c'; g.fillRect(62, 9, 56, 6); this.tex.needsUpdate = true; }
  show(v, p, y, z, k = 1) { this.o.visible = !!v; if (!v) return; const Y = new THREE.Vector3(...y).normalize(), Z = new THREE.Vector3(...z), X = new THREE.Vector3().crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); this.o.position.set(...p); this.o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); this.o.scale.setScalar(k); }
}
// The action player with the posed activities added. The original handles walking up, waving, talking, the mug and the jump.
export class GameActions extends Actions {
  constructor(h, world, person) { super(h, world); this.person = person; this.poser = new Poser(h); }
  get alone() { return this.person.auto; }      // the base class uses "auto" for its own walking
  phone() { return this._phone ||= new Phone(this.person.game.room.root); }
  start(name) {
    const d = ACTIONS[name]; if (!d.posed) return super.start(name); this.go = null; this.due = name; }      // begins with the next frame, whoever called
  begin(name) {
    const d = ACTIONS[name]; const m = this.m; m.align = null; m.setMove(null, 0); m.speed = 0; m.layers.length = 0; const st = this.person.task?.st; this.poser.begin();
    this.cur = { name, def: d, t: 0, w: 1, dur: 1e9, full: true, posed: true, frame: 0, poser: this.poser, st, list: [...d.enter], step: -1, holdT: 0, on: false, leaving: false, round: 0 }; m.act = this.cur; m.handPose = { l: HANDS.relaxed, r: HANDS.relaxed }; d.start?.(this.cur, this); this.next();
  }
  leave() { const a = this.cur; if (!a?.posed || a.leaving) return; a.leaving = true; a.on = false; a.list = [...a.def.exit]; a.step = -1; this.next(); }
  next() {
    const a = this.cur, d = a.def; a.step++; let s = a.list[a.step];
    if (!s && a.leaving) return this.end(); if (!s) { if (d.cycle) { a.round++; if (d.rounds && a.round > d.rounds) return this.leave(); a.list = d.cycle; a.step = 0; s = a.list[0]; } else if (d.rounds) return this.leave(); else { a.on = true; return; } }
    if (d.group === 'Yoga') a.on = !a.leaving && s[0] !== 'mountain'; a.holdT = s[2] || 0; this.poser.go(s[0], s[1], s[3]); }
  end() { const a = this.cur; if (a?.posed) { a.def.finish?.(a, this); this.poser.end(); } super.end(); if (a?.posed) this.m.handPose = { ...this.m.userHand }; }
  update(dt) {
    if (this.due) { const n = this.due; this.due = null; if (this.cur) super.end(); this.begin(n); }
    const a = this.cur; if (!a?.posed) return super.update(dt); const d = a.def; a.t += dt; if ((!a.on || d.group === 'Yoga') && this.poser.done && (a.holdT -= dt) <= 0) this.next(); if (this.cur !== a) return;
    d.tick?.(a, this, dt); if (this.cur !== a) return; if (d.hands && !a.leaving) this.m.handPose = { l: HANDS[d.hands.l], r: HANDS[d.hands.r] }; else if (!this.m.reach.r) this.m.handPose = { l: HANDS[d.group === 'Yoga' ? 'flat' : 'relaxed'], r: HANDS[d.group === 'Yoga' ? 'flat' : 'relaxed'] };
    this.lookOverride = d.lookAt?.(this, a) || null; const f = d.face?.(a); this.h.face.extra.fill(0); if (f) this.h.face.extra.set(expand(f));
  }
}
let uid = 1;
export class Person {
  constructor(game, human) {
    this.game = game; this.h = human; this.id = uid++; this.auto = true; this.task = null; this.wait = 1 + Math.random() * 2; this.social = null; this.last = []; this.debt = 0;
    const l = this.lab = new HumanLab(), room = game.room, me = this; l.stage = game.stage; l.human = human; l.measures = game.measures; l.hairQ = game.hairQ;
    // what the original actions need to know about the world, seen by this person
    const w = this.world = { free: false, root: room.root, get mug() { return me.mug ||= game.mugFor(me); }, ground: (x, z) => room.ground(x, z), placeMug(p, q) { const m = this.mug; if (!m) return; m.position.set(...p); if (q) m.quaternion.copy(q); else m.rotation.set(0, .6, 0); }, bounds: p => game.bounds(p, me), update() { } }; l.world = w;
    human.actions = new GameActions(human, w, this); human.motion.ground = w.ground; human.motion.bounds = w.bounds;
  }
  get a() { return this.h.actions; } get m() { return this.h.motion; } get pos() { return this.m.pos; } get name() { return this.lab.r.name; } set name(n) { this.lab.r.name = String(n).slice(0, 60) || 'Someone'; }
  get idle() { return !this.task && !this.a.cur && !this.a.go && !this.a.due; }
  get doing() { const c = this.a.cur, t = this.task; return c && !c.leaving ? ACTIONS[c.name].label : t?.id ? 'On the way: ' + ACTIONS[t.id].label : t ? 'Walking' : this.social ? 'Meeting ' + this.social.who.name : this.m.speed > 20 ? 'Walking' : 'Idle'; }
  recipe() { return this.lab.recipe(); }
  // resolves when the clothes are on
  load(recipe) { const light = this.game.stage.lightName; this.lab.load({ ...(typeof recipe === 'string' ? JSON.parse(recipe) : recipe), light }); return this.lab.ready; }
  place(x, z, yaw = 0) { this.m.teleport(x, z, yaw); }
  // --- being told what to do. Each returns true, or a sentence that says why not
  do(id) {
    const d = ACTIONS[id]; if (!d) return 'Unknown action.'; if (this.a.cur?.name === id && !this.a.cur.leaving) return true; let st = null;
    if (d.station) { st = this.game.free(d.station, this); if (!st) { const s = this.game.room.stations.find(s => s.type === d.station); return s ? `The ${s.label} is taken.` : `There is no ${d.station} here.`; } }
    if (!d.posed) { this.mug; if (/pickup/.test(id)) { this.mug = this.a.holding ? this.mug : null; if (!this.world.mug) return 'Every mug is taken.'; } if (!this.a.cur?.posed) { const ok = d.can ? d.can(this.a) : true; if (typeof ok === 'string') return ok; } }
    this.drop(); this.task = { id, st, stage: 'leave', t: 0 }; if (st) st.by = this; return true;
  }
  walkTo(x, z, then) { this.drop(); this.task = { to: [x, z], stage: 'leave', then, t: 0 }; return true; }
  stand() { this.drop(); this.social = null; }
  stop() { this.stand(); if (this.a.cur?.posed) this.a.leave(); else if (this.a.cur && this.a.cur.def.mask !== 'full') this.a.stop(); this.m.setMove(null, 0); }
  drop() { const t = this.task; this.a.go = this.a.due = null; this.world.free = false; this.m.align = null; if (t?.st?.by === this && this.a.cur?.st !== t.st) t.st.by = null; if (t) this.m.setMove(null, 0); this.task = null; }
  steer(dir, speed) { if (dir) { if (this.task || this.social) this.stand(); const c = this.a.cur; if (c?.posed) { this.a.leave(); return; } if (c?.def.mask === 'full' && c.name !== 'jump') return; this.m.align = null; this.m.setMove(dir, speed); this.steering = true; } else if (this.steering) { this.m.setMove(null, 0); this.steering = false; } }
  update(dt) {
    const a = this.a, m = this.m, t = this.task; for (const s of this.game.room.stations) if (s.by === this && s !== t?.st && s !== a.cur?.st) s.by = null;
    if (t) { t.t += dt; this.run(t, dt); } else if (this.social) this.meet(dt); else if (this.auto && !this.steering && this.idle && (this.wait -= dt) < 0) this.decide();
    if (this.auto && a.cur?.posed && a.cur.on !== false && t?.until && t.t > t.until && !(a.cur.def.rounds)) a.leave();
  }
  run(t, dt) {
    const a = this.a, m = this.m, d = t.id && ACTIONS[t.id];
    if (t.stage === 'leave') { if (a.cur) { if (a.cur.posed) a.leave(); else if (a.cur.def.mask !== 'full') a.stop(); return; } if (a.holding && d?.posed) { if (a.play('putdown') !== true) a.holding = false; return; } this.mugDone(); if (t.st || t.to) { const s = d?.spot; t.goal = t.to ? { x: t.to[0], z: t.to[1] } : (() => { const p = t.st.at(s?.x || 0, 0, s?.z || 0); return { x: p[0], z: p[2], yaw: t.st.yaw + (s?.yaw || 0) }; })(); t.path = this.game.path([m.pos.x, m.pos.z], [t.goal.x, t.goal.z], t.st); t.i = 0; t.stage = 'walk'; } else { m.setMove(null, 0); if (m.speed < 2) { t.stage = 'do'; if (d.posed) a.start(t.id); else { const r = a.play(t.id); if (r !== true) { this.game.say(r); this.task = null; } } } } return; }
    if (t.stage === 'walk') {
      const P = t.path, last = t.i >= P.length - 1, g = P[Math.min(t.i, P.length - 1)], dx = g[0] - m.pos.x, dz = g[1] - m.pos.z, D = Math.hypot(dx, dz); this.world.free = last && !!t.st && D < 90;
      if (!last && D < 34) { t.i++; return; } if (last && D < (t.st ? 40 : 10)) { m.setMove(null, 0); if (t.st) { t.stage = 'dock'; t.t = 0; a.go = { x: t.goal.x, z: t.goal.z, yaw: t.goal.yaw, name: t.id, near: 34 }; } else { this.task = null; t.then?.(); } return; }
      const [sx, sz] = this.game.avoid(this, dx / D, dz / D); m.setMove([sx, sz], last ? Math.min(138, 45 + D * 1.2) : 138);
      // no progress for a while: look for another way, and give up after a few tries
      t.mark ||= { x: m.pos.x, z: m.pos.z, t: t.t }; if (Math.hypot(m.pos.x - t.mark.x, m.pos.z - t.mark.z) > 25) t.mark = { x: m.pos.x, z: m.pos.z, t: t.t }; else if (t.t - t.mark.t > 1.6) { t.tries = (t.tries || 0) + 1; if (t.tries > 5) { this.drop(); return; } t.path = this.game.path([m.pos.x, m.pos.z], [t.goal.x, t.goal.z], t.st); t.i = 0; t.mark = null; } return;
    }
    if (t.stage === 'dock') { this.world.free = true; if (a.cur?.name === t.id) { t.stage = 'do'; t.t = 0; this.world.free = false; const [p, q] = d.time || [10, 20]; t.until = p + Math.random() * (q - p); } else if (t.t > 5 && a.go) { a.go = null; m.align = null; m.pos.x = t.goal.x; m.pos.z = t.goal.z; m.yaw = t.goal.yaw; a.start(t.id); } return; }
    if (!t.until && d?.time) t.until = d.time[0] + Math.random() * (d.time[1] - d.time[0]); if (t.stage === 'do' && !a.cur && !a.go && !a.due) { this.last.unshift(t.id); this.last.length = Math.min(4, this.last.length); this.task = null; this.wait = .8 + Math.random() * 2.2; this.mugDone(); }
  }
  mugDone() { if (!this.a.holding) this.mug = null; }
  // --- nobody is telling them
  decide() {
    this.wait = 2; const g = this.game, r = Math.random(), others = g.people.filter(p => p !== this && p.auto && !p.social && (p.idle || p.a.cur?.posed && p.a.cur.t > 14));
    if (others.length && r < .3 && !this.last.includes('talk')) { const o = others[Math.floor(Math.random() * others.length)], [x, z] = g.opening(), a = Math.random() * 3, dx = Math.sin(a) * 48, dz = Math.cos(a) * 48; this.walkTo(x + dx, z + dz); o.walkTo(x - dx, z - dz); this.social = { who: o, lead: true, t: 0, turn: 0, n: 2 + Math.floor(Math.random() * 3) }; o.social = { who: this, t: 0 }; return; }
    const open = POSED.filter(k => !this.last.includes(k) && (!ACTIONS[k].station || g.free(ACTIONS[k].station, this))); const kinds = [...new Set(open.map(k => ACTIONS[k].station || 'none'))]; if (!kinds.length) return; const kind = kinds[Math.floor(Math.random() * kinds.length)], set = open.filter(k => (ACTIONS[k].station || 'none') === kind); this.do(set[Math.floor(Math.random() * set.length)]);
  }
  meet(dt) {      // two people have walked up to each other: they wave, then take turns talking
    const s = this.social, o = s.who, m = this.m; s.t += dt; if (o.social?.who !== this || s.t > 60) { this.social = null; this.wait = 1; m.align = null; return; }
    if (m.speed < 4 && !this.a.go) m.align = { x: m.pos.x, z: m.pos.z, yaw: Math.atan2(o.pos.x - m.pos.x, o.pos.z - m.pos.z) }; if (!s.hello && !this.a.cur) { s.hello = true; if (s.lead) this.a.play('wave'); }
    if (!s.lead || o.task || this.a.cur || o.a.cur || (s.next = (s.next ?? .5) - dt) > 0) return; s.next = .5; if (s.turn++ < s.n) { (s.turn % 2 ? this : o).a.play('talk'); return; }
    for (const p of [this, o]) { p.last.unshift('talk'); p.social = null; p.m.align = null; p.wait = .5 + Math.random() * 1.5; }
  }
  lookTarget(cam) { const a = this.a; if (a.cur?.posed) return a.lookOverride; if (a.lookOverride) return a.lookOverride; if (this.social) return this.social.who.eyes(); if (this.m.speed > 60) return null; const n = this.game.nearest(this, 260); return n && Math.sin(this.game.time * .35 + this.id * 2) > -.2 ? n.eyes() : this.game.selected === this ? cam : null; }
  eyes() { const m = this.m, e = m.J('c_head'); return m.toWorld([e[0], e[1] + 8, e[2] + 6]); }
}
