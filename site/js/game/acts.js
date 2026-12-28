// The activities: yoga, building, hammering, painting, drawing, writing, typing, scrolling, sitting.
// They are ordinary entries of the ACTIONS registry with a few more fields:
//   group, station (type of station it needs), spot (where on the station: x, z, yaw), time [min, max] seconds when nobody is deciding
//   enter, cycle, exit: steps [pose, seconds to get there, seconds to hold, mirrored?]; exit always ends standing
//   tick(a, c, dt) before the body moves; after(a, c, dt) once the hands are where they are; start(a, c), finish(a, c)
import { ACTIONS } from '../actions.js';
import { HANDS } from '../hands.js';
import { DRAWINGS, NOTES, PAGES, PAINTINGS, handwriting, Pen } from './art.js';
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), len = a => Math.hypot(...a), nrm = a => { const l = len(a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
Object.assign(HANDS, {
  pen: { index: [.62, .62, .35, .02], middle: [.82, .78, .45, 0], ring: [.98, .92, .5, -.02], pinky: [1.05, .95, .5, -.06], thumb: [0, .6, -.3, 0, .1, .1] },
  brush: { index: [.55, .55, .3, .04], middle: [.66, .66, .4, 0], ring: [.85, .85, .5, -.02], pinky: [.8, .8, .4, -.10], thumb: [0, .6, -.3, 0, .1, .1] },
  type: { index: [.42, .62, .36, .05], middle: [.40, .72, .42, .0], ring: [.42, .70, .40, -.05], pinky: [.42, .58, .34, -.13], thumb: [.05, .15, .0, .05, .15, .2] },
  phone: { index: [.34, .52, .40, .05], middle: [.46, .62, .42, 0], ring: [.56, .66, .42, -.02], pinky: [.66, .62, .40, -.04], thumb: [.05, .30, -.15, .05, .18, .22] },
  lift: { index: [.50, .45, .25, .06], middle: [.52, .48, .28, 0], ring: [.55, .55, .3, -.06], pinky: [.55, .55, .3, -.12], thumb: [.12, .5, -.1, .1, .12, .12] },
  palette: { index: [.10, .25, .15, .10], middle: [.10, .25, .15, 0], ring: [.12, .28, .15, -.08], pinky: [.15, .3, .15, -.16], thumb: [.2, .5, .1, .2, .5, .5] },
});
// where the fingers of a hand are, in the world: wrist, pinch point between thumb and index, web of the thumb
export function grip(c, s) { const m = c.m, W = n => m.toWorld(m.J(s + '_' + n)), wrist = W('wrist'), i1 = W('index1'), p1 = W('pinky1'), mid = W('middle1'), th = W('thumb_null'), ix = W('index_null'), f = nrm(sub(mid, wrist)); let n = nrm(cross(sub(i1, wrist), sub(p1, wrist))); if (s === 'l') n = n.map(v => -v); return { wrist, f, n, u: s === 'r' ? cross(f, n) : cross(n, f), pinch: mix(th, ix, .5), web: mix(W('thumb1'), i1, .5), gap: len(sub(th, ix)) }; }
// hand target that brings a point carried by the hand to a place; the offset is learned from where the point really was
function carry(a, c, s, want, o) { const k = 'off' + s, d = a[k] || add(add([0, 0, 0], o.fwd, -11), o.palm, -5); c.reach(s, { pos: add(want, d), w: 1, rate: 7, ...o }); }
function learn(a, s, point, g) { const k = 'off' + s, d = sub(g.wrist, point); a[k] = a[k] ? mix(a[k], d, .25) : d; }
const held = (a, dt, on) => a.hold = clamp((a.hold || 0) + (on ? dt : -dt) * 2.6, 0, 1);
// a tool between its resting place and the hand
function tool(st, m, rest, k, p, y, z) { const e = S(k); if (e <= 0) return st.place(m, st.at(...rest.p), st.dir(...rest.y), st.dir(...rest.z)); const P = st.at(...rest.p), Y = st.dir(...rest.y); st.place(m, add(mix(P, p, e), [0, 1, 0], Math.sin(Math.PI * e) * 5), nrm(mix(Y, y, e)), z); }
const SIT = [['perch', 1.25, .1], ['sit', .85, .1]], UNSIT = [['perch', .75, 0], ['stand', 1.3, .1]];
// a stool slides in with whoever sits on it
const slide = (a, c) => { const st = a.st, z = c.m.toLocal ? c.h.p[2] * 10 - 1.6 : 0; if (st.stool) st.stool.position.z += ((a.seated ? Math.min(-21, Math.max(st.stoolZ, z)) : st.stoolZ) - st.stool.position.z) * .35; };
const seat = { station: 'desk', enter: SIT, exit: UNSIT, start(a, c) { a.seated = true; }, finish(a) { a.seated = false; } };
const yoga = (label, o) => ({ label, group: 'Yoga', station: 'mat', time: [14, 26], look: 0, face: a => ({ eyesClosed: a.on && o.calm ? .9 : 0, lipCornerPuller: .12 }), ...o });
const SIDE = { x: 0, z: -52, yaw: -Math.PI / 2 };

// paper work shares one engine: a pen on a sheet
function paper(label, o) {
  return { ...seat, label, group: 'Desk', look: .8, time: [30, 60], ...o,
    start(a, c) { a.seated = true; const s = a.st.sheet; s.clear(); a.n = (a.st.count = (a.st.count || 0) + 1) - 1; a.pen = new Pen(o.make(a, s), o.speed, 4); a.rest = 0; a.st.author = c.h; },
    tick(a, c, dt) {
      slide(a, c); const st = a.st, s = st.sheet; if (!a.on) { if (a.leaving) { c.reach('r', null); c.reach('l', null); } held(a, dt, false); return; }
      const P = a.pen; if (a.hold > .95 && !a.rest) P.step(dt, (p, q, k) => s.line(p, q, o.width, o.ink, o.alpha || 1)); if (P.done && !a.rest) a.rest = a.t; const idle = a.rest ? S((a.t - a.rest) * 1.4) : 0;
      a.tip = s.world(P.at[0], P.at[1], .1 + P.lift * 1.6 + idle * 2.5); if (idle) a.tip = add(a.tip, st.dir(-1, 0, -.1), idle * 7);
      const f = st.dir(.62, -.12, .78), n = st.dir(.72, -.62, -.30); carry(a, c, 'r', a.tip, { fwd: f, palm: n, hand: 'pen', rate: 8 }); held(a, dt, c.m.reachW.r > .6);
      const hx = clamp(P.at[0], 6, 27); c.reach('l', { pos: st.at(17.5, 80, 22 + 1.5 * Math.sin(a.t * .3) + (P.at[1] / s.h) * -2), w: 1, rate: 5, fwd: st.dir(-.72, -.10, .72), palm: st.dir(-.12, -1, -.08), hand: 'flat' });
      if (a.rest && a.t - a.rest > 4.5) { if (c.alone) c.leave(); else { s.clear(); a.n++; a.st.count++; a.pen = new Pen(o.make(a, s), o.speed, 4); a.rest = 0; } }
    },
    after(a, c) { const st = a.st, g = grip(c, 'r'), y = nrm(add(sub(g.web, g.pinch), [0, 1, 0], 2.2)); const tip = a.on ? mix(add(g.pinch, y, -3.6), a.tip, .85) : add(g.pinch, y, -3.6); learn(a, 'r', add(g.pinch, y, -3.6), g); tool(st, st.pen, st.penRest, a.hold, tip, nrm(sub(add(g.pinch, y, 2), tip)), st.dir(0, 0, 1)); st.sheet.flush(.016); },
    fingers(a, p, m) { if (!a.on || !a.pen?.down) return; const P = m.rig.P, k = Math.sin(a.t * 17) * .05; p[P.r_index1_rz] += k; p[P.r_index2_rz] -= k; p[P.r_thumb1_rz] += k * .6; },
    lookAt: (c, a) => a.on && a.tip && !(a.rest && a.t - a.rest > 1.6) ? a.tip : a.on ? null : a.st.at(0, 74, 30), face: a => ({ browLowerer: a.on && !a.rest ? .22 : 0, lipPressor: a.pen?.down ? .15 : 0, lipCornerPuller: a.rest ? .5 : 0, cheekRaiser: a.rest ? .3 : 0 }) };
}
const NEW = {
  sun: yoga('Sun salutation', { time: [30, 40], enter: [['mountain', 1.2, .8]], cycle: [['reach', 1.6, .5], ['fold', 1.9, .7], ['plank', 2.3, .7], ['cobra', 1.7, 1.2], ['dog', 1.9, 2.4], ['fold', 1.9, .6], ['reach', 2.1, .4], ['mountain', 1.5, 1.2]], rounds: 2, exit: [['mountain', 1.2, .2], ['stand', 1, 0]] }),
  tree: yoga('Tree', { spot: SIDE, enter: [['mountain', 1.2, .5], ['tree', 2.1, 8], ['mountain', 1.8, .5], ['tree', 2.1, 8, 1]], rounds: 1, exit: [['mountain', 1.6, .2], ['stand', 1, 0]], face: a => ({ lipPressor: .1 }) }),
  warrior: yoga('Warrior', { spot: SIDE, enter: [['mountain', 1.1, .3], ['warrior', 2.2, 7], ['mountain', 2, .3], ['warrior', 2.2, 7, 1]], rounds: 1, exit: [['mountain', 2, .2], ['stand', 1, 0]] }),
  triangle: yoga('Triangle', { spot: SIDE, enter: [['mountain', 1.1, .3], ['triangle', 2.4, 6], ['mountain', 2.2, .3], ['triangle', 2.4, 6, 1]], rounds: 1, exit: [['mountain', 2.2, .2], ['stand', 1, 0]] }),
  downdog: yoga('Down dog', { enter: [['fold', 1.8, .4], ['plank', 2.2, .3], ['dog', 1.7, 12]], rounds: 1, exit: [['fold', 1.8, .4], ['stand', 1.8, 0]] }),
  cobra: yoga('Cobra', { enter: [['fold', 1.8, .3], ['plank', 2.2, .4], ['cobra', 1.7, 9]], rounds: 1, exit: [['dog', 1.8, .4], ['fold', 1.8, .3], ['stand', 1.8, 0]] }),
  lotus: yoga('Meditate', { spot: SIDE, calm: true, time: [24, 45], enter: [['squat', 1.6, .1], ['lotus', 1.7, 0]], exit: [['squat', 1.7, .1], ['stand', 1.6, 0]] }),
  build: { label: 'Build a tower', group: 'Make', station: 'workbench', spot: { x: -10, z: 0, yaw: 0 }, look: .8, time: [60, 90], enter: [['work', 1, 0]], exit: [['stand', .9, 0]],
    start(a, c) { const st = a.st; if (st.pieces.every(p => p.on)) st.clearing = 1; a.i = st.pieces.findIndex(p => !p.on); a.q = 0; },
    tick(a, c, dt) {
      const st = a.st; if (!a.on) { if (a.leaving) { c.reach('r', null); c.reach('l', null); if (a.piece && !a.piece.on) { a.piece.m.position.set(...a.piece.home); a.piece.m.rotation.set(0, a.piece.turn, 0); a.piece = null; } } return; }
      if (st.clearing) { st.clearing -= dt / 1.4; const e = 1 - S(st.clearing); for (const p of st.pieces) { p.m.position.set(...add(mix(p.goal, p.home, e), [0, 1, 0], Math.sin(Math.PI * e) * 16)); p.m.rotation.y = p.turn * e; } if (st.clearing <= 0) { st.clearing = 0; st.reset(); a.i = 0; } a.look = st.at(0, 100, 40); return; }
      const f = st.dir(.30, -.62, .72), n = st.dir(.40, -.62, -.62), up = [0, 1, 0]; const p = st.pieces[a.i];
      if (!p) { a.end = (a.end || 0) + dt; c.reach('r', { pos: st.at(-20, 104, 21), w: 1, rate: 5, fwd: st.dir(.25, -.1, 1), palm: st.dir(.2, -1, 0), hand: 'relaxed' }); c.reach('l', { pos: st.at(18, 94, 21), w: 1, rate: 5, fwd: st.dir(-.2, -.1, 1), palm: st.dir(-.1, -1, 0), hand: 'flat' }); a.look = add(st.at(...st.tower), up, 18); if (a.end > 3.5) { a.end = 0; if (c.alone) c.leave(); else { st.clearing = 1; } } return; }
      // reach, close, carry over the top, set down, let go
      a.q += dt; const q = a.q, H = add(st.at(...p.home), up, p.h - 1), G = add(st.at(...p.goal), up, p.h - 1), T1 = .95, T2 = 1.2, T3 = 2.55, T4 = 2.8, T5 = 3.15, hi = Math.max(H[1], G[1]) + 9; let w, hand = 'open';
      if (q < T1) { const e = S(q / T1), b = a.last || add(H, up, 12); w = mix(b, H, e); w[1] = Math.max(w[1], lerp(b[1], H[1], e) + Math.sin(Math.PI * Math.min(1, e)) * 8); hand = q > T1 * .55 ? 'lift' : 'open'; } else if (q < T2) { w = H; hand = 'lift'; } else if (q < T3) { const t = (q - T2) / (T3 - T2), e = S(t); w = mix(H, G, S((t - .12) / .72)); w[1] = t < .5 ? lerp(H[1], hi, S(t * 2.4)) : lerp(hi, G[1] + .1, S((t - .5) * 2)); hand = 'lift'; } else if (q < T4) { w = G; hand = 'lift'; } else { w = add(G, up, S((q - T4) / (T5 - T4)) * 9); hand = 'open'; }
      a.want = w; a.look = q < T1 ? H : G; carry(a, c, 'r', w, { fwd: f, palm: n, hand, rate: 9 }); if (q > T2 && q < T4) a.piece = p; if (q >= T4 && !p.on) { p.on = true; a.piece = null; p.m.position.set(...p.goal); p.m.rotation.set(0, 0, 0); } if (q >= T5) { a.last = w; a.q = 0; a.i++; }
      const steady = p.goal[1] > 95 && q > T2 && q < T5 ? 1 : 0; a.st2 = lerp(a.st2 || 0, steady, 1 - Math.exp(-dt * 5)); c.reach('l', { pos: mix(st.at(20, 94, 22), st.at(23, Math.min(118, p.goal[1] + 1), 31), a.st2), w: 1, rate: 5, fwd: nrm(mix(st.dir(-.25, -.1, 1), st.dir(-.55, -.05, .85), a.st2)), palm: nrm(mix(st.dir(-.1, -1, 0), st.dir(-.75, -.2, -.4), a.st2)), hand: 'relaxed' });
    },
    after(a, c) { const g = grip(c, 'r'); learn(a, 'r', g.pinch, g); if (a.piece) { const p = a.piece, e = S((a.q - 1.2) / 1.1), loc = a.st.group.worldToLocal(a.st.group.position.clone().set(...a.want)).toArray(); p.m.position.set(loc[0], loc[1] - p.h + 1, loc[2]); p.m.rotation.y = lerp(p.turn, 0, e); } },
    lookAt: (c, a) => a.look || a.st.at(0, 95, 38), face: a => ({ browLowerer: a.piece ? .25 : 0, lipCornerPuller: a.end ? .6 : 0, cheekRaiser: a.end ? .35 : 0, lipPressor: a.piece ? .2 : 0 }) },
  hammer: { label: 'Hammer nails', group: 'Make', station: 'workbench', look: .8, time: [25, 45], spot: { x: 53, z: 0, yaw: 0 }, enter: [['work', 1, 0]], exit: [['stand', .9, 0]],
    start(a) { const st = a.st; if (st.nails.every(n => n.position.y < 87)) for (const n of st.nails) n.position.y = 90.6; a.i = st.nails.findIndex(n => n.position.y > 87); a.q = 0; a.k = 0; },
    tick(a, c, dt) {
      const st = a.st; if (!a.on) { held(a, dt, false); if (a.leaving) { c.reach('r', null); c.reach('l', null); } return; } const N = st.nails[a.i]; let k = .25;      // k: 0 on the nail, 1 raised
      if (N) { if (a.hold < .9) a.q = .31; else a.q += dt / .78; if (a.q >= 1) { a.q -= 1; a.hits = (a.hits || 0) + 1; } const q = a.q; k = q < .62 ? S(q / .62) : q < .80 ? 1 - ((q - .62) / .18) ** 2 : 0; if (q > .80 && a.hit !== a.hits && a.hold > .9) { a.hit = a.hits; N.position.y -= 1.35; a.jolt = 1; if (N.position.y < 87) { N.position.y = 86.2; a.i++; if (a.i >= st.nails.length) a.doneAt = a.t; } } } else if (a.t - a.doneAt > 2.5) { if (c.alone) { c.leave(); return; } for (const n of st.nails) n.position.y = 90.6; a.i = 0; }
      a.jolt = (a.jolt || 0) * Math.exp(-dt * 14); const T = N || st.nails[0], head = st.at(T.position.x, T.position.y + 5.3, T.position.z), ang = lerp(-.03, 1.25, k), ax = st.dir(0, Math.sin(ang), Math.cos(ang)), dn = st.dir(0, -Math.cos(ang), Math.sin(ang)), f = nrm(add(ax.map(v => v * .72), dn, .70)), n = st.dir(1, 0, 0); a.ax = ax; a.dn = dn;
      // the head meets the nail; the hand sits 21 cm down the handle and rises with the swing
      const hand = add(add(head, ax, -21 * (1 - .25 * k)), [0, 1, 0], 3 + k * 9 + a.jolt * 1.2), wrist = add(add(hand, f, -8.5), n, -4.4); c.reach('r', { pos: wrist, w: 1, rate: 9, fwd: f, palm: n, hand: 'grip' }); held(a, dt, c.m.reachW.r > .6); a.look = head;
      c.reach('l', { pos: st.at(65, 94, 22), w: 1, rate: 5, fwd: st.dir(-.25, -.25, 1), palm: st.dir(-.1, -1, -.1), hand: 'relaxed' });
    },
    after(a, c) { const st = a.st, g = grip(c, 'r'), hand = add(add(g.wrist, g.f, 8.5), g.n, 4.4); if (!a.ax) return; const y = nrm(add(a.ax, g.u, .0)), base = add(hand, y, -6.5); tool(st, st.hammer, st.hammerRest, a.hold, base, y, a.dn); },
    lookAt: (c, a) => a.look, face: a => ({ browLowerer: .35, lipPressor: .3, eyesClosed: (a.jolt || 0) * .7 }) },
  paint: { label: 'Paint', group: 'Make', station: 'easel', look: .85, time: [50, 80], enter: [['paint', 1.1, 0]], exit: [['stand', 1, 0]],
    start(a, c) { const s = a.st.sheet; a.make = () => { s.clear(); a.st.count = (a.st.count || 0) + 1; const P = PAINTINGS[(a.st.count - 1) % PAINTINGS.length]; a.pen = new Pen(P.map(q => ({ ...q, w: q.w * s.w, p: q.p.map(([x, y]) => [x * s.w, y * s.w])})), 34, 12); a.colour = null; a.dip = 0; a.rest = 0; }; a.make(); },
    tick(a, c, dt) {
      const st = a.st, s = st.sheet; if (!a.on) { held(a, dt, false); if (a.leaving) { c.reach('r', null); c.reach('l', null); } return; } held(a, dt, c.m.reachW.r > .6 && c.m.reachW.l > .6); const P = a.pen, k = P.stroke;
      if (a.hold > .95 && k && !P.down && k.c !== a.colour && !a.dip) a.dip = .001; let w; const pal = a.pal || st.at(20, 108, 34);
      if (a.dip) { a.dip += dt / 1.15; const e = S(Math.min(a.dip, 1 - a.dip) * 3.2); if (a.dip > .5 && a.colour !== k.c) { a.colour = k.c; st.brush.tip.color.set(k.c); } if (a.dip >= 1) a.dip = 0; w = mix(s.world(P.at[0], P.at[1], 5), add(pal, [Math.sin(a.t * 14) * 1.2, 2, Math.cos(a.t * 14) * 1.2]), e); } else { if (a.hold > .95 && !P.done) P.step(dt, (p, q, g) => s.brush(p, q, g.w, g.c)); if (P.done && !a.rest) a.rest = a.t; const back = a.rest ? S(a.t - a.rest) : 0; w = s.world(P.at[0], P.at[1], .1 + P.lift * 3 + back * 24); if (back) w = add(w, [0, -1, 0], back * 22); }
      a.want = a.want ? mix(a.want, w, 1 - Math.exp(-dt * 24)) : w; carry(a, c, 'r', a.want, { fwd: st.dir(.18, .26, 1), palm: st.dir(.70, -.70, .06), hand: 'brush', rate: 7 });
      c.reach('l', { pos: st.at(27, 104 + Math.sin(a.t * .8) * .5, 14), w: 1, rate: 5, fwd: st.dir(-.62, .06, .78), palm: st.dir(.05, 1, 0), hand: 'palette' }); if (a.rest && a.t - a.rest > 5) { if (c.alone) c.leave(); else a.make(); }
    },
    after(a, c, dt) { const st = a.st, g = grip(c, 'r'), y = nrm(add(add(g.f.map(v => -v), g.n, .10), g.u, .10)), tip = add(g.pinch, y, -12.5); learn(a, 'r', tip, g); const t2 = a.on && a.want ? mix(tip, a.want, .8) : tip; tool(st, st.brush, st.home.brush, a.hold, t2, nrm(sub(add(g.pinch, y, 3), t2)), [0, 1, 0]); const l = grip(c, 'l'), pc = add(add(add(l.wrist, l.f, 13), l.n, 2.6), st.dir(0, 0, 1), 4); a.pal = pc; tool(st, st.palette, st.home.palette, a.hold, pc, nrm(add(l.n, [0, 1, 0], 1.5)), st.dir(.3, 0, 1)); st.sheet.flush(dt); },
    lookAt: (c, a) => a.on && a.want ? (a.rest ? a.st.sheet.world(26, 32) : a.want) : null, face: a => ({ lidTightener: .25, browLowerer: a.pen?.down ? .15 : 0, lipCornerPuller: a.rest ? .5 : .05 }) },
  draw: paper('Draw', { speed: 13, width: .13, ink: '#2b2d33', alpha: .9, make(a, s) { const k = Object.keys(DRAWINGS), d = DRAWINGS[k[a.n % k.length]], m = s.h * .9; return d.map(p => p.map(([x, y]) => [s.w / 2 + (x - .7) * m, 1.2 + y * m])); } }),
  write: paper('Write', { speed: 11, width: .10, ink: '#27418a', make(a, s) { return handwriting(NOTES[a.n % NOTES.length], s.w - 5, .5, 2.15).map(p => p.map(([x, y]) => [x + 2.5, y + 2])); } }),
  type: { ...seat, station: 'typewriter', label: 'Typewriter', group: 'Desk', look: .75, time: [30, 60],
    start(a) { a.seated = true; const st = a.st; st.count = (st.count || 0) + 1; a.text = PAGES[(st.count - 1) % PAGES.length]; a.i = 0; a.col = 0; a.row = 0; a.wait = .4; st.sheet.clear(); st.show(5); a.pr = { l: 0, r: 0 }; a.keyL = 14; a.keyR = 17; a.fing = { l: 'index', r: 'index' }; a.cx = 9; },
    tick(a, c, dt) {
      slide(a, c); const st = a.st, s = st.sheet; for (const h of 'lr') a.pr[h] = Math.max(0, a.pr[h] - dt * 8.5); if (!a.on) { if (a.leaving) { c.reach('r', null); c.reach('l', null); } return; }
      const goal = 9 - a.col * .46; a.cx += clamp(goal - a.cx, -dt * 26, dt * 60); st.carriage.position.x = a.cx; a.back = Math.max(0, (a.back || 0) - dt);
      if ((a.wait -= dt) <= 0 && c.m.reachW.l > .9) { const ch = a.text[a.i++]; if (ch === undefined) { a.i--; a.fin ||= a.t; a.wait = .5; if (a.t - a.fin > 4) { if (c.alone) { c.leave(); return; } a.def.start(a, c); a.fin = 0; } } else if (ch === '\n') { a.col = 0; a.row++; a.wait = a.text[a.i] === '\n' ? .15 : .75; a.back = .7; } else { if (ch !== ' ') { const g = s.g; g.font = '600 .92px "Courier New", Courier, monospace'; g.fillStyle = '#1b1c20'; g.globalAlpha = .75 + Math.random() * .25; g.textBaseline = 'alphabetic'; g.fillText(ch, 2.6 + a.col * .56, 4.4 + a.row * 1.28 + (Math.random() - .5) * .05); g.globalAlpha = 1; s.dirty = true; } a.col++; const code = ch.toLowerCase().charCodeAt(0), kI = ch === ' ' ? -1 : code >= 97 ? 'qwertyuiop'.includes(ch.toLowerCase()) ? 21 + 'qwertyuiop'.indexOf(ch.toLowerCase()) : 'asdfghjkl'.includes(ch.toLowerCase()) ? 10 + 'asdfghjkl'.indexOf(ch.toLowerCase()) : Math.max(0, 'zxcvbnm'.indexOf(ch.toLowerCase())) : 9, k = kI < 0 ? 5 : kI, h = kI < 0 ? 'r' : st.keyAt[k][0] > 0 ? 'l' : 'r'; if (h === 'l') a.keyL = k; else if (kI >= 0) a.keyR = k; a.pr[h] = 1; a.fing[h] = kI < 0 ? 'thumb' : ['index', 'middle', 'index', 'ring'][k % 4]; a.wait = .11 + Math.random() * .10 + (ch === ' ' ? .06 : 0) + (/[.,]/.test(ch) ? .3 : 0); } st.show(Math.min(25, 5 + a.row * 1.28 + .6)); }
      for (const h of 'lr') { const k = st.keyAt[h === 'l' ? a.keyL : a.keyR], g = h === 'l' ? 1 : -1, x0 = h === 'l' ? 8 : -8; a['x' + h] = lerp(a['x' + h] ?? x0, lerp(x0, k[0], .55), 1 - Math.exp(-dt * 16)); a['z' + h] = lerp(a['z' + h] ?? -8, lerp(-8, k[2], .6), 1 - Math.exp(-dt * 16)); const kz = a['z' + h], ky = 3.7 + (kz + 13.6) / 3 * 1.28; let pos = st.at(a['x' + h] * 1.05 + g * 2.2, 74 + ky + 8.6 - a.pr[h] * .55, 38 + kz - 14.2), palm = st.dir(-g * .10, -1, -.12), fwd = st.dir(-g * .14, -.06, 1);
        if (h === 'l' && a.back > 0) pos = mix(pos, st.at(24, 96, 27), S(Math.sin(Math.PI * a.back / .7))); c.reach(h, { pos, w: 1, rate: 6, fwd, palm, hand: 'type' }); }
    },
    fingers(a, p, m) { const P = m.rig.P; if (a.pr) for (const h of 'lr') { const k = S(a.pr[h]) * .34, f = a.fing[h]; if (f === 'thumb') p[P[h + '_thumb1_rz']] += k; else { p[P[h + '_' + f + '1_rz']] += k; p[P[h + '_' + f + '2_rz']] -= k * .35; } } },
    after(a, c, dt) { a.st.sheet.flush(dt); }, lookAt: (c, a) => a.on ? a.fin ? a.st.at(0, 104, 48) : a.st.at(a.cx * .3, Math.sin(a.t * .5) > .3 ? 80 : 95, Math.sin(a.t * .5) > .3 ? 32 : 47) : a.st.at(0, 80, 34), face: a => ({ browLowerer: .15, lipPressor: .12 }) },
  scroll: { label: 'Scroll phone', group: 'Phone', look: .9, time: [16, 34], enter: [['phone', .9, 0]], exit: [['stand', .9, 0]], phone: true },
  benchscroll: { label: 'Phone on the bench', group: 'Phone', station: 'bench', look: .9, time: [20, 45], enter: [['rest', 1.4, .2], ['bench', .9, 0]], exit: [['rest', .7, 0], ['stand', 1.3, 0]], phone: true },
  rest: { label: 'Sit on the bench', group: 'Phone', station: 'bench', time: [12, 30], enter: [['rest', 1.4, 0]], exit: [['stand', 1.3, 0]] },
};
for (const k of ['scroll', 'benchscroll']) Object.assign(NEW[k], {
  start(a, c) { a.ph = c.phone(); a.feed = 0; a.swipe = 1; a.next = .5; a.from = 0; a.jump = 0; },
  tick(a, c, dt) {
    if (a.next !== undefined && a.on && (a.next -= dt) < 0) { a.swipe = 0; a.from = a.feed; a.jump = 40 + Math.random() * 150; a.next = .55 + Math.random() * (Math.random() < .3 ? 3.5 : 1.1); a.smile = Math.random() < .16 ? 1 : (a.smile || 0) * .6; } if (a.swipe < 1) a.swipe = Math.min(1, a.swipe + dt / .75); a.feed = a.from + a.jump * (1 - (1 - a.swipe) ** 3); held(a, dt, !a.leaving && c.poser.t > .25); a.ph.draw(a.feed, dt);
    // the phone hand is part of the pose; a small sway keeps it from looking bolted on
  },
  fingers(a, p, m) { const P = m.rig.P, u = a.swipe < 1 ? Math.sin(Math.PI * Math.min(1, a.swipe * 1.7)) : 0; p[P.r_thumb1_rz] += .10 - u * .26; p[P.r_thumb2_rz] += .18 * u; p[P.r_thumb0_ry] += .16 * u; },
  after(a, c) { const g = grip(c, 'r'), y = nrm(add(g.f, g.u, .10)), at = add(add(g.wrist, g.f, 10.2), g.n, 3.0); a.at = at; a.ph.show(a.hold > .02, at, y, g.n, .6 + .4 * S(a.hold)); }, finish(a) { a.ph.show(false); },
  lookAt: (c, a) => a.at || null, face: a => ({ lipCornerPuller: .55 * (a.smile || 0), cheekRaiser: .3 * (a.smile || 0), eyesClosed: .10, innerBrowRaiser: a.jump > 170 ? .3 : 0 }), hands: { r: 'phone', l: 'relaxed' } });
for (const k in NEW) { const d = NEW[k]; d.mask = 'full'; d.posed = true; d.pose = (a, p) => a.poser.pose(p); ACTIONS[k] = d; }
export const POSED = Object.keys(NEW), GROUPS = { Yoga: [], Make: [], Desk: [], Phone: [] }; for (const k of POSED) GROUPS[NEW[k].group].push(k); GROUPS.People = ['wave', 'talk', 'point']; GROUPS.Move = ['jump', 'pickup', 'drink', 'putdown'];
export { ACTIONS };
