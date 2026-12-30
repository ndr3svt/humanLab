// Who moves the cloth: our own solver (cloth.c), or as an experiment the neural one (nedo.js) on the graphics card, always or only while the person
// stands still. Both start each frame from the same places and speeds and leave them in the same memory, so they can take turns at any moment.
import { Nedo } from './nedo.js';
const { min, max, sqrt, round } = Math, now = () => performance.now(), H = 1 / 600;      // our own solver keeps the speed as the way made in this time
// The network has learned on soft cloth: 5 to 25 N/m against shear, up to .005 against bending. Our fabrics are measured in a lab and up to a hundred times as
// stiff, so they are pressed into that range in the same order, and the long threads of our own solver keep the cloth from growing (cloth_accept)
const soft = F => min(25, max(5, 500 * F.rho * (sqrt(F.warp * F.weft) / 1.4e5) ** .25));
// steps in a sixtieth of a second, rounds of the network in each: on a quick graphics card, on a slower one. More rounds hardly change the picture
const PACE = [[5, 5], [3, 6], [2, 7]];
export class Second {
  constructor(E) { this.E = E; this.still = 0; this.ms = 0; this.slow = 0; this.count = 0; }
  // file: the network. Answers { ok, half } or { why }
  async open(file) { if (this.net && !this.net.lost) return { ok: true, half: this.net.half }; try { this.net = await Nedo.open(file); this.sheets = new Map(); return { ok: true, half: this.net.half, on: this.net.on }; } catch (e) { this.net = null; return { why: e.message }; } }
  // v: how far the body moved in this frame, in cm
  turn(v) { const m = this.E.cfg.solver; if (!this.net || !m || m === 'own') return false; if (this.net.lost) { this.why = this.net.lost; this.net = null; return false; } if (m === 'nedo') return true; this.still = v < .5 ? this.still + 1 : 0; return this.still > 24; }
  async frame(o, dt, slices, rest) {
    const E = this.E, x = E.x, t0 = now(); try { for (const G of E.worn) { x.cloth_goal(G.k); x.cloth_begin(G.k); E.pull(G.k, o.tools?.[G.spec.slot], dt); await this.cloth(G, dt, slices, (o.floor ?? -900) + .4); x.cloth_wear(G.k); } } catch (e) { this.why = e.message; this.net = null; }
    const ms = now() - t0; this.ms += (ms - this.ms) * (this.ms ? .1 : 1); if (++this.count > 40 && ((this.ms > 26 && this.slow < 2) || (this.ms < 9 && this.slow > 0))) { this.slow += this.ms > 26 ? 1 : -1; this.count = 0; } for (const [k, S] of this.sheets) if (!E.worn.includes(k)) { this.net?.drop(S); this.sheets.delete(k); } const r = rest(); r.second = { ms: this.ms, pace: PACE[this.slow], why: this.why }; return r;
  }
  // the flat pattern as triangles and bends in metres
  sheet(G) {
    let S = this.sheets.get(G); if (S) return S; const { s, Fs } = G, { F, uv, of, pan, ed } = s, face = [], hinge = []; for (let t = 0; t < F.length; t += 3) { const v = [F[t], F[t + 1], F[t + 2]], mu = soft(Fs[pan[v[0]]]); face.push({ i: v.map(i => of[i]), uv: v.map(i => [uv[i][0] / 100, uv[i][1] / 100]), mu, stiff: 2 * mu }); }
    for (const b of s.bends) { if (b.hem) continue; const [i, j, p, q] = b.v, L = ed.get(i * 65536 + j).len; hinge.push({ i: [p, q, i, j], w: 3e-7 * Fs[b.pan].bend * (b.seam ? 5 : s.panels[b.pan].tag % 5 ? 2.5 : 1) * L * L / b.A, rest: (b.crease || 0) / L }); }
    S = this.net.sheet({ n: s.n, face, hinge }); S.io = { pos: new Float32Array(s.n * 4), vel: new Float32Array(s.n * 4), goal: new Float32Array(s.n * 12), con: new Float32Array(s.n * 16) }; this.sheets.set(G, S); return S;
  }
  async cloth(G, dt, slices, floor) {
    const E = this.E, x = E.x, k = G.k, n = G.s.n, S = this.sheet(G), io = S.io, cfg = E.cfg, [per, rounds] = cfg.second || PACE[this.slow], steps = max(1, min(per, round(dt * 60 * per / slices))), sdt = dt / slices / steps, ptr = i => x.cloth_ptr(k, i); E.ready(G, { dt, steps: 10, slices: 1, floor });
    for (let a = 0; a < slices; a++) {
      const np = x.cloth_sense(k, (a + 1) / slices, 1 / slices), P = E.f32(ptr(19), 32), rho = P[7], thick = P[8], mu = P[9], hold = P[13], p = E.f32(ptr(0), n * 4), q = E.f32(ptr(1), n * 4), g0 = E.f32(ptr(31), n * 4), g1 = E.f32(ptr(20), n * 4), r = E.f32(ptr(2), n * 4), N = E.f32(ptr(18), n * 4), fr = E.f32(ptr(7), n), c = E.f32(ptr(28), n * 16), { pos, vel, goal, con } = io; let free = 0;
      for (let i = 0; i < n; i++) { const o = i * 4, g = i * 12, w = p[o + 3]; let h = r[o + 3]; h += (1 - h) * hold; h = min(.9, 1 - (1 - h) ** (sdt / H)); if (w) free++;
        for (let e = 0; e < 3; e++) { pos[o + e] = p[o + e] * .01; vel[o + e] = (p[o + e] - q[o + e]) * (.01 / H); goal[g + e] = g0[o + e] * .01; goal[g + 4 + e] = g1[o + e] * .01; goal[g + 8 + e] = N[o + e]; } pos[o + 3] = mu * fr[i]; goal[g + 3] = w ? 1e-3 / w : 0; goal[g + 7] = h / (1 - h); goal[g + 11] = .078 / rho;
        for (let b = i * 16; b < i * 16 + 16; b += 8) { const none = c[b + 3] < -1e8; for (let e = 0; e < 3; e++) { con[b + e] = c[b + e]; con[b + 4 + e] = c[b + 4 + e] * .01; } con[b + 3] = none ? -99 : (c[b + 3] + thick) * .01; con[b + 7] = c[b + 7] * .01; } }
      const o = await this.net.step(S, { dt: sdt, steps, rounds, at: a / slices, span: 1 / slices, gravity: [0, -9.8 * cfg.gravity, 0], wind: cfg.wind.map(v => v * .01), damp: P[3], calm: .08, radius: .004, press: 1500, floor: floor * .01 }, { pos, vel, goal, con, free, pair: this.pairs(k, n, np) });
      const p2 = E.f32(ptr(0), n * 4), q2 = E.f32(ptr(1), n * 4); for (let i = 0; i < n; i++) for (let e = 0, t = i * 4; e < 3; e++, t++) { p2[t] = o[t] * 100; q2[t] = p2[t] - o[n * 4 + t] * (100 * H); } G.round = H; if (x.cloth_accept(k, 1, .05, H, dt / slices) < 0) { this.net.restart(S); E.blown = (E.blown || 0) + 1; }
    }
  }
  // points that are close although the fabric does not join them: for each, where its list begins, then the others and the distance to keep
  pairs(k, n, np) { const x = this.E.x, L = this.E.u32(x.cloth_ptr(k, 29), np * 2), R = this.E.f32(x.cloth_ptr(k, 30), np), o = new Uint32Array(n + 1 + np * 4 + 4), f = new Float32Array(o.buffer), at = new Uint32Array(n); for (let i = 0; i < np * 2; i++) at[L[i] >> 2]++; let s = 0; for (let i = 0; i < n; i++) { o[i] = s; s += at[i]; at[i] = o[i]; } o[n] = s; for (let i = 0; i < np; i++) { const a = L[i * 2] >> 2, b = L[i * 2 + 1] >> 2, d = R[i] * .01; for (const [u, v] of [[a, b], [b, a]]) { const t = n + 1 + 2 * at[u]++; o[t] = v; f[t + 1] = d; } } return o; }
}
