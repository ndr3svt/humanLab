// Combs, cuts and drapes hair. Guides are grown over the scalp along a style's flow, left to the physics until they hang still, and then
// tens of thousands of strands are laid between them, in locks, with waves, curls and flyaways. No DOM in here: it runs in the worker.
//  - A guide is drawn over the head by a comb: at every half centimetre it asks which way hair lies there, and how high. Hair from the parting lies on top of what grows below it, so the further it
//    has come, the higher it lies: that alone gives a head of hair its roundness
//  - Scissors cut along a hem, a height in space, as at the hairdresser's. Nobody gives a hair its length
//  - Where the scalp ends is the hairline's business (hairline.js). Along it grow short, fine hairs that no comb catches
import { rng, V, S, Roots, Skull } from './grow.js';
import { restNormals } from '../cloth/collider.js';
import { Edits } from './edits.js';
import { Hairline, atEar } from './hairline.js';
const { min, max, abs, hypot, sin, cos, floor, round, sign, sqrt, exp, PI } = Math, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => min(b, max(a, x));
// n strands, w their width in cm, hairs drawn on each; g guides of K points; seg steps along a strand; hold: how firmly the comb's work stays (1/s2); stiff: times the stiffness of straight hair
// flow: short (away from the crown), swept (across from a parting), back, round (straight out), part (down on both sides of a parting), tied
// full: how high the hair stands over the crown in cm, as it does when it has been washed and blown dry; bend: waves, as [how far they swing in cm, how long one is in cm, how much locks differ]; flick: how far the ends turn outwards
// pace: above 1 the points of a strand lie closer together at its root, where hair turns over the head, and further apart where it only hangs: point k of n at (k / n) to the power of it. Everybody who walks along a strand has to know (strands.js, laid.js)
// top, side, back: lengths in cm where no hem cuts. hem: the height the scissors cut at, and by how much the slider for the length moves it; layers: how much shorter hair from the top is
export const STYLES = {
  buzz: { name: 'Buzz cut', flow: 'short', top: .55, side: .42, back: .45, lift: .5, clump: 0, wave: 0, n: 42000, w: .042, hairs: 3, g: 300, K: 4, seg: 2, hold: 1e6 },
  crop: { name: 'Short crop', flow: 'short', top: 4.4, side: 2.2, back: 2.6, lift: .75, clump: .62, wave: .08, n: 30000, w: .085, hairs: 4, g: 620, K: 8, seg: 8, hold: 9000 },
  swept: { name: 'Side swept', flow: 'swept', top: 8.6, side: 2.4, back: 3.0, lift: .7, clump: .6, wave: .12, n: 30000, w: .095, hairs: 5, g: 620, K: 9, seg: 10, hold: 3200 },
  slick: { name: 'Slicked back', flow: 'back', top: 13, side: 7, back: 4.6, lift: .5, clump: .5, wave: .10, n: 27000, w: .11, hairs: 6, g: 560, K: 12, seg: 13, hold: 3600, stiff: 5 },
  curly: { name: 'Curly', flow: 'short', top: 7.4, side: 3.9, back: 4.4, lift: 1.25, clump: .62, curl: .86, turn: 2.9, wave: .08, n: 23000, w: .105, hairs: 5, g: 620, K: 8, seg: 22, hold: 1700 },
  coils: { name: 'Coils', flow: 'round', top: 5.8, side: 4.9, back: 4.8, lift: 3.2, clump: .8, curl: .55, turn: 4.6, wave: .06, n: 17000, w: .115, hairs: 6, g: 460, K: 6, seg: 26, hold: 4200 },
  bob: { name: 'Bob', flow: 'part', hem: 153.2, per: 20, full: 2.5, lift: 1, clump: .5, wave: .12, n: 26000, w: .145, hairs: 6, g: 480, K: 14, seg: 16, stiff: 3, layers: .1, under: .8 },
  long: { name: 'Long', flow: 'part', hem: 121, per: 34, full: 2.6, lift: 1, clump: .42, wave: .12, bend: [.6, 23, .8], flick: 1.5, n: 27000, w: .15, hairs: 6, g: 480, K: 17, seg: 22, pace: 1.45, stiff: 1, layers: .34 },
  waves: { name: 'Waves', flow: 'part', hem: 124, per: 30, full: 3.1, lift: 1.15, clump: .40, wave: .12, bend: [1.9, 16, .6], flick: 2.2, n: 27000, w: .15, hairs: 6, g: 480, K: 16, seg: 30, pace: 1.3, stiff: 1.4, layers: .72 },
  pony: { name: 'Ponytail', flow: 'tied', tail: 36, n: 15000, nt: 8500, w: .14, hairs: 6, wave: .2, clump: .5, g: 260, K: 16, seg: 18, stiff: 1.4 },
  braid: { name: 'Braid', flow: 'tied', tail: 40, n: 15000, nt: 9000, w: .14, hairs: 6, wave: .12, clump: .5, g: 260, K: 16, seg: 34, stiff: 2.4 },
  bun: { name: 'Bun', flow: 'tied', tail: 0, n: 15000, nt: 8200, w: .14, hairs: 6, wave: .12, clump: .5, g: 260, K: 6, seg: 28, hold: 1e6 },
  knot: { name: 'Man bun', flow: 'tied', tail: 0, ends: .10, n: 15000, nt: 7000, w: .14, hairs: 6, wave: .16, clump: .5, g: 260, K: 6, seg: 24, hold: 1e6 },
};
// Which comb this is. What a brush did belongs to single guides: done after another comb, it would end up on the wrong ones
export const COMB = 2;
// how the rest of a style stands before anybody moves a slider. fade: how closely sides and nape are clipped; fringe: 0 none, .5 parted like a curtain, 1 down to the brows; tuck: behind the ears
export const CUTS = { fade: 0, fringe: 0, tuck: 0, layers: .3 };
const C = [0, 163, 2.6], EAR = [160.1, 2.1];      // the middle of the skull; the middle of an ear: y, z
// head: { base, tri, pos, face, vmap, hr, fld, si, sw } in the head's rest space. tools: { drape(guides) -> points, lift(p, clear), shade(p, n, k, absorb) }
// was: the guides of an earlier call that only differed in what the brushes did; then only the strands are laid anew
export function groom(head, cfg, tools, was) {
  const name = STYLES[cfg.style] ? cfg.style : 'crop', st = STYLES[name], B = head.base, N = head.nrm ||= restNormals(B, head.tri, B.length / 3), sk = new Skull(B, C, head.fld, N), roots = new Roots(head, 0), wide = head.wide ||= widest(head), R = rng(cfg.seed || 11), side = cfg.side ?? 1;
  const x = { head, cfg, st, name, B, N, sk, roots, wide, R, tools, side, K: cfg.length ?? 1, vol: cfg.volume ?? 1, curl: (cfg.curl ?? 0) * (st.curl ? .6 : 1) + (st.curl || 0), wave: st.wave * (cfg.wave ?? 1), fade: cfg.fade ?? CUTS.fade, fringe: st.flow === 'part' ? cfg.fringe ?? CUTS.fringe : 0, tuck: cfg.tuck ?? CUTS.tuck, layers: clamp((cfg.layers ?? CUTS.layers) / CUTS.layers, 0, 3.4) * (st.layers || 0), front: cfg.front ?? .6, crown: [-.9 * side, 171.3, -2.6] };
  x.part = st.flow === 'swept' ? -3.9 * side : 1.7 * side; x.end = st.flow === 'part' ? 5.4 : x.crown[2];      // how far to the side a parting lies, and where it ends: of long hair a hand's breadth behind the forehead, and what grows behind that is combed back and makes the crown
  const G = was || (st.flow === 'tied' ? tied(x) : loose(x)); x.R = rng((cfg.seed || 11) * 31 + 7); return strands(x, G);
}
// ---------------------------------------------------------------- guides
// evenly spread roots: of many candidates take the one farthest from all taken. Measured on the average head, and over the widest scalp a hairline can leave, so that a guide stays the same guide when
// the head changes its shape or the hairline moves
function widest(head) { const d = { ...head, hr: head.hr.slice() }; new Hairline(d).draw({ high: -.9, temples: 0, peak: 1 }); return new Roots(d, 0); }
function even(x, count) { const { wide: roots, R, head } = x, all = []; for (let i = 0; i < count * 9; i++) { const r = roots.pick(R); if (roots.at(r, roots.d.hr, 4)[0] / 255 < .3) continue; all.push({ r, p: roots.at(r, head.pos) }); } const d = new Float32Array(all.length).fill(1e9), out = []; let m = 0; while (out.length < min(count, all.length)) { const a = all[m]; out.push(a.r); let f = -1; for (let i = 0; i < all.length; i++) { const p = all[i].p, e = (p[0] - a.p[0]) ** 2 + (p[1] - a.p[1]) ** 2 + (p[2] - a.p[2]) ** 2; if (e < d[i]) d[i] = e; if (d[i] > f) { f = d[i]; m = i; } } } return out; }
const flat = (d, n) => V.norm(V.add(d, n, -V.dot(d, n))), edgeOf = (x, r) => (x.roots.at(r, x.head.hr, 4)[3] / 255 - .5) * 8;
// The way hair grows by itself: out of a whirl at the crown, forwards over the forehead and a little to one side, down at the temples and in front of the ear, down and back behind it, and at the nape down and inwards
function grain(x, q, n) {
  const W = x.crown, a = q[0] - W[0], b = q[2] - W[2], r = hypot(a, b) + .05, turn = 1.1 * exp(-r / 2.6) * x.side, c = cos(turn), s = sin(turn), top = S(.30, .86, n[1]), f = S(-1, 7, q[2]) * top, nape = S(157, 153.5, q[1]) * S(1, -2, q[2]);
  const d = [mix((a * c - b * s) / r, .30 * x.side, f * .8), -(1 - top) * 1.7 - .05, mix((a * s + b * c) / r, 1, f * .8)]; d[2] += (1 - top) * (.30 * S(6, 8.5, q[2]) - .55 * S(4, -1, q[2]) * (1 - nape)); d[0] -= nape * .45 * sign(q[0]) * S(.4, 3, abs(q[0])); return flat(d, n);
}
// One guide over the head. o: L its length at most, v the direction it leaves the skin in, way(q, r, s): where the comb draws it at q, s cm from the root (r: straight out of the head), high(s, q): how far off the scalp it lies,
// hang(q): how much of it is weight alone, pull: how much the comb turns it in every step, cut(q): whether the scissors were here
function draw(x, p, o, K) {
  const { sk } = x, ds = min(.55, o.L / (K - 1) / 1.5), P = [p], n = Math.ceil(o.L / ds); let q = p, v = o.v, s = 0;
  for (let i = 0; i < n; i++) {
    const e = V.sub(q, C), l = V.len(e), r = V.mul(e, 1 / l), h = l - sk.r(e, l), g = o.hang(q, s), w = o.way(q, r, s), k = o.pull * ds / .55; let f = V.add(v, w, k * (1 - g)); f = V.add(f, [0, -1, 0], (o.fall ?? .5) * g * ds / .55); if (o.high) f = V.add(f, r, clamp((o.high(s, q) - h) * .55, -.6, .6) * (1 - g));
    v = V.norm(f); q = V.add(q, v, ds); s += ds; const low = min(.06 + s * .12, .35); q = sk.push(q, low * S(147, 151, q[1])); P.push(q); if (o.cut?.(q, s)) break;
  }
  // the same way in K - 1 equal steps
  const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + V.len(V.sub(P[i], P[i - 1]))); const L = D.at(-1), out = []; let j = 1; for (let k = 0; k < K; k++) { const t = L * k / (K - 1); while (j < P.length - 1 && D[j] < t) j++; out.push(V.mix(P[j - 1], P[j], clamp((t - D[j - 1]) / (D[j] - D[j - 1] || 1), 0, 1))); } return { pts: out, L };
}
// Hair that comes down on the shoulders lies on them and slides to the front or to the back until there is nothing under it: over the collar bone or the shoulder blade, over the bust. Never through.
// mid: what comes down in front of this goes to the front. gap: clothes lie in between
const shoulders = (q, slope, mid, gap) => { if (q[1] > 153) return; const d = q[2] > mid ? 1 : -1; for (let i = 0; i < 3; i++) { const y = slope(q[0], q[2]) + gap; if (q[1] >= y - .15) return; q[2] += d * .55; if (abs(q[0]) > 10.5) q[0] *= .965;      // and off the arms
    const n = slope(q[0], q[2]) + gap; if (n > q[1]) q[1] = min(n, q[1] + .5); } };
function loose(x) {
  const slope = x.tools.slope || (() => -1e3), gap = .55 + .5 * (x.tools.layers || 1);
  const { st, cfg, R, roots, B, N, head, side, vol, K, front, fringe, tuck, crown: W } = x, long = st.flow === 'part', GK = st.K, root = even(x, st.g), BIG = 48, big = root.slice(0, BIG).map((r, i) => ({ p: roots.at(r, head.pos), h: [1, 2, 3, 4, 5].map(k => { const v = sin((i + 1) * (12.9898 + 7.13 * k) + (cfg.seed || 11)) * 43758.5453; return v - floor(v); }) })), end = x.end, parting = z => mix(x.part, W[0] * .6, S(9.5, end - .5, z));
  const list = root.map(r => {
    const p = roots.at(r, B), n = V.norm(roots.at(r, N)), a = roots.at(r, head.pos), hl = edgeOf(x, r), top = S(.34, .82, min(n[1], (p[1] - C[1]) / hypot(p[0], p[1] - C[1], p[2] - C[2]) + .2)), back = S(0, -5, a[2]), ph = R() * 6.28, j = R(), layer = S(153, 173, p[1]) * (.55 + .45 * R()), e = p[0] - parting(p[2]), sg = e > 0 ? 1 : -1, tuft = long ? big.reduce((b, c) => { const d = (c.p[0] - a[0]) ** 2 + (c.p[1] - a[1]) ** 2 + (c.p[2] - a[2]) ** 2 + ((c.p[0] - parting(c.p[2])) * e < 0 && p[2] > end ? 40 : 0); return d < b[0] ? [d, c] : b; }, [1e9, null])[1].h : null; let o;
    // how close the clippers went: down to a millimetre at the lower edge, and nothing any more where the head turns towards the top
    const free = long || st.flow === 'back' ? 1 : 1 - .7 * atEar(a[1], a[2]), fade = mix(1, .05 + .95 * S(back > .5 ? 156 : 158.5, 167.5, a[1]) ** 1.3, x.fade) * free,      // free: and the scissors around the ears
       low = (st.side + (st.back - st.side) * back) * fade;
    if (st.flow === 'short') {
      const g = grain(x, a, n), curly = !!st.curl, over = S(7, 11, p[2]) * top; let L = mix(low, st.top, top) * K * (.88 + .24 * j); if (st.top > 1) L *= mix(.62, 1, S(.1, 2.4, hl)) * (curly ? 1 - .25 * over : 1 - .12 * over); L *= .35 + .65 * S(150, 156, a[1]); if (x.name === 'buzz') L = mix(low, st.top, top) * min(K, 1.6);
      // every tuft has a mind of its own: that is the texture of a crop
      const wild = (R() - .5) * (curly ? 1.5 : .95) * S(.2, 1, top + .3), c = cos(wild), s = sin(wild), b = V.cross(n, g), d = V.add(V.mul(g, c), b, s), lift = st.lift * vol * (.28 + .72 * top) * (.5 + .5 * S(.1, 1.4, hl)) * (curly ? 1 : .75 + .5 * R()) + over * (curly ? .3 : .55 * front * vol);
      o = { L: max(.12, L), v: V.norm(V.add(d, n, lift)), way: q => [0, 0, 0], high: null, hang: () => 1, pull: 0, fall: (curly ? .055 : .028) * min(1, L / 4) };
      if (!curly) { o.way = (q, r) => flat(d, r); o.hang = () => 0; o.pull = .10 + .10 * (1 - top); }
    } else if (st.flow === 'round') {
      const L = (st.side + (st.top - st.side) * top) * free * K * mix(.42, 1, S(0, 3.2, hl)) * mix(1, .35 + .65 * fade, x.fade) * (.92 + .12 * R()) * (.5 + .5 * S(150, 157, a[1])), d = V.norm(V.add(V.mul(V.norm(V.sub(p, [0, 163, 1.8])), 1.2), n, .8)); o = { L, v: V.norm(V.add(d, [0, .22, 0])), way: () => [0, 0, 0], hang: () => 1, pull: 0, fall: .012 };
    } else if (st.flow === 'swept') {
      // from the parting across the head, and down on the other side. What grows beside the parting and below the turn of the head is short. off: away from the forehead
      const far = e * side > 0, off = mix(-.55, 1.15, front), t = far ? top : top * .62, over = S(5, 10.5, p[2]); let L = mix(low, st.top * (1 + .14 * over), S(.1, .75, t)) * K * (.9 + .2 * j) * mix(.55, 1, S(.05, 2, hl)); L *= .35 + .65 * S(150, 156, a[1]);
      const g = grain(x, a, n), way = (q, r) => { const up = S(.30, .85, r[1]), d = [far ? side * 1.15 : -side * .5, -(1 - up) * 1.5, -off * S(1, 8, q[2]) * .9 - .30 * S(4, -3, q[2])]; return flat(V.mix(g, flat(d, r), S(.12, .6, t)), r); };
      o = { L: max(.15, L), v: V.norm(V.add(way(p, n), n, st.lift * vol * (.25 + .75 * t) * (.55 + .45 * S(.1, 1.6, hl)) + over * t * (.35 + .9 * front) * vol)), way, high: s => .15 + vol * t * (1.5 + 1.5 * over * (.4 + .6 * front)) * (1 - exp(-s / 1.7)) * (1 - .45 * S(4, 9, s)), hang: () => 0, pull: .22 };
    } else if (st.flow === 'back') {
      const over = S(5, 11, p[2]); let L = mix(mix(st.back, st.side, S(-3, 4, p[2])), st.top, top) * K * (.9 + .2 * j) * mix(.7, 1, S(0, 1.6, hl)); L *= mix(1, .12 + .88 * fade, x.fade * (1 - top)); const way = (q, r) => { const up = S(.2, .9, r[1]), rear = S(-.10, -.72, r[2]), d = [sign(q[0]) * .10 * (1 - up) * (1 - rear) - side * .16 * up, -.18 - 1.25 * rear - .35 * (1 - up), -1.15 * (1 - .94 * rear)]; return aroundEar(q, flat(d, r), 1); };
      o = { L: max(.2, min(L, 30)), v: V.norm(V.add(way(p, n), n, st.lift * vol * (.35 + .9 * over * top) * (.5 + .5 * S(.1, 1.4, hl)))), way, high: s => .14 + vol * (.55 + .9 * over * top) * (1 - exp(-s / 1.8)) + .028 * s, hang: q => S(154, 150, q[1]), pull: .3, cut: q => q[1] < 151.6 + .9 * j };
    } else {
      // A fringe is hair of the front of the head that is combed forwards: as a curtain it opens to both sides and ends at the cheekbones, cut straight it ends at the brows
      const bang = fringe > .02 && a[2] > 7.2 && abs(a[0]) < 5.4 && hl < 1.5 + 2.6 * min(1, fringe * 1.4) * (1 - abs(a[0]) / 9), open = 1 - S(.45, .95, fringe), off = x.part * (.25 + .75 * open), sf = a[0] > off ? 1 : -1;
      const way = bang ? (q, r) => { const up = S(.35, .9, r[1]); return flat([(.10 + 2.1 * open) * sf * (.45 + .55 * S(0, 1.2, abs(q[0] - off))), -1.05 + .62 * up, .8 * up * (1 - .6 * open) - .5 * open * (1 - up)], r); }
        : (q, r) => {
          const rear = S(end + 2.6, end - 1.6, q[2]), u = (q[0] - W[0] * .6) * .8, w = q[2] - end - 1.2, l = hypot(u, w) + .2, fz = S(-3, 4, q[2]), over = (sg === -side ? 1.3 : .4) * (1 - .9 * S(.3, .9, fringe)) * S(11, 7.5, q[2]) * S(.45, .8, r[1]), d = V.mix(V.norm([sg, 0, -over]), [u / l, 0, w / l], rear), steep = max(S(.42, .90, abs(r[0])), S(-.05, .70, -r[2]));
          // over: on top it is thrown back as well, from the side where there is more of it most of all. So it lies over the place where the parting ends, where hair goes off in all directions and left a dent.
          // Over the forehead it runs to the side, and only where the head turns does it fall. Beside the face it is drawn back a little, or a lot, and who tucks it behind the ears leads it over them
          const t = V.add(V.mul(d, 1 - .8 * steep), [0, -1, 0], .10 + 1.15 * steep); t[2] -= fz * mix(-.45, 1.35, front) * (.62 + .38 * steep) + .9 * S(.3, 1.6, q[2] - p[2]) * S(6, 9, p[2]); return tuck > .02 ? behindEar(q, flat(t, r), tuck) : flat(t, r); };
      // Layers: what grows on top is cut shorter, and shortest of all beside the face. A whole lock ends at one height, a little above or below the next
      const hem = bang ? mix(159, 165.3, S(.5, 1, fringe)) + 2.6 * open * (1 - abs(a[0] - off) / 7) + (R() - .5) * 2.2 : st.hem + (1 - K) * st.per + x.layers * (30 * S(163, 171, a[1]) * (.12 + .88 * tuft[0]) + 21 * S(4, 10, a[2]) * (.55 + .45 * tuft[1])) + (R() - .5) * (st.under ? .5 : 1.6), line = q => bang ? hem - .05 * q[0] ** 2 * (1 - open) : hem + (st.under ? -.8 * S(2, 9, q[2]) : 5.5 * S(1, 12, abs(q[0])) * S(3, -5, q[2]));
      // what lands on the neck just above that line would creep round it and never be cut: no longer than the way down and round the head. What grows below the line is tapered
      const most = bang || hem < 147 ? 99 : max(st.under ? .3 : .8, a[1] - hem + (st.under ? -.9 : .2)) + 14 * S(156, 170, a[1]);
      const mid = -.6 + 4 * (tuft[2] - .5), near = S(3.0, .3, abs(e)) * S(end - 1, end + 1.5, p[2]), crown = S(6.5, 1, hypot(p[0], p[2] - end + 2.2)) * S(168, 171, a[1]), edge = S(2.4, .2, hl) * S(4, 8, p[2]), low = S(171.5, 160, a[1]), lift = (bang ? .8 : st.lift * (1 + .4 * near)) * vol * (1 + .5 * edge);
      // hair lies on hair, and springs up from its root before it lies down: what comes from the top lies furthest out, and right beside the parting it already stands a finger's breadth high
      // A head of hair is highest over the crown and lies closer at the sides, at the forehead, and above all between crown and back: there the head turns, and hair that kept its height made a corner like that of a box.
      // v: up, w: to the front, u: to the side, of a direction out of the middle of the head
      const dome = q => { const a = q[0] - C[0], b = q[1] - C[1], c = q[2] - C[2] + 1.6, l = hypot(a, b, c) + 1e-6, u = abs(a) / l, v = b / l, w = c / l; return .74 + .6 * S(.55, 1, v) * (1 - .45 * S(.35, .85, w)) + .2 * S(-.3, -.8, w) - .25 * S(.4, .85, w) - .22 * S(.3, .75, u) * S(.2, .6, v); };
      const full = st.full * vol * (1 - .62 * low) * (.82 + .18 * j) * (1 + .15 * crown), slow = 1.9 - .8 * near, high = bang ? s => .22 + .55 * vol * sin(min(1, s / 5) * PI) ** .8 + .1 * j : (s, q) => .16 + full * dome(q) * (1 - exp(-s / slow)) + .25 * vol * edge * exp(-(((s - 3) / 2.4) ** 2));
      // at the forehead hair springs up, not forwards like the peak of a cap
      const brow = bang ? 0 : S(5.5, 9, p[2]) * S(.25, .6, n[2]), out = V.norm([n[0], n[1] + .5 * brow, n[2] * (1 - .6 * brow)]);
      o = { L: 78, still: bang ? .2 + .6 * open : 0, v: V.norm(V.add(way(p, n, 0), out, lift)), way, high, hang: bang ? () => 0 : q => S(161.5, 156, q[1]), pull: .42, fall: .55, cut: (q, s) => { shoulders(q, slope, mid, gap); return s > most || s > 3 && q[1] < line(q); } };
    }
    const d = draw(x, p, o, GK); return { r, p, n, pts: d.pts, L: d.L, ph, layer, tuft, still: o.still, side: long && p[2] > end + .6 ? o.still && o.still < .5 ? 0 : sg : 0 };
  });
  // how firmly each point stays where it was combed. Long hair near the root and where it lies on the head, in front most of all; the rest hangs free, but it knows
  // where it was laid: hair that has been brushed to the front stays there, and does not creep off the shoulder step by step
  const hold = (g, t, q) => long ? 3200 * S(.16, .03, t) + 2200 * S(157, 164, q[1]) * S(.95, .3, t) + 3000 * S(-1, 5, g.p[2]) * S(157, 164, q[1]) + 36 : (st.hold ?? 2000) * (1.6 - .8 * t);
  return { list, GK, hold, settle: long ? 70 : st.flow === 'round' ? 70 : 24 };
}
// A comb does not go through an ear. Around it the way bends upwards and then follows its edge
const aroundEar = (q, d, k) => { if (abs(q[0]) < 5.2) return d; const y = (q[1] - EAR[0]) / 4.3, z = (q[2] - EAR[1]) / 3.1, r = hypot(y, z), w = S(1.45, .95, r) * k; if (w <= 0) return d; const into = -(d[1] * y + d[2] * z) / (r + 1e-6); if (into < -.2 && r > 1) return d; const u = [0, abs(y) * .6 + .9 * S(-2.2, 1, z), z * .5 - .25]; return V.norm(V.add(V.mul(d, 1 - .75 * w), u, 1.15 * w)); };
// Tied hair from the temple has to get past the ear. Like water round a stone: lines that would have met it pass closest, the next ones a little further out, and behind it they close again. (Pushed up by a height of its
// own each, lines through the middle of the ear came out above those that only touched it, and lay there as a ridge, with what grows behind the ear shaved-looking inside.) q: a point of the way; p, T: root and tie
const past = (q, p, T, t) => {
  if (abs(q[0]) < 4.5 || p[0] * q[0] < 0) return q; const Y = 159.8, Z = 2.45, A = 3.05, W = 1.8, at = (y, z) => [(y - Y) / A, (z - Z + .27 * (y - Y)) / W], u = at(q[1], q[2]), a = at(p[1], p[2]), b = at(T[1], T[2]); let f = [b[0] - a[0], b[1] - a[1]]; const l = hypot(...f) + 1e-6; f = [f[0] / l, f[1] / l]; let n = [-f[1], f[0]]; if (n[0] < 0) n = [f[1], -f[0]];
  // only what comes from in front of it, and all of that goes over the top
  const before = S(-.25, -.9, a[0] * f[0] + a[1] * f[1]), s = u[0] * f[0] + u[1] * f[1], o = u[0] * n[0] + u[1] * n[1], e = Math.log1p(Math.exp(min(40, 5 * o))) / 5, up = e / 2 + sqrt(e * e / 4 + 1.45 / (1 + (s / 1.25) ** 2)) - o, w = up * before * S(0, .10, t) * S(3.2, 1.8, abs(s)) * S(4.5, 5.6, abs(q[0])); if (w < 1e-4) return q;
  const y = q[1] + n[0] * w * A; return [q[0], y, q[2] + n[1] * w * W - .27 * n[0] * w * A]; };
// over the top of the ear and down behind it
const behindEar = (q, d, k) => { if (abs(q[0]) < 5 || q[1] < 156) return d; const z = q[2], y = q[1], go = S(169.5, 166, y) * S(-2.4, .4, z) * k, past = S(.5, -1.2, z) * S(165.5, 162.5, y) * k; return V.norm(V.add(V.add(d, [0, .42 * S(165.2, 163.2, y), -1.7], go), [0, -.9, .15], past)); };
// tied hair: guides run over the scalp to one point; from there others fall as a tail, or everything is wound into a bun
function tied(x) {
  const { st, cfg, R, roots, B, N, sk, vol, K } = x, bun = !st.tail, GK = st.K, h = clamp(cfg.tie ?? .6, 0, 1), an = -.42 + 1.5 * h + .42 * S(.72, 1, h), dir = [0, sin(an), -cos(an)], TR = sk.r(V.mul(dir, 10), 10), T = V.add(C, dir, TR + 1.05), Nn = V.norm(V.add(dir, [0, .25, 0])), ax = [1, 0, 0], ay = V.norm(V.cross(Nn, ax)), L = bun ? 1 : st.tail * K;
  // From the root the shortest way over the head to the tie, but not through an ear. lay: how far out in the layer; slack: how loosely it was gathered
  const path = (p, r0, lay, t, om, slack = 0) => {
    const d0 = V.norm(V.sub(p, C)), so = sin(om) || 1e-3; let d = V.norm(V.add(V.mul(d0, sin((1 - t) * om) / so), dir, sin(t * om) / so)), r = sk.r(V.mul(d, 10), 10);
    { const q = V.add(C, d, r), e = past(q, p, T, t); if (e !== q) { d = V.norm(V.sub(e, C)); r = sk.r(V.mul(d, 10), 10); } }
    r += lay * S(-.02, .22, t) + 1.0 * S(.74, 1, t) + slack * sin(min(1, t * 1.06) * PI) ** .8; if (!t) r = min(r0, r) - .03; return V.add(C, d, r); };
  const list = even(x, st.g).map(r => { const p = roots.at(r, B), n = V.norm(roots.at(r, N)), om = Math.acos(clamp(V.dot(V.norm(V.sub(p, C)), dir), -1, 1)), pts = []; for (let i = 0; i < GK; i++) pts.push(path(p, V.len(V.sub(p, C)), .5, i / (GK - 1), om, .25 * vol)); return { r, p, n, pts, L: V.len(V.sub(pts[GK - 1], p)), ph: R() * 6.28, layer: 0, side: 0, fixed: true }; }), scalp = list.length;
  // A tail leaves the tie as thick as a thumb, goes on outwards for a hand's breadth and then falls, spreading
  if (!bun) for (let i = 0; i < 96; i++) { const a = i * 2.39996, r = sqrt((i + .5) / 96), pts = [], wide = st.nt && x.name === 'braid' ? .3 : 1; let p = V.add(V.add(T, ax, cos(a) * r * 1.05 * wide), ay, sin(a) * r * 1.05 * wide), v = V.norm(V.add(V.add(Nn, ax, cos(a) * r * .34 * vol * wide), ay, sin(a) * r * .30 * vol * wide)); const l = L * (x.name === 'braid' ? 1 : .86 + .14 * (1 - r) + .06 * R()); for (let k = 0; k < GK; k++) { pts.push(p); v = V.norm(V.add(v, [0, -1, 0], (.26 + .5 * k / GK) * l / 34)); p = V.add(p, v, l / (GK - 1)); } list.push({ r: null, p: pts[0], n: Nn, pts, L: l, ph: R() * 6.28, layer: .3 + .7 * r, side: 0, a, rr: r }); }
  return { list, GK, scalp, tie: { T, N: Nn, ax, ay, bun, dir, path, L }, hold: (g, t) => g.fixed ? 1e7 : 3000 * S(.2, .02, t), settle: bun ? 2 : 80 };
}
// ---------------------------------------------------------------- strands
// scissors leave ends that are not quite equal
const trimmed = (l, r) => l > .995 ? 1 : l * (.95 + .08 * r);
function strands(x, G) {
  const { head, cfg, st, B, N, roots, R, tools, vol } = x, { list, GK } = G, n0 = list.length, long = st.flow === 'part', isTied = st.flow === 'tied', round_ = st.flow === 'round', buzz = x.name === 'buzz', combed = st.flow === 'swept' || st.flow === 'back';
  // give the guides to the physics; it returns them as they hang
  if (!G.hang) {
    const rest = new Float32Array(n0 * GK * 4), g4 = new Float32Array(n0 * 4), si = new Uint8Array(n0 * 4), sw = new Float32Array(n0 * 4), stiff = 92000 * (st.stiff ?? 8) * (cfg.stiff ?? 1);
    list.forEach((g, i) => { g.pts.forEach((p, k) => { rest.set(p, (i * GK + k) * 4); rest[(i * GK + k) * 4 + 3] = G.hold(g, k / (GK - 1), p) * (g.fixed ? 1 : cfg.hold ?? 1); }); g4.set([g.L / (GK - 1), stiff, long || isTied ? .12 + (long ? 1.35 : .95) * g.layer * min(1.4, vol) : -1.2, 1], i * 4); if (g.r) { const v = g.r.v[g.r.b.indexOf(max(...g.r.b))] * 4; for (let c = 0; c < 4; c++) { si[i * 4 + c] = head.si[v + c]; sw[i * 4 + c] = head.sw[v + c] / 65535; } } else { si[i * 4] = head.joint; sw[i * 4] = 1; } });
    G.fall = (rest, g) => { tools.guides({ n: n0, K: GK, rest, lay: new Float32Array(n0 * GK), g, si, sw, settle: G.settle, support: isTied ? .5 : .86, borne: long ? [156.5, 162] : null, straight: long || isTied }); return rest; }; G.grown = rest.slice(); G.g4 = g4; G.hang = G.fall(rest, g4); G.now = G.hang; G.done = '';
  }
  // What a brush has moved stays there as if it had been sprayed: it gets the shape it was given and is held in it, close to the head more than at the
  // tips. Then it falls into place once more, so that it lies on the shoulders and not in them
  const E = cfg.brush ? Edits.read(cfg.brush, n0, GK) : null, D = cfg.brush?.d || '';
  if (D !== G.done) {
    const rest = G.grown.slice(), g = G.g4.slice(); if (E) for (let i = 0; i < n0; i++) { if (list[i].fixed) continue; let far = 0; const seg = list[i].L / (GK - 1); for (let k = 0; k < GK; k++) far = max(far, hypot(E.d[(i * GK + k) * 3], E.d[(i * GK + k) * 3 + 1], E.d[(i * GK + k) * 3 + 2])); if (far < .05) continue; g[i * 4 + 3] = -1; for (let k = 0; k < GK; k++) { const o = (i * GK + k) * 4, q = (i * GK + k) * 3, m = hypot(E.d[q], E.d[q + 1], E.d[q + 2]); for (let c = 0; c < 3; c++) rest[o + c] = G.hang[o + c] + E.d[q + c]; rest[o + 3] = max(rest[o + 3], 2200 * min(1, m / .8) * exp(-max(0, k * seg - 9) / 11)); } }
    G.now = G.fall(rest, g); G.done = D;
  }
  const P = G.now; if (long) for (let i = 0; i < n0; i++) { let at = 0; for (let k = 2; k < GK; k++) { const o = (i * GK + k) * 4; if (P[o + 1] < 149) { at = o; if (P[o + 1] < 136) break; } } list[i].fell = !at ? 0 : P[at + 2] < -2.5 ? 3 : P[at] > 0 ? 1 : 2; }       // below the shoulder, not beside the neck: some slide over it on the way
  const cutOf = (a, b, c, u, v, w) => E ? E.l[a] * u + E.l[b] * v + E.l[c] * w : 1, q = cfg.quality ?? 1, seg = min(40, round(st.seg * (x.curl > (st.curl || 0) + .15 && !st.turn ? 1.8 : 1))), K1 = seg + 1, pace = st.pace && x.curl < .15 ? st.pace : 1, dn = cfg.density ?? 1, n1 = round(st.n * dn * q), n2 = isTied ? round(st.nt * dn * q) : 0, n3 = buzz ? 0 : round((round_ ? 900 : isTied ? 2600 : 1900) * sqrt(dn) * min(1, q * 1.2) * (.45 + .55 * min(1.6, cfg.frizz ?? 1))), n = n1 + n2 + n3;
  const pos = new Float32Array(n * K1 * 4), ga = new Float32Array(n * 4), gb = new Float32Array(n * 4), gc = new Float32Array(n * 4), clear = new Float32Array(n * K1), rim = new Float32Array(n), side = new Uint8Array(n), cell = 1.7, H = new Map(), hk = (a, b, c) => (a + 60) * 65536 + b * 256 + c + 60; let made = 0;
  for (let i = 0; i < (G.scalp ?? n0); i++) { const p = list[i].p, k = hk(floor(p[0] / cell), floor(p[1] / cell), floor(p[2] / cell)); (H.get(k) || H.set(k, []).get(k)).push(i); }
  const nid = [0, 0, 0], nd = [0, 0, 0], near = (px, py, pz, sd, fell = -1) => { nd.fill(1e9); nid.fill(0); const a = floor(px / cell), b = floor(py / cell), c = floor(pz / cell); for (let r = 1; r < 6; r++) { for (let X = a - r; X <= a + r; X++) for (let Y = b - r; Y <= b + r; Y++) for (let Z = c - r; Z <= c + r; Z++) { if (r > 1 && max(abs(X - a), abs(Y - b), abs(Z - c)) < r) continue; const l = H.get(hk(X, Y, Z)); if (l) for (const i of l) { const g = list[i]; if (sd && g.side && g.side !== sd || fell >= 0 && g.fell !== fell) continue; const e = (g.p[0] - px) ** 2 + (g.p[1] - py) ** 2 + (g.p[2] - pz) ** 2; if (e < nd[0]) { nd[2] = nd[1]; nid[2] = nid[1]; nd[1] = nd[0]; nid[1] = nid[0]; nd[0] = e; nid[0] = i; } else if (e < nd[1]) { nd[2] = nd[1]; nid[2] = nid[1]; nd[1] = e; nid[1] = i; } else if (e < nd[2]) { nd[2] = e; nid[2] = i; } } } if (nd[2] < 1e8) break; } };
  // whether two guides go the same way. Where a parting ends, hair goes left, right and back, and the middle between them leads through the head
  const alike = (i, j) => { let d = 0; for (const f of [.2, .4, .7]) { const o = floor(f * GK), a = (i * GK + o) * 4, b = (j * GK + o) * 4; d = max(d, hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])); } return S(10, 5, d); };
  // small locks: every strand leans towards the path of a leader nearby
  const lead = max(1, round(n1 / (long || isTied ? 11 : 14))), LH = new Map(), lc = .5, wid = st.w / sqrt(max(.35, dn * q)) * (cfg.thick ?? 1), clump0 = min(.95, st.clump * (cfg.clump ?? 1)), frizz = cfg.frizz ?? 1, rate = x.curl ? (st.turn || 1.15) : 0, W = x.crown; let miss = 0;
  // how likely a hair grows this far above the line: full within a centimetre at the forehead, more slowly at temples and nape
  const bare = st.under ? st.hem + (1 - x.K) * st.per : 0;      // what grows below the line of a bob is clipped
  const grows = (hl, a) => { if (bare && a[1] < bare + .6 + .6 * R() && a[2] < 2.5) return 0; const soft = a[1] < 156 ? 1.9 : a[1] < 166.5 && a[2] > 2 ? 1.25 : .85; return S(-.30, soft, hl + (R() - .5) * .35); };
  for (let i = 0; i < n1; i++) {
    const rt = roots.pick(R), p = roots.at(rt, B), nn = V.norm(roots.at(rt, N)), a = roots.at(rt, head.pos), hl = edgeOf(x, rt);
    if (grows(hl, a) < R()) { if (++miss < n * 4) i--; continue; }
    // a parting is a line, not a gap: hair from both sides leans over it
    const pz = mix(x.part, W[0] * .6, S(9.5, x.end - .5, p[2])), toPart = p[0] - pz; if ((long || st.flow === 'swept') && p[1] > 167.5 && p[2] > x.end) { const pull = S(1.3, .15, abs(toPart)) * .5; p[0] -= toPart * pull * (.3 + .5 * R()); }
    rim[i] = S(1.3, .2, hl); if (isTied) { overScalp(x, G, i, p, nn, a, hl); made++; continue; }
    const sd = long && p[2] > x.end + .6 ? sign(toPart + (R() - .5) * .35) || 1 : 0;
    // where a fringe meets the hair beside and behind it, hairs of both stand between each other, or a line of scalp would show
    const fuzz = x.fringe > .02 && a[2] > 3.5 ? 1.7 * (R() - .5) : 0, px = p[0] + fuzz, pw = p[2] + fuzz * (R() < .5 ? 1 : -1);
    near(px, p[1], pw, sd); if (long) near(px, p[1], pw, sd, list[nid[0]].fell); for (const k of [1, 2]) if (nd[k] > 1e8) nid[k] = nid[0]; let w0 = 1 / (nd[0] + .05), w1 = nd[1] < 1e8 ? 1 / (nd[1] + .05) : 0, w2 = nd[2] < 1e8 ? 1 / (nd[2] + .05) : 0; if (long) { w1 *= alike(nid[0], nid[1]); w2 *= alike(nid[0], nid[2]); }
    { const s = w0 + w1 + w2; w0 /= s; w1 /= s; w2 /= s; } const a0 = nid[0], a1 = nid[1], a2 = nid[2], g = list[a0];
    const isLead = i < lead, stray = !isLead && !buzz && R() < (long ? .03 : round_ ? .03 : combed ? .045 : .07) * frizz, fresh = !isLead && !stray && long && R() < .05, len = (stray ? (long ? .55 + R() * .42 : .75 + R() * .45) : fresh ? .35 + .55 * R() : long ? .955 + R() * .055 : round_ ? .86 + .16 * R() : combed ? .80 + R() * .22 : .74 + R() * .30) * (hl < .5 && !buzz ? mix(.45 + .55 * R(), 1, S(-.1, .7, hl)) : 1) * trimmed(cutOf(a0, a1, a2, w0, w1, w2), R()), lock = isLead ? .55 + .4 * R() : (long ? .42 + .46 * R() : .5 + .45 * R()) * (stray ? .4 : 1), ph = g.ph + (R() - .5) * (x.curl > .04 ? .9 : 1.3), fr = (.8 + R() * .9) * (long ? .5 : 1), amp = x.wave * (stray ? 1.9 : 1), clump = clump0 * (long || combed ? 1 : .35 + .65 * S(.3, .75, nn[1])) * (stray ? .25 : 1), j0 = R() - .5, j1 = R() - .5, j2 = R() - .5, cr = (.75 + .5 * R()) * (stray ? 1.35 : 1), th = (R() - .5) * (long ? 1.15 : .3) * (buzz ? 0 : 1) * (stray ? 1.8 : 1);
    let ld = -1, lb = lc * lc; if (!isLead && !stray) { const a = floor(p[0] / lc), b = floor(p[1] / lc), c = floor(p[2] / lc); for (let X = a - 1; X <= a + 1; X++) for (let Y = b - 1; Y <= b + 1; Y++) for (let Z = c - 1; Z <= c + 1; Z++) for (const m of LH.get(hk(X, Y, Z)) || []) { const e = (pos[m * K1 * 4] - p[0]) ** 2 + (pos[m * K1 * 4 + 1] - p[1]) ** 2 + (pos[m * K1 * 4 + 2] - p[2]) ** 2; if (e < lb && (!sd || gc[m * 4 + 2] === sd) && side[m] === (g.fell || 0) && (!long || sd || alike(ga[m * 4], a0) > .5)) { lb = e; ld = m; } } } side[i] = g.fell || 0;
    const G0 = a0 * GK * 4, G1 = a1 * GK * 4, G2 = a2 * GK * 4, L = g.L * len, mc = (stray ? 0 : .35 + .5 * R()) * (buzz ? 0 : 1) * min(1.2, cfg.clump ?? 1);
    // Waves lie in each other like spoons: neighbours swing together, a lock only a little ahead of the next. They begin where the hair leaves the head
    const h = g.tuft, bd = st.bend, wl = bd && bd[1] * (.84 + .32 * h[2]), wa = bd && !g.still ? bd[0] * (.7 + .6 * h[3]) * (.9 + .2 * R()) * min(1.5, cfg.wave ?? 1) : 0, wp = bd && .95 + bd[2] * 2 * (h[4] - .5) + .16 * sin(g.ph) + (R() - .5) * .16, hand = bd && (h[2] * 7 % 1 > .5 ? .45 : -.45), fl = bd ? (g.still ? .5 * g.still : 1) * st.flick * (.6 + .8 * h[1]) * (.8 + .4 * R()) * min(1.5, cfg.wave ?? 1) : 0, LE = fresh || stray ? L : g.L, fs = fresh || stray ? .1 : 1;
    for (let k = 0; k <= seg; k++) {
      const t = (k / seg) ** pace, u = min(GK - 1.0001, t * len * (GK - 1)), a = floor(u), f = u - a, c = lock * S(.12, .7, t), v0 = w0 * (1 - c) + c, v1 = w1 * (1 - c), v2 = w2 * (1 - c), o = (i * K1 + k) * 4; let X = 0, Y = 0, Z = 0, dx = 0, dy = 0, dz = 0;
      // a smooth curve through the points of each guide: they are up to three centimetres apart, and where hair turns over the crown straight pieces between them show as corners
      const f2 = f * f, f3 = f2 * f, e0 = (f3 - 2 * f2 + f) / 2, e1 = 3 * f2 - 2 * f3, e3 = (f3 - f2) / 2, before = a ? 4 : 0, after = a < GK - 2 ? 8 : 4;
      for (let m = 0; m < 3; m++) { const b = (m ? m === 1 ? G1 : G2 : G0) + a * 4, w = m ? m === 1 ? v1 : v2 : v0, at = c => { const A = P[b + c], B = P[b + 4 + c]; return A + (B - A) * e1 + (B - P[b - before + c]) * e0 + (P[b + after + c] - A) * e3; }; X += w * at(0); Y += w * at(1); Z += w * at(2); dx += w * (P[b + 4] - P[b]); dy += w * (P[b + 5] - P[b + 1]); dz += w * (P[b + 6] - P[b + 2]); }
      // the strand's own place within its lock: wide at the scalp, drawn together towards the tip
      const bx = P[G0] * v0 + P[G1] * v1 + P[G2] * v2, by = P[G0 + 1] * v0 + P[G1 + 1] * v1 + P[G2 + 1] * v2, bz = P[G0 + 2] * v0 + P[G1 + 2] * v1 + P[G2 + 2] * v2, e = 1 - clump * (.60 * S(.06, .75, t) + .34 * S(.74, 1, t)); X += (p[0] - bx) * e; Y += (p[1] - by) * e; Z += (p[2] - bz) * e;
      const l = L * t, am = amp * min(1, l * .25); X += sin(l * fr + ph) * am + j0 * am * 1.5 * t; Y += cos(l * fr * .8 + ph * 1.7) * am * .5 + j1 * am * t; Z += sin(l * fr * 1.1 + ph * 2.3) * am + j2 * am * 1.5 * t;
      // out: away from the middle of the head, level. A lock is as thick as it is wide, not a strip
      const ol = hypot(X, Z - 1.5) + 1e-6, ox = X / ol, oz = (Z - 1.5) / ol, thick = th * min(1, l * .35) * (1 - .5 * S(.7, 1, t)); X += ox * thick; Z += oz * thick;
      if (bd && l > 2) {
        // Counted from the tip: there it turns outwards, away from the face in front and away from the spine behind, and half a wave further up it comes back in. Where hair lies on the head it is nearly straight
        const d = max(0, LE - l), sg = X < 0 ? -1 : 1, bk = mix(-1, 1, S(-9.5, -4, Z)) * sg, fx = .62 * ox + .78 * oz * bk, fz = .62 * oz - .78 * ox * bk, gx = .78 * ox - .62 * oz * bk, gz = .78 * oz + .62 * ox * bk, A = wa * (.10 * S(3, 8, l) + .90 * S(165, 154, Y)) * (.72 + .45 * S(.35, 1, t)), fi = 6.283 * d / wl + wp, a = (cos(fi) + .38) * A, b = sin(fi) * A * hand, e = S(8.5, 0, d) ** 2 * fl * fs * S(4, 14, l);
        X += fx * (a + e) + gx * b; Z += fz * (a + e) + gz * b; Y += .30 * e; }
      if (x.curl > .02) { const w = l * min(rate, 6.283 * seg / (6.5 * L)) + ph, r = x.curl * cr * (long || combed ? 1.5 : .62) * (long ? S(.5, 9, l) : min(1, l * .9)); const il = 1 / (hypot(dx, dy, dz) + 1e-6), tx = dx * il, ty = dy * il, tz = dz * il, cx = cos(w) * r, cy = sin(w) * r; let ux = ty * oz, uy = tz * ox - tx * oz, uz = -ty * ox; const ul = hypot(ux, uy, uz); if (ul < .2) { ux = tz; uy = 0; uz = -tx; } const uk = 1 / (hypot(ux, uy, uz) + 1e-6); ux *= uk; uy *= uk; uz *= uk; X += ux * cx + (uy * tz - uz * ty) * cy; Y += uy * cx + (uz * tx - ux * tz) * cy; Z += uz * cx + (ux * ty - uy * tx) * cy; }
      if (st.under) { const r = st.under * S(-4.2, 0, l - L) ** 1.5 * 1.7; X -= ox * r; Z -= oz * r; Y += r * .35; }      // the ends of a bob turn in
      if (ld >= 0) { const m = (ld * K1 + k) * 4, s = mc * S(.10, .85, t) * (fresh ? .4 : 1); X += (pos[m] + (p[0] - pos[ld * K1 * 4]) * (1 - .6 * s) - X) * s; Y += (pos[m + 1] + (p[1] - pos[ld * K1 * 4 + 1]) * (1 - .6 * s) - Y) * s; Z += (pos[m + 2] + (p[2] - pos[ld * K1 * 4 + 2]) * (1 - .6 * s) - Z) * s; }
      if (!k) { X = p[0] - nn[0] * .05; Y = p[1] - nn[1] * .05; Z = p[2] - nn[2] * .05; } pos[o] = X; pos[o + 1] = Y; pos[o + 2] = Z; clear[i * K1 + k] = k ? .03 + .02 * min(k, 6) * (long ? 1.5 : 1) : -9;
    }
    const w = wid * (stray ? .45 : .7 + .6 * R()) * (.25 + .75 * S(-.1, 1.2, hl)) * (long || combed ? 1 : .55 + .45 * S(.35, .7, nn[1])); ga.set([a0, a1, a2, lock], i * 4); gb.set([w0, w1, w2, len * (GK - 1) / seg], i * 4); gc.set([w, R() * .999 + (stray ? 1 : 0), sd, g.L / (GK - 1)], i * 4); if (isLead) { const k = hk(floor(p[0] / lc), floor(p[1] / lc), floor(p[2] / lc)); (LH.get(k) || LH.set(k, []).get(k)).push(i); } made++;
  }
  if (n2) (G.tie.bun ? wound : x.name === 'braid' ? braided : tail)(x, G, n1, n2); if (n3) down(x, n1 + n2, n3);
  // Short, fine, single hairs along the whole edge of the scalp. They grow the way hair grows there and bend as they like; the comb has missed them
  function down(x, at, cnt) {
    let miss = 0; for (let j = 0; j < cnt; j++) {
      const i = at + j, rt = roots.pick(R), hl = edgeOf(x, rt); if (hl > .9 || hl < -.55 || R() > S(1, .1, hl) * .85 + .15) { if (++miss < cnt * 60) j--; continue; } const p = roots.at(rt, B), nn = V.norm(roots.at(rt, N)), a = roots.at(rt, head.pos), nape = a[1] < 156.5 && a[2] < 2, temple = a[2] > 2.5 && a[1] < 167.5; let d = grain(x, a, nn);
      if (isTied) d = V.norm(V.add(V.mul(d, nape ? .6 : .35), flat(V.sub(G.tie.T, p), nn), nape ? .35 : .75)); else if (combed || long) d = flat(V.add(d, [nape ? 0 : sign(a[0]) * .55, -.1, nape ? 0 : -1.0 * x.front]), nn); const b = V.cross(nn, d), yaw = (R() - .5) * (nape ? 1.3 : 1.1), v0 = V.norm(V.add(V.add(V.mul(d, cos(yaw)), b, sin(yaw)), nn, .16 + .3 * R())), bend = (R() - .5) * (temple ? 1.5 : 1.1), L = (nape ? (st.under ? .25 + .35 * R() : .9 + 2.6 * R()) : temple ? .7 + 2.1 * R() : .6 + 1.9 * R() ** 1.4) * (round_ ? .7 : 1) * mix(1, .35, x.fade * (temple || nape ? 1 : .3)) * mix(.7, 1, S(-.4, .3, hl)); near(p[0], p[1], p[2], 0); let v = v0, c = p; const ds = L / seg;
      for (let k = 0; k <= seg; k++) { if (k) { v = V.norm(V.add(V.add(v, b, bend * ds * .55), nn, -ds * (.20 + .1 * L))); v = V.add(v, [0, -1, 0], .05 * ds); c = V.add(c, v, ds); } pos.set(k ? c : V.add(p, nn, -.03), (i * K1 + k) * 4); clear[i * K1 + k] = k ? .02 + .01 * min(k, 5) : -9; }
      const g = list[nid[0]]; ga.set([nid[0], nid[1], nid[2], 0], i * 4); gb.set([.4, .3, .3, min(1, L / g.L) * (GK - 1) / seg], i * 4); gc.set([wid * .2, 1 + R() * .999, 0, L / (min(1, L / g.L) * (GK - 1))], i * 4); rim[i] = .5; made++; } }
  // over the head to the tie: in tracks, as the teeth of a comb leave them
  function overScalp(x, G, i, p, nn, a, hl) {
    const { path, dir, ax, ay, T, N: N0 } = G.tie, om = Math.acos(clamp(V.dot(V.norm(V.sub(p, C)), dir), -1, 1)), r0 = V.len(V.sub(p, C)), d0 = V.norm(V.sub(p, C)), u = V.norm(V.add(d0, dir, -V.dot(d0, dir))), lane0 = Math.atan2(V.dot(u, ax), V.dot(u, ay)) * 14, lane = lane0 + .42 * sin(lane0 * 1.37) + .30 * sin(lane0 * 2.9 + 1), track = round(lane + .7 * sin(om * 4 + lane)), h = sin(track * 12.9898) * 43758.5453, h1 = h - floor(h), g2 = sin(track * 78.233) * 24634.6345, h2 = g2 - floor(g2), short = R() < .014 * frizz, cut = short ? .25 + .3 * R() : 1;
    const inLane = lane - track, ridge = .17 * cos(inLane * PI) + .10 * (h1 - .5), ly = (.20 + .50 * R() ** .7) * (.55 + .6 * vol), slack = vol * (.16 + .20 * h2), loose = short || R() < .012 * frizz ? .25 + R() * .4 : 0, kx = (h1 - .5) * 1.7, ky = (h2 - .5) * 1.7; near(p[0], p[1], p[2], 0);
    for (let k = 0; k <= seg; k++) { const far = k / seg * cut * (short ? 1 : 1.24), t = min(1, far), in_ = max(0, far - 1) * 7; let e = path(p, r0, ly + ridge * S(.02, .2, t) * (1 - .5 * S(.7, 1, t)), t, om, slack); const d = V.norm(V.sub(e, C)), up = short ? 1.5 * (k / seg) ** 1.5 : sin(min(1, t * 1.1) * PI) * .7, wv = sin(t * om * 9 + lane * .8) * .035 * S(0, .2, t); if (k) { e = V.add(e, d, loose * up + wv); e = V.add(V.add(V.add(e, ax, kx * S(.55, 1, t) * .8), ay, ky * S(.55, 1, t) * .8), N0, in_); } pos.set(e, (i * K1 + k) * 4); clear[i * K1 + k] = k ? .04 : -9; }
    ga.set([nid[0], nid[1], nid[2], 0], i * 4); gb.set([.4, .3, .3, cut * (GK - 1) / seg], i * 4); gc.set([wid * (loose ? .35 : .6 + .6 * R()) * (.25 + .75 * S(-.1, 1.2, hl)), R() * .999 + (loose ? 1 : 0), 0, list[nid[0]].L / (GK - 1)], i * 4); }
  // Each hair of a bun hangs on the tip of some guide, at the tie, and takes its colour from there: that is what a pace of next to nothing stands for. Its real length it needs all the same: hairs fade in at their root, and
  // without a length all of a hair is root
  function atTie(i, thin = 1, alone = 0) { let len = 0; for (let o = i * K1 * 4, e = o + seg * 4; o < e; o += 4) len += hypot(pos[o + 4] - pos[o], pos[o + 5] - pos[o + 1], pos[o + 6] - pos[o + 2]); const gi = floor(R() * list.length); ga.set([gi, gi, gi, 0], i * 4); gb.set([1, 0, 0, 1e-4], i * 4); gc.set([wid * (.7 + .6 * R()) * thin, R() * .999 + alone, 0, len / (seg * 1e-4)], i * 4); for (let k = 0; k <= seg; k++) clear[i * K1 + k] = -9; made++; }
  function wound(x, G, at, cnt) { // a rope of hair, twisted in itself, lies in turns around the axis, each on the one before, and its end goes into the middle. Every fifth hair is wound further in, so that nobody looks through the bun
    const { T, N: Nn, ax, ay } = G.tie, loose = st.ends || 0, size = (.72 + .32 * vol) * (.85 + .2 * x.K) * (loose ? .74 : 1), RB = 3.15 * size, BC = V.add(T, Nn, .55 * size), ropes = [0, 1, 2].map(i => ({ a: i * 2.1 + R(), tilt: (.16 + .2 * R()) * (loose ? 2.1 : 1), ph: R() * 6.28 })), tufts = [0, 1, 2, 3, 4].map(i => ({ a: -2.4 + i * 1.1 + R() * .9, l: 1.6 + 2.8 * R() }));
    for (let j = 0; j < cnt; j++) { const i = at + j, core = j % 5 === 4;
      // what was too short to be wound in stays out: a few tufts at the rim that bend down and away
      if (R() < loose) { const o = tufts[j % 5], a = o.a + (R() - .5) * 1.1 * R(), ca = cos(a), sa = sin(a), q = R(), l = o.l * (.75 + .35 * R()) * (.6 + .5 * x.K); let p = V.add(V.add(V.add(BC, ax, ca * RB * .55), ay, sa * RB * .55), Nn, (.1 + 1.1 * q) * size), v = V.norm(V.add(V.add(V.mul(ax, ca), ay, sa), Nn, .45 + .5 * (R() - .3))); for (let k = 0; k <= seg; k++) { pos.set(p, (i * K1 + k) * 4); v = V.norm(V.add(v, [0, -1, 0], .9 / seg)); p = V.add(p, v, (l + RB * .45) / seg); } atTie(i, .8, 0); continue; }
      const base = core && j % 10 === 9, o = ropes[j % 3], rr = sqrt(R()), th = R() * 6.28, free = !core && R() < .014 * frizz ? .5 + 1.3 * R() : 0, from = core ? 0 : free ? R() * .6 : R() * .34, span = free ? .10 + .14 * R() : .45 + .5 * R(), lean_ = R() - .4, thick = (base ? .32 : core ? 1.5 : 1.12) * size;
      for (let k = 0; k <= seg; k++) { const t = k / seg, s = clamp(from + span * t, 0, 1), a = o.a + s * (base ? 7 : 15.5), out = base ? RB * (.35 + .62 * rr) : core ? RB * .45 * rr : (RB - thick * .8) * (1 - .58 * S(.35, 1, s)), up = (base ? -.35 : core ? .9 : .35 + 2.25 * S(.15, 1, s)) * size + o.tilt * sin(a + o.ph) * size, tw = th + s * 20, cx = cos(a), cy = sin(a), dr = cos(tw) * rr * thick + free * t ** 1.7, dn = sin(tw) * rr * thick * .82 + free * lean_ * t ** 1.7; pos.set(V.add(V.add(V.add(BC, ax, cx * (out + dr)), ay, cy * (out + dr)), Nn, up + dn), (i * K1 + k) * 4); }
      atTie(i, free ? .4 : 1, free ? 1 : 0); } }
  // the tail's guides around a place in its cross-section: which three, and how much of each
  function between(tg, a, r) { const id = tg.map((g, m) => [(cos(g.a) * g.rr - cos(a) * r) ** 2 + (sin(g.a) * g.rr - sin(a) * r) ** 2, m]).sort((p, q) => p[0] - q[0]).slice(0, 3), w = id.map(q => 1 / (q[0] + .01)), s = w[0] + w[1] + w[2]; return [id.map(q => q[1]), w.map(q => q / s)]; }
  function tail(x, G, at, cnt) { const L0 = G.tie.L, s0 = G.scalp, tg = list.slice(s0);
    for (let j = 0; j < cnt; j++) { const i = at + j, a = R() * 6.28, r = sqrt(R()), stray = R() < .03 * frizz, len = (R() < .16 ? .45 + .5 * R() : .93 + .09 * R()) * (1 - .05 * r), lockOf = floor(a * 2.9) + 20 * floor(r * 2.4), ph = lockOf * 1.7, [id, Wt] = between(tg, a, r), len_ = len * trimmed(E ? id.reduce((s, m, c) => s + Wt[c] * E.l[s0 + m], 0) : 1, R()), jx = R() - .5, jz = R() - .5, ca = cos(a), sa = sin(a);
      for (let k = 0; k <= seg; k++) { const t = k / seg, u = min(GK - 1.0001, t * len_ * (GK - 1)), b = floor(u), f = u - b; let p = [0, 0, 0]; id.forEach((m, c) => { const o = ((s0 + m) * GK + b) * 4; for (let e = 0; e < 3; e++) p[e] += Wt[c] * (P[o + e] + (P[o + 4 + e] - P[o + e]) * f); });
        // just behind the tie it swells, then it is drawn together into locks
        const l = L0 * t * len_, full = .75 * vol * S(0, .22, t) * (1 - .55 * S(.5, 1, t)) * r, o = .5 * S(0, .2, t) * (1 - .7 * S(.45, 1, t)); p[0] += ca * full + cos(ph + a * 3) * o + jx * (stray ? 1.6 * t : .3) + sin(l * .5 + ph) * x.wave * S(1, 8, l); p[2] += sa * full + sin(ph + a * 3) * o + jz * (stray ? 1.6 * t : .3) + cos(l * .45 + ph) * x.wave * S(1, 8, l); if (x.curl > .04) { const w = l * min(1.15, 6.283 * seg / (6.5 * L0 * len_)) + ph, c = x.curl * .9 * S(.5, 8, l); p[0] += cos(w) * c; p[2] += sin(w) * c; } pos.set(p, (i * K1 + k) * 4); clear[i * K1 + k] = .1; }
      ga.set([s0 + id[0], s0 + id[1], s0 + id[2], 0], i * 4); gb.set([...Wt, len_ * (GK - 1) / seg], i * 4); gc.set([wid * (stray ? .4 : .7 + .6 * R()), R() * .999 + (stray ? 1 : 0), 0, L0 / (GK - 1)], i * 4); made++; } }
  function braided(x, G, at, cnt) { // three strands that take turns in going over the middle one. Every hair keeps to its strand
    const L0 = G.tie.L, s0 = G.scalp, tg = list.slice(s0), size = (.7 + .35 * vol), pitch = 6.6 * size, end = .87; for (let j = 0; j < cnt; j++) { const i = at + j, s = j % 3, a = R() * 6.28, r = sqrt(R()), stray = R() < .05 * frizz, len_ = (stray ? .3 + .6 * R() : R() < .2 ? .8 + .1 * R() : .95 + .07 * R()) * trimmed(E ? E.l[s0] : 1, R()), m = [0, 1, 2], from = R() < .3 ? 0 : 0, jx = R() - .5, jz = R() - .5;
      for (let k = 0; k <= seg; k++) { const t = k / seg, u = min(GK - 1.0001, t * len_ * (GK - 1)), b = floor(u), f = u - b, g = t * len_, l = L0 * g, taper = (1 - .42 * g) * size, open = S(end, 1, g), fi = 6.283 * (l / pitch + s / 3), A = 1.42 * taper * S(0, .05, g) * (1 - open), Bz = .78 * taper * S(0, .05, g) * (1 - open), q = [0, 0, 0], d = [0, 0, 0]; for (const c of m) { const o = ((s0 + c) * GK + b) * 4; for (let e = 0; e < 3; e++) { q[e] += (P[o + e] + (P[o + 4 + e] - P[o + e]) * f) / 3; d[e] += (P[o + 4 + e] - P[o + e]) / 3; } }
        const T_ = V.norm(d), X_ = V.norm(V.add([1, 0, 0], T_, -T_[0])), Z_ = V.cross(X_, T_), tube = (1.02 * taper * (1 - .25 * abs(cos(fi)))) * r, cx = A * sin(fi) + cos(a + l * .12) * tube * .95 + (stray ? jx * 1.6 * t : 0) + open * jx * 1.9, cz = Bz * sin(2 * fi) + sin(a + l * .12) * tube * .8 + (stray ? jz * 1.3 * t : 0) + open * jz * 1.3; for (let e = 0; e < 3; e++) q[e] += X_[e] * cx + Z_[e] * cz; pos.set(q, (i * K1 + k) * 4); clear[i * K1 + k] = .1; }
      ga.set([s0, s0 + 1, s0 + 2, 0], i * 4); gb.set([1 / 3, 1 / 3, 1 / 3, len_ * (GK - 1) / seg], i * 4); gc.set([wid * (stray ? .4 : .7 + .6 * R()), R() * .999 + (stray ? 1 : 0), 0, L0 / (GK - 1)], i * 4); made++; } }
  // off the head and the shoulders, then the light that finds its way in. Along the hairline strands begin as fine as single hairs
  const was = long ? pos.slice() : null; tools.lift(pos, clear, n * K1);
  // what had to be lifted out of a neck or a shoulder, point by point, has corners there. Hair goes over in a curve
  if (was) { const up = new Float32Array(K1 + 1); for (let i = 0; i < n; i++) { let any = 0; for (let k = 0; k <= seg; k++) { const o = (i * K1 + k) * 4; any = max(any, up[k] = min(1, 2.5 * hypot(pos[o] - was[o], pos[o + 1] - was[o + 1], pos[o + 2] - was[o + 2]))); } if (any < .1) continue; up[K1] = 0;
    for (let it = 0; it < 5; it++) for (let k = 2; k <= seg; k++) { const w = .55 * max(up[k - 1], up[k], up[k + 1]), o = (i * K1 + k) * 4; if (w < .02) continue; for (let c = 0; c < 3; c++) pos[o + c] += w * ((k < seg ? (pos[o - 4 + c] + pos[o + 4 + c]) / 2 : 2 * pos[o - 4 + c] - pos[o - 8 + c]) - pos[o + c]) * (k < seg ? 1 : .5); } } }
  for (let i = 0; i < n; i++) for (let k = 0; k <= seg; k++) { const t = (k / seg) ** pace, l = pace > 1 ? t * seg * gb[i * 4 + 3] * gc[i * 4 + 3] : 9; pos[(i * K1 + k) * 4 + 3] = gc[i * 4] * (1 - .35 * t) * (l < 4 ? 1 - rim[i] * .94 * (1 - l / 4) : k < 2 && pace === 1 ? 1 - rim[i] * (k ? .3 : .94) : 1); } const open = tools.shade(pos, n, K1, .0099 * st.hairs / st.w);      // what the hairs of a ribbon really cover
  // in a random order, so that any first part of the list is an even thinning of the whole
  const ord = Uint32Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = floor(R() * (i + 1)), t = ord[i]; ord[i] = ord[j]; ord[j] = t; } const shuffled = (A, k) => { const O = new A.constructor(A.length); for (let i = 0; i < n; i++) O.set(A.subarray(ord[i] * k, ord[i] * k + k), i * k); return O; };
  return { style: x.cfg.style, n, seg, pace, hairs: st.hairs, w: wid, guides: n0, GK, pos: shuffled(pos, K1 * 4), open: shuffled(open, K1 * 4), ga: shuffled(ga, 4), gb: shuffled(gb, 4), gc: shuffled(gc, 4), tie: G.tie && { T: G.tie.T, N: G.tie.N, ax: G.tie.ax, ay: G.tie.ay, bun: G.tie.bun }, still: st.hold >= 1e6, plan: G,
    // for the brushes: where every guide hangs, how long it is, whether it may be moved, and what had been moved and cut when the strands were laid
    hang: P.slice(), lengths: Float32Array.from(list, g => g.L), free: Uint8Array.from(list, g => g.fixed ? 0 : 1), baked: E?.d || null, left: E?.l || null };
}
