// Puts a tracked or recorded frame on the living character. Parts nobody sees keep their own life: with only the upper
// body in view the legs still stand, step and walk by themselves.
import { Rig } from '../rig.js';
import { TRACKED, GROUPS, HEADFIT, aimHead, headAt } from './retarget.js';
import { WG, NQ, frame } from './movement.js';
export class Driver {
  constructor(human) {
    this.h = human; const m = human.motion, P = m.rig.P; this.ix = TRACKED.map(n => P[n]); this.group = new Uint8Array(NQ); TRACKED.forEach((n, i) => { this.group[i] = WG.findIndex(k => GROUPS[k].includes(n)); }); this.hand = TRACKED.map((n, i) => /^hand/.test(WG[this.group[i]]) ? i : -1).filter(i => i >= 0); this.hs = new Set(this.hand);
    const R = this.ref = new Rig(m.rig.d), j = R.J.c_head * 4; this.q = new Float32Array(204); R.fk(this.q); this.h0 = [-R.q[j], -R.q[j + 1], -R.q[j + 2], R.q[j + 3]]; this.fit = HEADFIT(m.rig); this.isHead = TRACKED.map(n => GROUPS.head.includes(n));
    this.f = frame(); this.src = null; this.w = 0; this.on = false; this.travel = true; this.rate = 24; this.base = null; this.fresh = true; m.track = this; human.face.drive = { e: this.f.face, gaze: this.f.gaze, w: 0 };
  }
  // source: a function (dt) -> frame or null. rate: how closely to follow; Infinity for recordings
  start(source, rate = 24) { this.src = source; this.rate = rate; this.on = true; this.fresh = this.w < .02; this.base = null; }
  stop() { this.on = false; }
  get legs() { return this.w * this.f.w[WG.indexOf('legL')]; }
  get rootW() { return this.w * this.f.w[0]; }
  get headW() { return this.w * this.f.w[WG.indexOf('head')]; }
  update(dt) {
    const g = this.on && this.src?.(dt), f = this.f, m = this.h.motion; this.w += ((g ? 1 : 0) - this.w) * (1 - Math.exp(-dt * (g ? 9 : 5))); if (!g && this.w < .003) { this.w = 0; } const d = this.h.face.drive; if (g) {
      const e = this.fresh ? 1 : 1 - Math.exp(-dt * this.rate), E = this.fresh ? 1 : 1 - Math.exp(-dt * this.rate * 1.3), mv = (a, b, k) => { for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * k; }; mv(f.q, g.q, e); mv(f.w, g.w, e); mv(f.face, g.face, E); mv(f.gaze, g.gaze, E); f.fw += (g.fw - f.fw) * e; f.air += (g.air - f.air) * e; f.con = g.con; this.fresh = false;
      if (this.travel && g.w[0] > .5) { if (this.again) { this.base = null; this.again = false; } const b = this.base ||= { x: m.pos.x, z: m.pos.z, yaw: m.yaw, t: g.trip.slice(), a: [0, 0] }, k = m.scale, c = Math.cos(b.yaw), s = Math.sin(b.yaw), kk = this.rate === Infinity ? 1 : 1 - Math.exp(-dt * 8); for (const i of [0, 1]) b.a[i] += ((g.trip[i] - b.t[i]) * k - b.a[i]) * kk; m.pos.x = b.x + b.a[0] * c + b.a[1] * s; m.pos.z = b.z - b.a[0] * s + b.a[1] * c; m.bounds?.(m.pos); } else if (!this.travel) this.base = null;
    } d.w = this.w * f.fw;
  }
  loop() { this.again = true; } // the travel starts again from where the body is now
  apply(p, m) { // body, before the feet are solved
    const { f, ix, group, hs, w } = this, r = m.rig; if (w < .003) return null; for (let i = 0; i < NQ; i++) if (!hs.has(i) && !this.isHead[i]) { const k = ix[i]; p[k] += (f.q[i] - p[k]) * w * f.w[group[i]]; }
    // the head keeps the direction it was seen in, whatever the rest of the body is doing
    const hw = this.headW; if (hw > .003) { ix.forEach((k, i) => this.q[k] = f.q[i]); this.ref.fk(this.q); r.fk(p); const [F, U] = headAt(this.ref, this.h0), [a, b] = headAt(r, this.h0), t = (x, y) => { const v = x.map((n, i) => n + (y[i] - n) * hw), l = Math.hypot(...v) || 1; return v.map(n => n / l); }; aimHead(this.fit, r, this.h0, p, t(a, F), t(b, U), 4); }
    const rw = this.rootW; if (rw < .01) return null; p[0] *= 1 - rw; p[2] *= 1 - rw; r.fk(p); let low = 1e9; for (const s of 'lr') low = Math.min(low, m.J(s + '_foot')[1] - 7.39, m.J(s + '_ball')[1] - 2.08); p[1] += (f.air - low) * rw / 10; return rw > .5 ? f.con : null;
  }
  fingers(p) { const { f, ix, group, w } = this; if (w < .003) return; for (const i of this.hand) { const k = ix[i]; p[k] += (f.q[i] - p[k]) * w * f.w[group[i]]; } }
}
