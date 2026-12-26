// The 468 places of the face tracker on our own head: where they are, how every shape of the face moves them, and what an expression does to them. Pure arithmetic as well:
// tools/photo.mjs uses it without a browser
import { fit, FACE, POINTS as N } from './fit.js';
import { faceFrom, SHAPES as VALUES } from '../track/face.js';
import { EXPR } from '../face.js';
import { SHAPES } from '../ways.js';
const { min, max, hypot } = Math, clamp = (x, a, b) => min(b, max(a, x)), MOUTH = [[.5, ['jawDrop']], [.3, ['lipCornerPuller_L', 'lipCornerPuller_R']], [.3, ['upperLipRaiser_L', 'upperLipRaiser_R']], [.3, ['lowerLipDepressor_L', 'lowerLipDepressor_R']]], CLEAR = /^(lipCornerPuller|cheekRaiser|jawDrop|lipPucker|lipFunneler|eyesClosed|innerBrowRaiser|outerBrowRaiser|upperLidRaiser|upperLipRaiser)/;
export class Places {
  // d: the head as loaded from head.bin, ways: Ways, marks: from marks() in fit.js
  constructor(d, ways, marks) {
    this.d = d; this.marks = marks; const { at, T } = marks, n = d.pos.length, P = this.mean = new Float32Array(N * 3), J = this.slope = new Float64Array(N * T * 3), where = this.where = new Map(); at.forEach((x, i) => where.has(x) ? where.get(x).push(i) : where.set(x, [i]));
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = d.pos[at[i] * 3 + c]; for (let k = 0; k < 20; k++) J[(i * T + k) * 3 + c] = d.id[(20 + k) * n + at[i] * 3 + c] * d.ids[20 + k]; }
    const near = ways.near(P); for (let k = 20; k < T; k++) { const one = new Float32Array(SHAPES); one[FACE[k]] = 1; const F = ways.move(one, near, new Float32Array(N * 3)); for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) J[(i * T + k) * 3 + c] = F[i * 3 + c]; }
    this.fields = MOUTH.map(([, L]) => { const by = new Float64Array(N * 3); for (const m of L) this.bend(by, EXPR.indexOf(m), 1); return by; });
  }
  // adds expression number k to the places
  bend(P, k, w) { const { d, where } = this; for (let j = d.ex_st[k]; j < d.ex_st[k + 1]; j++) for (const i of where.get(d.ex_i[j]) || []) for (let q = 0; q < 3; q++) P[i * 3 + q] += w * d.ex_s[k] * d.ex_d[j * 3 + q]; }
  // Only what is unmistakable counts as expression: a smile, an open or pointed mouth, closed eyes, raised brows. Off calm faces the tracker reads raised chins and pressed
  // lips, and those are the face itself
  expression(shapes) { const o = faceFrom(Float32Array.from(VALUES, k => shapes?.[k] || 0), this.marks.zero, 1); for (let k = 0; k < 72; k++) o.expr[k] = CLEAR.test(EXPR[k]) ? max(0, o.expr[k] - .2) / .8 : 0; return o; }
  // An open mouth the tracker hardly reports, but the gap between the lips shows it. With closed lips nothing is up for discussion: then it is the face
  moves({ at, look }) { const D = (a, b) => hypot(at[a * 2] - at[b * 2], at[a * 2 + 1] - at[b * 2 + 1]), open = clamp((D(13, 14) / D(10, 152) - .012) / .03, 0, 1); return MOUTH.map(([sd, L], k) => ({ by: this.fields[k], sd: .02 + sd * open, min: -look.expr[EXPR.indexOf(L[0])] })); }
  // The solver for views as read.js gives them: { at, shapes }. Each gets its look (the expression) and its pose. warp: what this person's head has on top, such as its asymmetry
  solve(views, sex, warp) {
    const o = fit(views.map(v => { v.look = this.expression(v.shapes); const rest = Float64Array.from(this.mean); warp?.(rest); v.look.expr.forEach((e, k) => { if (e) this.bend(rest, k, e); }); return { at: v.at, rest, moves: this.moves(v) }; }), this.slope, this.marks, { sex });
    o.views.forEach((q, i) => { const { look } = views[i]; views[i].pose = q; MOUTH.forEach(([, L], k) => { for (const n of L) { const e = EXPR.indexOf(n); look.expr[e] = clamp(look.expr[e] + q.moved[k], 0, 1.1); } }); }); return o;
  }
}
