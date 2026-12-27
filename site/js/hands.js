// Authored finger poses (radians). Per finger: [knuckle, middle, tip, spread]; thumb: [t0ry, t0rz, t1ry, t1rz, t2rz, t3rz].
export const HANDS = {
  relaxed: { index: [.28, .38, .20, .04], middle: [.38, .46, .24, .0], ring: [.46, .52, .27, -.03], pinky: [.52, .52, .28, -.08], thumb: [.18, .12, .10, .08, .16, .20] },
  flat: { index: [0, .04, .02, .10], middle: [0, .04, .02, 0], ring: [0, .04, .02, -.08], pinky: [0, .05, .02, -.18], thumb: [0, 0, 0, 0, .05, .05] },
  open: { index: [-.08, .10, .06, .20], middle: [-.04, .12, .06, .03], ring: [0, .14, .08, -.14], pinky: [0, .16, .08, -.30], thumb: [-.25, -.1, -.1, -.05, .05, .08] },
  fist: { index: [1.35, 1.5, 1.0, .0], middle: [1.40, 1.55, 1.0, 0], ring: [1.42, 1.55, 1.0, -.0], pinky: [1.45, 1.5, .95, -.04], thumb: [.38, .62, .12, .25, .85, 1.0] },
  point: { index: [.02, .06, .04, .02], middle: [1.25, 1.45, .8, 0], ring: [1.35, 1.5, .9, 0], pinky: [1.38, 1.45, .9, -.03], thumb: [.1, .62, 0, .2, .7, .8] },
  grip: { index: [.62, .80, .45, .06], middle: [.72, .85, .5, .0], ring: [.80, .85, .5, -.02], pinky: [.85, .80, .45, -.06], thumb: [.55, .1, .2, .15, .35, .45] },
  bar: { index: [1.02, 1.32, .72, .02], middle: [1.08, 1.38, .78, 0], ring: [1.12, 1.38, .78, -.01], pinky: [1.16, 1.32, .72, -.04], thumb: [.42, .42, .15, .22, .55, .62] },
  pinch: { index: [.70, .75, .45, .0], middle: [.55, .60, .35, 0], ring: [.45, .5, .3, -.03], pinky: [.40, .42, .25, -.08], thumb: [.60, .25, .25, .20, .35, .35] },
};
const F = ['index', 'middle', 'ring', 'pinky'];
export function blendHand(a, b, t) { const o = {}; for (const f of [...F, 'thumb']) o[f] = a[f].map((v, i) => v + (b[f][i] - v) * t); return o; }
// a pose with single fingers bent further (up to a fist) or stretched. c: index, middle, ring, little finger, thumb; -1 to 1
export function fingered(name, c) { const h = HANDS[name] || HANDS.relaxed; if (!c || c.every(v => !v)) return h; const o = {}; [...F, 'thumb'].forEach((f, i) => { const v = c[i] || 0, to = (v > 0 ? HANDS.fist : HANDS.open)[f], k = Math.abs(v); o[f] = h[f].map((x, j) => f !== 'thumb' && j === 3 ? x : x + (to[j] - x) * k); }); return o; }
export function applyHand(p, P, side, h, add = 0) {
  const s = side + '_'; for (const f of F) { const v = h[f]; p[P[s + f + '1_rz']] = v[0] + add; p[P[s + f + '2_rz']] = v[1] + add * 1.2; p[P[s + f + '3_rz']] = v[2] + add * .7; p[P[s + f + '1_ry']] = v[3]; }
  const t = h.thumb; p[P[s + 'thumb0_ry']] = t[0]; p[P[s + 'thumb0_rz']] = t[1]; p[P[s + 'thumb1_ry']] = t[2]; p[P[s + 'thumb1_rz']] = t[3]; p[P[s + 'thumb2_rz']] = t[4]; p[P[s + 'thumb3_rz']] = t[5];
}
