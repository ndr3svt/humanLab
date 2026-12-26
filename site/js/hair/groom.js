// Combs, cuts and drapes hair. Guides are grown over the scalp along a style's flow, left to the physics until they hang still, and then
// tens of thousands of strands are laid between them, in locks, with waves, curls and flyaways. No DOM in here: it runs in the worker.
import { rng, V, S, Roots, Skull } from './grow.js';
import { restNormals } from '../cloth/collider.js';
import { Edits } from './edits.js';
const { min, max, abs, hypot, sin, cos, floor, round, sign, sqrt, PI } = Math;
// n strands, w their width in cm, hairs drawn on each; g guides of K points; seg steps along a strand; hold: how firmly the comb's work stays (1/s2)
export const STYLES = {
  buzz: { name: 'Buzz cut', top: .5, side: .28, back: .32, lift: .45, clump: .05, wave: 0, n: 34000, w: .045, hairs: 3, flow: 'crop', g: 300, K: 4, seg: 2, hold: 1e6 },
  crop: { name: 'Short crop', top: 3.2, side: .9, back: 1.3, lift: .55, clump: .45, wave: .10, n: 30000, w: .085, hairs: 4, flow: 'crop', g: 520, K: 8, seg: 7, hold: 9000 },
  swept: { name: 'Side swept', top: 6.2, side: 1.5, back: 2.4, lift: .85, clump: .55, wave: .16, n: 30000, w: .095, hairs: 5, flow: 'swept', g: 560, K: 9, seg: 9, hold: 2600 },
  curly: { name: 'Curly', top: 6.2, side: 3.0, back: 4.2, lift: 1.4, clump: .72, curl: .6, turn: 2.6, wave: .2, n: 19000, w: .105, hairs: 5, flow: 'crop', g: 520, K: 8, seg: 16, hold: 1500 },
  coils: { name: 'Coils', top: 5.6, side: 4.8, back: 4.6, lift: 3.2, clump: .8, curl: .55, turn: 4.6, wave: .06, n: 16000, w: .115, hairs: 6, flow: 'round', g: 420, K: 6, seg: 26, hold: 4200 },
  bob: { name: 'Bob', top: 25, side: 20, back: 17, lift: .22, clump: .5, wave: .16, n: 25000, w: .145, hairs: 6, flow: 'part', g: 460, K: 14, seg: 15, cut: 153, stiff: 3 },
  long: { name: 'Long', top: 42, side: 37, back: 33, lift: .22, clump: .58, wave: .16, n: 25000, w: .15, hairs: 6, flow: 'part', g: 460, K: 17, seg: 18, stiff: 1 },
  waves: { name: 'Waves', top: 33, side: 28, back: 25, lift: .3, clump: .74, wave: .2, curl: .34, turn: .95, n: 22000, w: .15, hairs: 6, flow: 'part', g: 460, K: 15, seg: 26, stiff: 1.6 },
  pony: { name: 'Ponytail', tail: 34, n: 15000, nt: 7000, w: .14, hairs: 6, flow: 'tied', wave: .22, clump: .5, g: 220, K: 16, seg: 16, stiff: 1.4 },
  bun: { name: 'Bun', tail: 0, n: 15000, nt: 7600, w: .14, hairs: 6, flow: 'tied', wave: .12, clump: .5, g: 220, K: 6, seg: 16, hold: 1e6 },
};
const C = [0, 163, 2.6];
// head: { base, tri, pos, face, vmap, hr, fld, si, sw } in the head's rest space. tools: { drape(guides) -> points, lift(p, clear), shade(p, n, k, absorb) }
// was: the guides of an earlier call that only differed in what the brushes did; then only the strands are laid anew
export function groom(head, cfg, tools, was) {
  const name = STYLES[cfg.style] ? cfg.style : 'crop', st = STYLES[name], B = head.base, N = head.nrm ||= restNormals(B, head.tri, B.length / 3), sk = new Skull(B, C, head.fld, N), roots = new Roots(head, 0), R = rng(cfg.seed || 11), x = { head, cfg, st, B, N, sk, roots, R, tools, side: cfg.side ?? 1, K: cfg.length ?? 1, vol: cfg.volume ?? 1, curl: (cfg.curl ?? 0) * (st.curl ? .6 : 1) + (st.curl || 0), wave: st.wave * (cfg.wave ?? 1), part: 2.2 * (cfg.side ?? 1) };
  const G = was || (st.flow === 'tied' ? tied(x) : loose(x)); x.R = rng((cfg.seed || 11) * 31 + 7); return strands(x, G);
}
// ---------------------------------------------------------------- guides
// evenly spread roots: of many candidates take the one farthest from all taken. Measured on the average head, so that a guide stays the same guide when
// the head changes its shape
function even(x, count) { const { roots, R, head } = x, all = []; for (let i = 0; i < count * 9; i++) { const r = roots.pick(R); if (roots.at(r, head.hr, 4)[0] / 255 < .25) continue; all.push({ r, p: roots.at(r, head.pos) }); } const d = new Float32Array(all.length).fill(1e9), out = []; let m = 0; while (out.length < min(count, all.length)) { const a = all[m]; out.push(a.r); let f = -1; for (let i = 0; i < all.length; i++) { const p = all[i].p, e = (p[0] - a.p[0]) ** 2 + (p[1] - a.p[1]) ** 2 + (p[2] - a.p[2]) ** 2; if (e < d[i]) d[i] = e; if (d[i] > f) { f = d[i]; m = i; } } } return out; }
const proj = (d, n) => V.norm(V.add(d, n, -V.dot(d, n)));
function loose(x) {
  const { st, cfg, R, roots, B, N, sk, head, side, vol, K } = x, long = st.flow === 'part', GK = st.K, wh = [1.6 * side, 171.6, -3.5], pts = [], root = even(x, st.g);
  const list = root.map(r => {
    const p = roots.at(r, B), n = V.norm(roots.at(r, N)), hl = (roots.at(r, head.hr, 4)[3] / 255 - .5) * 8, top = S(.38, .85, n[1]), back = S(.2, -.5, n[2]), edge = S(-.1, 1.6, hl), frontal = S(4, 10, p[2]); let L = (st.side + (st.back - st.side) * back) * (1 - top) + st.top * top, d, lift = st.lift * vol;
    if (st.flow === 'crop') { const f = V.add([.35 * side * (p[2] > 0 ? 1 : .3), -.15, .9 * S(-6, 6, p[2]) + .1], [p[0] - wh[0], 0, p[2] - wh[2]], .10); d = proj(V.mix(proj([0, -1, -.35], n), f, top), n); lift *= .35 + .75 * top; }
    else if (st.flow === 'round') { d = V.norm(V.add(V.add(n, V.norm(V.sub(p, [0, 164, 0])), .8), [0, .25, 0])); }
    else if (st.flow === 'swept') { const f = [side, .12, .15 - .75 * S(9, 3, p[2])], q = S(.30, .75, n[1]); d = proj(V.mix(proj([0, -1, -.55], n), f, S(.30, .72, n[1])), n); L = (st.side + (st.back - st.side) * back) * (1 - q) + st.top * q * (.72 + .28 * frontal); lift *= .18 + .95 * q; }
    else { const px = x.part, sg = p[0] > px ? 1 : -1; d = proj([(sg * S(-3, 2.5, p[2]) + p[0] * .10 * S(1, -5, p[2])) * (.9 + .4 * top), -.35 - .6 * (1 - top), -.35 * S(5, 0, abs(p[0] - px)) - .25 - (cfg.front ?? .75) * 1.3 * S(-2, 5, p[2])], n); L = st.back + (st.top - st.back) * max(top, 1 - back); lift *= .8 + 1.0 * S(2.6, .2, hl) * S(-2, 3, p[2]); }
    if (!long && st.flow !== 'round') lift *= .3 + .7 * S(.1, 1.8, hl);      // the first hairs of the hairline lie down
    L *= K * (.35 + .65 * edge) * (.86 + .28 * R()); if (st === STYLES.buzz) L = (st.side + (st.top - st.side) * top) * min(K, 1.6); if (st.flow === 'round') L = (st.side + (st.top - st.side) * top) * K * (.55 + .45 * edge) * (.92 + .12 * R()); if (!long) L *= .25 + .75 * S(149.5, 157, p[1]);
    if (st.cut) L = max(4, p[1] - st.cut + 5 * top + (K - 1) * 22) * (.97 + .05 * R()) * (.5 + .5 * edge);       // cut to one line around the head
    const o = [p], ds = L / (GK - 1), sg = p[0] > x.part ? 1 : -1, ph = R() * 6.28, layer = S(153, 173, p[1]) * (.55 + .45 * R()); let v = V.norm(V.add(V.mul(n, lift), d)), q = p;
    for (let i = 1; i < GK; i++) {
      const t = i / (GK - 1), r = V.norm(V.sub(q, C)), g = long ? (.14 + 1.25 * S(2, 13, t * L)) * ds / 2.8 : (st.flow === 'round' ? .02 : .02 * L * t) * 14 / (GK + 6); let f = V.add(v, [0, -1, 0], g);
      if (st.flow === 'round') f = V.add(v, r, .25); else if (!long) { f = V.add(f, proj(d, r), .10 + .30 * t); f = V.add(f, r, .05 * vol * lift * (1 - t)); if (st.flow === 'swept') f = V.add(f, [0, -1, 0], .12 * t); }
      else { const hd = V.len(V.sub(q, C)), out = hd - sk.r(V.sub(q, C), hd); if (q[1] > 153) { f = V.add(f, r, -.55 * S(.6 + 1.4 * layer * vol, 3.4, out)); f = V.add(f, [0, 0, -1], .12 * S(9, 0, q[2]) + .55 * S(169, 163, q[1]) * S(3, 8, q[2])); } else f = V.add(f, [sg * -.10 * S(6, 12, abs(q[0])), 0, 0]); if (q[1] < 158) f = V.add(f, [0, 0, p[2] > -1.5 ? .30 : -.42], S(158, 151, q[1]) * S(p[2] > -1.5 ? 9 : -14, p[2] > -1.5 ? 3 : -8, q[2])); }
      v = V.norm(f); q = V.add(q, v, ds); const lay = long ? .35 + (.35 + .9 * layer) * sin(min(1, t * 2.2) * 1.57) * vol : (.10 + .05 * i) * min(1, L * .6);
      q = sk.push(q, lay * (long ? S(145, 152, q[1]) : 1));
      if (long && q[1] < 152) { const X = abs(q[0]), sy = 149.5 - .30 * max(0, X - 5) - .035 * max(0, X - 5) ** 2, dz = (q[2] + 2) / 9.5, y0 = sy - 5 * max(0, abs(dz) - .35) ** 1.5; if (q[1] < y0 && X < 19) { const front = q[2] > 1; q[2] += (front ? 1 : -1) * min(1.6, (y0 - q[1]) * .55); const lim = front ? 11.5 : -13.5; if (front ? q[2] > lim : q[2] < lim) q[2] = lim + (front ? 1 : -1) * R() * .8; } }
      o.push(q);
    }
    return { r, p, n, pts: o, L, ph, layer, side: long && p[2] > -1.5 ? sg : 0 };
  });
  // how firmly each point stays where it was combed. Long hair only near the root and where it lies on the head; the rest hangs free
  const comb = cfg.front ?? .75, hold = (g, t, q) => long ? 2600 * S(.16, .03, t) + 420 * S(158, 168, q[1]) * S(.75, .2, t) + 5200 * comb * S(-1, 4, g.p[2]) * S(158, 164.5, q[1]) : (st.hold ?? 2000) * (1.6 - .8 * t);
  return { list, GK, hold, settle: long || st.flow === 'round' ? 70 : 24 };
}
// tied hair: guides run over the scalp to one point; from there others fall as a tail, or everything is wound into a bun
function tied(x) {
  const { st, cfg, R, roots, B, N, sk, vol, K } = x, bun = !st.tail, GK = st.K, h = min(1, max(0, cfg.tie ?? .6)), an = -.42 + 1.5 * h, dir = [0, sin(an), -cos(an)], TR = sk.r(V.mul(dir, 10), 10), T = V.add(C, dir, TR + .95), Nn = V.norm(V.add(dir, [0, .25, 0])), ax = [1, 0, 0], ay = V.norm(V.cross(Nn, ax)), L = bun ? 1 : st.tail * K;
  const path = (p, r0, lay, t, om) => { const d0 = V.norm(V.sub(p, C)), so = sin(om) || 1e-3, d = V.norm(V.add(V.mul(d0, sin((1 - t) * om) / so), dir, sin(t * om) / so)); let r = sk.r(V.mul(d, 10), 10) + lay * S(-.02, .26, t) + .9 * S(.78, 1, t); if (!t) r = min(r0, r) - .03; return V.add(C, d, r); };
  const list = even(x, st.g).map(r => { const p = roots.at(r, B), n = V.norm(roots.at(r, N)), om = Math.acos(max(-1, min(1, V.dot(V.norm(V.sub(p, C)), dir)))), pts = []; for (let i = 0; i < GK; i++) pts.push(path(p, V.len(V.sub(p, C)), .5, i / (GK - 1), om)); return { r, p, n, pts, L: V.len(V.sub(pts[GK - 1], p)), ph: R() * 6.28, layer: 0, side: 0, fixed: true }; }), scalp = list.length;
  if (!bun) for (let i = 0; i < 96; i++) { const a = i * 2.39996, r = sqrt((i + .5) / 96), pts = []; let p = V.add(V.add(T, ax, cos(a) * r * .8), ay, sin(a) * r * .8), v = V.norm(V.add(V.add(Nn, ax, cos(a) * r * .21 * vol), ay, sin(a) * r * .21 * vol)); const l = L * (.84 + .16 * (1 - r) + .08 * R()); for (let k = 0; k < GK; k++) { pts.push(p); v = V.norm(V.add(v, [0, -1, 0], .22 + .34 * k / GK)); p = V.add(p, v, l / (GK - 1)); } list.push({ r: null, p: pts[0], n: Nn, pts, L: l, ph: R() * 6.28, layer: .3 + .7 * r, side: 0, a, rr: r }); }
  return { list, GK, scalp, tie: { T, N: Nn, ax, ay, bun, dir, path, L }, hold: (g, t) => g.fixed ? 1e7 : 3000 * S(.2, .02, t), settle: bun ? 2 : 80 };
}
// ---------------------------------------------------------------- strands
// scissors leave ends that are not quite equal
const trimmed = (l, r) => l > .995 ? 1 : l * (.95 + .08 * r);
function strands(x, G) {
  const { head, cfg, st, B, N, roots, R, tools, vol } = x, { list, GK } = G, n0 = list.length, long = st.flow === 'part', isTied = st.flow === 'tied';
  // give the guides to the physics; it returns them as they hang
  if (!G.hang) {
    const rest = new Float32Array(n0 * GK * 4), g4 = new Float32Array(n0 * 4), si = new Uint8Array(n0 * 4), sw = new Float32Array(n0 * 4), stiff = 92000 * (st.stiff ?? 8) * (cfg.stiff ?? 1);
    list.forEach((g, i) => { g.pts.forEach((p, k) => { rest.set(p, (i * GK + k) * 4); rest[(i * GK + k) * 4 + 3] = G.hold(g, k / (GK - 1), p) * (g.fixed ? 1 : cfg.hold ?? 1); }); g4.set([g.L / (GK - 1), stiff, long || isTied ? .12 + .95 * g.layer * min(1.4, vol) : -1.2, 1], i * 4); if (g.r) { const v = g.r.v[g.r.b.indexOf(max(...g.r.b))] * 4; for (let c = 0; c < 4; c++) { si[i * 4 + c] = head.si[v + c]; sw[i * 4 + c] = head.sw[v + c] / 65535; } } else { si[i * 4] = head.joint; sw[i * 4] = 1; } });
    G.fall = (rest, g) => { tools.guides({ n: n0, K: GK, rest, lay: new Float32Array(n0 * GK), g, si, sw, settle: G.settle, support: isTied ? .5 : .86, straight: long || isTied }); return rest; }; G.grown = rest.slice(); G.g4 = g4; G.hang = G.fall(rest, g4); G.now = G.hang; G.done = '';
  }
  // What a brush has moved stays there as if it had been sprayed: it gets the shape it was given and is held in it, close to the head more than at the
  // tips. Then it falls into place once more, so that it lies on the shoulders and not in them
  const E = cfg.brush ? Edits.read(cfg.brush, n0, GK) : null, D = cfg.brush?.d || '';
  if (D !== G.done) {
    const rest = G.grown.slice(), g = G.g4.slice(); if (E) for (let i = 0; i < n0; i++) { if (list[i].fixed) continue; let far = 0; const seg = list[i].L / (GK - 1); for (let k = 0; k < GK; k++) far = max(far, hypot(E.d[(i * GK + k) * 3], E.d[(i * GK + k) * 3 + 1], E.d[(i * GK + k) * 3 + 2])); if (far < .05) continue; g[i * 4 + 3] = -1; for (let k = 0; k < GK; k++) { const o = (i * GK + k) * 4, q = (i * GK + k) * 3, m = hypot(E.d[q], E.d[q + 1], E.d[q + 2]); for (let c = 0; c < 3; c++) rest[o + c] = G.hang[o + c] + E.d[q + c]; rest[o + 3] = max(rest[o + 3], 2200 * min(1, m / .8) * Math.exp(-max(0, k * seg - 9) / 11)); } }
    G.now = G.fall(rest, g); G.done = D;
  }
  const rest = G.now, cutOf = (a, b, c, u, v, w) => E ? E.l[a] * u + E.l[b] * v + E.l[c] * w : 1;
  const P = rest, q = cfg.quality ?? 1, seg = min(40, round(st.seg * (x.curl > (st.curl || 0) + .15 && !st.turn ? 1.8 : 1))), K1 = seg + 1, dn = cfg.density ?? 1, n1 = round(st.n * dn * q), n2 = isTied ? round(st.nt * dn * q) : 0, n = n1 + n2;
  const pos = new Float32Array(n * K1 * 4), ga = new Float32Array(n * 4), gb = new Float32Array(n * 4), gc = new Float32Array(n * 4), clear = new Float32Array(n * K1), rim = new Float32Array(n), cell = 1.7, H = new Map(), hk = (a, b, c) => (a + 60) * 65536 + b * 256 + c + 60; let made = 0;
  for (let i = 0; i < (G.scalp ?? n0); i++) { const p = list[i].p, k = hk(floor(p[0] / cell), floor(p[1] / cell), floor(p[2] / cell)); (H.get(k) || H.set(k, []).get(k)).push(i); }
  const nid = [0, 0, 0], nd = [0, 0, 0], near = (px, py, pz, sd) => { nd.fill(1e9); nid.fill(0); const a = floor(px / cell), b = floor(py / cell), c = floor(pz / cell); for (let r = 1; r < 6; r++) { for (let X = a - r; X <= a + r; X++) for (let Y = b - r; Y <= b + r; Y++) for (let Z = c - r; Z <= c + r; Z++) { if (r > 1 && max(abs(X - a), abs(Y - b), abs(Z - c)) < r) continue; const l = H.get(hk(X, Y, Z)); if (l) for (const i of l) { const g = list[i]; if (sd && g.side && g.side !== sd) continue; const e = (g.p[0] - px) ** 2 + (g.p[1] - py) ** 2 + (g.p[2] - pz) ** 2; if (e < nd[0]) { nd[2] = nd[1]; nid[2] = nid[1]; nd[1] = nd[0]; nid[1] = nid[0]; nd[0] = e; nid[0] = i; } else if (e < nd[1]) { nd[2] = nd[1]; nid[2] = nid[1]; nd[1] = e; nid[1] = i; } else if (e < nd[2]) { nd[2] = e; nid[2] = i; } } } if (nd[2] < 1e8) break; } };
  // small locks: every strand leans towards the path of a leader nearby
  const lead = max(1, round(n1 / (st.flow === 'crop' || st.flow === 'swept' ? 14 : 11))), LH = new Map(), lc = .5, wid = st.w / sqrt(max(.35, dn * q)) * (cfg.thick ?? 1), clump0 = min(.95, st.clump * (cfg.clump ?? 1)), frizz = cfg.frizz ?? 1; let miss = 0;
  const rate = x.curl ? (st.turn || 1.15) : 0;
  for (let i = 0; i < n1; i++) {
    const rt = roots.pick(R), p = roots.at(rt, B), nn = V.norm(roots.at(rt, N)), hr = roots.at(rt, head.hr, 4), hl = (hr[3] / 255 - .5) * 8;
    if (hr[0] / 255 < R() * .85 || S(-.35, .9, hl) * .85 + .15 < R() || (long && p[1] < 167.2 && p[2] > 4.6) || (!long && p[1] < (isTied ? 152 : 151) + 3.2 * R())) { if (++miss < n * 4) i--; continue; }
    if (long && p[1] > 168) { const e = p[0] - x.part, w = abs(e), pull = S(1.7, .5, w); p[0] -= e * pull * (.55 + .4 * R()) - .07 * sin(p[2] * 2.1) * pull; }  // close the parting: only a hint of scalp shows
    rim[i] = S(1.5, .3, hl); if (isTied) { overScalp(x, G, i, p, nn, hr, hl); made++; continue; }
    const sd = long && p[2] > -1.5 ? sign(p[0] - x.part + (R() - .5) * .9) || 1 : 0;  // a few hairs cross the parting
    near(p[0], p[1], p[2], sd); let w0 = 1 / (nd[0] + .05), w1 = 1 / (nd[1] + .05), w2 = nd[2] < 1e8 ? 1 / (nd[2] + .05) : 0; { const s = w0 + w1 + w2; w0 /= s; w1 /= s; w2 /= s; } const a0 = nid[0], a1 = nid[1], a2 = nid[2], g = list[a0];
    const round_ = st.flow === 'round', isLead = i < lead, stray = !isLead && st !== STYLES.buzz && R() < (long ? .045 : round_ ? .03 : .07) * frizz, len = (stray ? .75 + R() * .5 : st.cut ? .93 + R() * .10 : round_ ? .86 + .16 * R() : .74 + R() * .32) * (hl < .6 ? .42 + .5 * R() * S(-.2, .6, hl) : 1) * trimmed(cutOf(a0, a1, a2, w0, w1, w2), R()), lock = isLead ? .55 + .4 * R() : (st.cut ? .5 : .5 + .45 * R()) * (stray ? .5 : 1), ph = g.ph + (R() - .5) * (x.curl > .04 ? .9 : 1.6), fr = (.8 + R() * .9) * (long ? .5 : 1), amp = x.wave * (stray ? 2.6 : 1), clump = clump0 * (long ? 1 : .35 + .65 * S(.3, .75, nn[1])) * (stray ? .35 : 1), j0 = R() - .5, j1 = R() - .5, j2 = R() - .5, cr = (.75 + .5 * R()) * (stray ? 1.35 : 1);
    let ld = -1, lb = lc * lc; if (!isLead && !stray) { const a = floor(p[0] / lc), b = floor(p[1] / lc), c = floor(p[2] / lc); for (let X = a - 1; X <= a + 1; X++) for (let Y = b - 1; Y <= b + 1; Y++) for (let Z = c - 1; Z <= c + 1; Z++) for (const m of LH.get(hk(X, Y, Z)) || []) { const e = (pos[m * K1 * 4] - p[0]) ** 2 + (pos[m * K1 * 4 + 1] - p[1]) ** 2 + (pos[m * K1 * 4 + 2] - p[2]) ** 2; if (e < lb && (!sd || gc[m * 4 + 2] === sd)) { lb = e; ld = m; } } }
    const G0 = a0 * GK * 4, G1 = a1 * GK * 4, G2 = a2 * GK * 4, L = g.L * len, ox = p[0] - (P[G0] * w0 + P[G1] * w1 + P[G2] * w2), oy = p[1] - (P[G0 + 1] * w0 + P[G1 + 1] * w1 + P[G2 + 1] * w2), oz = p[2] - (P[G0 + 2] * w0 + P[G1 + 2] * w1 + P[G2 + 2] * w2), mc = (stray ? 0 : .35 + .5 * R()) * (st === STYLES.buzz ? 0 : 1) * min(1.2, cfg.clump ?? 1);
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, u = min(GK - 1.0001, t * len * (GK - 1)), a = floor(u), f = u - a, c = lock * S(.12, .7, t), v0 = w0 * (1 - c) + c, v1 = w1 * (1 - c), v2 = w2 * (1 - c), o = (i * K1 + k) * 4; let X = 0, Y = 0, Z = 0;
      for (let m = 0; m < 3; m++) { const b = (m ? m === 1 ? G1 : G2 : G0) + a * 4, w = m ? m === 1 ? v1 : v2 : v0; X += w * (P[b] + (P[b + 4] - P[b]) * f); Y += w * (P[b + 1] + (P[b + 5] - P[b + 1]) * f); Z += w * (P[b + 2] + (P[b + 6] - P[b + 2]) * f); }
      // the strand's own place within its lock: wide at the scalp, drawn together towards the tip
      const sp = (1 - c) * 1 + c * .25, bx = P[G0] * v0 + P[G1] * v1 + P[G2] * v2, by = P[G0 + 1] * v0 + P[G1 + 1] * v1 + P[G2 + 1] * v2, bz = P[G0 + 2] * v0 + P[G1 + 2] * v1 + P[G2 + 2] * v2, e = 1 - clump * S(.08, 1, t) * .8; X += (p[0] - bx) * e; Y += (p[1] - by) * e; Z += (p[2] - bz) * e;
      const l = L * t, am = amp * min(1, l * .25); X += sin(l * fr + ph) * am + j0 * am * 1.5 * t; Y += cos(l * fr * .8 + ph * 1.7) * am * .5 + j1 * am * t; Z += sin(l * fr * 1.1 + ph * 2.3) * am + j2 * am * 1.5 * t;
      if (x.curl > .02) { const w = l * min(rate, 6.283 * seg / (6.5 * L)) + ph, r = x.curl * cr * (long ? 1.5 : .62) * (long ? S(.5, 9, l) : min(1, l * .9)); X += cos(w) * r; Z += sin(w) * r; Y += sin(w * .9 + 1) * r * (long ? .25 : .7); }
      if (ld >= 0) { const m = (ld * K1 + k) * 4, s = mc * S(.10, .85, t); X += (pos[m] + (p[0] - pos[ld * K1 * 4]) * (1 - .6 * s) - X) * s; Y += (pos[m + 1] + (p[1] - pos[ld * K1 * 4 + 1]) * (1 - .6 * s) - Y) * s; Z += (pos[m + 2] + (p[2] - pos[ld * K1 * 4 + 2]) * (1 - .6 * s) - Z) * s; }
      if (!k) { X = p[0] - nn[0] * .05; Y = p[1] - nn[1] * .05; Z = p[2] - nn[2] * .05; } pos[o] = X; pos[o + 1] = Y; pos[o + 2] = Z; clear[i * K1 + k] = k ? .03 + .02 * min(k, 6) * (long ? 1.5 : 1) : -9;
    }
    const w = wid * (stray ? .5 : .7 + .6 * R()) * (.22 + .78 * S(0, 1.5, hl)) * (long ? 1 : .5 + .5 * S(.35, .7, nn[1])); ga.set([a0, a1, a2, lock], i * 4); gb.set([w0, w1, w2, len * (GK - 1) / seg], i * 4); gc.set([w, R() * .999 + (stray ? 1 : 0), sd, g.L / (GK - 1)], i * 4); if (isLead) { const k = hk(floor(p[0] / lc), floor(p[1] / lc), floor(p[2] / lc)); (LH.get(k) || LH.set(k, []).get(k)).push(i); } made++;
  }
  if (n2) (G.tie.bun ? wound : tail)(x, G, n1, n2);
  function overScalp(x, G, i, p, nn, hr, hl) { const { sk } = x, { path, dir, ax, ay } = G.tie, om = Math.acos(max(-1, min(1, V.dot(V.norm(V.sub(p, C)), dir)))), r0 = V.len(V.sub(p, C)), d0 = V.norm(V.sub(p, C)), baby = hl < .5 && R() < .45, cut = baby ? .07 + .13 * R() : R() < .012 * frizz ? .25 + .3 * R() : 1, off = baby ? (R() - .5) * 2.2 : 0, lane = Math.atan2(d0[0], d0[1] * .8 + .2) * 5.4, h = sin(round(lane * 3) * 12.9898) * 43758.5453, kx = (h - floor(h) - .5) * 1.5, h2 = sin(round(lane * 3) * 78.233) * 24634.6345, ky = (h2 - floor(h2) - .5) * 1.5, ly = (.30 + .55 * R() ** .7) * (.55 + .6 * vol), loose = R() < .014 * frizz ? .25 + R() * .4 : 0; near(p[0], p[1], p[2], 0);
    for (let k = 0; k <= seg; k++) { const t = k / seg * cut; let e = path(p, r0, ly, t, om); const d = V.norm(V.sub(e, C)), up = sin(min(1, t * 1.25) * PI) * .5 + S(0, .25, t) * .5, wv = sin(t * om * 9 + lane * 2.1) * .05 * S(0, .2, t); if (k) { e = V.add(e, d, loose * up + wv + (baby ? .16 * t / cut : 0)); if (baby) e = V.add(e, V.norm(V.cross(d, dir)), off * (t / cut) ** 1.5); e = V.add(V.add(e, ax, kx * S(.55, 1, t) * .75), ay, ky * S(.55, 1, t) * .75); } pos.set(e, (i * K1 + k) * 4); clear[i * K1 + k] = k ? .04 : -9; }
    ga.set([nid[0], nid[1], nid[2], 0], i * 4); gb.set([.4, .3, .3, cut * (GK - 1) / seg], i * 4); gc.set([wid * (baby ? .2 : loose ? .35 : .6 + .6 * R()) * (.22 + .78 * S(0, 1.5, hl)), R() * .999 + (baby || loose ? 1 : 0), 0, list[nid[0]].L / (GK - 1)], i * 4); }
  function wound(x, G, at, cnt) { // locks wind around the axis while they climb and dive, so neighbours cross. Every fifth hair is wound further in, so that nobody looks through the
    // bun, and both ends of a lock are tucked in
    const { T, N: Nn, ax, ay } = G.tie, RB = 2.75 * (.75 + .3 * vol) * (.85 + .2 * x.K), BC = V.add(T, Nn, RB * .80), locks = Array.from({ length: 9 }, (_, i) => ({ a: i * .698, tilt: .28 + .16 * R(), ph: R() * 6.28, r: .78 + .22 * R() }));
    for (let j = 0; j < cnt; j++) { const i = at + j, l = locks[j % 9], rr = sqrt(R()) * .92, th = R() * 6.28, a0 = l.a + (R() - .5) * .5, turn = 2.5 + 1.2 * R(), free = R() < .03 * frizz ? .5 + .6 * R() : 0, core = j % 5 === 4, deep = core ? .2 + .6 * R() : 1, lat0 = core ? 2.2 * R() - .8 : (j % 9) / 8 * 1.9 - .62; for (let k = 0; k <= seg; k++) { const t = k / seg, a = a0 + t * turn, tw = th + t * 4.5, la = lat0 * (1 - .15 * t) + l.tilt * sin(a + l.ph), rB = (RB * l.r + cos(tw) * rr * .85) * deep * (1 - .38 * (S(.17, 0, t) + S(.83, 1, t))) + free * sin(t * PI), lb = la + sin(tw) * rr * .85 / RB; pos.set(V.add(V.add(V.add(BC, ax, cos(a) * cos(lb) * rB), ay, sin(a) * cos(lb) * rB), Nn, sin(lb) * rB * .82), (i * K1 + k) * 4); clear[i * K1 + k] = -9; }
      // Each hangs on the tip of some guide, at the tie, and takes its colour from there: that is what a pace of next to nothing stands for. Its real length it needs all the same: hairs fade
      // in at their root, and without a length all of a hair is root
      let len = 0; for (let o = i * K1 * 4, e = o + seg * 4; o < e; o += 4) len += hypot(pos[o + 4] - pos[o], pos[o + 5] - pos[o + 1], pos[o + 6] - pos[o + 2]); const gi = floor(R() * list.length); ga.set([gi, gi, gi, 0], i * 4); gb.set([1, 0, 0, 1e-4], i * 4); gc.set([wid * (.7 + .6 * R()), R(), 0, len / (seg * 1e-4)], i * 4); made++; } }
  function tail(x, G, at, cnt) { const L0 = G.tie.L, s0 = G.scalp, tg = list.slice(s0);
    for (let j = 0; j < cnt; j++) { const i = at + j, a = R() * 6.28, r = sqrt(R()), len = (.72 + .30 * R()) * (R() < .1 ? .75 : 1), ph = floor(a * 2.2) * 1.7, id = tg.map((g, m) => [(cos(g.a) * g.rr - cos(a) * r) ** 2 + (sin(g.a) * g.rr - sin(a) * r) ** 2, m]).sort((p, q) => p[0] - q[0]).slice(0, 3), ws = id.map(q => 1 / (q[0] + .01)), sw_ = ws[0] + ws[1] + ws[2], W = ws.map(q => q / sw_), len_ = len * trimmed(E ? id.reduce((a, [, m], c) => a + W[c] * E.l[s0 + m], 0) : 1, R()), jx = R() - .5, jz = R() - .5;
      for (let k = 0; k <= seg; k++) { const t = k / seg, u = min(GK - 1.0001, t * len_ * (GK - 1)), b = floor(u), f = u - b; let p = [0, 0, 0]; id.forEach(([, m], c) => { const o = ((s0 + m) * GK + b) * 4; for (let e = 0; e < 3; e++) p[e] += W[c] * (P[o + e] + (P[o + 4 + e] - P[o + e]) * f); }); const l = L0 * t * len_, o = .55 * (1 - .75 * S(.45, 1, t)); p[0] += cos(ph + a * 3) * o * S(0, .2, t) + jx * .3 + sin(l * .55 + ph) * st.wave * S(1, 8, l); p[2] += sin(ph + a * 3) * o * S(0, .2, t) + jz * .3 + cos(l * .5 + ph) * st.wave * S(1, 8, l); if (x.curl > .04) { const w = l * min(1.15, 6.283 * seg / (6.5 * L0 * len_)) + ph, c = x.curl * .9 * S(.5, 8, l); p[0] += cos(w) * c; p[2] += sin(w) * c; } pos.set(p, (i * K1 + k) * 4); clear[i * K1 + k] = .1; }
      ga.set([s0 + id[0][1], s0 + id[1][1], s0 + id[2][1], 0], i * 4); gb.set([...W, len_ * (GK - 1) / seg], i * 4); gc.set([wid * (.7 + .6 * R()), R(), 0, L0 / (GK - 1)], i * 4); made++; } }
  // off the head and the shoulders, then the light that finds its way in. Along the hairline strands begin as fine as single hairs
  tools.lift(pos, clear, n * K1); for (let i = 0; i < n; i++) for (let k = 0; k <= seg; k++) pos[(i * K1 + k) * 4 + 3] = gc[i * 4] * (1 - .35 * k / seg) * (k < 2 ? 1 - rim[i] * (k ? .3 : .94) : 1); const open = tools.shade(pos, n, K1, .0099 * st.hairs / st.w);      // what the hairs of a ribbon really cover
  // in a random order, so that any first part of the list is an even thinning of the whole
  const ord = Uint32Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = floor(R() * (i + 1)), t = ord[i]; ord[i] = ord[j]; ord[j] = t; } const mix = (A, k) => { const O = new A.constructor(A.length); for (let i = 0; i < n; i++) O.set(A.subarray(ord[i] * k, ord[i] * k + k), i * k); return O; };
  return { style: x.cfg.style, n, seg, hairs: st.hairs, w: wid, guides: n0, GK, pos: mix(pos, K1 * 4), open: mix(open, K1 * 4), ga: mix(ga, 4), gb: mix(gb, 4), gc: mix(gc, 4), tie: G.tie && { T: G.tie.T, N: G.tie.N, ax: G.tie.ax, ay: G.tie.ay, bun: G.tie.bun }, still: st.hold >= 1e6, plan: G,
    // for the brushes: where every guide hangs, how long it is, whether it may be moved, and what had been moved and cut when the strands were laid
    hang: rest.slice(), lengths: Float32Array.from(list, g => g.L), free: Uint8Array.from(list, g => g.fixed ? 0 : 1), baked: E?.d || null, left: E?.l || null };
}
