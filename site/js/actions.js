// The action registry. An action is data: clip, body mask, timing, hand targets, face, conditions. Adding one never
// touches the engine. Times are seconds in the clip. Fields:
//   clip, mask ('full' | 'upper' | 'arm'), from, to, reverse, rate, in, out (blend times), loop, hold, next
//   can(c)      -> true or a sentence that says why not
//   approach(c) -> { x, z, yaw } where to stand first
//   tick(a, c)  -> per-frame: set hand targets, attach objects; pose(a, p, motion) -> edit pose parameters
//   face, look, talk
import { THREE } from './gfx.js';
import { STOOL, STEP } from './world.js';
import { expand } from './face.js';
import { HANDS } from './hands.js';
import { palmN } from './motion.js';
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, win = (t, a, b, f = .25) => S((t - a) / f) * S((b - t) / f);
const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
// two arm poses solved offline (forearm in, forearm out)
const WAVE = { n: ['_uparm_twist', '_uparm_ry', '_uparm_rz', '_elbow_bend', '_lowarm_twist', '_wrist_ry', '_wrist_rz'], in: [-.295, -.212, .227, 1.768, .894, -.021, -.289], out: [-.77, -.212, .226, 1.274, .411, -.043, -.281] };
export const ACTIONS = {
  jump: { clip: 'jump', mask: 'full', from: .30, rate: 1.05, in: .16, out: .22, root: 'free', land: 1.35, label: 'Jump', can: c => c.m.speed < 170 || 'Slow down first.', face: a => ({ jawDrop: win(a.t, .7, 1.2) * .12, browLowerer: win(a.t, .3, .7) * .3 }) },
  sit: { clip: 'sit', mask: 'full', from: .1, in: .3, out: .35, hold: true, plant: true, label: 'Sit', can: c => !c.sitting || 'Already sitting.', approach: () => ({ x: STOOL.x, z: STOOL.z + 25, yaw: 0, near: 46 }), tick(a, c) { c.sitting = a.t > 1.2; c.world.free = true; }, next: 'stand' },
  stand: { clip: 'stand', mask: 'full', from: .5, to: 1.62, in: .3, out: .4, plant: true, label: 'Stand up', can: c => c.sitting || 'Not sitting.', end(c) { c.sitting = false; c.world.free = false; } },
  pickup: { clip: 'pickup', mask: 'full', rate: 1.05, in: .25, out: .35, plant: true, label: 'Pick up', can: c => c.holding ? 'Hands are full.' : c.sitting ? 'Stand up first.' : true, approach: c => c.stanceFor(c.world.mug.position),
    tick(a, c) { const p = c.world.mug.position, t = a.t, w = win(t, .55, 2.35, .75); if (!c.holding) c.reach('r', { pos: [p.x, p.y + 4.6, p.z], w, at: 1.02, off: 5.9, fwd: c.dir(-.15, -.62, .78), palm: c.dir(.92, -.1, .25), hand: t > .9 ? (t > 1.72 ? 'grip' : 'open') : 'relaxed', rate: 30 }); if (t > 1.80 && !c.holding && !a.done) { a.done = 1; c.grab(); } if (c.holding) c.reach('r', t < 2.9 ? null : c.carry()); }, lookAt: c => c.world.mug.position.toArray() },
  putdown: { clip: 'pickup', mask: 'full', reverse: true, rate: 1.05, in: .25, out: .35, plant: true, label: 'Put down', can: c => c.holding ? (c.sitting ? 'Stand up first.' : true) : 'Nothing to put down.',
    tick(a, c) { const t = a.dur - a.t; a.spot ||= c.spot(); const p = a.spot; if (c.holding) { const w = win(a.t, .5, 9, .9); c.reach('r', { pos: [p[0], p[1] + 4.6, p[2]], w, at: 1.02, off: 5.9, fwd: c.dir(-.15, -.62, .78), palm: c.dir(.92, -.1, .25), hand: 'grip', rate: 12 }); if (t < 1.72) { c.release(p); a.rel = a.t; } } else c.reach('r', a.t - a.rel < .25 ? { pos: [p[0], p[1] + 5, p[2]], w: .9, at: 1.02, off: 7, hand: 'open' } : null); }, lookAt: (c, a) => a.spot },
  wave: { mask: 'arm', dur: 2.9, in: .35, out: .45, label: 'Wave', can: c => !c.holding || 'Hands are full.', tick(a, c) { c.m.handPose.r = win(a.t, .1, 2.7) > .3 ? HANDS.open : c.m.userHand?.r || HANDS.relaxed; }, pose(a, p, m) { const w = win(a.t, 0, 2.85, .6), k = .5 - .5 * Math.cos(Math.max(0, a.t - .45) * 9.2) * 1, P = m.rig.P; for (let i = 0; i < 7; i++) { const id = P['r' + WAVE.n[i]]; p[id] += (WAVE.in[i] + (WAVE.out[i] - WAVE.in[i]) * k - p[id]) * w; } p[P.r_clavicle_ry] += .10 * w; }, face: a => { const w = win(a.t, .1, 2.8, .5); return { lipCornerPuller: .5 * w, cheekRaiser: .32 * w, outerBrowRaiser: .3 * win(a.t, .1, 1.1), innerBrowRaiser: .2 * win(a.t, .1, 1.1) }; } },
  point: { mask: 'arm', dur: 2.6, in: .3, out: .45, label: 'Point', can: c => !c.holding || 'Hands are full.', tick(a, c) { const sh = c.shoulder('r'), g = c.target || [STEP.x, STEP.h + 5, STEP.z], d = c.ahead(nrm([g[0] - sh[0], g[1] - sh[1], g[2] - sh[2]])), w = win(a.t, .05, 2.35, .45), r = c.m.scale * 48; a.dir = d; c.reach('r', { pos: [sh[0] + d[0] * r, sh[1] + d[1] * r, sh[2] + d[2] * r], w, fwd: d, palm: [0, -1, 0], hand: 'point', rate: 30 }); }, lookAt: c => c.target || [STEP.x, STEP.h + 5, STEP.z], turn: c => c.target || [STEP.x, 0, STEP.z] },
  talk: { clip: 'talk', mask: 'upper', loop: true, dur: 6.5, rate: .82, in: .5, out: .6, gain: .72, label: 'Talk', talk: 1, tick(a, c) { const t = a.t, w = S(t / .7) * S((a.dur - t) / .7), b = i => .5 + .5 * Math.sin(t * (1.9 + i * .37) + i * 2.1), up = Math.max(0, Math.sin(t * 1.35)); for (const s of c.holding ? ['l'] : ['r', 'l']) { const g = s === 'r' ? -1 : 1, i = s === 'r' ? 0 : 1, e = c.hip(); c.reach(s, { pos: c.at(g * (15 + 7 * b(i)), 107 + 11 * up * b(i + 2) + (i ? -3 : 0), 27 + 5 * b(i + 1)), w: w * (s === 'l' ? .85 : 1), fwd: c.dir(g * (-.35 + .3 * b(i)), .12 + .4 * up, 1), palm: c.dir(g * -.65, -.05 + .75 * b(i + 3), -.12), hand: 'relaxed', rate: 6 }); } } },
  drink: { clip: 'drink', mask: 'arm', dur: 4.0, in: .35, out: .5, label: 'Drink', can: c => c.holding || 'Pick up the mug first.', tick(a, c) { const t = a.t, lift = win(t, .15, 3.35, .85), sip = win(t, 1.35, 2.75, .45); c.reach('r', c.sip(lift, sip)); }, face: a => { const s = win(a.t, 1.2, 2.85, .3); return { lipPucker: .35 * s, lipFunneler: .2 * s, jawDrop: .12 * s, eyesClosed: .18 * s, lipPressor: win(a.t, 2.95, 3.6) * .3 }; }, pose(a, p, m) { const s = win(a.t, 1.4, 2.8, .45), P = m.rig.P, g = Math.sign(m.hs.head_bend[0]); p[P.head_bend] -= g * .16 * s; p[P.neck_bend] -= Math.sign(m.hs.neck_bend[0]) * .10 * s; }, look: .4 },
};
export class Actions {
  constructor(h, world) { this.h = h; this.m = h.motion; this.world = world; this.cur = null; this.queue = []; this.holding = false; this.sitting = false; this.target = null; this.grip = null; this.note = ''; }
  list() { return Object.entries(ACTIONS).map(([id, a]) => ({ id, label: a.label })); }
  // returns true, or a sentence that says why it cannot start
  play(name) {
    const d = ACTIONS[name]; if (!d) return 'Unknown action.'; if (this.cur && !(this.cur.def.hold && this.cur.held)) { if (this.cur.def.mask === 'full') return 'Busy.'; this.stop(); }
    let ok = d.can ? d.can(this) : true; if (ok !== true && ok !== undefined && typeof ok === 'string') return ok; if (this.sitting && d.mask === 'full' && name !== 'stand') return 'Stand up first.';
    const g = d.approach?.(this); if (g) { this.go = { ...g, name }; return true; } this.start(name); return true;
  }
  start(name) { const held = this.cur?.def.hold && this.cur.held ? this.cur : null, d = ACTIONS[name], c = d.clip && this.m.clips[d.clip], len = c ? c.n / c.fps : 0, from = d.from || 0, to = d.to || len; this.m.align = this.go ? { x: this.go.x, z: this.go.z, yaw: this.go.yaw } : null; this.go = null; if (d.mask === 'full') this.m.layers.length = 0; this.cur = { name, def: d, t: 0, w: 0, dur: d.dur || (to - from) / (d.rate || 1), from, to, full: d.mask === 'full', frame: from * 30, under: d.mask === 'full' ? null : held }; this.m.act = this.cur; }       // under: whoever sits stays seated while an arm does something
  stop() { if (this.cur) { this.end(); } }
  end() { const a = this.cur; if (!a) return; a.def.end?.(this); this.m.act = this.cur = a.under || null; this.m.align = null; this.reach('l', null); this.reach('r', this.holding ? this.carry() : null); this.h.face.extra.fill(0); this.h.face.talk = 0; this.lookOverride = null; }
  update(dt) {
    const m = this.m; if (this.go && !this.cur) { // walk to the starting spot, then line up with small steps
      const g = this.go, dx = g.x - m.pos.x, dz = g.z - m.pos.z, d = Math.hypot(dx, dz), side = g.via && !g.passed ? g.via : null, tx = side ? side[0] - m.pos.x : dx, tz = side ? side[1] - m.pos.z : dz, D = Math.hypot(tx, tz); if (side && D < 22) g.passed = true;
      if (d > (g.near || 26) || side) { m.align = null; m.setMove([tx / D, tz / D], side ? 120 : Math.min(125, 40 + d * 1.1)); this.auto = true; } else { m.setMove(null, 0); this.world.free = true; m.align = { x: g.x, z: g.z, yaw: g.yaw }; const e = Math.abs(Math.atan2(Math.sin(g.yaw - m.yaw), Math.cos(g.yaw - m.yaw))); if (d < 3 && e < .09 && m.speed < 3 && !m.feet.l.step && !m.feet.r.step) { this.auto = false; const n = g.name; if (n !== 'sit') this.world.free = false; this.start(n); } } }
    const a = this.cur; if (!a) { if (this.holding) { this.reach('r', this.carry()); this.hold(); } return; } const d = a.def;
    a.t += dt; const left = a.dur - a.t, fr = d.loop ? (a.from + a.t * (d.rate || 1)) : Math.min(a.to, a.from + a.t * (d.rate || 1)); a.frame = (d.loop ? pingpong(fr, this.m.clips[d.clip].n / this.m.clips[d.clip].fps - .1) : d.reverse ? a.to - (fr - a.from) : fr) * (d.clip ? this.m.clips[d.clip].fps : 30);
    a.w = S(a.t / (d.in || .3)) * (d.hold ? 1 : S(left / (d.out || .3))) * (d.gain || 1); if (d.hold && left < 0) { a.held = true; a.t = a.dur; }
    if (d.turn && a.t < 1.2 && !this.sitting) { const g = d.turn(this), y = Math.atan2(g[0] - m.pos.x, g[2] - m.pos.z), e = Math.atan2(Math.sin(y - m.yaw), Math.cos(y - m.yaw)); if (Math.abs(e) > .75) m.align = { x: m.pos.x, z: m.pos.z, yaw: y - Math.sign(e) * .4 }; }
    d.tick?.(a, this); this.lookOverride = d.lookAt && a.t < a.dur * .75 ? d.lookAt(this, a) : null; const f = d.face?.(a); this.h.face.extra.fill(0); if (f) this.h.face.extra.set(expand(f)); this.h.face.talk = (d.talk || 0) * Math.min(1, a.w * 1.4); if (this.holding) this.hold(); if (!d.hold && a.t >= a.dur) this.end();
  }
  // --- helpers for actions
  d(x, y, z) { const m = this.m, c = Math.cos(m.yaw), s = Math.sin(m.yaw); return [x * c + z * s, y, -x * s + z * c]; }
  dir(x, y, z) { return nrm(this.d(x, y, z)); }
  // a direction the right arm can point in without turning the body: from across the chest to straight out to the side
  ahead(d) { const y = this.m.yaw, a = Math.atan2(Math.sin(Math.atan2(d[0], d[2]) - y), Math.cos(Math.atan2(d[0], d[2]) - y)), b = Math.min(.7, Math.max(-1.75, a > 2.4 ? -1.75 : a)), l = Math.hypot(d[0], d[2]); return [Math.sin(y + b) * l, d[1], Math.cos(y + b) * l]; }
  // a place in front of the hips, wherever they are: somebody who sits has them behind the feet
  at(x, y, z) { const m = this.m, k = m.scale, h = m.J('c_spine0'), v = this.d(x * k + h[0], y * k, z * k + h[2]); return [m.pos.x + v[0], m.pos.y + y * k + (h[1] - 96 * k) * .9, m.pos.z + v[2]]; }
  hip() { return this.m.toWorld(this.m.J('c_spine0')); }
  shoulder(s) { return this.m.toWorld(this.m.J(s + '_uparm')); }
  reach(s, r) { this.m.reach[s] = r; if (!r) this.m.handPose[s] = this.m.userHand?.[s] || HANDS.relaxed; }
  carry() { const w = this.m.speed > 200 ? .6 : 1; return { pos: this.at(-19, 103, 27), w: .92 * w, fwd: this.dir(.22, .06, 1), palm: this.dir(1, 0, -.1), hand: 'grip', rate: 5 }; }
  sip(lift, sip) { // bring the rim to the lips; the mug tips as the wrist turns
    const m = this.m, r = m.rig, j = r.J.c_head, M = this.h.boneMatrix(j), mouth = new THREE.Vector3(0, 155.4, 15.2).applyMatrix4(M), w = m.toWorld([mouth.x, mouth.y, mouth.z]), c = this.at(-19, 103, 27), f = [0, 1, 2].map(i => c[i] + (w[i] + this.d(-7.5, -2.5 - 2 * (1 - sip), 5.5 + 4 * (1 - sip))[i] - c[i]) * lift), k = lift; return { pos: f, at: .55 * k, off: 0, w: 1, fwd: this.dir(.22 + .55 * k, .06 + (.35 + .25 * sip) * k, 1 - .55 * k), palm: this.dir(1 - .35 * k, -.35 * sip * k, -.1 - .75 * k), hand: 'grip', rate: 16 }; }
  stanceFor(p) { const m = this.m, dx = m.pos.x - p.x, dz = m.pos.z - p.z, l = Math.hypot(dx, dz) || 1; let best = null; for (let i = 0; i < 12; i++) for (const s of [1, -1]) { const a = Math.atan2(dx, dz) + s * i * .3, yaw = a + Math.PI, c = Math.cos(yaw), q = Math.sin(yaw), ox = 27 * m.scale, oz = 47 * m.scale, x = p.x - (-ox * c + oz * q), z = p.z - (ox * q + oz * c); const g = [[0, 0], [9, 12], [-9, 12], [9, -10], [-9, -10]].map(([u, v]) => this.world.ground(x + u * c + v * q, z - u * q + v * c)); if (g.every(h => h === g[0]) && p.y - g[0] < 20) { best = { x, z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) }; break; } if (best) break; } return best || { x: m.pos.x, z: m.pos.z, yaw: Math.atan2(-dx, -dz) }; }
  spot() { const v = this.d(-27 * this.m.scale, 0, 47 * this.m.scale), x = this.m.pos.x + v[0], z = this.m.pos.z + v[2]; return [x, this.world.ground(x, z), z]; }
  palm() { // grip frame of the right hand in the world: centre of the curled fingers, its axes
    const m = this.m, t = m.rig.t, J = m.rig.J, w = m.J('r_wrist'), k = m.J('r_middle1'), n = palmN(t, J.r_wrist * 3, J.r_index1 * 3, J.r_pinky1 * 3, 'r'), f = nrm([k[0] - w[0], k[1] - w[1], k[2] - w[2]]), u = nrm([f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]]); const c = [0, 1, 2].map(i => w[i] + (k[i] - w[i]) * 1.02 + n[i] * 5.9); return { c, n, f, u }; }
  grab() { this.holding = true; this.hold(true); }
  hold() { // the mug sits in the fist: its axis runs across the palm (thumb side up)
    const g = this.palm(), m = this.m, y = g.u.map(v => v), z = g.f, x = nrm([y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]]), M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)); this.heldM = M; const c = m.toWorld([0, 1, 2].map(i => g.c[i] - y[i] * 4.8)), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.yaw).multiply(new THREE.Quaternion().setFromRotationMatrix(M)); this.world.placeMug(c, q); }
  release(p) { this.holding = false; this.world.placeMug(p); }
}
const pingpong = (t, L) => { const k = t % (2 * L); return k < L ? k : 2 * L - k; };
