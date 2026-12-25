// What makes a garment look bought instead of sketched: pockets, yokes, flies and plackets as lines on the flat pieces (detail.js turns them into a
// map for the material), and buttons, rivets, eyelets, zips and cords as small solid things that ride on the cloth (solid.js).
// Everything is measured from the finished outline, so it follows the person's size and every change to the pattern.
import { trace, lengthOf } from './mesh.js';
const { min, max, abs, hypot } = Math, mix = (a, b, t) => a + (b - a) * t;
const edge = (p, id) => p.edges.find(e => e.id === id), flipX = P => P.map(([x, y]) => [-x, y]);
// where the edges with these names cross the height y
const xAt = (p, ids, y) => { for (const id of ids) { const e = edge(p, id); if (!e) continue; const T = trace(e, 30); for (let i = 1; i < T.length; i++) if ((T[i - 1][1] - y) * (T[i][1] - y) <= 0 && T[i][1] !== T[i - 1][1]) return mix(T[i - 1][0], T[i][0], (y - T[i - 1][1]) / (T[i][1] - T[i - 1][1])); } return edge(p, ids[0])?.to[0] ?? 0; };
// a rounded polyline through a few points (Catmull-Rom)
const smooth = (P, n = 6) => { const o = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n; o.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } } o.push(P.at(-1)); return o; };
// a rectangle with rounded lower corners
const pouch = (x0, x1, y0, y1, r = 1.2) => { const o = [[x0, y1]]; for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; o.push([x0 + r - r * Math.cos(a), y0 + r - r * Math.sin(a)]); } for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; o.push([x1 - r + r * Math.sin(a), y0 + r - r * Math.cos(a)]); } o.push([x1, y1]); return o; };
class Work {
  constructor(by) { this.by = by; this.lines = []; this.studs = []; this.zips = []; }
  put(p, k, P) { if (this.by[p]) this.lines.push({ p, k, P }); return this; }
  // the same on the left and on the right half. s: the name without its side
  both(s, k, P) { return this.put(s + 'L', k, P).put(s + 'R', k, flipX(P)); }
  stud(p, k, x, y, r, turn = 0) { if (this.by[p]) this.studs.push({ p, k, x, y, r, turn }); return this; }
  studs2(s, k, x, y, r) { return this.stud(s + 'L', k, x, y, r).stud(s + 'R', k, -x, y, r); }
}
// how a pair of trousers is finished. cut: five pockets, sewn with thick thread and rivets; else slanted pockets and welts
function trousers(by, five) {
  const w = new Work(by), F = by.frontL, B = by.backL, Wf = edge(F, 'waist').from[0], Wb = edge(B, 'waist').from[0], up = edge(B, 'waist').to[1], side = (p, y) => xAt(p, ['side', 'sideK'], y), bf = edge(by.bandF, 'top') || by.bandF.edges.find(e => e.kind === 'waist'), len = abs(bf.from[0] - bf.to[0]), bh = max(bf.from[1], bf.to[1]);
  const fly = [[3.7, .4], [3.7, -12.4], [3.2, -15.1], [1.9, -17], [-.4, -18]]; w.put('frontL', 'stitch', smooth(fly)); if (five) w.put('frontL', 'stitch', smooth(fly.map(([x, y], i) => [x - .65, y + (i > 1 ? .5 : 0)]))); w.stud('bandF', five ? 'metal' : 'button', len / 2 + .4, bh / 2, five ? .85 : .75);
  if (five) {
    const s = side(F, -8.2), P = smooth([[Wf - 10.4, .3], [Wf - 10.1, -3.2], [Wf - 8.5, -5.9], [Wf - 5.4, -7.6], [s + .6, -8.3]]); w.both('front', 'slit', P); w.both('front', 'stitch', P.map(([x, y]) => [x - .28, y - .32])); w.both('front', 'stitch', P.map(([x, y]) => [x - .72, y - .84])); w.studs2('front', 'rivet', Wf - 11.4, -1.1, .42); w.studs2('front', 'rivet', s - 1.1, -9.4, .42);
    w.both('back', 'seam', smooth([[-1, up - 8.8], [Wb * .5, -6.2], [side(B, -4.6) + .6, -4.6]])); const m = Wb * .53, t = -10.6; w.both('back', 'patch', [[m - 7.3, t], [m - 6.5, t - 12.4], [m, t - 15], [m + 6.5, t - 12.4], [m + 7.3, t]]); w.both('back', 'stitch', [[m - 7, t - 1.4], [m + 7, t - 1.4]]);
    for (const d of [0, -.65]) w.both('back', 'stitch', smooth([[m - 6.7, t - 5.2 + d], [m - 3.4, t - 6.3 + d], [m, t - 8.2 + d], [m + 3.4, t - 6.3 + d], [m + 6.7, t - 5.2 + d]]));
  } else {
    const s = side(F, -16.4), a = [Wf - 4.4, .3], b = [s + .2, -16.4]; w.both('front', 'slit', [a, b]); w.both('front', 'stitch', [[a[0] - .75, a[1]], [b[0] - .75, b[1] - .3]]); const m = Wb * .53; w.both('back', 'seam', [[m, .3], [m, -7.4]]); w.both('back', 'patch', [[m - 6.6, -8.6], [m - 6.6, -9.9], [m + 6.6, -9.9], [m + 6.6, -8.6]]); w.both('back', 'slit', [[m - 6.5, -9.25], [m + 6.5, -9.25]]); w.studs2('back', 'button', m, -11.4, .55);
  }
  for (const [p, at] of [['bandF', [-.5, .5]], ['bandB', [-.62, 0, .62]]]) for (const t of at) { const c = len / 2 + t * Wf, r = five ? .62 : .5; w.put(p, 'patch', [[c - r, .1], [c - r, bh - .1], [c + r, bh - .1], [c + r, .1]]); } return w;
}
const spread = (a, b, n) => Array.from({ length: n }, (_, i) => mix(a, b, n > 1 ? i / (n - 1) : 0));
// a button on one side of the opening, its hole on the other
const fasten = (w, k, x, ys, r, hole = 1) => ys.forEach(y => { w.stud('frontR', k, -x, y, r); w.put('frontL', 'slit', [[x - r * 1.05 * hole, y], [x + r * 1.05 * hole, y]]); });
const hood = (w, k = 'eyelet') => w.stud('hoodL', k, 1.3, 2.2, .5).stud('hoodR', k, -1.3, 2.2, .5).both('hood', 'stitch', [0, 1, 2, 3, 4, 5].map(i => [2.6, i * 5.6 + .4]));
export const WORK = {
  hoodie: by => { const w = new Work(by), e = edge(by.front, 'hem'), y = e.from[1], b = min(16, e.to[0] * .62), t = b * .62; w.put('front', 'patch', [[-b, y - 2.5], [-b, y + 6.4], [-t, y + 19.5], [t, y + 19.5], [b, y + 6.4], [b, y - 2.5]]); for (const s of [1, -1]) w.put('front', 'slit', [[s * b, y + 6.4], [s * t, y + 19.5]]); return by.hoodL ? hood(w) : w; },
  zip: by => { const w = new Work(by), p = by.frontL, e = edge(p, 'hem'), y = e.from[1], g = e.from[0], b = g + min(16, (e.to[0] - g) * .66), t = g + (b - g) * .62; w.both('front', 'patch', [[g - 2, y - 2.5], [g - 2, y + 19.5], [t, y + 19.5], [b, y + 6.4], [b, y - 2.5]]); w.both('front', 'slit', [[b, y + 6.4], [t, y + 19.5]]); w.zips = [{ p: 'frontL', e: 'cf' }, { p: 'frontR', e: 'cf' }]; w.stud('frontL', 'slider', g, y + 1.2, .5); return hood(w); },
  cardigan: by => { const w = new Work(by), p = by.frontL, e = edge(p, 'hem'), y = e.from[1], c = mix(e.from[0], e.to[0], .5); w.both('front', 'patch', pouch(c - 6.4, c + 6.4, y + 2.6, y + 16.4)); w.both('front', 'slit', [[c - 6.3, y + 16.4], [c + 6.3, y + 16.4]]); w.both('front', 'seam', [[c - 6.2, y + 13.8], [c + 6.2, y + 13.8]]);
    const F = by.facing.edges, T = F.find(e => e.id === 'top'), l = T.from[0], h = T.from[1], at = spread(3, F.find(e => e.id === 'sew1').to[0] - 1, 6); for (const x of at) { w.stud('facing', 'button', x, h / 2, .95); w.put('facing', 'slit', [[l - x - .95, h / 2], [l - x + .95, h / 2]]); } return w; },
  jacket: by => { const w = new Work(by), p = by.frontL, e = edge(p, 'hem'), y = e.from[1], g = e.from[0], c = edge(p, 'cf').from[1], Y = c - 9.6, xa = xAt(p, ['armL'], Y), m = mix(g, xa, .54); w.both('front', 'seam', [[g - 1, Y], [xa + 1, Y]]); w.both('front', 'patch', [[m - 5.2, Y - .1], [m - 5.2, Y - 4.5], [m, Y - 6.4], [m + 5.2, Y - 4.5], [m + 5.2, Y - .1]]); w.studs2('front', 'metal', m, Y - 5.1, .62);
    w.both('front', 'seam', [[m - 4.3, Y - 5], [m - 2.4, y - 1]]); w.both('front', 'seam', [[m + 4.3, Y - 5], [m + 1.6, y - 1]]); w.both('front', 'patch', [[m + 4.6, y + 18], [m + 7.2, y + 6.2], [m + 9.4, y + 6.8], [m + 6.8, y + 18.6]]); w.both('front', 'slit', [[m + 6.8, y + 18.6], [m + 9.4, y + 6.8]]); w.both('front', 'stitch', [[g + 3.4, c + 2], [g + 3.4, y - 1]]); fasten(w, 'metal', g + 1.7, spread(c - 1.7, y + 3.2, 5), .82);
    const B = by.back, yb = edge(B, 'hem').from[1], b = edge(B, 'hem').to[0], t = -14.5, xb = xAt(B, ['armL'], t); w.put('back', 'seam', [[-xb - 1, t], [xb + 1, t]]); for (const s of [1, -1]) w.put('back', 'seam', [[s * b * .46, t], [s * b * .3, yb - 1]]); for (const s of ['L', 'R']) { const T = by['cuff' + s]?.edges.find(e => e.id === 'top'); if (T) w.stud('cuff' + s, 'metal', 2, T.from[1] / 2, .8); } const F = by.bandFR?.edges.find(e => e.id === 'top'); if (F) w.stud('bandFR', 'metal', F.from[0] - 1.7, F.from[1] / 2, .82); return w; },
  coat: by => { const w = new Work(by), p = by.frontL, g = edge(p, 'hem').from[0], c = edge(p, 'cf').from[1], Y = max(edge(p, 'hem').from[1] + 24, c - 40), xs = xAt(p, ['sideL'], Y), m = mix(g, xs, .56); w.both('front', 'patch', pouch(m - 8, m + 8, Y - 6.4, Y, 1.6)); w.both('front', 'slit', [[m - 8, Y], [m + 8, Y]]); w.put('frontL', 'patch', [[m - 4.6, c - 4.2], [m + 5.6, c - 2.4], [m + 5.6, c - 5], [m - 4.6, c - 6.8]]); fasten(w, 'button', g + 3, [c - 4, c - 17, c - 30], 1.25);
    const yb = edge(by.back, 'hem').from[1], n = edge(by.back, 'neck').to[1]; w.put('back', 'seam', [[0, n + 1], [0, yb + 30]]); w.put('back', 'slit', [[0, yb + 30], [0, yb - 2]]); return w; },
  blouse: by => { const w = new Work(by), y = edge(by.front, 'hem').from[1], c = edge(by.front, 'neck').to[1]; for (const s of [1, -1]) w.put('front', 'stitch', [[s * 1.45, c + 1], [s * 1.45, y - 2]]); for (const v of spread(c - 1.3, y + 9, 6)) w.stud('front', 'pearl', 0, v, .52); for (const s of ['L', 'R']) { const T = by['cuff' + s]?.edges.find(e => e.id === 'top'); if (T) w.stud('cuff' + s, 'pearl', 1.4, T.from[1] / 2, .5); } return w; },
  jeans: by => trousers(by, true), denim: by => trousers(by, true), chinos: by => trousers(by, false), wide: by => trousers(by, false), shorts: by => trousers(by, false),
};
