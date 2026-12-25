// Make-up: pigment and finish laid over the living skin, so pores, warmth and light still show through. Every shape is described on the
// resting face (cm), so it follows any features and any expression.
import { THREE, T } from './gfx.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, mix, smoothstep, exp, dot, abs, max, min, length } = T;
export const MAKEUP = { base: 0, blush: 0, blushColor: '#d0685f', contour: 0, light: 0, shadow: 0, shadowColor: '#a06a55', shadowDeep: '#4b2d28', shimmer: 0, liner: 0, linerColor: '#15110f', wing: 0, kohl: 0, mascara: 0, lip: 0, lipColor: '#a4343c', gloss: .3, nails: 0, nailColor: '#a4343c', nailGloss: .8 };
export const LOOKS = {
  none: ['None', {}],
  bare: ['Barely there', { base: .45, blush: .3, blushColor: '#d47c6e', light: .35, mascara: .4, lip: .35, lipColor: '#b8645f', gloss: .55, nails: .6, nailColor: '#d9a79b' }],
  day: ['Day', { base: .6, blush: .45, contour: .3, light: .4, shadow: .4, shadowColor: '#b98a74', shadowDeep: '#6d4a3e', liner: .3, linerColor: '#2b1f1a', wing: .1, mascara: .7, lip: .7, lipColor: '#a9524e', gloss: .35, nails: 1, nailColor: '#a9524e' }],
  red: ['Red lip', { base: .7, blush: .25, contour: .35, light: .45, liner: .55, wing: .6, mascara: .9, lip: 1, lipColor: '#a3121e', gloss: .25, nails: 1, nailColor: '#8e0f1a' }],
  smoky: ['Smoky', { base: .7, blush: .2, contour: .5, light: .4, shadow: .95, shadowColor: '#5b5350', shadowDeep: '#1a1716', shimmer: .3, liner: .7, wing: .35, kohl: .8, mascara: 1, lip: .8, lipColor: '#a8766a', gloss: .15, nails: 1, nailColor: '#1d1a1b' }],
  copper: ['Copper', { base: .6, blush: .4, blushColor: '#c96f4e', contour: .3, light: .6, shadow: .85, shadowColor: '#b5683a', shadowDeep: '#5a2a18', shimmer: .8, liner: .35, linerColor: '#3a2014', mascara: .8, lip: .75, lipColor: '#a4553a', gloss: .6, nails: 1, nailColor: '#7a3520' }],
  stage: ['Graphic', { base: .8, blush: .7, blushColor: '#e0567a', contour: .4, light: .5, shadow: .9, shadowColor: '#2f63b5', shadowDeep: '#1b2f66', shimmer: .5, liner: 1, wing: 1, kohl: .5, mascara: 1, lip: 1, lipColor: '#c22a63', gloss: .8, nails: 1, nailColor: '#2f63b5' }],
};
export function makeupUniforms() { const u = {}; for (const k in MAKEUP) u[k] = uniform(typeof MAKEUP[k] === 'string' ? new THREE.Color(MAKEUP[k]) : MAKEUP[k]); return u; }
export function setMakeup(u, m) { for (const k in MAKEUP) if (typeof MAKEUP[k] === 'string') u[k].value.set(m[k]); else u[k].value = m[k]; }
// Around each eye, for every point of the head: distance from the lash line (cm), place along it (0 at the nose, 1 outside), how far
// outside the outer corner, and height over the line between the corners (above it is the upper lid). All of it runs on smoothly
export function eyeField(head, rims) {
  const P = head.pos, n = P.length / 3, F = new Float32Array(n * 4); for (let i = 0; i < n; i++) F.set([9, .5, -9, -9], i * 4);
  for (const rim of rims) {
    const s = Math.sign(P[rim[0] * 3]), Q = Array.from(rim, i => [P[i * 3] * s, P[i * 3 + 1], P[i * 3 + 2]]), inner = Q.reduce((a, q) => q[0] < a[0] ? q : a), outer = Q.reduce((a, q) => q[0] > a[0] ? q : a), ln = x => inner[1] + (outer[1] - inner[1]) * (x - inner[0]) / (outer[0] - inner[0]), W = outer[0] - inner[0];
    const up = Q.map((q, i) => ({ q, r: Q[(i + 1) % Q.length] }));
    for (let i = 0; i < n; i++) { const x = P[i * 3] * s, y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < -.5 || Math.hypot(x - (inner[0] + outer[0]) / 2, y - ln(x), z - outer[2]) > 5.5) continue; let b = 1e9, at = null; for (const { q, r } of up) { const e = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], l = e[0] ** 2 + e[1] ** 2 + e[2] ** 2; if (l > .5 || !l) continue; const t = Math.min(1, Math.max(0, ((x - q[0]) * e[0] + (y - q[1]) * e[1] + (z - q[2]) * e[2]) / l)), c = [q[0] + e[0] * t, q[1] + e[1] * t, q[2] + e[2] * t], d = (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2; if (d < b) { b = d; at = c; } }
      if (!at) continue; const d = Math.sqrt(b), back = Math.hypot(Math.max(0, x - outer[0]), Math.max(0, outer[2] - z) * (x > outer[0] - .3 ? 1 : 0)); if (d < F[i * 4]) F.set([d, Math.min(1.3, Math.max(-.2, (at[0] - inner[0]) / W)), x > outer[0] - .3 ? back : x - outer[0], y - ln(Math.min(outer[0], Math.max(inner[0], x)))], i * 4); }
  }
  return F;
}
const blob = (p, c, r) => exp(dot(p.sub(vec3(...c)), p.sub(vec3(...c))).div(-r * r)), seg = (p, a, b) => { const d = b.map((v, i) => v - a[i]), l = d.reduce((s, v) => s + v * v, 0), q = p.sub(vec3(...a)), t = dot(q, vec3(...d)).div(l).clamp(); return length(q.sub(vec3(...d).mul(t))); }, streak = (p, c, d, along, across) => { const q = p.sub(vec3(...c)), l = Math.hypot(...d), a = dot(q, vec3(...d.map(v => v / l))), r = dot(q, q).sub(a.mul(a)); return exp(a.mul(a).div(-along * along).sub(r.div(across * across))); };
// p: resting place; mk: eyeField; lip, wet: masks; even: this person's skin without spots; fine: a small noise 0..1
export function paintFace(u, { p: P, mk, lip, wet, even, fine }) {
  const p = vec3(abs(P.x), P.y, P.z).toVar(), d = mk.x, along = mk.y, isUp = smoothstep(-.03, .03, mk.w), eye = smoothstep(2.6, 2.1, d), up = d, lo = d;
  const M = {}, edge = fine.sub(.5).mul(.05);
  M.blush = streak(p, [6.2, 158.0, 9.3], [.48, .46, -.75], 3.0, 1.75).mul(u.blush).mul(.8);
  M.contour = max(exp(seg(p, [8.7, 158.4, 2.6], [6.3, 155.3, 8.6]).div(.95).pow(2).negate()), max(exp(p.x.sub(1.28).div(.30).pow(2).negate()).mul(smoothstep(157.8, 159.4, p.y)).mul(smoothstep(163.8, 162, p.y)).mul(smoothstep(11, 12.2, p.z)).mul(.7), max(smoothstep(152.0, 150.2, p.y).mul(smoothstep(144, 148.5, p.y)).mul(smoothstep(0, 4, p.z)).mul(.55), blob(p, [7.6, 167.6, 6.2], 1.9).mul(.6)))).mul(u.contour);
  M.light = max(streak(p, [6.7, 160.3, 8.9], [.5, .36, -.79], 1.5, .5), max(exp(p.x.div(.30).pow(2).negate()).mul(smoothstep(158.6, 159.8, p.y)).mul(smoothstep(163.6, 162.4, p.y)).mul(smoothstep(12, 13, p.z)).mul(.8), max(blob(p, [0, 156.7, 13.9], .42).mul(.8), max(blob(p, [5.3, 164.2, 11.2], .75).mul(.6), blob(p, [1.75, 162.1, 11.4], .42).mul(.7))))).mul(u.light);
  const lid = smoothstep(1.15, .35, up).mul(isUp), crease = exp(up.sub(.80).div(.42).pow(2).negate()).mul(isUp).mul(smoothstep(.0, .95, along).mul(.8).add(.2)), out = smoothstep(1.15, .15, mk.z), below = smoothstep(.34, .04, lo).mul(isUp.oneMinus()).mul(smoothstep(.1, .8, along)).mul(.55);
  M.shadow = max(lid, below).mul(out).mul(smoothstep(-.18, .12, along)).mul(u.shadow); M.deep = max(crease.mul(.85), smoothstep(.55, 1.0, along).mul(smoothstep(.95, .1, up)).mul(isUp).mul(.75)).mul(out).mul(u.shadow);
  // liner: a line that grows towards the outer corner and may leave it as a wing
  const th = u.liner.mul(.20).mul(along.clamp().mul(.72).add(.28)), line = smoothstep(.028, -.028, up.sub(th).add(edge)).mul(isUp).mul(smoothstep(-.02, .10, along)).mul(smoothstep(.05, -.02, mk.z)), len = u.wing.mul(1.25).add(.02), t = mk.z.mul(.87).add(mk.w.mul(.50)).div(len), off = abs(mk.w.mul(.87).sub(mk.z.mul(.50))), wing = smoothstep(.030, -.030, off.sub(u.liner.mul(.17).mul(t.oneMinus().max(0))).add(edge)).mul(smoothstep(-.12, .02, t)).mul(smoothstep(1.02, .96, t)).mul(T.step(.02, u.wing));
  M.shadow = M.shadow.mul(eye); M.deep = M.deep.mul(eye); M.liner = max(line, wing).mul(T.step(.01, u.liner)).mul(eye).toVar(); M.kohl = wet.mul(u.kohl); M.lip = smoothstep(.26, .50, lip.add(edge)).mul(u.lip).toVar();
  return {
    colour: c0 => { const c = c0.toVar(); c.assign(mix(c, mix(c, even, .8), u.base.mul(.75).mul(lip.oneMinus()))); c.mulAssign(mix(vec3(1), vec3(.62, .54, .50), M.contour.mul(.75))); c.assign(mix(c, c.mul(u.blushColor.mul(1.5).add(.12)), M.blush.mul(.85))); c.assign(mix(c, c.mul(1.12).add(vec3(.05, .042, .034)), M.light.mul(.8)));
      c.assign(mix(c, u.shadowColor.mul(fine.mul(.24).add(.88)), M.shadow.mul(.72))); c.assign(mix(c, u.shadowDeep, M.deep.mul(.70))); c.assign(mix(c, u.linerColor.mul(.5), M.liner.mul(.96))); c.assign(mix(c, u.linerColor.mul(.4), M.kohl.mul(.9))); c.assign(mix(c, mix(c.mul(u.lipColor).mul(1.9), u.lipColor, .72), M.lip.mul(.94))); return c; },
    rough: r0 => { const r = mix(r0, r0.max(.56), u.base.mul(.55)); return mix(mix(mix(mix(r, float(.30), M.light.mul(.75)), mix(float(.62), float(.30), u.shimmer), max(M.shadow, M.deep).mul(.85)), float(.42), M.liner), mix(float(.58), float(.15), u.gloss), M.lip); },
    // tiny flakes that catch the light
    spark: fine.pow(6).mul(4).mul(u.shimmer).mul(max(M.shadow, M.light.mul(.5))), wetness: M.lip.mul(u.gloss) };
}
