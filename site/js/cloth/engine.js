// Runs the clothes: takes a person and a list of pieces, tailors, sews and drapes them, then moves them frame by frame.
// No DOM and no three.js in here: it lives in a worker, or on the page where workers are not allowed.
import { measure } from './measure.js';
import { sew, dress, trace } from './mesh.js';
import { PIECES, CUT, edited } from './tailor.js';
import { FABRICS } from './fabric.js';
import { LIMB, restNormals } from './collider.js';
import { HairEngine } from '../hair/engine.js';
const { min, max, abs, hypot, sqrt } = Math, clamp = (x, a, b) => min(b, max(a, x)), I128 = () => { const b = new Float32Array(128 * 12); for (let j = 0; j < 128; j++) b[j * 12] = b[j * 12 + 5] = b[j * 12 + 10] = 1; return b; };
export class ClothEngine {
  constructor(ex) { this.x = ex; this.worn = []; this.cfg = { gravity: 1, wind: [0, 0, 0], quality: 1, steps: 10, on: true }; this.time = 0; this.hair = new HairEngine(this); }
  f32(p, n) { return new Float32Array(this.x.memory.buffer, p, n); } u32(p, n) { return new Uint32Array(this.x.memory.buffer, p, n); } u8(p, n) { return new Uint8Array(this.x.memory.buffer, p, n); }
  // --- the body. topo: { n, tri, label, si, sw } from collider.js
  body(topo) { const x = this.x; this.topo = topo; x.release(this.base ??= x.mark()); x.body_new(topo.n, topo.tri.length / 3, 9000); this.u8(x.body_ptr(1), topo.n * 4).set(topo.si); this.f32(x.body_ptr(2), topo.n * 4).set(topo.sw); this.u32(x.body_ptr(3), topo.tri.length).set(topo.tri); this.u8(x.body_ptr(4), topo.n).set(topo.label); x.hash_new(16000); this.hair.room(); this.bones = x.alloc(128 * 48); this.top = x.mark(); this.worn = []; }
  pose(rest, bones, c = 1, s = 0, X = 0, Y = 0, Z = 0) { const x = this.x; if (rest) this.f32(x.body_ptr(0), this.topo.n * 4).set(rest); const b = this.f32(this.bones, 128 * 12); b.set(bones.subarray(0, 127 * 12)); b.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], 127 * 12); x.body_pose(this.bones, 128, c, s, X, Y, Z); }
  // --- the person in the neutral pose: { mesh: { body, arms, head } with base and tri, joints, bones, rest }
  person(p) { this.who = p; this.M = null; this.cache = {}; this.stamp = (this.stamp || 0) + 1; }
  tape() { return this.M ||= measure({ ...this.who.mesh, J: n => this.who.joints[n] }); }
  // --- tailoring. spec: { slot, id, cut, moves, fabric }
  make(spec) {
    const P = PIECES[spec.id], f = { ...CUT, ...spec.cut }, F = FABRICS[spec.fabric] || FABRICS[P.fabric], q = this.cfg.quality, g = edited(P.draft(this.tape(), f), spec.moves), area = g.panels.reduce((s, p) => { const P = p.edges.flatMap(e => trace(e, 12).slice(0, -1)); return s + abs(P.reduce((a, q, i) => { const r = P[(i + 1) % P.length]; return a + (q[0] * r[1] - r[0] * q[1]) / 2; }, 0)); }, 0);
    const h = clamp(sqrt(area / (spec.points || 3600 * q) / .87), 1.15, 2.9), s = sew(g, h), d = dress(s, { thick: F.thick, hem: 1.6 });
    return { spec, P, F, g, s, d, area, open: !!(P.open || g.open), n: s.n };
  }
  // put the arrays of a garment into the solver's memory
  load(k, G) {
    const { s, d, F } = G, x = this.x, E = s.E, B = s.bends; x.cloth_new(k, s.n, E.length, B.length, s.F.length / 3, E.length, d.nr, s.long.length); const p = i => x.cloth_ptr(k, i);
    { const e = this.u32(p(8), E.length * 2), l = this.f32(p(9), E.length * 2), ord = E.map((_, i) => i).sort((a, b) => max(s.X[E[b].i * 3 + 1], s.X[E[b].j * 3 + 1]) - max(s.X[E[a].i * 3 + 1], s.X[E[a].j * 3 + 1])), sc = G.scale; ord.forEach((i, o) => { const q = E[i], along = 1 / F.warp + (1 / F.weft - 1 / F.warp) * q.across ** 2; e[o * 2] = q.i * 4; e[o * 2 + 1] = q.j * 4; l[o * 2] = q.len * (sc ? sc[i] : 1); l[o * 2 + 1] = (along + (1 / F.bias - along) * q.bias) * (q.tri.length === 1 || q.seam ? .35 : 1); }); }
    { const v = this.u32(p(10), B.length * 4), K = this.f32(p(11), B.length * 8); B.forEach((b, i) => { v.set(b.v.map(a => a * 4), i * 4); K.set([...b.K, b.hem ? b.hem / (F.bend * 20) : b.A / (3 * F.bend * (b.seam ? 5 : G.s.panels[b.pan].tag ? 2.5 : 1)), b.crease || 0], i * 8); }); }
    { const t = this.u32(p(12), s.F.length); for (let i = 0; i < s.F.length; i++) t[i] = s.of[s.F[i]]; const m = this.u32(p(13), E.length * 2); E.forEach((q, i) => { m[i * 2] = q.i; m[i * 2 + 1] = q.j; }); }
    { const r = this.u32(p(14), d.nr * 2), k2 = this.f32(p(15), d.nr * 2); for (let i = 0; i < d.nr; i++) { r[i * 2] = d.src[i]; r[i * 2 + 1] = d.ref[i]; } k2.set(d.k); }
    { const l = this.u32(p(21), s.long.length * 2), L = this.f32(p(22), s.long.length), sc = G.scale ? G.long : null, o = s.long.map((_, i) => i).sort((a, b) => max(s.X[s.long[b][0] * 3 + 1], s.X[s.long[b][1] * 3 + 1]) - max(s.X[s.long[a][0] * 3 + 1], s.X[s.long[a][1] * 3 + 1])); o.forEach((i, k) => { const [a, b, len, weft] = s.long[i]; l[k * 2] = a * 4; l[k * 2 + 1] = b * 4; L[k] = len * (weft ? F.give?.[1] ?? 1.02 : F.give?.[0] ?? 1.01) * (sc ? sc[i] : 1); }); }
    if (F.satin) { // the weft at every point of the pattern, from the best shaped triangle beside it. Around a body it runs one way in front and the other way behind
      x.cloth_weft(k, s.nv); const v = this.u32(p(24), s.nv * 3), w = this.f32(p(25), s.nv * 2), best = new Float32Array(s.nv); this.u32(p(26), d.nr * 2).set(d.own); for (let t = 0; t < s.F.length; t += 3) for (let k = 0; k < 3; k++) { const a = s.F[t + k], b = s.F[t + (k + 1) % 3], c = s.F[t + (k + 2) % 3], x1 = s.uv[b][0] - s.uv[a][0], y1 = s.uv[b][1] - s.uv[a][1], x2 = s.uv[c][0] - s.uv[a][0], y2 = s.uv[c][1] - s.uv[a][1], D = (x1 * y2 - x2 * y1) * (s.panels[s.pan[a]].back && !s.panels[s.pan[a]].limb ? -1 : 1), q = abs(D) / (hypot(x1, y1) * hypot(x2, y2) || 1); if (q <= best[a]) continue; best[a] = q; v.set([s.of[a] * 4, s.of[b] * 4, s.of[c] * 4], a * 3); w.set([y2 / D, -y1 / D], a * 2); } }
    const pp = this.f32(p(0), s.n * 4), qq = this.f32(p(1), s.n * 4); for (let i = 0; i < s.n; i++) { const w = 1 / (F.rho * max(.25, s.area[i])); for (const a of [pp, qq]) { a.set(s.X.subarray(i * 3, i * 3 + 3), i * 4); a[i * 4 + 3] = w; } }
    this.touch(k, G);
  }
  // which limbs each point may touch and to which it belongs
  touch(k, G) {
    const { s } = G, x = this.x, home = this.u8(x.cloth_ptr(k, 5), s.n), mask = this.u8(x.cloth_ptr(k, 6), s.n), fr = this.f32(x.cloth_ptr(k, 7), s.n), bit = l => 1 << LIMB[l]; const top = G.g.zone === 'top';
    for (let v = 0; v < s.nv; v++) { const p = s.panels[s.pan[v]], i = s.of[v], limb = p.limb, hold = G.g.hold.includes(p.id); let m = bit('under'), hm = LIMB.torso; if (top) { m |= bit('torso') | bit('neck') | bit('armL') | bit('armR') | bit('legL') | bit('legR'); m |= bit('hand'); if (limb) { hm = LIMB[limb]; m &= ~(1 << LIMB[limb === 'armL' ? 'armR' : 'armL']); } } else { m |= bit('torso') | bit('legL') | bit('legR'); if (G.g.open) m |= bit('hand'); if (limb && s.X[i * 3 + 1] < this.tape().crotch + 6) hm = LIMB[limb]; } mask[i] |= m; home[i] = hm; fr[i] = max(fr[i], hold ? 1.6 : 1); }
  }
  params(k, o) { const p = this.f32(this.x.cloth_ptr(k, 19), 32); p.set([o.dt, o.steps, 980 * (o.gravity ?? 1), o.damp ?? 1, ...(o.wind || [0, 0, 0]), o.rho, o.thick, o.mu, o.stretch ?? 1, o.bend ?? 1, o.own ?? 0, o.hold ?? 0, o.far ?? 0, o.slices ?? 1, o.soft ?? .8, o.time ?? 0, o.floor ?? -999, o.slack ?? 1, o.over ?? 1, o.heal ?? 3, o.calm ?? 1]); }
  // sew and let it fall on the neutral body: the body starts slimmer and grows into the garment, so nothing begins inside out. For a quarter of a
  // second the cloth is stiff and moves as if through honey, until its threads have found their length; let go at once it would crumple
  drape(k, G, under, frames = 130) {
    const { s, F } = G, x = this.x, w = this.who; this.pose(w.rest, w.bones); x.body_fresh(); this.pose(null, w.bones); for (const u of under) { x.cloth_begin(u); x.cloth_wear(u, LIMB.under); }
    const r = this.f32(x.cloth_ptr(k, 2), s.n * 4), si = this.u8(x.cloth_ptr(k, 3), s.n * 4), sw = this.f32(x.cloth_ptr(k, 4), s.n * 4); si.fill(127); sw.fill(0); const held = new Uint8Array(s.n); for (let v = 0; v < s.nv; v++) if (G.g.hold.includes(s.panels[s.pan[v]].id)) held[s.of[v]] = 1;
    for (let i = 0; i < s.n; i++) { r.set(s.X.subarray(i * 3, i * 3 + 3), i * 4); sw[i * 4] = 1; r[i * 4 + 3] = held[i] ? .03 : 0; } x.cloth_goal(k); x.cloth_reset(k);
    for (let f = 0; f < frames; f++) { const u = min(1, f / 24), late = f > frames * .55; x.cloth_goal(k); this.params(k, { dt: 1 / 60, steps: f < frames * .45 ? 9 : 18, gravity: f < 14 ? .1 : 1, damp: f < 14 ? 150 : f < 60 ? 9 : 4, rho: F.rho, thick: -.5 + (.5 + F.thick * .5 + .16) * u * u * (3 - 2 * u), mu: late ? F.mu : .08, own: G.open || f > 50 ? this.own(G) : 0, slices: 1, soft: f < 40 ? .5 : .8, bend: f < 14 ? 60 : f < 40 ? 4 : 1 }); if (x.cloth_step(k) < 0) return false; }
    return true;
  }
  own(G) { return G.s.h * .6; }
  // how the finished drape hangs on the skeleton, so that it can be carried into any pose
  hang(k, G) {
    const { s } = G, x = this.x, n = s.n, T = this.topo, p = this.f32(x.cloth_ptr(k, 0), n * 4), P = this.f32(x.body_ptr(5), T.n * 4), C = 5, cell = new Map(), key = (a, b, c) => (a + 40) * 40000 + (b + 5) * 200 + c + 40, home = this.u8(x.cloth_ptr(k, 5), n), top = G.g.zone === 'top';
    for (let i = 0; i < T.n; i++) { const q = key(...[0, 1, 2].map(c => Math.floor(P[i * 4 + c] / C))); (cell.get(q) || cell.set(q, []).get(q)).push(i); }
    const J = 127, W = new Float32Array(n * J); for (let i = 0; i < n; i++) { const a = p[i * 4], b = p[i * 4 + 1], c = p[i * 4 + 2]; let L = []; for (let R = 1; R < 5 && L.length < 6; R++) { L = []; const u = [a, b, c].map(v => Math.floor(v / C)); for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) for (let t = -R; t <= R; t++) for (const j of cell.get(key(u[0] + q, u[1] + r, u[2] + t)) || []) { const l = T.label[j]; if (l === LIMB.hand || (top && !G.open && l !== LIMB.torso && l !== LIMB.neck && l !== home[i] && home[i] === LIMB.torso && l < 3) || (home[i] !== LIMB.torso && l !== home[i] && l !== LIMB.torso)) continue; L.push([(P[j * 4] - a) ** 2 + (P[j * 4 + 1] - b) ** 2 + (P[j * 4 + 2] - c) ** 2, j]); } } L.sort((q, r) => q[0] - r[0]); const d0 = L[0]?.[0] || 0; let S = 0; for (const [d, j] of L.slice(0, 14)) { const e = Math.exp(-(d - d0) / 5); S += e; for (let q = 0; q < 4; q++) W[i * J + T.si[j * 4 + q]] += T.sw[j * 4 + q] * e; } if (S) for (let q = 0; q < J; q++) W[i * J + q] /= S; else W[i * J + 1] = 1; }
    const nb = Array.from({ length: n }, () => []); for (const e of s.E) { nb[e.i].push(e.j); nb[e.j].push(e.i); } const V = new Float32Array(W.length); for (let it = 0; it < (G.open ? 24 : 6); it++) { for (let i = 0; i < n; i++) { const N = nb[i], w = .6 / N.length; for (let q = 0; q < J; q++) V[i * J + q] = W[i * J + q] * .4; for (const j of N) for (let q = 0; q < J; q++) V[i * J + q] += W[j * J + q] * w; } W.set(V); }
    const si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), rest = new Float32Array(n * 4), b = this.who.bones; for (let i = 0; i < n; i++) { const o = []; for (let q = 0; q < J; q++) if (W[i * J + q] > .004) o.push([W[i * J + q], q]); o.sort((a, b) => b[0] - a[0]); const u = o.slice(0, 4), t = u.reduce((a, v) => a + v[0], 0) || 1; const m = new Float64Array(12); u.forEach(([w, q], c) => { si[i * 4 + c] = q; sw[i * 4 + c] = w / t; for (let e = 0; e < 12; e++) m[e] += b[q * 12 + e] * w / t; }); rest.set(back(m, p[i * 4], p[i * 4 + 1], p[i * 4 + 2]), i * 4); }
    G.hang = { si, sw, rest, held: null, drape: p.slice() }; const N = this.f32(x.cloth_ptr(k, 18), n * 4); G.normal = N.slice();
  }
  // everything that is worn, from the skin outwards. Returns what is needed to draw the new pieces
  wear(list) {
    const x = this.x, t0 = now(), out = []; const old = new Map(this.worn.map(G => [G.key, G])); x.release(this.top); this.worn = []; list.forEach((spec, k) => {
      const key = JSON.stringify([spec, this.stamp]); let G = this.cache?.[key], fresh = false; if (!G) { G = this.make(spec); G.key = key; fresh = true; } this.load(k, G); if (fresh) { const ok = this.drape(k, G, list.slice(0, k).map((_, i) => i)); if (!ok) throw new Error('drape'); this.hang(k, G); if (this.cache) this.cache[key] = G; }
      const { si, sw, rest } = G.hang, s = G.s; this.f32(x.cloth_ptr(k, 0), s.n * 4).set(G.hang.drape); this.f32(x.cloth_ptr(k, 2), s.n * 4).set(rest); this.u8(x.cloth_ptr(k, 3), s.n * 4).set(si); this.f32(x.cloth_ptr(k, 4), s.n * 4).set(sw); const r = this.f32(x.cloth_ptr(k, 2), s.n * 4); for (let v = 0; v < s.nv; v++) if (G.g.hold.includes(s.panels[s.pan[v]].id)) r[s.of[v] * 4 + 3] = .05;
      G.k = k; this.worn.push(G); out.push(this.describe(G)); }); this.newborn = true; const cover = this.cover(); this.ms = now() - t0; return { pieces: out, cover, ms: this.ms }; }
  // skin well inside the clothes is never drawn. Near an opening, and under anything that can swing, it stays, but it is drawn a hair's breadth
  // deeper the further in it lies (tuck, along the skin's normal), so that nothing shows through
  cover() {
    const out = {}, C = 6, cr = this.tape().crotch, sets = this.worn.map(G => { const { s, hang } = G, n = s.n, far = G.far ||= openings(s), cell = new Map(); for (let i = 0; i < n; i++) { const k = (Math.floor(hang.drape[i * 4] / C) + 40) * 40000 + (Math.floor(hang.drape[i * 4 + 1] / C) + 5) * 200 + Math.floor(hang.drape[i * 4 + 2] / C) + 40; (cell.get(k) || cell.set(k, []).get(k)).push(i); } return { G, far, cell }; });
    for (const k of ['body', 'arms', 'head']) { const { base: P, tri } = this.who.mesh[k], n = P.length / 3, keep = new Uint8Array(n).fill(1), N = restNormals(P, tri, n), tuck = new Float32Array(n * 3), head = k === 'head';
      for (const { G, far, cell } of sets) { const D = G.hang.drape, M = G.normal; for (let i = 0; i < n; i++) { if (!keep[i]) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (head && y > 154) continue; const loose = G.open && y < cr + 7; if (loose) continue; const a = Math.floor(x / C) + 40, b = Math.floor(y / C) + 5, c = Math.floor(z / C) + 40; let bd = G.open ? 9 : 30, bi = -1; for (let q = a - 1; q <= a + 1; q++) for (let r = b - 1; r <= b + 1; r++) for (let t = c - 1; t <= c + 1; t++) for (const j of cell.get(q * 40000 + r * 200 + t) || []) { const e = (D[j * 4] - x) ** 2 + (D[j * 4 + 1] - y) ** 2 + (D[j * 4 + 2] - z) ** 2; if (e < bd && M[j * 4] * N[i * 3] + M[j * 4 + 1] * N[i * 3 + 1] + M[j * 4 + 2] * N[i * 3 + 2] > .25) { bd = e; bi = j; } } if (bi < 0) continue; if (!head && far[bi] > (k === 'arms' ? 5 : 3.6)) keep[i] = 0; const t = -.34 * min(1, max(0, far[bi] - .4) / 2.2); if (t < 0) for (let c = 0; c < 3; c++) tuck[i * 3 + c] = N[i * 3 + c] * t; } }
      out[k] = keep; out[k + 'Tuck'] = tuck; } return out;
  }
  // joints and weights for every drawn vertex, distances to seams and hems, and where it lay in the neutral pose
  describe(G) {
    const { d, s, hang } = G, nr = d.nr, si = new Uint8Array(nr * 4), sw = new Float32Array(nr * 4), at = new Float32Array(nr * 3), nor = new Float32Array(nr * 3), E = s.E; for (let i = 0; i < nr; i++) { const a = d.src[i], pr = a < s.n ? [a, a] : [E[a - s.n].i, E[a - s.n].j], m = new Map(); for (const v of pr) for (let q = 0; q < 4; q++) { const w = hang.sw[v * 4 + q] / 2; if (w) m.set(hang.si[v * 4 + q], (m.get(hang.si[v * 4 + q]) || 0) + w); } const o = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), t = o.reduce((a, v) => a + v[1], 0); o.forEach(([j, w], q) => { si[i * 4 + q] = j; sw[i * 4 + q] = w / t; }); for (let c = 0; c < 3; c++) { at[i * 3 + c] = (hang.drape[pr[0] * 4 + c] + hang.drape[pr[1] * 4 + c]) / 2; nor[i * 3 + c] = (G.normal[pr[0] * 4 + c] + G.normal[pr[1] * 4 + c]) / 2; } }
    const tags = Uint8Array.from(s.panels, p => p.tag || 0), da = d.da.slice(); for (let i = 0; i < nr; i++) da[i * 4 + 3] = tags[da[i * 4 + 3]] + (d.k[i * 2 + 1] ? 8 : 0);
    const pt = Int32Array.from({ length: nr }, (_, i) => d.k[i * 2 + 1] ? -1 : d.src[i] < s.n ? d.src[i] : -1);
    return { slot: G.spec.slot, id: G.spec.id, key: G.key, pt, fabric: G.spec.fabric || G.P.fabric, nr, tri: d.tri, uv: d.uv, da, si, sw, at, nor, open: G.open, h: s.h, points: s.n, threads: E.length, panels: s.panels.map(p => ({ id: p.id, name: p.name, twin: p.twin, mirror: p.mirror, back: p.back, tag: p.tag, edges: p.edges.map(({ id, from, to, c, kind }) => ({ id, from, to, c, kind })) })) };
  }
  // one frame. o: { dt, bones, rest, x, y, z, yaw, tools }
  step(o) {
    const x = this.x, t0 = now(), W = this.worn, c = Math.cos(o.yaw), s = Math.sin(o.yaw), cfg = this.cfg, dt = clamp(o.dt, 1 / 240, 1 / 25), L = this.last; if (o.rest) this.f32(x.body_ptr(0), this.topo.n * 4).set(o.rest); const jump = !!o.ramp || !L || hypot(o.x - L.x, o.z - L.z) > 45 || this.newborn, walk = f => { const a = Math.atan2(Math.sin(o.yaw - L.yaw), Math.cos(o.yaw - L.yaw)) * f; return [L.x, L.z, Math.cos(a), Math.sin(a), (o.x - L.x) * f, (o.y - L.y) * f, (o.z - L.z) * f]; }; let T = jump && L ? walk(1) : null; this.now = o;
    if (jump) { x.body_fresh(); if (o.ramp && (W.length || this.hair.n)) { this.settle(o, c, s); this.last = { x: o.x, y: o.y, z: o.z, yaw: o.yaw }; this.newborn = false; return this.send(o, c, s, t0, this.hair.step(dt, T)); } }
    if (!jump && o.path && W.length && cfg.on) { T = walk(1); this.along(o, c, s, dt, T); this.last = { x: o.x, y: o.y, z: o.z, yaw: o.yaw }; const t1 = now(), hair = this.hair.step(dt, T); this.hairMs = now() - t1; return this.send(o, c, s, t0, hair); }
    this.pose(null, o.bones, c, s, o.x, o.y, o.z); this.time += dt;
    if (!jump) { T = walk(.8); x.body_carry(...T); for (const G of W) x.cloth_carry(G.k, ...T); }
    const v = x.body_speed(), slices = jump ? 1 : clamp(max(Math.ceil(v / 2.5), Math.ceil(dt * 60 - .3)), 1, 5);   // a slow page gets longer frames, never longer steps
   
    for (const G of W) { x.cloth_goal(G.k); if (jump || !cfg.on) x.cloth_reset(G.k); if (cfg.on) { x.cloth_begin(G.k); this.pull(G.k, o.tools?.[G.spec.slot], dt); this.move(G, { dt, steps: max(Math.round(cfg.steps * dt * 60), slices * 5), slices, floor: (o.floor ?? -900) + .4 }); } x.cloth_wear(G.k, LIMB.under); }
    this.newborn = false; this.last = { x: o.x, y: o.y, z: o.z, yaw: o.yaw }; const t1 = now(), hair = this.hair.step(dt, T); this.hairMs = now() - t1; return this.send(o, c, s, t0, hair);
  }
  move(G, o) { const { F, k } = G, T = G.spec, cfg = this.cfg; if (G.g.zone === 'top') this.x.cloth_center(k, this.tape().L(118), min(.5, (o.centre ?? .05) * o.dt * 60)); this.params(k, { gravity: cfg.gravity, damp: F.damp * (cfg.damping ?? 1), wind: cfg.wind, rho: F.rho, thick: F.thick * .5 + .14, mu: F.mu, stretch: T.stretch ?? 1, bend: T.stiff ?? 1, own: cfg.self === false ? 0 : this.own(G), far: G.open ? 60 : 9, time: this.time, ...o }); if (this.x.cloth_step(k) < 0) this.blown = (this.blown || 0) + 1; }
  // a long way in one frame: the poses in between, one after the other
  along(o, c, s, dt, T) { const x = this.x, n = o.path.length / 1536, e = dt / n; for (let r = 0; r < n; r++) { this.pose(null, o.path.subarray(r * 1536, r * 1536 + 1536), c, s, o.x, o.y, o.z); this.time += e; if (!r) x.body_carry(...T); for (const G of this.worn) { if (!r) x.cloth_carry(G.k, ...T); x.cloth_goal(G.k); x.cloth_begin(G.k); if (!r) this.pull(G.k, o.tools?.[G.spec.slot], dt); this.move(G, { dt: max(e, 1 / 240), steps: 5, slices: 1, damp: 4, floor: (o.floor ?? -900) + .4 }); x.cloth_wear(G.k, LIMB.under); } } }
  // dressing: the body goes from the fitting pose to the current one while the cloth follows, then it comes to rest
  settle(o, c, s) { const x = this.x, n = o.ramp.length / 1536, extra = 26; if (this.hair.n) x.hair_fresh(); for (let r = 0; r < n + extra; r++) { const b = o.ramp.subarray(min(r, n - 1) * 1536, (min(r, n - 1) + 1) * 1536); this.pose(null, b, c, s, o.x, o.y, o.z); for (const G of this.worn) { x.cloth_goal(G.k); if (!r) x.cloth_reset(G.k); x.cloth_begin(G.k); this.move(G, { dt: 1 / 60, steps: 12, slices: r < n ? 2 : 1, damp: r < n ? 5 : 3, centre: .2, heal: 8, mu: r < n + 14 ? .1 : G.F.mu, wind: [0, 0, 0], floor: (o.floor ?? -900) + .4 }); x.cloth_wear(G.k, LIMB.under); } if (this.hair.n) { this.hair.params(1 / 60, { drag: r < n + 14 ? 8 : 4, wind: [0, 0, 0], rub: .2, steps: 8 }); x.hair_step(); } } }
  send(o, c, s, t0, hair) { const x = this.x, out = this.worn.map(G => { x.cloth_draw(G.k, c, s, o.x, o.y, o.z); return { slot: G.spec.slot, key: G.key, v: this.f32(x.cloth_ptr(G.k, 16), G.d.nr * 7).slice() }; }); this.ms = now() - t0; return { out, hair, ms: this.ms, long: !!(o.ramp || o.path) }; }
  // hand tools: { grab: [{ i, to: [x, y, z] }], pins: [...] } in world coordinates
  pull(k, t) { if (!t) return; for (const p of t.pins || []) this.x.cloth_pull(k, p.i, ...p.to, .9); for (const g of t.grab || []) this.x.cloth_pull(k, g.i, ...g.to, g.s ?? .5); }
}
// distance along the fabric from every point to the nearest open edge
function openings(s) { const d = new Float32Array(s.n).fill(1e9), nb = Array.from({ length: s.n }, () => []), q = []; for (const e of s.E) { nb[e.i].push([e.j, e.len]); nb[e.j].push([e.i, e.len]); if (e.tri.length === 1) { d[e.i] = d[e.j] = 0; q.push(e.i, e.j); } } for (let h = 0; h < q.length; h++) { const i = q[h]; for (const [j, l] of nb[i]) if (d[i] + l < d[j] - 1e-3) { d[j] = d[i] + l; q.push(j); } } return d; }
const now = () => (globalThis.performance || Date).now();
// inverse of a blended joint matrix applied to a point
export function back(m, x, y, z) { const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, D = 1 / (a * A + b * B + c * C), u = x - tx, v = y - ty, w = z - tz; return [(A * u + (c * h - b * i) * v + (b * f - c * e) * w) * D, (B * u + (a * i - c * g) * v + (c * d - a * f) * w) * D, (C * u + (b * g - a * h) * v + (a * e - b * d) * w) * D]; }
export { FABRICS, PIECES };
