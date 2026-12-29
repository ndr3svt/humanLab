// Feet on the floor. The movement says where a foot is and how firmly heel and ball stand (0 to 1, in smooth curves). What is drawn differs from that by one offset per foot: a way along the floor, a turn,
// and a height. While a foot bears weight, the offset takes up exactly what the foot would slide. In the air it swings back to nothing like a door with a damper, and keeps its speed when one
// state goes over into the other. Nothing here is switched on or off, and nothing the leg solver finds goes into the next frame: both made knees shake.
import { Chain, LEG } from './ik.js';
const S = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (dt, r) => 1 - Math.exp(-dt * r), lerp = (a, b, t) => a + (b - a) * t;
// from rest to rest with the least jerk; a hill that begins and ends level; the larger of two, without a corner where they meet
const mj = u => { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); }, hill = u => { u = clamp(u, 0, 1); return 16 * u * u * (1 - u) * (1 - u); }, more = (a, b, k) => { const h = clamp(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h); };
// one step of a spring without overshoot towards `to`. o: { x, v }
export const glide = (o, to, w, dt) => { const y = o.x - to, e = Math.exp(-w * dt), q = (o.v + w * y) * dt; o.v = (o.v - w * q) * e; o.x = to + (y + q) * e; return o.x; };
const FADE = 13;            // how quickly an offset fades in the air, per second: after the swing of a walk 3 % are left
const NEAR = 7.5, TURN = .45;    // whoever stands takes a step when a foot is this far (cm) or this much turned (radians) from where it would like to be
const HOLD = [[1, 1, 1, 1], [1, 1]], KNEE = .3;
const LIFT = .2;             // how high a foot is lifted per centimetre it has to travel
const HEEL = .7, SOFT = .5;  // how much of what a leg on its ball lacks in reach the heel gives by rising; how far before its full length (cm) a leg begins to resist
export class Feet {
  constructor(m) { this.m = m; this.leg = {}; this.start = {}; const lim = Float32Array.from(m.rig.lim); for (const s of 'lr') { this.leg[s] = new Chain(m.rig, ...LEG(s)); this.start[s] = new Chain(m.rig, [s + '_upleg_ry', s + '_upleg_rz'], ['_upleg', '_lowleg', '_foot'].map(n => s + n)); lim[m.rig.P[s + '_upleg_rz'] * 2] -= .25; this.leg[s].lim = this.start[s].lim = lim; }       // whoever goes down on his hands may pull a thigh up a little farther than the movement does: at a hard stop the leg would twist away
    this.clear(); }
  // to: where a raised foot is wanted beside the place the movement has it, over the floor in cm (actions.js, anew in every frame).
  // on: whether heel and ball touch the floor. grip: how firmly they stand there, 0 to 1. x, z, turn: the offset. h: height of the floor under this foot
  foot() { return { on: [false, false], grip: [0, 0], x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, turn: { x: 0, v: 0 }, h: { x: 0, v: 0 }, was: null, step: null, err: 0, wait: 0, stand: 0, over: 0, push: 0, heel: { x: 0, v: 0 }, air: { x: 0, v: 0 }, up: { x: 0, v: 0 }, lift: { x: 0, v: 0 } }; }
  clear(h = 0) { this.l = this.foot(); this.r = this.foot(); this.l.h.x = this.r.h.x = h; this.l.stand = this.r.stand = 1; this.l.grip = [1, 1]; this.r.grip = [1, 1]; this.drop = { x: 0, v: 0 }; this.lean = { x: 0, v: 0 }; }
  // how firmly heel and ball stand in frame f of a clip, and how free each foot is in between. Contacts fade in and out within a few hundredths of a second
  static curves(con, start, n, loop, fps = 30) {
    const grip = new Float32Array(n * 4), free = new Float32Array(n * 2), at = (f, c) => con[(start + (loop ? (f % n + n) % n : clamp(f, 0, n - 1))) * 4 + c], IN = .038 * fps, OUT = .095 * fps, OFF = .08 * fps, DOWN = .08 * fps, far = Math.ceil(DOWN) + 1;
    for (let c = 0; c < 4; c++) for (let f = 0; f < n; f++) { if (!at(f, c)) continue; let a = 1e9, b = 1e9; for (let k = far; k >= 1; k--) { if (!at(f - k, c)) a = k - .5; if (!at(f + k, c)) b = k - .5; } grip[f * 4 + c] = Math.min(S(a / IN), S(b / OUT)); }
    for (let s = 0; s < 2; s++) for (let f = 0; f < n; f++) { let a = 1e9, b = 1e9; for (let k = far; k >= 0; k--) { if (at(f - k, s * 2) || at(f - k, s * 2 + 1)) a = k; if (at(f + k, s * 2) || at(f + k, s * 2 + 1)) b = k; } free[f * 2 + s] = S((a - .3) / OFF) * S((b - .3) / DOWN); }
    return { grip, free };
  }
  // p: the pose. hold: [heel and ball of the left foot, of the right foot, 0 to 1], [how free each foot is to be lifted]. idle: whoever stands. change: 0 to 1 and back while a run becomes a walk: the
  // foot that has just left the floor is wanted there again, and takes a small step of its own. act: an exercise, which knows itself how high a foot goes
  solve(dt, p, [hold, free] = HOLD, { idle = false, air = false, loose = false, change = 0, act = 0 } = {}) {
    const m = this.m, r = m.rig, k = m.scale, T = {}, cy = Math.cos(m.yaw), sy = Math.sin(m.yaw);
    ['l', 'r'].forEach((s, i) => {
      const F = this[s], O = this[i ? 'l' : 'r'], q = m.sole(s).map(v => m.toWorld(v)), he = [0, 1, 2].map(c => (q[0][c] + q[1][c]) / 2), ba = m.toWorld(m.J(s + '_ball')), an = m.toWorld(m.J(s + '_foot'));
      // which way the foot points, read across it: that also holds for one that stands on its toes
      const g = s === 'l' ? 1 : -1, ax = (q[3][0] - q[2][0]) * g, az = (q[3][2] - q[2][2]) * g, yaw = Math.atan2(-az, ax), low = [Math.min(q[0][1], q[1][1]), Math.min(q[2][1], q[3][1], q[4][1], q[5][1])], now = { he, ba, yaw };
      // --- how firmly it stands
      // A clip says it in curves. Who stands, stands on both feet: that comes and goes within a fifth of a second, and only once the foot is nearly down. During a step the foot hangs free
      if (F.step && !idle) { F.step = null; F.stand = 1 - S(F.lift.x / 1.5); F.up.x += F.lift.x; F.up.v += F.lift.v; F.lift = { x: 0, v: 0 }; }       // whoever sets off in the middle of a step does not put the foot down first
      const down = Math.min(...low) - F.h.x, G = F.grip, st = F.step && idle ? F.step.t / F.step.T : -1; F.wait = idle && !air ? F.wait + dt : 0; F.stand = clamp(F.stand + (idle && !air && (down < 1.5 || F.stand > 0 || F.wait > .3) ? dt / .2 : -dt / .16), 0, 1);
      let want = air ? [0, 0] : [0, 1].map(c => lerp(idle ? G[c] * .8 : hold[i * 2 + c], 1, mj(F.stand))); if (st >= 0) want = want.map(v => v * Math.max(1 - S(st / .22), S((st - .82) / .18))); if (loose) want = want.map(v => { const o = Math.hypot(F.x.x, F.z.x); F.slip = o > 7 ? true : o < 1.2 ? false : F.slip; return F.slip ? 0 : v; });
      // A leg about to become longer than it is lets go little by little: then the foot glides back to where the movement has it
      // One that still hangs in the air, because a step was cut short, is put down, not slammed down
      { const e = 1 - S((F.over - .8) / 3), most = dt / .035, high = Math.min(...low) - F.h.x + F.up.x, soft = most / (1 + 3 * S((high - .8) / 1.5)); for (let c = 0; c < 2; c++) G[c] += clamp(want[c] * e - G[c], -most, soft); } const [gh, gb] = F.grip, w = Math.max(gh, gb), l = gb / Math.max(1e-6, gh + gb), firm = S((w - .35) / .6); F.on[0] = gh > .04; F.on[1] = gb > .04; F.push += clamp(Math.max(0, gb - gh) * (1 - act) - F.push, -dt / .16, dt / .05);      // push: on the ball, or just gone from there
      // --- a step: whoever stands and has moved or turned away from a foot sets it down anew. Not while squatting: there is no room to lift it
      const far = Math.hypot(F.x.x, F.z.x) / (NEAR * k); F.err = far + Math.abs(F.turn.x) / TURN;
      if (idle && !air && !F.step && !O.step && p[r.P[s + '_knee_bend']] < 1.6 && F.stand > .99 && O.stand > .99 && F.err > 1 && O.err <= F.err + .001 && Math.max(...O.grip) > .6) F.step = { t: 0, T: .34 + .08 * Math.min(1, far / 4), x: F.x.x, z: F.z.x, turn: F.turn.x, h: (2.6 + Math.min(4, far * 1.1)) * k };
      let lift = 0; if (F.step) { const st = F.step, u0 = mj(st.t / st.T); st.t += dt; const u = mj(st.t / st.T), e = u0 < 1 ? (1 - u) / (1 - u0) : 0; for (const c of ['x', 'z', 'turn']) { const a = F[c].x; F[c].x *= e; if (dt) F[c].v = (F[c].x - a) / dt; } lift = st.h * hill(st.t / st.T); F.lift.v = dt > 0 ? (lift - F.lift.x) / dt : 0; F.lift.x = lift; if (st.t >= st.T) F.step = null; }
      else if (F.was && dt > 0) {
        // --- the offset. What the point that bears the weight has moved over the floor since the last frame is taken back, as far as it holds. The rest swings back.
        // In a turn the foot in the air points ahead into it, so that the body can turn over it once it stands. More than a leg can twist it swivels
        const P = F.was, hold1 = firm * (gh > gb ? 1 : lerp(.35, 1, gh / Math.max(1e-6, gb))), dy = wrap(yaw - P.yaw), t0 = F.turn.x, away = { x: t0, v: F.turn.v }; glide(away, clamp(m.turnV * .24, -.62, .62), FADE, dt); let t1 = t0 - dy; if (Math.abs(t1) > Math.abs(t0)) t1 = t0 - dy * (1 - S((Math.abs(t0) - .65) / .5)); t1 = lerp(away.x, t1, hold1); F.turn.v = (t1 - t0) / dt; F.turn.x = t1;
        const turned = (A, t) => { const x = (A.ba[0] - A.he[0]) * l, z = (A.ba[2] - A.he[2]) * l, c = Math.cos(t), n = Math.sin(t); return [A.he[0] + x * c + z * n, A.he[2] - x * n + z * c]; }, a = turned(P, t0), b = turned(now, t1);
        for (const [c, i] of [['x', 0], ['z', 1]]) { const o = F[c], x0 = o.x, u = { x: x0, v: o.v }; glide(u, F.to?.[i] || 0, FADE, dt); o.x = lerp(u.x, x0 - (b[i] - a[i]), firm); o.v = (o.x - x0) / dt; }
        // much too far behind: the leg could not hold it there
        const o = Math.hypot(F.x.x, F.z.x), max = 34 * k; if (o > max) { F.x.x *= max / o; F.z.x *= max / o; }
      } F.was = now; F.to = null;
      // --- where heel, ball and ankle go: turned about the heel, then moved
      const c = Math.cos(F.turn.x), n = Math.sin(F.turn.x), put = X => { const x = X[0] - he[0], z = X[2] - he[2]; return [he[0] + x * c + z * n + F.x.x, X[1], he[2] - x * n + z * c + F.z.x]; }, B = put(ba), A = put(an), H = put(he), ux = Math.sin(yaw + F.turn.x), uz = Math.cos(yaw + F.turn.x);
      // --- the floor under it. In the air it looks ahead, so that it is over the edge of a step before it gets there
      { const over = (X, d) => m.ground(X[0] + ux * d, X[2] + uz * d), look = F.step ? 0 : clamp(m.speed / 110, 0, 1.6); let to = Math.max(over(H, 0), over(B, 0), over(B, 6.5)); if (w < .5 && !F.step) for (const d of [12, 24, 38]) to = Math.max(to, m.ground(B[0] + sy * d * look, B[2] + cy * d * look)); if (w > .5 && Math.abs(to - F.h.x) < .05) { F.h.x = to; F.h.v = 0; } else glide(F.h, to, to > F.h.x ? 34 : 18, dt); }
      // --- height. A point that stands is on the floor, one that moves keeps the height the movement gives it, and a finger's breadth of air under a foot on its way
      const y = low.map(v => v - F.h.x), least = Math.min(...y) - 5.2 * k * Math.sin(F.heel.x) * (1 - gb), room = F.step ? 0 : air ? .05 : lerp((1.25 * free[i] + 4.5 * change) * k + glide(F.air, LIFT * Math.min(14 * k, Math.hypot(F.x.x, F.z.x)) * (1 - w), 28, dt), .05, mj(F.stand)), want1 = more(room * (1 - act) - least, 0, .02 + 1.4 * room * (1 - act)), up = this.rise(F.up, want1, dt, act) + lift, uh = lerp(up * (F.step ? 1.25 : 1), -y[0], gh), ub = lerp(up, -y[1], gb), fa = clamp(((an[0] - he[0]) * (ba[0] - he[0]) + (an[2] - he[2]) * (ba[2] - he[2])) / ((ba[0] - he[0]) ** 2 + (ba[2] - he[2]) ** 2 + 1), 0, 1); A[1] += lerp(uh, ub, fa); B[1] += ub;
      // where the ankle would be if the foot stood as firmly as it wants to: that, and not where it is, says whether the leg is long enough (over). Otherwise a foot that lets go would find that the
      // leg is long enough after all, grab again, and so on, thirty times a second. miss: it wants to stand and the floor is lower than the movement has it, as on the way down from a step
      const most = Math.max(...want), rh = most && want[0] / most, rb = most && want[1] / most, full = an[1] + lerp(lerp(up, -y[0], rh), lerp(up, -y[1], rb), fa) - m.pos.y;
      T[s] = { A, B, w, full, miss: most * S((Math.min(...y) - .5) / 2), push: F.push, tilt: (q[2][1] - q[3][1]) * (1 - w * (1 - act)), act };
    });
    // --- the body rides between the two floors, and whoever takes a step leans over the leg that stays
    const [a, b] = [this.l.h.x, this.r.h.x], level = lerp(Math.min(a, b), Math.max(a, b), .45); m.groundY += (level - m.groundY) * damp(dt, 9); m.pos.y = m.thick + m.groundY;
    // lower, where a leg that stands would have to be longer than it is. A foot on its ball gives away a few centimetres before that: its heel comes up
    for (const s of 'lr') { T[s].a = m.toLocal(T[s].A); T[s].b = m.toLocal(T[s].B); } const len = m.legLen * .9996, deep = (s, y) => { const h = m.J(s + '_upleg'), t = T[s].a, d = Math.hypot(t[0] - h[0], t[2] - h[2]); return h[1] - y - Math.sqrt(Math.max(1, len * len - d * d)) - 11 * HEEL * k * Math.sin(this[s].heel.x); }, needs = f => Math.max(f('l'), f('r')), stand = needs(s => (deep(s, T[s].a[1]) + SOFT) * T[s].w), down = needs(s => ((this[s].over = deep(s, T[s].full)) + SOFT) * T[s].miss), low = clamp(more(Math.max(stand, down) - SOFT, 0, .35) - .0875, 0, 9); glide(this.drop, low, low > this.drop.x && stand >= down ? 40 : 14, dt); if (this.drop.x > .002) { p[1] -= this.drop.x / 10; r.fk(p); }
    for (const s of 'lr') this.place(p, s, T[s], dt);
  }
  // Where the knee goes when the ankle goes from `an` to `a`: h hip, kn knee of the movement, A and B thigh and shin, w: how far about the upright axis, ba: the ball, which tells where the front is
  knee(h, kn, an, a, A, B, w, ba) {
    const d3 = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], unit = v => { const l = Math.sqrt(dot(v, v)) || 1; return v.map(x => x / l); }, off = (v, u) => { const e = dot(v, u); return v.map((x, i) => x - u[i] * e); };
    const u0 = unit(d3(an, h)); let n = off(d3(kn, h), u0); const y0 = Math.sqrt(dot(n, n)), f = unit([ba[0] - an[0], 0, ba[2] - an[2]]), k = 1.2 * Math.exp(-y0 * y0 / 2); n = n.map((x, i) => x + f[i] * k); const c = Math.cos(w), s = Math.sin(w); n = [n[0] * c + n[2] * s, n[1], n[2] * c - n[0] * s];
    const v = d3(a, h), d = clamp(Math.sqrt(dot(v, v)), Math.abs(A - B) + .1, A + B - 1e-4), u = unit(v), x = (A * A + d * d - B * B) / (2 * d), y = Math.sqrt(Math.max(0, A * A - x * x)); n = unit(off(n, u)); return [0, 1, 2].map(i => h[i] + u[i] * x + n[i] * y);
  }
  // a lift is there as soon as it is needed and dies away softly
  rise(o, to, dt, act) { const x = o.x; glide(o, to, 45 + 200 * act, dt); if (o.x < to) { o.x = to; if (dt) o.v = clamp((to - x) / dt, 0, 60); } return o.x; }
  // The leg that puts ankle and ball there. Of all legs that do, the one closest to the movement: the search begins there every time, so the same wish always gives the same leg
  place(p, s, { a, b, push, tilt, act }, dt) {
    const m = this.m, r = m.rig, t = r.t, c = this.leg[s], h = m.J(s + '_upleg');
    // A foot on its ball that is farther behind than the movement has it lifts its heel for that, rather than stretch the knee: about the ball, and like everything else on a spring
    a = a.slice(); b = b.slice(); const F = this[s], far = v => Math.hypot(v[0] - h[0], v[1] - h[1], v[2] - h[2]);
    const an = m.J(s + '_foot'), kn = m.J(s + '_lowleg'), A = far(kn), Bl = Math.hypot(kn[0] - an[0], kn[1] - an[1], kn[2] - an[2]), bent = d => Math.PI - Math.acos(clamp((A * A + Bl * Bl - d * d) / (2 * A * Bl), -1, 1)), own = Math.min(far(an), m.legLen * .9998);
    // An exercise already stands as it should: what is off by a millimetre or two is left, and a leg that is stretched stays stretched
    if (act > 0) for (const [v, o] of [[a, an], [b, m.J(s + '_ball')]]) { const D = v.map((x, i) => x - o[i]), f = act * .06 / (D[0] * D[0] + D[1] * D[1] + D[2] * D[2] + .06); for (let i = 0; i < 3; i++) v[i] -= D[i] * f; }
    if (act > 0) { const d = far(a), lack = own - d, few = .6 * act * (1 - S((bent(own) - .12) / .3)); if (lack > 0 && few > .01) { const e = few * (1 - Math.exp(-lack / few)) / d; for (const v of [a, b]) for (let i = 0; i < 3; i++) v[i] += (a[i] - h[i]) * e; } }
    { const d = far(a), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = Math.hypot(u[0], u[2]) || 1, f = [-u[0] / l, -u[2] / l], up = [(h[0] - a[0]) / d, (h[1] - a[1]) / d, (h[2] - a[2]) / d], gain = Math.max(4, u[1] * (up[0] * f[0] + up[2] * f[1]) + l * up[1]), lack = Math.max(0, d - own), want = push * clamp(lack * lack / (lack + .05) * HEEL / gain, 0, .6); glide(F.heel, want, 22, dt);
      const e = F.heel.x, c = Math.cos(e), n = Math.sin(e), x = -l * c + u[1] * n; a = [b[0] + f[0] * x, b[1] + u[1] * c + l * n, b[2] + f[1] * x]; }
    // The last millimetres of a leg cost the knee many degrees: it never quite gets there, unless the movement itself has the leg that straight
    { const L = m.legLen * .9998, soft = SOFT, d = far(a); if (d > L - soft) { const to = Math.max(L - soft * Math.exp(-(d - L + soft) / soft), Math.min(d, own)); a = a.map((v, i) => h[i] + (v - h[i]) * to / d); } }
    // A leg can still swing its knee about the line from hip to ankle without moving the foot. The knee belongs where the movement has it, turned half as far as the foot: without that the search
    // jumps between two answers
    const ks = this.knee(h, kn, an, a, A, Bl, this[s].turn.x * .5, m.J(s + '_ball'));
    const ja = r.J[s + '_foot'] * 3, jb = r.J[s + '_ball'] * 3, jk = r.J[s + '_lowleg'] * 3, res = R => { for (let i = 0; i < 3; i++) { R[i] = a[i] - t[ja + i]; R[i + 3] = (b[i] - t[jb + i]) * 1.3; R[i + 7] = (ks[i] - t[jk + i]) * KNEE; } const q = m.solePts(s); R[6] = (tilt - q[2][1] + q[3][1]) * .6; return 10; };
    // Where the search begins decides which of two answers it finds, and from a nearly straight leg it does not find into a bent one. So: the knee as far bent as the distance asks for, the hip turned
    // until the ankle is there. From there it is only a matter of sharing out
    const own0 = c.par.map(i => p[i]); c.set(p, 3, p[c.par[3]] + bent(far(a)) - bent(own)); this.start[s].solve(p, R => { for (let i = 0; i < 3; i++) R[i] = a[i] - t[ja + i]; return 3; }, { iters: 4, damp: .02, prior: .06 });
    const from = c.par.map(i => p[i]); own0.forEach((v, i) => c.set(p, i, v));
    c.solve(p, res, { iters: 9, damp: .02, prior: .06, w: [1, .4, .2, .2, 1.4, .3, .3], from });
    // the outline of the sole has the last word: as far as it is still in the floor, more than a hair, ankle and ball go up
    const under = () => Math.max(...m.sole(s).map(v => F.h.x - m.pos.y - v[1])); for (let i = 0; i < 2; i++) { const d = Math.min(4, under()) - .06 - .2 * act; if (d < 1e-3) break; const was = c.par.map(i => p[i]), e = S(d / .15); a[1] += d; b[1] += d; c.solve(p, res, { iters: 5, damp: .02, prior: .06, w: [1, .4, .2, .2, 1.4, .3, .3] }); if (e < 1) { was.forEach((v, j) => c.set(p, j, v + (p[c.par[j]] - v) * e)); c.fk(); } }
  }
}
