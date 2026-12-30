// The action registry. An action is data: clip, body mask, timing, hand targets, face, conditions. Adding one never
// touches the engine. Times are seconds in the clip. Fields:
//   clip, mask ('full' | 'upper' | 'arm'), from, to, reverse, rate, in, out (blend times), loop, hold, next
//   can(c)      -> true or a sentence that says why not
//   approach(c) -> { x, z, yaw } where to stand first
//   play: [[clip, times], ...] instead of clip: one after the other; -1 plays it backwards, [clip, 'hold', seconds] stays in its last pose. wait: seconds to get the feet in place first
//   play may be a function of c that gives such a list. sides: every second time it is done the other way round
//   weights: kilograms in each hand
//   tick(a, c)  -> per-frame: set hand targets, attach objects; pose(a, p, motion) -> edit pose parameters
//   face, look, talk; sport: listed among the exercises; yoga: listed as a pose
import { THREE } from './gfx.js';
import { STOOL, STEP } from './world.js';
import { expand } from './face.js';
import { HANDS } from './hands.js';
import { palmN, OTHER } from './motion.js';
import { glide } from './feet.js';
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, win = (t, a, b, f = .25) => S((t - a) / f) * S((b - t) / f);
const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
// two arm poses solved offline (forearm in, forearm out)
const WAVE = { n: ['_uparm_twist', '_uparm_ry', '_uparm_rz', '_elbow_bend', '_lowarm_twist', '_wrist_ry', '_wrist_rz'], in: [-.295, -.212, .227, 1.768, .894, -.021, -.289], out: [-.77, -.212, .226, 1.274, .411, -.043, -.281] };
// Hands on the floor. While palms carry they stay where they came down, and shoulders of any width, on arms of any length, keep the distance to them that the movement has: the whole body leans about its
// toes for that, or comes down while the feet are still under it. That begins before a hand touches the floor, so that it arrives there instead of being pulled the last centimetres
const LIES = { at: .55, off: 2.7, f: [1, 0, 0], n: [0, -1, 0], hand: HANDS.flat }, SOON = .6, LEAD = .3;      // where nobody has skin to measure (floor.js): the middle of a palm, how far from wrist to knuckle, and how far below the bones. How many seconds ahead a landing is seen (the trunk is down .18 s before the hands: with straight arms the elbows would snap as they arrive)
const middle = (m, s) => { const g = m.onFloor(s) || LIES, r = m.rig, t = r.t, J = r.J, w = J[s + '_wrist'] * 3, k = J[s + '_middle1'] * 3, n = palmN(t, w, J[s + '_index1'] * 3, J[s + '_pinky1'] * 3, s); return [0, 1, 2].map(i => t[w + i] + (t[k + i] - t[w + i]) * g.at + n[i] * g.off); };
const carries = (m, a) => { const P = m.clips[a.clip].palms, on = P?.[Math.max(0, Math.min(P.length - 1, Math.round(a.frame) % P.length))]; return !!on && !!(on[0] || on[1]); };
// from when to when the hands carry, in seconds of the action. Whoever breaks off gets other parts, and other times
const spans = (a, c) => { if (a.spans?.of === a.parts) return a.spans; const L = a.spans = Object.assign([], { of: a.parts }); let on = false; for (let i = 0; i <= a.dur * 120; i++) { const b = { ...a, t: i / 120 }; b.frame = c.part(b); const k = carries(c.m, b); if (k && !on) L.push([b.t, b.t]); if (k) L.at(-1)[1] = b.t; on = k; } return L; };
// The clip knows beforehand where the hands will come down. They are led there: over the last moments (LEAD) more and more of the way and of the tilt is the floor's, so that they arrive lying flat and at rest, and they leave
// the same way. Before, the floor only began to pull once a hand had come down somewhere beside it, and wrist and elbow took the jolt
const palms = (a, c) => {
  const m = c.m, L = spans(a, c), J = m.rig.J; let k = 0, next = null; for (const q of L) { k = Math.max(k, 1 - Math.max(0, q[0] - a.t, a.t - q[1]) / LEAD); if (a.t < q[0]) next ??= q[0]; } a.hold ||= {}; a.lead = k = S(k);
  // the pose of this body in the moment of the landing: where its palms are then, and how high above the floor or how deep in it
  if (next !== null && next - a.t < SOON && a.high?.at !== next) { const b = { ...a, t: next + 1e-3 }; b.frame = c.part(b); const now = c.h.p, p = now.slice(), g = m.sample(b.clip, b.frame, new Float32Array(m.np)), t = m.rig.t; for (let i = 0; i < m.np; i++) p[m.map[i]] = g[i]; m.stature(p); m.rig.fk(p); a.high = { at: next, y: 0 };
    for (const s of 'lr') { const w = J[s + '_wrist'] * 3, q = J[s + '_middle1'] * 3, v = m.toWorld(middle(m, s)), f = m.toWorld([t[q] - t[w], 0, t[q + 2] - t[w + 2]]), y = c.world.ground(v[0], v[2]); a.high.y += (v[1] - y + Math.max(0, arm(m, s) - reachOf(m, s))) / 2; a.high[s] = { pos: [v[0], y, v[2]], ahead: nrm([f[0] - m.pos.x, 0, f[2] - m.pos.z]), firm: true, rate: 60 }; } m.rig.fk(now); }
  for (const s of 'lr') { const g = m.onFloor(s) || LIES; if (k > 0) a.hold[s] ||= a.high?.[s]; else if (a.hold[s]) c.reach(s, a.hold[s] = null); m.handPose[s] = a.w > .5 && (k > 0 || next !== null) ? g.hand : HANDS.relaxed; const H = a.hold[s]; if (!H) continue;
    const [x, , z] = H.ahead, to = v => [x * v[0] + z * v[2], v[1], z * v[0] - x * v[2]]; H.w = k; H.away = k < 1 && next === null; H.at = g.at; H.off = g.off; H.fwd = to(g.f); H.palm = to(g.n); H.hand = g.hand; c.reach(s, H); }
  a.hands = k === 1; if (c.h.effort) c.h.effort.support.hands = a.hands; a.soon = next !== null && a.high?.at === next ? a.high.y * S((a.t - next + SOON) / (SOON - .18)) : 0;
};
// from shoulder to wrist, now and at most: an arm that carries keeps a little bend, or it could give way to nothing
const gap = (m, a, b) => Math.hypot(...m.J(a).map((v, i) => v - m.J(b)[i])), arm = (m, s) => gap(m, s + '_uparm', s + '_wrist'), reachOf = (m, s) => gap(m, s + '_uparm', s + '_lowarm') + gap(m, s + '_lowarm', s + '_wrist') - .7;
const level = (a, p, m, dt) => {
  const r = m.rig, t = r.t, P = r.P, J = r.J, D = a.drop ||= { x: 0, v: 0 }; r.fk(p); let e = 0, n = 0; for (const s of 'lr') { const h = a.hands && a.hold[s]; if (!h) continue; const u = m.J(s + '_uparm'), w = m.J(s + '_wrist'), M = middle(m, s), H = m.toLocal(h.pos), x = H[0] - M[0], z = H[2] - M[2], far = Math.hypot(x, z), d = Math.min(arm(m, s), reachOf(m, s)), W = [w[0] + x, w[1] + H[1] - M[1], w[2] + z], d1 = Math.hypot(u[0] - W[0], u[1] - W[1], u[2] - W[2]); e += (d1 - d) / Math.max(.5, (u[1] - W[1]) / d1); n++;
    if (far > 5) { const g = m.toWorld([M[0], 0, M[2]]), k = Math.min(3, 4 * (far - 5)) * dt / far; h.pos[0] += (g[0] - h.pos[0]) * k; h.pos[2] += (g[2] - h.pos[2]) * k; } }       // a palm that carries stays where it is, the arm makes up for the difference. Only one that is farther off than 5 cm creeps after the movement
  glide(D, Math.max(-12, Math.min(12, n ? e / n : a.soon ?? 0)), n || a.soon ? 28 : 16, dt); if (Math.abs(D.x) < .005) return;
  const z = t[J.l_ball * 3 + 2], far = Math.max(60, t[J.l_uparm * 3 + 2] - z), w = S((t[J.l_uparm * 3 + 2] - z - 45) / 45); p[P.root_rx] += D.x * w / far; p[P.root_ty] -= D.x * (w * (t[J.root * 3 + 2] - z) / far + 1 - w) / 10;
};
const onHands = { tick: palms, pose: level, end(c) { c.reach('l', null); c.reach('r', null); if (c.h.effort) c.h.effort.support.hands = false; } };
const curl = kg => ({ play: [['curl' + kg, kg > 5 ? 3 : 4]], mask: 'full', in: .7, out: .6, plant: true, weights: kg, label: 'Curls ' + kg + ' kg', sport: true, can: ready, tick(a, c) { for (const s of 'lr') c.m.handPose[s] = HANDS.bar; }, face: kg > 5 ? a => { const w = win(a.t % 3.2, .2, 1.7, .5); return { browLowerer: .35 * w, lipPressor: .4 * w, eyesClosed: .12 * w }; } : undefined });
const ready = c => c.holding ? 'Hands are full.' : c.sitting ? 'Stand up first.' : true;
// a pose: into it, stay, and out of it the way one came in. Nobody stands still like a statue, least of all on one leg (sway: how much)
const pose = (clip, label, o = {}) => ({ play: [[clip, 1], [clip, 'hold', o.stay ?? 5], [clip, -1]], wait: .55, mask: 'full', in: .45, out: .4, look: 0, label, yoga: true, can: ready, tick: flat, pose: (a, p, m) => sway(a, p, m, o.sway ?? .3), ...o });
const flat = (a, c) => { for (const s of 'lr') c.m.handPose[s] = a.near > .3 ? HANDS.flat : HANDS.relaxed; };
const sway = (a, p, m, k) => { const P = m.rig.P, t = m.time, w = k * a.w * S((a.near - .5) / .5), n = (f, o) => Math.sin(t * f + o) * .6 + Math.sin(t * f * 1.618 + o * 2.1) * .4, x = n(2.3, 1), z = n(1.9, 4); p[0] += .09 * w * x; p[2] += .07 * w * z; p[P.spine_lean0] += .02 * w * n(2.3, 1.6); p[P.spine_bend0] += .012 * w * n(1.9, 4.5); for (const [s, o] of [['l', 0], ['r', 2]]) { p[P[s + '_uparm_ry']] += .035 * w * n(1.7, o); p[P[s + '_uparm_rz']] += .02 * w * n(2.1, o + 1); } };
// The sole of the raised foot lies on the thigh of the other leg, however thick that is: what the movement, made for one body, has too much or too little of a distance is made up for
const against = (a, p, m) => { const s = a.clip.endsWith(OTHER) ? 'l' : 'r', w = S((a.near - .5) / .3) * a.w; if (!w) return; const P = m.sole(s), C = [0, 1, 2].map(i => P.reduce((e, v) => e + v[i], 0) / 6), T = m.legAt(s === 'l' ? 'r' : 'l', C); if (!T) return; const x = C[0] - T.at[0], z = C[2] - T.at[2], l = Math.hypot(x, z) || 1, e = (T.r + .4 - l) * w / l, g = m.toWorld([x * e, 0, z * e]); m.feet[s].to = [g[0] - m.pos.x, g[2] - m.pos.z]; };
// trousers with room in them, down over the knee
const loose = c => !!c.h.clothes?.specs?.some(s => s.slot === 'bottom' && /^(jeans|chinos|wide)$/.test(s.id));
// both palms together, in the middle between where the movement has the two hands
const together = (a, p, m) => { const r = m.rig, t = r.t; r.fk(p); const c = [0, 0, 0]; for (const s of 'lr') { const w = r.J[s + '_wrist'] * 3, k = r.J[s + '_middle1'] * 3; for (let i = 0; i < 3; i++) c[i] += (t[w + i] + (t[k + i] - t[w + i]) * .55) / 2; } a.mid = c; };
const pray = (a, c, from) => { flat(a, c); const w = S((a.near - from) / (.97 - from)) * a.w; for (const s of 'lr') c.reach(s, w > .01 && a.mid ? { pos: c.m.toWorld(a.mid), at: .55, off: 1.7, w, fwd: [0, 1, 0], palm: c.dir(s === 'l' ? -1 : 1, 0, 0), hand: 'flat', rate: 30, steady: true } : null); };
export const ACTIONS = {
  squat: { play: [['squat', 3]], wait: .55, mask: 'full', in: .45, out: .4, plant: true, label: 'Squats', sport: true, can: ready, look: .5 },
  // root: how much of a walk is left meanwhile. Whoever wants to go on pushes off forwards
  jump: { clip: 'jump', mask: 'full', in: .22, out: .22, root: a => a.t > .55 && a.t < 1.3 ? .8 : 0, label: 'Jump', sport: true, can: c => c.m.speed < 170 || 'Slow down first.', face: a => ({ jawDrop: win(a.t, .8, 1.4) * .12, browLowerer: win(a.t, .3, .85) * .3 }) },
  pushup: { play: [['pushdown', 1], ['pushup', 4], ['pushdown', -1]], mask: 'full', in: .3, out: .35, label: 'Push-ups', sport: true, can: ready, look: 0, ...onHands, face: a => { const w = win(a.t, 3.2, a.dur - 3, .6) * (.5 + .5 * Math.sin((a.t - 3) / 1.9 * 6.283)); return { browLowerer: .3 * w, lipPressor: .3 * w }; } },
  curl1: curl(1), curl5: curl(5), curl10: curl(10),
  sidebend: { play: [['sidebend', 2]], mask: 'full', in: .5, out: .45, plant: true, label: 'Side bends', sport: true, can: ready, look: .25, tick(a, c) { const t = (a.t / 5.4) % 1; c.m.handPose.r = t < .5 ? HANDS.flat : HANDS.relaxed; c.m.handPose.l = t >= .5 ? HANDS.flat : HANDS.relaxed; } },
  armsup: { clip: 'armsup', mask: 'full', in: .4, out: .4, plant: true, label: 'Arms up', sport: true, can: ready, look: .3, tick(a, c) { for (const s of 'lr') c.m.handPose[s] = win(a.t, .3, 3.6) > .3 ? HANDS.flat : HANDS.relaxed; } },
  lunges: { play: [['lunge', 1], ['lunge', -1], ['lunge' + OTHER, 1], ['lunge' + OTHER, -1]], wait: .55, mask: 'full', in: .45, out: .4, label: 'Lunges', sport: true, can: ready, look: 0 },
  oneleg: pose('oneleg', 'One leg', { yoga: false, sport: true, sides: true, sway: 1 }),
  tiptoe: pose('tiptoe', 'On tiptoe', { yoga: false, sport: true, stay: 3, sway: .6 }),
  tree: pose('tree', 'Tree', { play: c => { const k = loose(c) ? 'treelow' : 'tree'; return [[k, 1], [k, 'hold', 6], [k, -1]]; }, sides: true, sway: .9, tick: (a, c) => pray(a, c, .72), pose: (a, p, m) => { sway(a, p, m, .9); together(a, p, m); against(a, p, m); } }),
  chair: pose('chair', 'Chair', { plant: true }),
  warrior1: pose('warrior1', 'Warrior 1', { sides: true }),
  warrior2: pose('warrior2', 'Warrior 2', { sides: true }),
  warrior3: pose('warrior3', 'Warrior 3', { sides: true, sway: 1 }),
  triangle: pose('triangle', 'Triangle', { sides: true }),
  dog: { play: [['pushdown', 1], ['dog', 1], ['dog', 'hold', 5], ['dog', -1], ['pushdown', -1]], mask: 'full', in: .3, out: .35, label: 'Down dog', yoga: true, can: ready, look: 0, ...onHands },
  sun: { play: [['armsup', 1], ['pushdown', 1], ['pushup', 1], ['dog', 1], ['dog', 'hold', 4], ['dog', -1], ['pushdown', -1], ['armsup', 1]], wait: .55, mask: 'full', in: .4, out: .4, label: 'Sun salute', yoga: true, can: ready, look: 0, ...onHands },
  sit: { clip: 'sit', mask: 'full', from: .1, in: .7, out: .35, hold: true, plant: true, label: 'Sit', can: c => !c.sitting || 'Already sitting.', approach: () => ({ x: STOOL.x, z: STOOL.z + 25, yaw: 0, near: 46 }), tick(a, c) { c.sitting = a.t > 1.2; c.world.free = true; }, next: 'stand' },
  stand: { clip: 'stand', mask: 'full', from: .5, to: 1.62, in: .4, out: .5, plant: true, label: 'Stand up', can: c => c.sitting || 'Not sitting.', end(c) { c.sitting = false; c.world.free = false; } },
  pickup: { clip: 'pickup', mask: 'full', rate: 1.05, in: .7, out: .5, plant: true, label: 'Pick up', can: ready, approach: c => c.stanceFor(c.world.mug.position),
    tick(a, c) { const p = c.world.mug.position, t = a.t, w = win(t, .55, 2.35, .75); if (!c.holding) c.reach('r', { pos: [p.x, p.y + 4.6, p.z], w, at: 1.02, off: 5.9, fwd: c.dir(-.15, -.62, .78), palm: c.dir(.92, -.1, .25), hand: t > .9 ? (t > 1.72 ? 'grip' : 'open') : 'relaxed', rate: 30 }); if (t > 1.80 && !c.holding && !a.done) { a.done = 1; c.grab(); } if (c.holding) c.reach('r', t < 2.9 ? null : c.carry()); }, lookAt: c => c.world.mug.position.toArray() },
  putdown: { clip: 'pickup', mask: 'full', reverse: true, rate: 1.05, in: .5, out: .7, plant: true, label: 'Put down', can: c => c.holding ? (c.sitting ? 'Stand up first.' : true) : 'Nothing to put down.',
    tick(a, c) { const t = a.dur - a.t; a.spot ||= c.spot(); const p = a.spot; if (c.holding) { const w = win(a.t, .5, 9, .9); c.reach('r', { pos: [p[0], p[1] + 4.6, p[2]], w, at: 1.02, off: 5.9, fwd: c.dir(-.15, -.62, .78), palm: c.dir(.92, -.1, .25), hand: 'grip', rate: 12 }); if (t < 1.72) { c.release(p); a.rel = a.t; } } else c.reach('r', a.t - a.rel < .25 ? { pos: [p[0], p[1] + 5, p[2]], w: .9, at: 1.02, off: 7, hand: 'open' } : null); }, lookAt: (c, a) => a.spot },
  wave: { mask: 'arm', dur: 2.9, in: .35, out: .45, label: 'Wave', can: c => !c.holding || 'Hands are full.', tick(a, c) { c.m.handPose.r = win(a.t, .1, 2.7) > .3 ? HANDS.open : c.m.userHand?.r || HANDS.relaxed; }, pose(a, p, m) { const w = win(a.t, 0, 2.85, .6), k = .5 - .5 * Math.cos(Math.max(0, a.t - .45) * 9.2) * 1, P = m.rig.P; for (let i = 0; i < 7; i++) { const id = P['r' + WAVE.n[i]]; p[id] += (WAVE.in[i] + (WAVE.out[i] - WAVE.in[i]) * k - p[id]) * w; } p[P.r_clavicle_ry] += .10 * w; }, face: a => { const w = win(a.t, .1, 2.8, .5); return { lipCornerPuller: .5 * w, cheekRaiser: .32 * w, outerBrowRaiser: .3 * win(a.t, .1, 1.1), innerBrowRaiser: .2 * win(a.t, .1, 1.1) }; } },
  point: { mask: 'arm', dur: 2.6, in: .3, out: .45, label: 'Point', can: c => !c.holding || 'Hands are full.', tick(a, c) { const sh = c.shoulder('r'), g = c.target || [STEP.x, STEP.h + 5, STEP.z], d = c.ahead(nrm([g[0] - sh[0], g[1] - sh[1], g[2] - sh[2]])), w = win(a.t, .05, 2.35, .45), r = c.m.scale * 48; a.dir = d; c.reach('r', { pos: [sh[0] + d[0] * r, sh[1] + d[1] * r, sh[2] + d[2] * r], w, fwd: d, palm: [0, -1, 0], hand: 'point', rate: 30 }); }, lookAt: c => c.target || [STEP.x, STEP.h + 5, STEP.z], turn: c => c.target || [STEP.x, 0, STEP.z] },
  talk: { clip: 'talk', mask: 'upper', loop: true, dur: 6.5, rate: .82, in: .5, out: .6, gain: .72, label: 'Talk', talk: 1, tick(a, c) { const t = a.t, w = S(t / .7) * S((a.dur - t) / .7), b = i => .5 + .5 * Math.sin(t * (1.9 + i * .37) + i * 2.1), up = Math.max(0, Math.sin(t * 1.35)); for (const s of c.holding ? ['l'] : ['r', 'l']) { const g = s === 'r' ? -1 : 1, i = s === 'r' ? 0 : 1, e = c.hip(); c.reach(s, { pos: c.at(g * (15 + 7 * b(i)), 107 + 11 * up * b(i + 2) + (i ? -3 : 0), 27 + 5 * b(i + 1)), w: w * (s === 'l' ? .85 : 1), fwd: c.dir(g * (-.35 + .3 * b(i)), .12 + .4 * up, 1), palm: c.dir(g * -.65, -.05 + .75 * b(i + 3), -.12), hand: 'relaxed', rate: 6 }); } } },
  drink: { clip: 'drink', mask: 'arm', dur: 4.0, in: .35, out: .5, label: 'Drink', can: c => c.holding || 'Pick up the mug first.', tick(a, c) { const t = a.t, lift = win(t, .15, 3.35, .85), sip = win(t, 1.35, 2.75, .45); c.reach('r', c.sip(lift, sip)); }, face: a => { const s = win(a.t, 1.2, 2.85, .3); return { lipPucker: .35 * s, lipFunneler: .2 * s, jawDrop: .12 * s, eyesClosed: .18 * s, lipPressor: win(a.t, 2.95, 3.6) * .3 }; }, pose(a, p, m) { const s = win(a.t, 1.4, 2.8, .45), P = m.rig.P, g = Math.sign(m.hs.head_bend[0]); p[P.head_bend] -= g * .16 * s; p[P.neck_bend] -= Math.sign(m.hs.neck_bend[0]) * .10 * s; }, look: .4 },
};
export class Actions {
  constructor(h, world) { this.h = h; this.m = h.motion; this.world = world; this.cur = null; this.queue = []; this.holding = false; this.sitting = false; this.target = null; this.grip = null; this.note = ''; }
  list() { return Object.entries(ACTIONS).map(([id, a]) => ({ id, label: a.label, sport: !!a.sport, yoga: !!a.yoga })); }
  // returns true, or a sentence that says why it cannot start. Whoever is in a pose comes out of it first; the same name again only does that
  play(name) {
    const d = ACTIONS[name]; if (!d) return 'Unknown action.'; if (this.cur && !(this.cur.def.hold && this.cur.held)) { if (this.cur.def.mask === 'full') { if (!['sit', 'stand'].includes(this.cur.name) || d.mask !== 'full' || name === this.cur.name) { if (d.mask !== 'full' || !this.leave()) return 'Busy.'; this.after = name === this.cur.name ? null : name; return true; } if (this.cur.name === 'stand') { this.after = name; return true; } } else this.stop(); }
    // whoever sits stands up first, and then does it
    if ((this.sitting || this.cur?.name === 'sit') && d.mask === 'full' && name !== 'stand' && name !== 'sit') { const was = this.sitting; this.sitting = false; const ok = d.can?.(this) ?? true; this.sitting = was; if (typeof ok === 'string') return ok; this.after = name; if (this.cur?.held) this.start('stand'); return true; }
    const ok = d.can ? d.can(this) : true; if (typeof ok === 'string') return ok;
    const g = d.approach?.(this); if (g) { this.go = { ...g, name }; return true; } this.start(name); return true;
  }
  start(name) { this.m.user = null; const held = this.cur?.def.hold && this.cur.held ? this.cur : null, d = ACTIONS[name], c = d.clip && this.m.clips[d.clip], len = c ? c.n / c.fps : 0, from = d.from || 0, to = d.to || len, turned = this.turned ||= {}, side = d.sides && turned[name] ? OTHER : '', parts = (typeof d.play === 'function' ? d.play(this) : d.play)?.map(([k, n, s]) => { const id = k + side, c = this.m.clips[id], L = (c.loop ? c.n : c.n - 1) / c.fps; return { clip: id, L, n, T: n === 'hold' ? s : L * Math.abs(n) }; }); const due = d.mask === 'full' && this.m.speed > 8, wait = due ? Math.min(.2, d.wait || 0) : d.wait || 0; turned[name] = d.sides && !turned[name]; const g = this.go?.name === name && this.go; this.m.align = g ? { x: g.x, z: g.z, yaw: g.yaw } : null; this.go = null; if (d.mask === 'full') this.m.layers.length = 0; this.cur = { name, def: d, t: 0, age: 0, near: 0, due, wait, w: 0, dur: d.dur || (parts ? wait + parts.reduce((s, q) => s + q.T, 0) : (to - from) / (d.rate || 1)), parts, clip: d.clip || parts?.[0].clip, from, to, full: d.mask === 'full', frame: from * 30, under: d.mask === 'full' ? null : held }; this.m.act = this.cur; }       // under: whoever sits stays seated while an arm does something
  // Out of a pose, or off the floor, the way one came, from wherever one is. False if there is no such way. quick: somebody wants to walk
  leave(quick) {
    const a = this.cur; if (!a?.parts) return false; if (a.left) return true; const Q = a.parts; let t = Math.max(0, a.t - a.wait), i = 0; while (i < Q.length - 1 && t >= Q[i].T) t -= Q[i++].T; const q = Q[i], loop = this.m.clips[q.clip].loop;
    const j = q.n < 0 ? i : Q.findIndex((o, k) => k > i && o.n < 0 && (loop ? Q.slice(0, i).some(b => b.clip === o.clip) : o.clip === q.clip)); if (j < 0) return false; let e = j + 1; while (Q[e]?.n < 0) e++;
    a.t = q.n < 0 ? t : q.n > 0 && !loop ? Q[j].T - t : 0; a.parts = Q.slice(j, e); a.dur = a.parts.reduce((s, o) => s + o.T, 0); a.wait = 0; a.left = true; a.rate = quick ? 1.4 : 1; this.m.ran = 0; this.m.turned = true; return true;       // ran: the body turns round softly, as at the change from one movement to another. 0 is no movement at all, not even standing (null): the movement may be over at once
  }
  stop() { this.after = null; if (this.cur) { this.end(); } }
  end() { const a = this.cur; if (!a) return; a.def.end?.(this); this.m.act = this.cur = a.under || null; this.m.align = null; this.reach('l', null); this.reach('r', this.holding ? this.carry() : null); this.h.face.extra.fill(0); this.h.face.talk = 0; this.lookOverride = null; if (this.after && !this.cur && !this.sitting) { const n = this.after; this.after = null; this.play(n); } }
  update(dt) {
    const m = this.m; if (this.go && !this.cur) { // walk to the starting spot, then line up with small steps
      const g = this.go, dx = g.x - m.pos.x, dz = g.z - m.pos.z, d = Math.hypot(dx, dz), side = g.via && !g.passed ? g.via : null, tx = side ? side[0] - m.pos.x : dx, tz = side ? side[1] - m.pos.z : dz, D = Math.hypot(tx, tz); if (side && D < 22) g.passed = true;
      if (d > (g.near || 26) || side) { m.align = null; m.setMove([tx / D, tz / D], side ? 120 : Math.min(125, 40 + d * 1.1)); this.auto = true; } else { m.setMove(null, 0); this.world.free = true; m.align = { x: g.x, z: g.z, yaw: g.yaw }; const e = Math.abs(Math.atan2(Math.sin(g.yaw - m.yaw), Math.cos(g.yaw - m.yaw))); if (d < 3 && e < .09 && m.speed < 3 && !m.feet.l.step && !m.feet.r.step) { this.auto = false; const n = g.name; if (n !== 'sit') this.world.free = false; this.start(n); } } }
    if (this.h.effort) this.h.effort.support.seat = this.sitting;
    const a = this.cur; if (!a) { if (this.holding) { this.reach('r', this.carry()); this.hold(); } return; } const d = a.def;
    if (a.due) { if (m.speed > 8) return; a.due = false; }         // whoever still walks comes to rest first, with the feet beside each other
    a.t += dt * (a.rate || 1); a.age += dt; const left = a.dur - a.t, fr = d.loop ? (a.from + a.t * (d.rate || 1)) : Math.min(a.to, a.from + a.t * (d.rate || 1)); const was = a.clip; a.frame = a.parts ? this.part(a) : (d.loop ? pingpong(fr, this.m.clips[d.clip].n / this.m.clips[d.clip].fps - .1) : d.reverse ? a.to - (fr - a.from) : fr) * (d.clip ? this.m.clips[d.clip].fps : 30); if (a.parts && a.clip !== was) m.ran = null;       // from one clip to the next as from one movement to another
    a.w = S(a.age / (d.in || .3)) * (d.hold ? 1 : S(left / (d.out || .3))) * (d.gain || 1); if (d.hold && left < 0) { a.held = true; a.t = a.dur; if (this.after && a.name === 'sit') { this.start('stand'); return; } }
    if (d.turn && a.t < 1.2 && !this.sitting) { const g = d.turn(this), y = Math.atan2(g[0] - m.pos.x, g[2] - m.pos.z), e = Math.atan2(Math.sin(y - m.yaw), Math.cos(y - m.yaw)); if (Math.abs(e) > .75) m.align = { x: m.pos.x, z: m.pos.z, yaw: y - Math.sign(e) * .4 }; }
    d.tick?.(a, this); this.lookOverride = d.lookAt && a.t < a.dur * .75 ? d.lookAt(this, a) : null; const f = d.face?.(a); this.h.face.extra.fill(0); if (f) this.h.face.extra.set(expand(f)); this.h.face.talk = (d.talk || 0) * Math.min(1, a.w * 1.4); if (this.holding) this.hold(); if (!d.hold && a.t >= a.dur) this.end();
  }
  // which frame of which clip, when several follow each other
  part(a) { let t = Math.max(0, a.t - a.wait), i = 0; const Q = a.parts; while (i < Q.length - 1 && t >= Q[i].T) t -= Q[i++].T; const q = Q[i], c = this.m.clips[q.clip]; a.clip = q.clip; if (q.n === 'hold') { a.near = 1; return c.n - 1; } t = Math.min(t, q.T - 1e-4); if (q.n < 0) t = q.T - t; t = c.loop ? t : t % q.L || (t ? q.L : 0); a.near = c.loop ? 1 : t / q.L; return t * c.fps; }       // near: how far into a pose, 0 to 1
  // dumbbells: they lie across the palms and grow into the hands as the arms take them
  bells(a) { const kg = a?.def.weights || 0, w = kg ? Math.min(S((a.t - .15) / .35), S((a.dur - a.t) / .3)) : 0, E = this.h.effort; for (const s of ['l', 'r']) { if (E) E.load[s] = kg * w; if (w > .01) { const g = this.palm(s, 3.1), m = this.m, x = g.u, z = g.f, y = nrm([z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]), M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)); this.world.bell(s, kg, m.toWorld(g.c), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.yaw).multiply(new THREE.Quaternion().setFromRotationMatrix(M)), w); } else this.world.bell(s, 0); } }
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
  palm(s = 'r', off = 5.9) { // grip frame of a hand in the world: centre of the curled fingers, its axes
    const m = this.m, t = m.rig.t, J = m.rig.J, w = m.J(s + '_wrist'), k = m.J(s + '_middle1'), n = palmN(t, J[s + '_wrist'] * 3, J[s + '_index1'] * 3, J[s + '_pinky1'] * 3, s), f = nrm([k[0] - w[0], k[1] - w[1], k[2] - w[2]]), u = nrm([f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]]); const c = [0, 1, 2].map(i => w[i] + (k[i] - w[i]) * 1.02 + n[i] * off); return { c, n, f, u }; }
  grab() { this.holding = true; this.hold(true); }
  hold() { // the mug sits in the fist: its axis runs across the palm (thumb side up)
    const g = this.palm(), m = this.m, y = g.u.map(v => v), z = g.f, x = nrm([y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]]), M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)); this.heldM = M; const c = m.toWorld([0, 1, 2].map(i => g.c[i] - y[i] * 4.8)), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.yaw).multiply(new THREE.Quaternion().setFromRotationMatrix(M)); this.world.placeMug(c, q); }
  release(p) { this.holding = false; this.world.placeMug(p); }
}
// to and fro through a clip. It slows down before it turns round: a head that is sent back at full speed cracks like a whip
const pingpong = (t, L, e = .3) => { const k = t % (2 * L), x = k < L ? k : 2 * L - k, y = Math.min(x, L - x), o = y < e ? (e - y) ** 2 / (2 * e) : 0; return x < L / 2 ? x + o : x - o; };
