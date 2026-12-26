// Close-fitting clothes: underwear, sportswear, leggings, socks. They are drawn on the skin itself from distances measured in
// the body's rest space, so they follow every shape and pose exactly and can never slip or be poked through.
import { THREE, T } from './gfx.js';
const { Fn, vec3, vec4, float, uniform, mix, smoothstep, min, max, abs, exp, sin } = T;
export function wearUniforms() {
  return { top: uniform(new THREE.Vector4(0, 0, 0, 0)), top2: uniform(new THREE.Vector4(0, 0, 0, 0)), bot: uniform(new THREE.Vector4(0, 0, 0, 0)), sock: uniform(0), cTop: uniform(new THREE.Color('#2f3136')), cBot: uniform(new THREE.Color('#2f3136')), cSock: uniform(new THREE.Color('#d8d6d0')), bodyHair: uniform(.6), chest: uniform(1), spot: uniform(new THREE.Vector3(11, 128, 1.45)) };
}
// top: on, hem height, front neckline, back neckline; top2: inner strap edge, outer strap edge, sleeve length (0 = armhole), one-piece
// bot: on, waist height, leg end height, brief cut
export const TOPS = { sports: [[1, 115.5, 133.5, 137.5], [5.2, 12.6, 0, 0]], fitted: [[1, 88, 137.5, 142], [5.0, 13.4, 0, 0]], long: [[1, 87, 145.8, 150], [6.2, 40, 50.6, 0]], swim: [[1, 92.5, 132.5, 126], [6.4, 11.8, 0, 1]] };
export const BOTTOMS = { briefs: [1, 95.5, 0, 1], trunks: [1, 96.5, 73.5, 0], cycling: [1, 100, 58, 0], leggings: [1, 101, 12.5, 0], swim: [1, 114, 0, 1] };
const DEG = v => float(v);
// signed distances in cm (positive inside) for top, bottom and socks
export const wearDist = Fn(([p, u]) => {
  const ax = abs(p.x), y = p.y, z = p.z, fr = smoothstep(-3, 3, z);
  const n0 = u.top2.x.sub(3.6), n1 = u.top2.x.add(2.4), t = ax.sub(n0).div(6).clamp(0, 1), n00 = mix(u.top.w, u.top.z, fr).add(ax.div(u.top2.x.max(1)).pow(2).mul(1.1)), hi = float(156).sub(n00).max(0), nk = n00.add(t.mul(t).mul(t.mul(-2).add(3)).mul(hi)), sl = t.mul(t.oneMinus()).mul(hi), crew = float(148.2).sub(z.sub(.4).mul(.36)).add(ax.sub(2.5).div(4.5).clamp(0, 1).pow(1.5).mul(1.5)).sub(y).mul(.94), dN = mix(nk.sub(y).div(sl.mul(sl).add(1).sqrt()), crew, u.top2.z.greaterThan(.5).select(1, 0));
  const aw = smoothstep(139.5, 127.5, y), dA = u.top2.y.add(aw.mul(7.2)).sub(ax).mul(.86);
  const s1 = ax.sub(17.59).mul(.6702).add(y.sub(141.94).mul(-.7410)).add(z.add(3.22).mul(.0534)), s2 = ax.sub(34.79).mul(.7081).add(y.sub(122.92).mul(-.4285)).add(z.add(1.85).mul(.5613)).add(25.66), s = mix(s1, s2, smoothstep(23, 28, s1)), dS = mix(float(40), u.top2.z.sub(s), smoothstep(17, 20, ax));
  const dT = min(min(min(y.sub(u.top.y), dN), float(153).sub(y)), mix(dA, dS, u.top2.z.greaterThan(.5).select(1, 0)));
  const leg = mix(y.sub(u.bot.z), y.sub(mix(float(75.5).add(ax.sub(3.5).mul(.62)), float(77.5).add(ax.sub(3.5).max(0).mul(.98)), fr)).mul(.72), u.bot.w), dB = min(min(u.bot.y.sub(y), leg), float(20.5).add(smoothstep(104, 98, y).mul(20)).sub(ax));
  return vec3(u.top.x.greaterThan(.5).select(dT, float(-9)), u.bot.x.greaterThan(.5).select(dB, float(-9)), u.sock.sub(y));
});
export const wearLift = (p, u) => Fn(() => { const d = wearDist(p, u), m = max(d.x, max(d.y, d.z)); return smoothstep(-.3, .9, m).mul(.13); })();
// colour, cover (0/1), edge darkening on the skin beside it and a small relief height
export const wearLook = (p, u, weave) => {
  const d = wearDist(p, u).toVar(), m0 = max(d.x, max(d.y, d.z)).toVar(), w = p.y.fwidth().add(p.x.fwidth()).max(.004), cover = smoothstep(w.negate().mul(.6), w.mul(.6), m0).toVar(), m = d.x.greaterThan(0).select(d.x, m0).toVar();
  const isT = d.x.greaterThan(0), isS = d.z.greaterThan(d.y).and(d.z.greaterThan(0)), one = u.top2.w, base = isT.select(u.cTop, isS.select(u.cSock, u.cBot));
  const st = (x, at, k) => exp(x.sub(at).div(k).pow(2).negate()), me = mix(m, m0, one), band = st(me, 1.25, .07).add(st(me, 1.05, .05).mul(.6)), roll = smoothstep(.55, 0, me), knit = weave.sub(.5);
    return { cover, col: base.mul(.78).mul(knit.mul(.34).add(1)).mul(float(1).sub(band.mul(.22))).mul(float(1).sub(roll.mul(.22))), shade: float(1).sub(exp(m0.min(0).div(.32)).mul(.42).mul(smoothstep(-2.5, -1.2, m0))), m };
};
