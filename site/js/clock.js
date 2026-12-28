// One clock for everything that moves. Body, clothes and hair advance in equal steps of a sixtieth of a second, however fast the pictures come, and each picture shows the moment
// that belongs to it, between two steps. So a slow or uneven computer shows fewer pictures of the same movement: nothing shakes, and clothes lose no time against the body.
// A computer far too slow for that sees everything together a little slower.
export const STEP = 1 / 60;
export class Clock {
  constructor(most = 6) { this.most = most; this.reset(); }
  reset() { this.now = this.done = this.shown = 0; this.lag = 0; this.free = [...(this.free || []), ...(this.kept || [])].slice(0, 12); this.kept = []; return this; }
  put(keep) { const k = this.free.pop() || { o: {} }; k.t = this.done; k.o = keep(k.o) || k.o; this.kept.push(k); }
  // tick(step): think one step on. keep(o): put the pose aside, into o. Returns how many steps were made
  run(dt, tick, keep) {
    if (!this.kept.length) { this.put(keep); this.lag = Math.min(dt, .05); } dt = Math.min(dt, this.most * STEP); this.now += dt; let n = 0;
    while (this.done < this.now - 1e-6) { tick(STEP); n++; this.done += STEP; this.put(keep); }
    // the picture lies a usual frame behind the newest step: that long the physics thread has for the clothes. This distance changes only slowly, otherwise it would itself be a shake
    this.lag += (dt - this.lag) * (1 - Math.exp(-dt / .7)); const was = this.shown; this.shown = Math.min(this.done, Math.max(was, this.now - this.lag)); if (Math.abs(this.shown - Math.round(this.shown / STEP) * STEP) < 1e-5) this.shown = Math.round(this.shown / STEP) * STEP; this.dt = this.shown - was;
    while (this.kept.length > 2 && this.kept[1].t <= this.shown) this.free.push(this.kept.shift());
    if (this.now > 3600) { this.now -= 3600; this.done -= 3600; this.shown -= 3600; for (const k of this.kept) k.t -= 3600; } return n;
  }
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
