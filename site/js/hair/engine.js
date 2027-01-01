// The physics side of the hair. It shares the thread, the memory and the moving body with the clothes, so that hair lies on the collar
// that is really there.
import { groom } from './groom.js';
import { restNormals } from '../cloth/collider.js';
import { HUSH } from '../cloth/still.js';
const N = 704, K = 20;
export class HairEngine {
  constructor(E) { this.E = E; this.x = E.x; this.cfg = { on: true, mu: .28, rub: .16, volume: 1, stiff: 1, hold: 1, drag: 3.2, with: [1, 11], gravity: 1, wind: 1 }; }
  room() { const x = this.x; x.hair_new(N, K); x.field_new(230000); this.n = 0; }
  // who grows it: the head's shape and maps
  head(d) { this.heads = (this.heads || 0) + 1; if (d.face) { this.maps = d; this.wide = null; } else if (d.hr) this.maps.hr = d.hr; this.hd = { ...this.maps, ...d, nrm: null, wide: this.wide }; this.field = false; }
  shape() { const { x, E } = this, h = this.hd; if (this.field) return; this.field = true; h.nrm = restNormals(h.base, h.tri, h.base.length / 3); const m = x.mark(), n = h.base.length, P = x.alloc(n * 4), Q = x.alloc(n * 4), T = x.alloc(h.tri.length * 4); E.f32(P, n).set(h.base); E.f32(Q, n).set(h.nrm); E.u32(T, h.tri.length).set(h.tri); x.field_build(P, Q, n / 3, T, h.tri.length / 3, 150.5); x.release(m); }
  // The body below the head as seen from above, in the pose people are measured in: how high it reaches at every place. Hair that comes down lies on that and slides to where there is nothing under it
  slope() {
    const { who, stamp } = this.E; if (this.top?.stamp === stamp) return this.top; const c = 1.25, W = 40, D = 36, T = new Float32Array(W * D).fill(-1e3), put = (x, y, z) => { const a = Math.floor(x / c + W / 2), b = Math.floor((z + 2) / c + D / 2); if (a >= 0 && b >= 0 && a < W && b < D && y > T[a * D + b]) T[a * D + b] = y; };
    for (const k of ['body', 'arms', 'head']) { const { base: P, tri: F } = who.mesh[k]; for (let t = 0; t < F.length; t += 3) { const q = [0, 1, 2].map(i => F[t + i] * 3); if (q.some(i => P[i + 1] > 152.5 || P[i + 1] < 95 || Math.abs(P[i]) > 25)) continue; for (const [u, v] of [[.33, .33], [1, 0], [0, 1], [0, 0], [.5, .5], [.5, 0], [0, .5]]) { const w = 1 - u - v; put(P[q[0]] * u + P[q[1]] * v + P[q[2]] * w, P[q[0] + 1] * u + P[q[1] + 1] * v + P[q[2] + 1] * w, P[q[0] + 2] * u + P[q[1] + 2] * v + P[q[2] + 2] * w); } } }
    const at = (x, z) => { const a = Math.min(W - 1.001, Math.max(0, x / c + W / 2 - .5)), b = Math.min(D - 1.001, Math.max(0, (z + 2) / c + D / 2 - .5)), i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, q = [[i, j, (1 - f) * (1 - g)], [i + 1, j, f * (1 - g)], [i, j + 1, (1 - f) * g], [i + 1, j + 1, f * g]]; let s = 0, m = 0; for (const [u, v, w] of q) { const y = T[u * D + v]; if (y > -900) { s += y * w; m += w; } } return m > .3 ? s / m : -1e3; }; return this.top = { stamp, at };
  }
  // at: the way from the neutral pose to the one the body has now, so that hair falls over the shoulders instead of appearing in them
  // The guides are kept: scissors change the strands, not how the guides hang
  groom(cfg, at) {
    const { x, E } = this, t0 = now(), key = JSON.stringify([{ ...cfg, brush: 0 }, this.heads, E.stamp]), was = this.n && this.key === key ? this.plan : null; this.fell = false; if (!was) this.n = 0; this.made = (this.made || 0) + 1; if (cfg.style === 'bald') { this.n = 0; return null; } this.shape(); E.pose(E.who.rest, E.who.bones); x.body_fresh(); E.pose(null, E.who.bones); const tmp = f => { const m = x.mark(), r = f(); x.release(m); return r; };
    const g = groom(this.hd, cfg, {
      guides: o => this.guides(o), slope: this.slope().at, layers: E.worn.length,
      lift: (p, clear, n) => tmp(() => { const a = x.alloc(n * 16), b = x.alloc(n * 4); E.f32(a, n * 4).set(p); E.f32(b, n).set(clear); x.hair_lift(a, b, n, .25); p.set(E.f32(a, n * 4)); }),
      shade: (p, n, k, absorb) => tmp(() => { const a = x.alloc(n * k * 16), b = x.alloc(n * k * 4); E.f32(a, n * k * 4).set(p); x.hair_shade(a, n, k, absorb, b); return E.u8(b, n * k * 4).slice(); }) }, was); this.key = key; this.wide = this.hd.wide; this.plan = g.plan; delete g.plan;
    this.bun = g.tie?.bun ? { at: g.tie.T.map((v, i) => v + g.tie.N[i] * 2.4), n: g.tie.N } : null; this.still = g.still; const L = E.now, c = at ? Math.cos(at.yaw) : 1, s = at ? Math.sin(at.yaw) : 0; x.body_fresh();
    if (at && this.fell) { const n = at.ramp.length / 1536; for (let r = 0; r < n + 48; r++) { const m = Math.min(r, n - 1); E.pose(null, at.ramp.subarray(m * 1536, m * 1536 + 1536), c, s, at.x, at.y, at.z); if (L && r >= n) E.again(); this.params(1 / 60, { drag: r < n + 34 ? 8 : 4, wind: [0, 0, 0], rub: .2, steps: 8 }); x.hair_step(); if (r === n + 20) x.hair_tuck(); } }
    if (L) { x.body_fresh(); E.pose(L.rest, L.bones, Math.cos(L.yaw), Math.sin(L.yaw), L.x, L.y, L.z); } if (this.fell) this.first = !at; g.ms = now() - t0; g.made = this.made; return g;
  }
  // support: how much of its height a hair keeps, because others lie under it. borne: from which height on that holds however far it stands off; further down hair hangs, and what is under it is air
  guides({ n, K: k, rest, lay, g, si, sw, settle, support, borne, straight }) {
    this.fell = true;
    const { x, E } = this, tmp = E.f32(x.alloc(16), 4); for (let i = 0; i < n * k; i++) { const d = x.field_at(rest[i * 4], rest[i * 4 + 1], rest[i * 4 + 2], tmp.byteOffset); const free = d > 2.6 ? Math.max(.5, 2.2 - (d - 2.6) * .7) : Math.max(.12, d * support), on = borne ? Math.min(1, Math.max(0, (rest[i * 4 + 1] - borne[0]) / (borne[1] - borne[0]))) : 0; lay[i] = d > 900 ? .5 : free + (Math.max(.12, d * .94) - free) * on; }
    E.f32(x.hair_ptr(0), n * k * 4).set(rest); E.f32(x.hair_ptr(1), n * k).set(lay); E.f32(x.hair_ptr(2), n * 4).set(g); E.u8(x.hair_ptr(5), n * 4).set(si); E.f32(x.hair_ptr(6), n * 4).set(sw); x.hair_load(n, k, this.hd.joint, straight ? 1 : 0); this.n = n; this.k = k;
    for (let i = 0; i < settle; i++) { this.params(1 / 60, { drag: i < settle * .7 ? 9 : 4, wind: [0, 0, 0], rub: .2, steps: 8 }); x.hair_step(); } x.hair_rebase(); rest.set(E.f32(x.hair_ptr(0), n * k * 4));
  }
  // with: hair is a mass of its own, but no whip: it goes along with the head a little, and more so when somebody runs
  params(dt, o = {}) { const c = this.cfg, e = this.E.cfg, w = o.wind || e.wind, P = this.E.f32(this.x.hair_ptr(4), 18), k = o.wind ? 1 : c.wind; P[0] = dt; P[1] = o.steps ?? Math.max(8, Math.round(dt * 600)); P[2] = 980 * c.gravity * (e.gravity ?? 1); P[3] = o.drag ?? c.drag; P[4] = w[0] * k; P[5] = w[1] * k; P[6] = w[2] * k; P[7] = this.E.time; P[8] = c.mu; P[9] = o.rub ?? c.rub; P[10] = c.volume; P[11] = c.stiff; P[12] = .12; P[13] = c.hold; P[14] = o.with ?? c.with[0] + c.with[1] * this.E.stir; P[15] = this.E.stir; P[16] = o.steps ? 0 : this.E.sleep; P[17] = o.steps || w.some(v => v) ? 0 : 1; }
  // where the back of the head and the forehead are in the world
  head3() { const { E } = this, b = E.f32(E.bones, 1536), j = this.hd.joint * 12, o = E.now, c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [[0, 160, -8], [0, 170, 14]].flatMap(q => { const [u, v, w] = [0, 4, 8].map(r => b[j + r] * q[0] + b[j + r + 1] * q[1] + b[j + r + 2] * q[2] + b[j + r + 3]); return [c * u + s * w + o.x, v + o.y, c * w - s * u + o.z]; }); }
  // after the clothes have moved. carry: the part of a walk, or all of a jump, that comes for free
  step(dt, carry) {
    const { x } = this; if (!this.n) return null;
    // Nobody moves, and no hair either: it is worked out in one step of four, and hangs on the head as it did in the others. What is measured against the head stays true
    const at = this.head3(), gone = this.at ? Math.max(...at.map((v, i) => Math.abs(v - this.at[i]))) : 9;
    if (!this.first && this.cfg.on && this.seen && this.E.cfg.rest !== false && this.E.idle > .5 && this.hush > HUSH[2] && gone < HUSH[3] && this.E.turn % 4) { if (carry) x.hair_carry(...carry); return this.seen.slice(); }
    this.at = at; if (this.first || !this.cfg.on) { x.hair_fresh(); this.first = false; } else if (carry) x.hair_carry(...carry); this.params(dt, this.cfg.on ? {} : { steps: 1 }); if (x.hair_step() < 0) this.blown = (this.blown || 0) + 1;
    const out = this.E.f32(x.hair_ptr(3), this.n * this.k * 4).slice(), was = this.seen; if (was?.length === out.length) { let m = 0; for (let i = 0; i < out.length; i += 4) if (Math.abs(out[i] - was[i]) + Math.abs(out[i + 1] - was[i + 1]) + Math.abs(out[i + 2] - was[i + 2]) > HUSH[1]) m++; this.hush = m * 4 > out.length * HUSH[0] ? 0 : (this.hush || 0) + dt; } else this.hush = 0; this.seen = this.bun ? out.slice() : out; if (this.bun) this.knot(dt, out); return out;
  }
  // A bun is one lump on the hair that holds it: it comes along with the head a little late, by some millimetres, and is still again after a fifth of a second. A spring of about nine swings a second, well damped, in the space of the
  // head. Its hairs hang on the tips of the guides (groom.js), so those carry it, and the hair on the scalp gives way towards the knot. Into the head it goes least
  knot(dt, out) {
    const { E, bun: B, k: K } = this, b = E.f32(E.bones, 1536), j = this.hd.joint * 12, o = E.now, c = Math.cos(o.yaw), s = Math.sin(o.yaw), turn = (x, y, z) => [c * x + s * z, y, c * z - s * x], at = [0, 1, 2].map(r => b[j + r * 4] * B.at[0] + b[j + r * 4 + 1] * B.at[1] + b[j + r * 4 + 2] * B.at[2] + b[j + r * 4 + 3]), w = turn(...at), p = [w[0] + o.x, w[1] + o.y, w[2] + o.z], ax = [0, 1, 2].map(i => turn(b[j + i], b[j + 4 + i], b[j + 8 + i])), size = Math.hypot(...ax[0]);
    const was = B.p, v = was && p.map((x, i) => (x - was[i]) / dt); B.p = p; if (!was || Math.hypot(...v) > 900) { B.v = null; B.x = [0, 0, 0]; B.u = [0, 0, 0]; } else { if (B.v) { const a = v.map((x, i) => (x - B.v[i]) / dt), g = ax.map(e => (e[0] * a[0] + e[1] * a[1] + e[2] * a[2]) / size / size), h = dt / 4; for (let t = 0; t < 4; t++) for (let i = 0; i < 3; i++) { B.u[i] += (-g[i] - 3000 * B.x[i] - 66 * B.u[i]) * h; B.x[i] += B.u[i] * h; } } B.v = v; }
    const l = Math.hypot(...B.x), f = 1 / (1 + l / .9), d = B.x.map(x => x * f), into = Math.min(0, d[0] * B.n[0] + d[1] * B.n[1] + d[2] * B.n[2]) * .7; for (let i = 0; i < 3; i++) d[i] -= into * B.n[i]; for (let u = 0; u < this.n; u++) for (let q = 2; q < K; q++) { const t = q / (K - 1), e = t * t * (3 - 2 * t); for (let i = 0; i < 3; i++) out[(u * K + q) * 4 + i] += d[i] * e; }
  }
}
const now = () => performance.now();
