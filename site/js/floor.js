// How the hands of this person lie on the floor. A thick ball of the thumb, long fingers or a small hand need another tilt of the palm, another distance from bone to skin and other bends: so the pose is looked
// for on the skin itself, once for every body and only when somebody goes down on the hands. The arm is bent as in a push-up meanwhile, because the heel of the hand changes its shape with the wrist.
// First the palm: heel, and the pads under index and little finger, carry (PRESS: how deep skin is pressed flat, cm). Then every finger lies down. The thumb lies at the side, half a right angle from the index finger
import { HANDS, applyHand } from './hands.js';
import { palmN } from './motion.js';
import { Chain } from './ik.js';
const F = ['index', 'middle', 'ring', 'pinky'], SPREAD = [.13, 0, -.10, -.21], PRESS = { heel: .2, pad: .12, tip: .06 }, ASIDE = Math.PI / 4, AT = .55, BENDS = ['1_rz', '2_rz', '3_rz'], THUMB = ['0_ry', '0_rz', '1_ry', '1_rz', '2_rz', '3_rz'];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, sub = (a, b) => a.map((v, i) => v - b[i]), off = (a, n) => { const d = dot(a, n); return a.map((v, i) => v - n[i] * d); };
// the smallest sum of squares, by Levenberg and Marquardt, with slopes measured one after the other. x stays inside lim
function least(x, f, lim, rounds = 12) {
  let r = f(x), c = r.reduce((s, v) => s + v * v, 0), mu = 1e-2; const n = x.length, cut = (v, i) => Math.max(lim[i][0], Math.min(lim[i][1], v));
  for (let it = 0; it < rounds; it++) {
    const J = x.map((_, i) => { const y = x.slice(), h = y[i] + 2e-3 > lim[i][1] ? -2e-3 : 2e-3; y[i] += h; return f(y).map((v, k) => (v - r[k]) / h); }), was = c;
    for (let t = 0; t < 5; t++) { const A = J.map((a, i) => [...J.map((b, j) => a.reduce((s, v, k) => s + v * b[k], 0) + (i === j ? mu : 0)), -a.reduce((s, v, k) => s + v * r[k], 0)]);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const q = A[j][i] / A[i][i]; for (let k = i; k <= n; k++) A[j][k] -= q * A[i][k]; } const d = new Array(n); for (let i = n - 1; i >= 0; i--) { d[i] = A[i][n]; for (let k = i + 1; k < n; k++) d[i] -= A[i][k] * d[k]; d[i] /= A[i][i]; }
      const y = x.map((v, i) => cut(v + Math.max(-.3, Math.min(.3, d[i])), i)), s = f(y), e = s.reduce((a, v) => a + v * v, 0); if (e < c) { x = y; r = s; c = e; mu *= .3; break; } mu = Math.max(mu, 1e-3) * 6; }
    if (was - c < 1e-6 * was) break; }
  f(x); return x;
}
// h: the person. Returns for l and r: hand (bends, as in hands.js), at and off (the middle of the palm: how far from wrist to knuckle, how far below the bones), and which way fingers (f) and palm (n) point, as [ahead, up, across]
export function lay(h) {
  const { rig, motion: m, arms: A } = h, { P, J, lim } = rig, { si, sw } = A.d, keep = rig.param.slice(), p = Float32Array.from(h.p), q = m.sample('pushup', 0, new Float32Array(m.np)), out = {}; for (let i = 0; i < m.np; i++) p[m.map[i]] = q[i];
  const at = n => { const j = J[n] * 3; return [rig.t[j], rig.t[j + 1], rig.t[j + 2]]; }, names = rig.joints.map(n => /^([lr])_(thumb|index|middle|ring|pinky|wrist)(\d?)/.exec(n));
  // the skin of the arms in the pose the rig is in: whoever works it out has to be told that pose first (posed.js), or it is the skin of the picture before
  const shape = p => { const act = h.useCorrectives ? rig.activations() : null; for (const k of h.skins) k.set(rig.bones, act); A.update(null, act); h.hand.flex(p, A.cur, h.handCfg); };
  for (const s of 'lr') {
    const hand = { ...HANDS.flat, still: true, thumb: (out.l?.hand || HANDS.flat).thumb.slice() }; F.forEach((f, i) => hand[f] = [...HANDS.flat[f].slice(0, 3), SPREAD[i]]); const G = {}; for (let i = 0; i < A.n; i++) { let j = 0; for (let k = 1; k < 4; k++) if (sw[i * 4 + k] > sw[i * 4 + j]) j = k; const g = names[si[i * 4 + j]]; if (g?.[1] === s) (G[g[2] + (g[2] === 'wrist' ? '' : g[3])] ||= []).push(i); }
    const pose = () => { applyHand(p, P, s, hand, 0); rig.fk(p); rig.updateBones(); }, skin = () => { pose(); shape(p); };
    const chain = Object.fromEntries([...F, 'thumb'].map(f => [f, new Chain(rig, (f === 'thumb' ? THUMB : BENDS).map(k => `${s}_${f}${k}`), [f === 'thumb' ? 0 : [], 1, 2, 3, '_null'].flat().map(k => `${s}_${f}${k}`))])), bend = (f, x) => { x.forEach((v, i) => chain[f].set(p, i, v)); chain[f].fk(); rig.updateBones(); };
    const points = L => L.map(i => A.skinPoint(rig.bones, i)), near = (L = []) => { const y = L.map(i => dot(A.skinPoint(rig.bones, i), U)), m = Math.min(...y); return L.filter((_, k) => y[k] < m + .9); }, low = (X, U, d) => { let y = 1e9; for (const x of X) y = Math.min(y, dot(x, U)); return y - d; };
    // the palm: up is the direction that points away from the floor, d where the floor is
    let U, d, tilt = [0, 0, 0], frame; const wide = [[-.5, .5], [-.5, .5], [-3, 3]], tight = (k, i) => [lim[P[k] * 2], lim[P[k] * 2 + 1]][i], range = k => [Math.max(-.6, tight(k, 0)), Math.min(.6, tight(k, 1))];
    for (let turn = 0; turn < 3; turn++) {
      skin(); const w = at(s + '_wrist'), I = at(s + '_index1'), K = at(s + '_pinky1'), M = at(s + '_middle1'), n0 = palmN(rig.t, J[s + '_wrist'] * 3, J[s + '_index1'] * 3, J[s + '_pinky1'] * 3, s), up0 = n0.map(v => -v), ahead = unit(off(sub(M, w), up0)), across = cross(up0, ahead), long = Math.hypot(...sub(M, w));
      const palm = points(G.wrist), base = [...palm, ...points(F.flatMap(f => G[f + '1'] || []))], heel = palm.filter(x => dot(sub(x, w), ahead) < long * .6), pad = c => base.filter(x => Math.hypot(dot(sub(x, c), ahead), dot(sub(x, c), across)) < 1.4), pads = [pad(I), pad(K)];
      frame = x => { U = unit(up0.map((v, i) => v + ahead[i] * x[0] + across[i] * x[1])); d = dot(w, U) - 3.5 + x[2]; }; tilt = least(tilt, x => { frame(x); return [low(heel, U, d) + PRESS.heel, ...pads.map(X => low(X, U, d) + PRESS.pad), x[0] * .05, x[1] * .05]; }, wide); frame(tilt);
      // fingers: the tip lies on the floor, the middle just over it, and nothing is pressed deeper than the palm
      const deep = v => Math.min(0, v + .15) * 3; for (const f of F) { const L = [1, 2, 3].map(k => near(G[f + k])); hand[f] = [...least(hand[f].slice(0, 3), x => { bend(f, x); const [a, b, c] = L.map(X => low(points(X), U, d)); return [(c + PRESS.tip) * 2, b + .02, deep(a), ...x.map((v, k) => (v - HANDS.flat[f][k]) * .25)]; }, BENDS.map(k => range(s + '_' + f + k)), 8), hand[f][3]]; pose(); }
      // the thumb: tip and both bones along the floor, half a right angle away from the index finger, and as little bent as that allows
      const T = [0, 1, 2, 3].map(k => G['thumb' + k] || []), ix = unit(off(sub(at(s + '_index3'), at(s + '_index1')), U)), side = unit(off(sub(I, K), U)); hand.thumb = least(hand.thumb, x => { bend('thumb', x); const [b0, b1, b2, b3] = T.map(X => X.length ? low(points(X), U, d) : 0), to = unit(off(sub(at(s + '_thumb_null'), at(s + '_thumb2')), U)); return [(b3 + PRESS.tip) * 2, (b2 + PRESS.tip / 2) * 1.2, deep(b1), deep(b0), (Math.atan2(dot(to, side), dot(to, ix)) - ASIDE) * 1.5, ...x.map((v, i) => (v - HANDS.flat.thumb[i]) * [.12, .12, .15, .15, .3, .3][i])]; }, THUMB.map(k => [tight(s + '_thumb' + k, 0), tight(s + '_thumb' + k, 1)]), 14); pose();
    }
    const w = at(s + '_wrist'), v = sub(at(s + '_middle1'), w), n = palmN(rig.t, J[s + '_wrist'] * 3, J[s + '_index1'] * 3, J[s + '_pinky1'] * 3, s), f = unit(v), ahead = unit(off(v, U)), across = cross(U, ahead), in3 = x => [dot(x, ahead), dot(x, U), dot(x, across)], deep3 = [[.12, .5], [.98, .1], [.98, .9]].map(([u, c]) => { const a = sub(at(s + '_index1'), w), b = sub(at(s + '_pinky1'), w), x = w.map((o, i) => o + (a[i] * (1 - c) + b[i] * c) * u); return (dot(x, U) - d) / -dot(n, U); });
    out[s] = { hand, at: AT, off: (dot(w, U) + AT * dot(v, U) - d) / -dot(n, U), f: in3(f), n: in3(n), deep: deep3 };       // deep: how far below the bones the floor is, at the three points of the palm that the solver stands on (pipeline/solve/wishes.mjs)
  }
  rig.fk(keep); rig.updateBones(); shape(keep); return out;
}
