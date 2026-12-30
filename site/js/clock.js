// One clock for everything that moves. Body, clothes and hair advance in equal steps of a sixtieth of a second, however fast the pictures come, and each picture shows the moment
// that belongs to it, between two steps. So a slow or uneven computer shows fewer pictures of the same movement: nothing shakes, and clothes lose no time against the body.
// Clothes and hair are worked out in a thread of their own, and that can fall behind. No step ever gets longer for that: a long one shakes hair and cloth. Instead time itself passes slower, for body,
// clothes and hair alike: by as much as a step costs too much (pace), it waits when the line in front of the thread is full (room), and the picture never shows a moment the clothes are more than one step away from (known).
export const STEP = 1 / 60;
export class Clock {
  constructor(most = 6) { this.most = most; this.reset(); }
  reset() { this.now = this.done = this.shown = 0; this.lag = 0; this.usual = 0; this.slack ||= 0; this.pace ||= 1; this.peak = 0; this.room = this.known = Infinity; this.free = [...(this.free || []), ...(this.kept || [])].slice(0, 12); this.kept = []; return this; }
  put(keep) { const k = this.free.pop() || { o: {} }; k.t = this.done; k.o = keep(k.o) || k.o; this.kept.push(k); }
  // tick(step): think one step on. keep(o): put the pose aside, into o. Returns how many steps were made
  run(dt, tick, keep) {
    if (!this.kept.length) { this.put(keep); this.usual = Math.min(dt, .05); } dt = Math.min(dt, this.most * STEP) * this.pace; this.now = Math.min(this.now + dt, this.done + Math.max(0, this.room) * STEP); let n = 0;
    while (this.done < this.now - 1e-6) { tick(STEP); n++; this.done += STEP; this.put(keep); }
    // The picture lies a usual frame behind the newest step, and as much more as the physics thread needs for the clothes (slack). This distance changes only slowly, otherwise it would itself be a shake
    this.usual += (dt - this.usual) * (1 - Math.exp(-dt / .7)); this.lag = this.usual + this.slack; const was = this.shown; this.shown = Math.min(this.done, Math.max(was, this.now - this.lag));
    { const over = this.shown - this.known - STEP; if (over > 0) { this.shown = Math.max(was, this.known + STEP); if (over < .1) this.slack = Math.min(.1, this.slack + over); } } if (Math.abs(this.shown - Math.round(this.shown / STEP) * STEP) < 1e-5) this.shown = Math.round(this.shown / STEP) * STEP; this.dt = this.shown - was;
    while (this.kept.length > 2 && this.kept[1].t <= this.shown) this.free.push(this.kept.shift());
    if (this.now > 3600) { this.over = 3600; this.now -= 3600; this.done -= 3600; this.shown -= 3600; for (const k of this.kept) k.t -= 3600; } return n;
  }
  // late: by how much the picture was ahead of the newest clothes, in seconds. What counts is the worst of about the last second: by that much the picture moves back in time, or forward again. While it
  // does, time passes at most a twentieth slower or faster, which nobody sees
  // cost: what a step of the physics takes, as a part of the time it stands for. Above one the thread cannot keep up, and time gives way
  wait(late, dt, cost = 0) { this.pace += (Math.min(1, .95 / Math.max(.01, cost)) - this.pace) * (1 - Math.exp(-dt * 2)); if (this.pace > .995) this.pace = 1; this.peak = Math.max(late, this.peak - dt * .04); this.slack = Math.min(.1, Math.max(0, this.slack + Math.min(.05, Math.max(-.05, (this.peak + .0005) * 3)) * dt)); }
  // the two steps around the moment on show, and how far it lies between them
  get pair() { const K = this.kept; let i = 0; while (i < K.length - 2 && K[i + 1].t < this.shown) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)]; return [a.o, b.o, b.t > a.t ? Math.min(1, Math.max(0, (this.shown - a.t) / (b.t - a.t))) : 1]; }
  // after a leap to another place the steps before it are no longer true
  drop(ok) { while (this.kept.length && !ok(this.kept[0].o)) this.free.push(this.kept.shift()); if (!this.kept.length) this.reset(); else if (this.shown < this.kept[0].t) this.shown = this.kept[0].t; }
}
// between two poses: { p, x, y, z, yaw, e } and whatever else hangs on them, which is taken from the nearer one
const turn = d => Math.atan2(Math.sin(d), Math.cos(d));
export function blend(a, b, k, o) {
  if (a === b || k >= .9999) return b; if (k <= .0001) return a; const p = o.p, A = a.p, B = b.p; for (let i = 0; i < p.length; i++) { const d = B[i] - A[i]; p[i] = d > 1 || d < -1 ? (i < 3 ? A[i] + d * k : B[i]) : A[i] + d * k; } if (a.e) for (let i = 0; i < o.e.length; i++) o.e[i] = a.e[i] + (b.e[i] - a.e[i]) * k;
  for (const c of ['x', 'y', 'z']) o[c] = a[c] + (b[c] - a[c]) * k; o.yaw = a.yaw + turn(b.yaw - a.yaw) * k; return o;
}
