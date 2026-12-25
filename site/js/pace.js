// Keeps the picture as sharp as the machine allows. It looks at how long frames take: when they stay slow the picture gets coarser at once, and then
// finer again step by step until it finds the edge. A step that did not hold is not tried again for a while, and where coarser does not help (a
// browser that saves power draws 30 pictures a second whatever they cost) the sharp picture comes back.
export class Pace {
  constructor(best, o = {}) { this.best = best; this.scale = o.start ?? best; this.floor = Math.min(best, o.floor ?? .8); this.slow = o.slow ?? 25; this.fast = o.fast ?? 18.6; this.rest = 20; this.wait = this.clock = 0; this.log = []; this.t = []; this.bad = this.good = this.hold = 0; }
  // the page was hidden, or something heavy was loaded: what was measured says nothing about drawing
  skip() { this.t.length = 0; this.bad = this.good = 0; }
  // ms: time since the last frame. Returns true when the scale has changed
  frame(ms) {
    if (!(ms > 0) || ms > 400) { this.skip(); return false; } this.clock += ms / 1000; this.t.push(ms); let sum = 0; for (const v of this.t) sum += v; if (sum < 700) return false;
    const a = this.t.sort((x, y) => x - y), m = this.mid = a[a.length >> 1]; this.t = []; if (this.hold) { this.hold--; return false; }
    if (this.capped) { if (Math.abs(m - this.capped) < this.capped * .15) return false; this.capped = 0; }
    if (this.down) { const d = this.down; if (m > d.ms * .9) { if (this.scale > this.floor + .01) return this.set(this.floor); this.down = null; this.capped = m; return this.set(d.was); } if (m <= this.slow) this.down = null; }
    if (this.up) { const u = this.up; this.up = null; if (m > this.slow) { this.wait = this.clock + this.rest; this.rest = Math.min(600, this.rest * 2.5); return this.set(u); } }
    this.bad = m > this.slow ? this.bad + (m > this.slow * 1.7 ? 2 : 1) : 0; this.good = m < this.fast ? this.good + 1 : 0;
    if (this.bad > 3 && this.scale > this.floor + .01) { this.down ||= { was: this.scale, ms: m }; return this.set(Math.max(this.floor, this.scale * .72)); }
    if (this.good > 2 && this.scale < this.best - .01 && this.clock > this.wait) { this.up = this.scale; return this.set(Math.min(this.best, this.scale * 1.14)); }
    return false;
  }
  set(v) { this.bad = this.good = 0; this.hold = 1; if (Math.abs(v - this.scale) < .005) return false; this.scale = v; this.log.push([+this.clock.toFixed(1), +v.toFixed(2)]); return true; }
}
