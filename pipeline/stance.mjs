// The quiet stance came from the frames before a recorded jump: knees soft, hips and head far forward. Somebody who just stands carries the weight above the ankles, shanks nearly upright.
// Moves hips, trunk and neck and lets the legs follow, with the soles where they were. Run once after export_motion.py; a second run changes nothing.
import { read, write, small } from './pack.mjs'; import { Rig } from '../site/js/rig.js'; import { Chain, LEG } from '../site/js/ik.js';
const d = read('motion.bin'), rig = new Rig(read('rig.bin')), { P, J } = rig, n = d.meta.params.length, c = d.meta.clips.stance; if (d.meta.stance) { console.log('already done'); process.exit(); }
const rows = Float32Array.from(d.q, (v, i) => v * d.s[i % n]), leg = { l: new Chain(rig, ...LEG('l')), r: new Chain(rig, ...LEG('r')) }, at = j => [0, 1, 2].map(i => rig.t[J[j] * 3 + i]);
for (let f = 0; f < c.n; f++) {
  const o = (c.start + f) * n, p = new Float32Array(204); for (let i = 0; i < n; i++) p[d.meta.params[i]] = rows[o + i]; rig.fk(p); const goal = {}, was = at('c_head'); for (const s of 'lr') goal[s] = [at(s + '_foot'), at(s + '_ball')];
  p[P.root_tz] -= .42; p[P.root_ty] += .06; p[P.spine_bend0] -= .07; p[P.neck_bend] -= .12; rig.fk(p);
  for (const s of 'lr') { const [a, b] = goal[s], ja = J[s + '_foot'] * 3, jb = J[s + '_ball'] * 3, t = rig.t; console.log(s, 'foot off by', leg[s].solve(p, R => { for (let i = 0; i < 3; i++) { R[i] = a[i] - t[ja + i]; R[i + 3] = (b[i] - t[jb + i]) * 1.5; } return 6; }, { iters: 40, damp: .05, prior: .02, w: [1, .4, .2, .2, 1.4, .3, .3] }).toFixed(3), 'cm, knee', p[P[s + '_knee_bend']].toFixed(3)); }
  rig.fk(p); if (!f) console.log('head', was.map(v => v.toFixed(1)), '->', at('c_head').map(v => v.toFixed(1)), 'ankle z', goal.l[0][2].toFixed(1), 'hip z', at('l_upleg')[2].toFixed(1), 'knee z', at('l_lowleg')[2].toFixed(1)); for (let i = 0; i < n; i++) rows[o + i] = p[d.meta.params[i]];
}
const [q, s] = small(rows, n); d.meta.stance = 1; const keep = {}; for (const k in d.shape) keep[k] = [d[k], d.shape[k]]; console.log(write('motion.bin', { ...keep, q: [q, d.shape.q], s: [s, d.shape.s] }, d.meta), 'bytes');
