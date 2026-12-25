// Hair as camera-facing strand ribbons rooted on the scalp. Guides are groomed first, then thousands of
// ribbons follow the nearest guides, clump towards the tips and break away from them.
import { THREE, T, HairMaterial, skinNode } from './gfx.js';
import { HairSim } from './hairsim.js';
const { Fn, vec2, vec3, vec4, float, uniform, attribute, mix, smoothstep, dot, normalize, cross, positionLocal, normalLocal, cameraPosition, modelWorldMatrix, modelWorldMatrixInverse, cameraViewMatrix, positionViewDirection, fract, floor, sin, abs, fwidth, exp } = T;
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k] };
export { V };
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const STYLES = {
  buzz: { name: 'Buzz cut', top: .5, side: .28, back: .32, lift: .8, clump: .05, curl: 0, wave: 0, n: 34000, w: .030, strands: 1, flow: 'crop' },
  crop: { name: 'Short crop', top: 3.2, side: .9, back: 1.3, lift: .55, clump: .45, curl: 0, wave: .10, n: 26000, w: .055, strands: 3, flow: 'crop' },
  swept: { name: 'Side swept', top: 6.2, side: 1.5, back: 2.4, lift: .85, clump: .55, curl: 0, wave: .16, n: 26000, w: .060, strands: 3, flow: 'swept' },
  curly: { name: 'Curly', top: 5.5, side: 2.4, back: 3.6, lift: 1.5, clump: .75, curl: .55, wave: .2, n: 15000, w: .08, strands: 3, flow: 'crop' },
  bob: { name: 'Bob', top: 25, side: 20, back: 17, lift: .22, clump: .5, curl: 0, wave: .16, n: 19000, w: .12, strands: 5, flow: 'part', stiff: .05, cut: 151 },
  long: { name: 'Long', top: 42, side: 37, back: 33, lift: .22, clump: .58, curl: 0, wave: .26, n: 19000, w: .13, strands: 5, flow: 'part', stiff: .006 },
  pony: { name: 'Ponytail', tail: 34, n: 12500, nt: 5200, w: .105, strands: 4, flow: 'tied', wave: .22, clump: .5 },
  bun: { name: 'Bun', tail: 0, n: 12500, nt: 5200, w: .105, strands: 4, flow: 'tied', wave: .12, clump: .5 },
};
export function hairUniforms() { return { col: uniform(new THREE.Color(.05, .028, .016)), tip: uniform(new THREE.Color(.09, .05, .028)), grey: uniform(0), sway: uniform(new THREE.Vector3()), widthK: uniform(1), rough: uniform(.16), px: uniform(.001) }; }
function hairMaterial(stage, bones, u, o) {
  const aux = attribute('aux', 'vec4'), tan = attribute('tan', 'vec4'), side = aux.x, t = aux.y.toVarying(), rnd = aux.z.toVarying(), us = side.mul(.5).add(.5).toVarying();
  const tv = T.varyingProperty('vec3', 'hlHairT'), light = {};
  const m = new HairMaterial(light);
  m.positionNode = Fn(() => {
    // reuse the skinning maths for centre, tangent and normal
    const si = o.sim ? null : attribute('si', 'uvec4'), sw = o.sim ? null : attribute('sw', 'vec4');
    const row = r => { const f = c => T.textureLoad(bones.tex, T.ivec2(T.int(r), T.int(si[c]))).mul(sw[c]); return f('x').add(f('y')).add(f('z')).add(f('w')).toVar(); };
    const hr = r => T.textureLoad(bones.tex, T.ivec2(T.int(r), T.int(o.headBone))).toVar(), a = o.sim ? hr(0) : row(0), b = o.sim ? hr(1) : row(1), c = o.sim ? hr(2) : row(2), r3 = v => vec3(dot(a.xyz, v), dot(b.xyz, v), dot(c.xyz, v));
    const p = vec4(positionLocal, 1), P = vec3(dot(a, p), dot(b, p), dot(c, p)).add(u.sway.mul(aux.y.mul(aux.y)).mul(o.swayK || 0)).toVar(), tg = normalize(r3(tan.xyz)).toVar();
    if (o.sim) { const gd = attribute('gd', 'vec4'), gw = attribute('gw', 'vec4'), x0 = floor(gd.w.min(o.sim.K - 1.001)), f = gd.w.sub(x0).min(1), at = (g, k) => T.textureLoad(o.sim.tex, T.ivec2(T.int(k), T.int(g))).xyz, all = k => at(gd.x, k).mul(gw.x).add(at(gd.y, k).mul(gw.y)).add(at(gd.z, k).mul(gw.z)), d0 = all(x0).toVar(), d1 = all(x0.add(1)).toVar(); P.addAssign(mix(d0, d1, f)); tg.assign(normalize(tg.mul(gw.w).add(d1.sub(d0)))); }
    normalLocal.assign(normalize(r3(normalLocal)));
    const cam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, view = cam.sub(P).toVar(), sd = normalize(cross(tg, view));
    // never thinner than a fraction of a pixel, so hair does not shimmer at a distance
    const w = aux.w.mul(float(1).sub(aux.y.mul(o.taper ?? .35))).mul(u.widthK).max(view.length().mul(u.px).mul(o.minPx || .55));
    tv.assign(cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(tg, 0))).xyz);
    return P.add(sd.mul(side).mul(w.mul(.5)));
  })();
  const ns = float(o.strands || 1), x = us.mul(ns).add(rnd.mul(17)), id = floor(x).add(floor(rnd.mul(997))).add(1.37), h1 = fract(sin(id.mul(12.9898)).mul(43758.5453)), h2 = fract(sin(id.mul(78.233)).mul(24634.6345));
  const fw = fwidth(us.mul(ns)), prof = smoothstep(.5, .5 - .34, abs(fract(x).sub(.5)).mul(1.0).add(0)), cov = mix(prof, float(.62), smoothstep(.45, 1.1, fw));
  const tip = smoothstep(1.0, .86, t.add(h1.mul(.28)));
  const al = cov.mul(tip).mul(smoothstep(0, .02, t.add(.01)));
  m.colorNode = Fn(() => vec4(mix(vec3(.5), vec3(.5), stage.clay), al.mul(o.alpha ?? 1)))();
  const base = mix(u.col, u.tip, t.mul(t).mul(.7).add(h1.mul(.35)).clamp()).mul(h2.mul(.7).add(.62)).mul(o.lite || 1), greyM = T.step(h2, u.grey).mul(T.step(.002, u.grey));
  light.color = mix(mix(base, vec3(.55, .54, .52), greyM), vec3(.45), stage.clay); light.ao = tan.w.toVarying(); light.tangent = normalize(tv); light.rough = u.rough; light.shift = h1.sub(.5).mul(.14).add(.05);
  m.alphaToCoverage = true; m.alphaTest = .04; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  return m;
}
// strands: list of { p:[[x,y,z]..], n:[..], w, ao:fn|number, si:[4], sw:[4], r }
export class Ribbons {
  constructor(stage, bones, u, count, seg, o = {}) {
    this.count = count; this.seg = seg; const nv = count * (seg + 1) * 2, g = this.geo = new THREE.BufferGeometry();
    this.P = new Float32Array(nv * 3); this.Tn = new Float32Array(nv * 4); this.N = new Float32Array(nv * 3); this.A = new Float32Array(nv * 4); if (!o.sim) { this.si = new Uint16Array(nv * 4); this.sw = new Uint16Array(nv * 4); }
    const ix = new Uint32Array(count * seg * 6); let q = 0; for (let i = 0; i < count; i++) for (let s = 0; s < seg; s++) { const a = (i * (seg + 1) + s) * 2; ix.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], q); q += 6; }
    const at = (n, a, k, norm) => { const b = new THREE.BufferAttribute(a, k, norm); if (o.dynamic) b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
    if (o.sim) { this.Gd = new Float32Array(nv * 4); this.Gw = new Float32Array(nv * 4); }
    this.at = [at('position', this.P, 3), at('normal', this.N, 3), at('tan', this.Tn, 4), at('aux', this.A, 4), ...(o.sim ? [at('gd', this.Gd, 4), at('gw', this.Gw, 4)] : [at('si', this.si, 4), at('sw', this.sw, 4, true)])]; g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mesh = new THREE.Mesh(g, hairMaterial(stage, bones, u, o)); this.mesh.frustumCulled = false; this.mesh.castShadow = o.shadow !== false; this.mesh.receiveShadow = true;
  }
  // which simulated guides strand i follows: three ids and weights (or weights per step), guide points per strand step, guide step length
  follow(i, id, wt, per, step) { const K = this.seg + 1; for (let k = 0; k < K; k++) for (let s = 0; s < 2; s++) { const v = ((i * K + k) * 2 + s) * 4; this.Gd[v] = id[0]; this.Gd[v + 1] = id[1] ?? 0; this.Gd[v + 2] = id[2] ?? 0; this.Gd[v + 3] = k * per; const w = Array.isArray(wt[0]) ? wt[k] : wt; this.Gw[v] = w[0]; this.Gw[v + 1] = w[1] ?? 0; this.Gw[v + 2] = w[2] ?? 0; this.Gw[v + 3] = step; } }
  put(i, pts, n, w, ao, r, si, sw) {
    const K = this.seg + 1;
    for (let k = 0; k < K; k++) {
      const p = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(K - 1, k + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const aa = typeof ao === 'function' ? ao(k / this.seg, p) : ao;
      for (let s = 0; s < 2; s++) { const v = (i * K + k) * 2 + s; this.P.set(p, v * 3); this.N.set(n, v * 3); this.Tn[v * 4] = tx; this.Tn[v * 4 + 1] = ty; this.Tn[v * 4 + 2] = tz; this.Tn[v * 4 + 3] = aa; this.A[v * 4] = s ? 1 : -1; this.A[v * 4 + 1] = k / this.seg; this.A[v * 4 + 2] = r; this.A[v * 4 + 3] = w; if (si) { this.si.set(si, v * 4); this.sw.set(sw, v * 4); } }
    }
  }
  done(all = true) { this.at.forEach((a, i) => { if (all || i < 3) a.needsUpdate = true; }); }
}
export class Roots {                                         // area-weighted sampling of a mask on the head
  constructor(d, field) { this.d = d; const f = d.face, m = d.vmap, P = d.pos, c = this.c = new Float64Array(f.length / 3); let s = 0; this.ch = field; for (let i = 0; i < c.length; i++) { const [a, b, e] = [m[f[i * 3]], m[f[i * 3 + 1]], m[f[i * 3 + 2]]], w = (d.hr[a * 4 + field] + d.hr[b * 4 + field] + d.hr[e * 4 + field]) / 765; if (w > 0) { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[e * 3] - P[a * 3], vy = P[e * 3 + 1] - P[a * 3 + 1], vz = P[e * 3 + 2] - P[a * 3 + 2]; s += w * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); } c[i] = s; } this.sum = s; }
  pick(R) { const x = R() * this.sum, c = this.c; let lo = 0, hi = c.length - 1; while (lo < hi) { const k = lo + hi >> 1; if (c[k] < x) lo = k + 1; else hi = k; } let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const d = this.d, m = d.vmap, f = d.face; return { v: [m[f[lo * 3]], m[f[lo * 3 + 1]], m[f[lo * 3 + 2]]], b: [1 - u - v, u, v] }; }
  at(r, A, k = 3) { const o = []; for (let c = 0; c < k; c++) o.push(r.b[0] * A[r.v[0] * k + c] + r.b[1] * A[r.v[1] * k + c] + r.b[2] * A[r.v[2] * k + c]); return o; }
}
// radius of the skull/neck by direction, for pushing hair out of the head
class Skull {
  constructor(P, c, ear, N) { this.c = c; this.W = 72; this.H = 48; const g = this.g = new Float32Array(this.W * this.H); for (let i = 0; i < P.length; i += 3) { const d = [P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2]], l = Math.hypot(...d); if (l > 17 || P[i + 1] < 148 || Math.abs(P[i]) > 9.5 || (ear && ear[i / 3 * 4 + 1] > 25)) continue; if (N && (N[i] * (P[i] - c[0]) + N[i + 1] * (P[i + 1] - c[1]) + N[i + 2] * (P[i + 2] - c[2])) < .45 * Math.hypot(P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2])) continue; const [u, v] = this.uv(d, l); const k = (v | 0) * this.W + (u | 0) % this.W; if (l > g[k]) g[k] = l; } for (let it = 0; it < 6; it++) { const q = g.slice(); for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (!g[y * this.W + x]) { let m = 0, n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const yy = y + b; if (yy < 0 || yy >= this.H) continue; const h = g[yy * this.W + (x + a + this.W) % this.W]; if (h) { m += h; n++; } } if (n) q[y * this.W + x] = m / n; } g.set(q); } }
  uv(d, l) { return [(Math.atan2(d[0], d[2]) / (2 * Math.PI) + .5) * this.W, Math.min(this.H - .01, Math.acos(Math.max(-1, Math.min(1, d[1] / l))) / Math.PI * this.H)]; }
  r(d, l) { const [u, v] = this.uv(d, l), x = u - .5, y = v - .5, x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, W = this.W, H = this.H, g = (i, j) => this.g[Math.min(H - 1, Math.max(0, j)) * W + (i + W) % W]; return (g(x0, y0) * (1 - a) + g(x0 + 1, y0) * a) * (1 - b) + (g(x0, y0 + 1) * (1 - a) + g(x0 + 1, y0 + 1) * a) * b; }
  push(p, h) { const d = [p[0] - this.c[0], p[1] - this.c[1], p[2] - this.c[2]], l = Math.hypot(...d), m = this.r(d, l) + h; if (l < m && l > .01) { const k = m / l; return [this.c[0] + d[0] * k, this.c[1] + d[1] * k, this.c[2] + d[2] * k]; } return p; }
}
export function buildHair(stage, bones, u, head, cfg, joints) {
  if (STYLES[cfg.style]?.flow === 'tied') return buildTied(stage, bones, u, head, cfg, joints);
  const st = STYLES[cfg.style] || STYLES.crop, R = rng(cfg.seed || 11), roots = new Roots(head.d, 0), B = head.base, Nn = head.nrm, C = [0, 163, 2.6], sk = new Skull(B, C, head.d.fld, Nn), K = (cfg.length ?? 1), vol = cfg.volume ?? 1, side = cfg.side ?? 1;
  const long = st.flow === 'part', wavy = (cfg.curl ?? 0) > .04, gseg = long ? 14 : st.curl ? 12 : 7, seg = long ? (wavy ? 36 : 16) : wavy ? 12 : gseg, wh = [1.6 * side, 171.6, -3.5];
  const proj = (d, n) => V.norm(V.add(d, n, -V.dot(d, n)));
  const curlK = (cfg.curl ?? 0) + st.curl;
  // long hair is tucked to the sides of the face and behind the brow line
  const clearFace = (q, sg) => { const lim = 7.9 * S(169.8, 165.5, q[1]) * S(2.2, 5.5, q[2]) * S(147, 151, q[1]); if (Math.abs(q[0]) < lim) { const s = q[0] * sg >= -1 ? sg : Math.sign(q[0]); return [s * lim, q[1], q[2] - (lim - Math.abs(q[0])) * .35]; } return q; };
  function guide(root) {
    const p = roots.at(root, B), n = V.norm(roots.at(root, Nn)), hl = (roots.at(root, head.d.hr, 4)[3] / 255 - .5) * 8;     // cm above the hairline
    const top = S(.38, .85, n[1]), back = S(.2, -.5, n[2]), edge = S(-.1, 1.6, hl); let L = (st.side + (st.back - st.side) * back) * (1 - top) + st.top * top, d, lift = st.lift * vol;
    const frontal = S(4, 10, p[2]);
    if (st.flow === 'crop') { const f = V.add([.35 * side * (p[2] > 0 ? 1 : .3), -.15, .9 * S(-6, 6, p[2]) + .1], [p[0] - wh[0], 0, p[2] - wh[2]], .10); d = proj(V.mix(proj([0, -1, -.35], n), f, top), n); lift = lift * (.35 + .75 * top); }
    else if (st.flow === 'swept') { const f = [side * 1.0, .12, .15 - .75 * S(9, 3, p[2])]; d = proj(V.mix(proj([0, -1, -.55], n), f, S(.30, .72, n[1])), n); const q = S(.30, .75, n[1]); L = (st.side + (st.back - st.side) * back) * (1 - q) + st.top * q * (.72 + .28 * frontal); lift = lift * (.18 + .95 * q); }
    else { const px = 2.2 * side, sg = p[0] > px ? 1 : -1; d = proj([(sg * S(-5, 1, p[2]) + p[0] * .10 * S(1, -5, p[2])) * (.9 + .4 * top), -.35 - .6 * (1 - top), -.35 * S(5, 0, Math.abs(p[0] - px)) - .25], n); L = st.back + (st.top - st.back) * Math.max(top, 1 - back); lift = lift * .8; }
    L *= K * (.35 + .65 * edge) * (.82 + .36 * R()); if (st === STYLES.buzz) L = (st.side + (st.top - st.side) * top) * Math.min(K, 1.6);
    if (st.cut) L = Math.max(4, p[1] - st.cut + 5 * top + (K - 1) * 22) * (.96 + .06 * R()) * (.5 + .5 * edge);   // cut to one line around the head
    const pts = [p], ds = L / gseg, sg = p[0] > 2.2 * side ? 1 : -1; let v = V.norm(V.add(V.mul(n, lift), d)), q = p; const ph = R() * 6.28;
    for (let i = 1; i <= gseg; i++) {
      const t = i / gseg, r = V.norm(V.sub(q, C));
      const g = long ? .16 + 1.25 * S(.02, .30, t) : .02 * L * t; let f = V.add(v, [0, -1, 0], g);
      if (!long) { f = V.add(f, proj(d, r), .10 + .30 * t); f = V.add(f, r, .05 * vol * lift * (1 - t)); if (st.flow === 'swept') f = V.add(f, [0, -1, 0], .12 * t); }
      else { const hd = V.len(V.sub(q, C)), out = hd - sk.r(V.sub(q, C), hd); if (q[1] > 153) { f = V.add(f, r, -.55 * S(.6, 3.2, out)); f = V.add(f, [0, 0, -1], .12 * S(9, 0, q[2]) + .55 * S(169, 163, q[1]) * S(3, 8, q[2])); } else f = V.add(f, [sg * -.06 * S(6, 12, Math.abs(q[0])), 0, .0], 1); }
      v = V.norm(f); q = V.add(q, v, ds);
      const lay = long ? .35 + .9 * Math.sin(Math.min(1, t * 2.2) * 1.57) * (.5 + R() * .1) * vol : (.10 + .05 * i) * Math.min(1, L * .6);
      q = sk.push(q, lay * (long ? S(145, 152, q[1]) : 1));
      if (long && q[1] < 152) { // rest on the shoulders and neck
        const x = Math.abs(q[0]), zc = -2.0, sy = 149.5 - .30 * Math.max(0, x - 5) - .035 * Math.max(0, x - 5) ** 2, dz = (q[2] - zc) / 9.5; const y0 = sy - 5 * Math.max(0, Math.abs(dz) - .35) ** 1.5; if (q[1] < y0 && x < 19) { const front = q[2] > 1; q[2] += (front ? 1 : -1) * Math.min(1.6, (y0 - q[1]) * .55); const lim = front ? 11.5 : -13.5; if (front ? q[2] > lim : q[2] < lim) q[2] = lim + (front ? 1 : -1) * R() * .8; } }
      if (long) q = clearFace(q, sg); pts.push(q);
    }
    return { p, n, pts, L, ph, top };
  }
  const wh2 = 2.2 * side, G = [], ng = long ? 700 : 950; for (let i = 0; i < ng; i++) G.push(guide(roots.pick(R)));
  const sim = st === STYLES.buzz ? null : simulate(G, wh2, st.stiff ?? .64, gseg + 1, joints.c_head, sk, long ? 160 : 56);
  if (sim && !long) {
    sim.short = true;
    // Each rendered lock already blends three guides. Cache the nearest
    // dynamic guide once per source root rather than sorting per strand.
    for (const g of G) g.driver = sim.near(g.p,0).id[0];
  }
  // spatial hash of guides
  const cell = 1.6, H = new Map(), key = p => `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)},${Math.floor(p[2] / cell)}`; G.forEach((g, i) => { const k = key(g.p); (H.get(k) || H.set(k, []).get(k)).push(i); });
  const near = p => { const sd = long && p[2] > -1.5 ? Math.sign(p[0] - wh2) || 1 : 0, o = []; const b = p.map(v => Math.floor(v / cell)); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const i of H.get(`${b[0] + x},${b[1] + y},${b[2] + z}`) || []) { const g = G[i]; if (sd && (g.p[0] - wh2) * sd < 0) continue; o.push([V.len(V.sub(g.p, p)), g]); } if (!o.length) G.forEach(g => o.push([V.len(V.sub(g.p, p)), g])); return o.sort((a, b) => a[0] - b[0]).slice(0, 3); };
  const n = Math.round(st.n * (long && wavy ? .62 : 1) * (cfg.density ?? 1) * (cfg.quality ?? 1)), rb = new Ribbons(stage, bones, u, n, seg, { strands: st.strands, swayK: 0, sim, headBone: joints.c_head }), clump0 = Math.min(.95, st.clump * (cfg.clump ?? 1));
  let miss = 0; for (let i = 0; i < n; i++) {
    const rt = roots.pick(R), p = roots.at(rt, B), nn = V.norm(roots.at(rt, Nn)), hr = roots.at(rt, head.d.hr, 4), hl = (hr[3] / 255 - .5) * 8;
    // Feather the frontal boundary instead of clipping all roots to a single line.
    const hairline = long && p[2]>4.6 ? S(166.5,167.9,p[1]+.14*Math.sin(4*p[0])) : 1;
    if (hr[0] / 255 < R() * .85 || hairline===0 || (hairline<1 && R()>hairline)) { if (++miss < n * 4) i--; continue; }
    // close the parting: roots beside it move to a thin, slightly wandering line, so only a hint of scalp shows
    if (long && p[1] > 168) { const e = p[0] - wh2, w = Math.abs(e), pull = S(1.7, .5, w); p[0] -= e * pull * (.55 + .4 * R()) - .07 * Math.sin(p[2] * 2.1) * pull; const u = sk.push(p, .06); p[0] = u[0]; p[1] = u[1]; p[2] = u[2]; }
    const g3 = near(p), stray = st !== STYLES.buzz && R() < (long ? .035 : .07)*(cfg.flyaways ?? 1), g = g3[0][1], pts = []; let ws = g3.map(([d]) => 1 / (d * d + .04)); const s0 = ws.reduce((a, b) => a + b); ws = ws.map(w => w / s0);
    const len = (stray ? .8 + R() * .45 : st.cut ? .9 + R() * .12 : .72 + R() * .34) * (hl < .5 ? .45 + .5 * R() : 1), off = V.sub(p, g.p), j = [R() - .5, R() - .5, R() - .5], fr = .8 + R() * .9, ph = g.ph + (R() - .5) * (long && wavy ? .9 : 1.6), cr = (.10 + .16 * R()) * curlK * (stray ? 1.5 : 1);
    const clump = clump0 * (long ? 1 : .35 + .65 * S(.3, .75, nn[1])), amp = st.wave * (cfg.wave ?? 1) * (stray ? 2.4 : 1);
    // long hair: away from the head a strand is built around the simulated guides it follows, and gathers to the nearest one
    const fo = long ? sim.near(p, p[2] > -1.5 ? Math.sign(p[0] - wh2) || 1 : 0) : null, wk = [], lock = st.cut ? .3 * R() : .55 + .4 * R(), own = st.cut ? 0 : .25 + .5 * R();
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, x = Math.min(gseg, t * len * gseg), a = Math.min(gseg - 1, Math.floor(x)), f = x - a; let q = [0, 0, 0];
      // blend of the three nearest guides, drifting to the nearest one (the clump) near the tip
      const cl = clump * S(.1, 1, t); for (let m = 0; m < g3.length; m++) { const o = g3[m][1], c = V.sub(V.add(V.mul(o.pts[a], 1 - f), o.pts[Math.min(gseg, a + 1)], f), o.p), w = ws[m] * (1 - cl) + (m === 0 ? cl : 0); q = V.add(q, c, w); }
      q = V.add(V.add(q, p), off, -cl * .92);
      if (long) { const c = lock * S(.12, .7, t), w = fo.w.map((v, m) => v * (1 - c) + (m ? 0 : c)); wk.push(w); let b = [0, 0, 0], b0 = [0, 0, 0]; fo.id.forEach((id, m) => { const o = sim.shape[id]; b = V.add(b, V.mix(o[a], o[Math.min(gseg, a + 1)], f), w[m]); b0 = V.add(b0, o[0], w[m]); }); q = V.mix(q, V.add(b, V.sub(p, b0), 1 - own * S(.1, .8, t)), S(.12, .42, t)); }
      const L = g.L * len * t, am = amp * Math.min(1, L * .25) ; q = V.add(q, [Math.sin(L * fr + ph) * am + j[0] * am * 1.5 * t, Math.cos(L * fr * .8 + ph * 1.7) * am * .5 + j[1] * am * t, Math.sin(L * fr * 1.1 + ph * 2.3) * am + j[2] * am * 1.5 * t]);
      if (curlK) { const w = L * (long ? Math.min(1.35, 6.283 * seg / (7 * g.L * len)) : 3.6), r = long ? cr * 4.2 * S(.5, 9, L) : cr * Math.min(1, L * 1.2) * 2.2; q = V.add(q, [Math.cos(w + ph) * r, Math.sin(w * .9 + ph) * r * .6, Math.sin(w + ph) * r]); }
      if (long && k > 1) { const e = clearFace(q, p[0] > 2.2 * side ? 1 : -1); q = V.mix(q, e, S(0, .28, t)); } if (k) q = sk.push(q, .03 + (long ? .10 * S(145, 152, q[1]) - .1 : .02 * k)); pts.push(k ? q : V.add(p, nn, -.04));
    }
    if (long) { let bad = false; for (let k = 1; k <= seg; k++) if (!(V.len(V.sub(pts[k], pts[k - 1])) < (wavy ? 5 : 3.2) * g.L / seg) || pts[k][1] > 176) bad = true; if (bad) { if (++miss < n * 4) i--; continue; } }
    const hmax = long ? 1.6 : Math.max(.25, Math.min(3.2, g.L * .55 * st.lift)), ao = (t, q) => { const d = V.sub(q, C), l = V.len(d), h = l - sk.r(d, l); const b = long ? .2 : .2 + .28 * (1 - S(1, 3, g.L)); return b + (1 - b) * S(-.05, hmax * .85, h) * (.55 + .45 * S(0, .3, t)); };
    const v0 = rt.v[0] * 4; let si = Array.from(head.d.si.subarray(v0, v0 + 4)), sw = Array.from(head.d.sw.subarray(v0, v0 + 4)); if (!long && p[1] > 158) { si = [joints.c_head, 0, 0, 0]; sw = [65535, 0, 0, 0]; }
    const nd = V.norm(V.add(nn, V.norm(V.sub(pts[Math.min(seg, 3)], C)), 1.2)); rb.put(i, pts, nd, st.w * (.32 + .68*hairline) * (stray ? .4 : .7 + .6 * R()) * (hl < .6 ? .4 : 1) * (long ? 1 : .42 + .58 * S(.35, .7, nn[1])), ao, R(), sim ? null : si, sw);
    if (long) rb.follow(i, fo.id, wk, len * gseg / seg, g.L / gseg);
    else if (sim) rb.follow(i, g3.map(pair=>pair[1].driver), ws, len*gseg/seg, g.L/gseg);
  }
  rb.done(); rb.sim = sim; return rb;
}
// pick well-spread guides to simulate; near(root) gives the ones a strand should follow
function simulate(G, part, stiff, K, headBone, sk, count = 160) {
  const pick = [0], d = G.map(g => V.len(V.sub(g.p, G[0].p))); while (pick.length < Math.min(count, G.length)) { let m = 0; for (let i = 1; i < G.length; i++) if (d[i] > d[m]) m = i; pick.push(m); G.forEach((g, i) => d[i] = Math.min(d[i], V.len(V.sub(g.p, G[m].p)))); }
  const gs = pick.map(i => G[i]).map(g => ({ p: g.p, side: Math.sign(g.p[0] - part) || 1, pts: g.pts, goal: g.pts.map((q, k) => k === 0 ? 1 : k === 1 ? .9 : Math.max(stiff * (1 - .6 * k / K) * (stiff > .03 ? 1 : S(140, 152, q[1])), .8 * S(154, 162, q[1]))) }));
  const sim = new HairSim(gs, K, { head: headBone, skull: sk });
  sim.shape = gs.map(g => g.pts);
  sim.near = (p, sd) => { const o = []; gs.forEach((g, i) => { if (!sd || g.side === sd) o.push([V.len(V.sub(g.p, p)), i]); }); o.sort((a, b) => a[0] - b[0]); const t = o.slice(0, 3), w = t.map(a => 1 / (a[0] * a[0] + .3)), q = w.reduce((a, b) => a + b, 0); return { id: t.map(a => a[1]), w: w.map(a => a / q) }; };
  return sim;
}
// Tied hair: every hair runs over the scalp to one point; from there it falls as a tail or is wound into a bun.
function buildTied(stage, bones, u, head, cfg, joints) {
  const st = STYLES[cfg.style], bun = cfg.style === 'bun', R = rng(cfg.seed || 11), roots = new Roots(head.d, 0), B = head.base, Nn = head.nrm, C = [0, 163, 2.6], sk = new Skull(B, C, head.d.fld, Nn), q = cfg.quality ?? 1, dn = cfg.density ?? 1, vol = cfg.volume ?? 1, K = cfg.length ?? 1, wavy = (cfg.curl ?? 0) > .04, seg = wavy ? 24 : 14;
  const h = Math.min(1, Math.max(0, cfg.tie ?? .6)), an = -.42 + 1.5 * h, dir = [0, Math.sin(an), -Math.cos(an)], rad = d => sk.r(V.mul(d, 10), 10), TR = rad(dir), T = V.add(C, dir, TR + .95), N = V.norm(V.add(dir, [0, .25, 0])), ax = V.norm([1, 0, 0]), ay = V.norm([N[1] * ax[2] - N[2] * ax[1], N[2] * ax[0] - N[0] * ax[2], N[0] * ax[1] - N[1] * ax[0]]);
  // the tail: guides around its axis, first pushed out by the tie, then hanging
  const L = bun ? 1 : st.tail * K, GK = 15, NG = bun ? 1 : 36, Gd = []; for (let i = 0; i < NG; i++) { const a = i * 2.4, r = Math.sqrt((i + .5) / NG), pts = []; let p = V.add(V.add(T, ax, Math.cos(a) * r * .8), ay, Math.sin(a) * r * .8), v = V.norm(V.add(V.add(N, ax, Math.cos(a) * r * .21 * vol), ay, Math.sin(a) * r * .21 * vol)); for (let k = 0; k < GK; k++) { pts.push(p); v = V.norm(V.add(v, [0, -1, 0], .22 + .34 * k / GK)); p = V.add(p, v, L * (.86 + .14 * (1 - r) + .1 * R()) / (GK - 1)); } Gd.push({ p: pts[0], pts, side: 1, goal: pts.map((_, k) => k === 0 ? 1 : k === 1 ? .75 : .16 * Math.max(0, 1 - k / 4) + .002), a, r }); }
  const sim = new HairSim(Gd, GK, { head: joints.c_head, skull: sk, damp: .95, hold: .22 }), n0 = Math.round(st.n * dn * q), n1 = Math.round(st.nt * dn * q * (wavy ? .8 : 1)), rb = new Ribbons(stage, bones, u, n0 + n1, seg, { strands: st.strands, sim, headBone: joints.c_head }), still = i => rb.follow(i, [0, 0, 0], [0, 0, 0], 0, 1), knots = 34, tied = Array.from({ length: knots }, () => [(R() - .5) * 1.5, (R() - .5) * 1.5]);
  let miss = 0; for (let i = 0; i < n0; i++) {
    const rt = roots.pick(R), p = roots.at(rt, B), nn = V.norm(roots.at(rt, Nn)), hr = roots.at(rt, head.d.hr, 4), hl = (hr[3] / 255 - .5) * 8; if (hr[0] / 255 < R() * .8) { if (++miss < n0 * 4) i--; continue; }
    const d0 = V.norm(V.sub(p, C)), cs = Math.max(-1, Math.min(1, V.dot(d0, dir))), om = Math.acos(cs), so = Math.sin(om) || 1e-3, r0 = V.len(V.sub(p, C)), cut = R() < .012 ? .25 + .3 * R() : 1, lane = Math.atan2(d0[0], d0[1] * .8 + .2) * 5.4, kn = tied[Math.abs(Math.round(lane * 3 + 40)) % knots], lay = (.30 + .55 * R() ** .7) * (.55 + .6 * vol), loose = R() < .012*(cfg.flyaways ?? 1) ? .25 + R() * .4 : 0, pts = [];
    for (let k = 0; k <= seg; k++) { const t = k / seg * cut, a = Math.sin((1 - t) * om) / so, b = Math.sin(t * om) / so, d = V.norm(V.add(V.mul(d0, a), dir, b)), up = Math.sin(Math.min(1, t * 1.25) * 3.14) * .5 + S(0, .25, t) * .5, wv = Math.sin(t * om * 9 + lane * 2.1) * .05 * S(0, .2, t); let r = rad(d) + lay * S(-.02, .26, t) + loose * up + wv + .9 * S(.78, 1, t); if (k === 0) r = Math.min(r0, rad(d)) - .03; let e = V.add(C, d, r); e = V.add(V.add(e, ax, kn[0] * S(.55, 1, t) * .75), ay, kn[1] * S(.55, 1, t) * .75); pts.push(e); }
    const groove = .72 + .28 * Math.sin(lane * 2.1 + 1) ; rb.put(i, pts, V.norm(V.add(nn, d0)), st.w * (loose ? .35 : .6 + .6 * R()) * (hl < .7 ? .5 : 1), t => (.55 + .45 * S(.02, .2, t)) * groove * (1 - .45 * S(.82, 1, t)), R()); still(i);
  }
  const RB = 2.75 * (.75 + .3 * vol) * (.85 + .2 * K), BC = V.add(T, N, RB * .80), locks = Array.from({ length: 9 }, (_, i) => ({ a: i * .698, tilt: .28 + .16 * R(), ph: R() * 6.28, r: .78 + .22 * R(), sq: .9 + .2 * R() }));
  for (let j = 0; j < n1; j++) {
    const i = n0 + j, pts = [], z = R();
    if (bun) { // wound locks: each runs around the axis while it climbs and dives, so neighbours cross
      const l = locks[j % locks.length], rr = Math.sqrt(R()) * .92, th = R() * 6.28, a0 = l.a + (R() - .5) * .5, turn = 2.5 + 1.2 * R(), free = R() < .03 ? .5 + .6 * R() : 0; const lat0 = (j % locks.length) / (locks.length - 1) * 1.9 - .62;
      for (let k = 0; k <= seg; k++) { const t = k / seg, a = a0 + t * turn, tw = th + t * 4.5, la = lat0 * (1 - .15 * t) + l.tilt * Math.sin(a * 1.0 + l.ph), rl = Math.max(.2, Math.cos(la)), rB = RB * l.r + Math.cos(tw) * rr * .85 + free * Math.sin(t * 3.14), lb = la + Math.sin(tw) * rr * .85 / RB; const c1 = Math.cos(a) * Math.cos(lb) * rB, c2 = Math.sin(a) * Math.cos(lb) * rB, c3 = Math.sin(lb) * rB * .82; pts.push(V.add(V.add(V.add(BC, ax, c1), ay, c2), N, c3)); }
      const sh = .35 + .65 * S(-.2, .75, Math.cos(th)); rb.put(i, pts, V.norm(V.sub(pts[seg >> 1], BC)), st.w * (.7 + .6 * R()), () => sh, z); still(i); continue;
    }
    const a = R() * 6.28, r = Math.sqrt(R()), len = (.70 + .30 * R()) * (R() < .1 ? .75 : 1), ph = Math.floor(a * 2.2) * 1.7, f0 = 6.283 * seg / (7 * L * len), id = Gd.map((g, m) => [(Math.cos(g.a) * g.r - Math.cos(a) * r) ** 2 + (Math.sin(g.a) * g.r - Math.sin(a) * r) ** 2, m]).sort((x, y) => x[0] - y[0]).slice(0, 3), w = id.map(x => 1 / (x[0] + .01)), sw = w.reduce((x, y) => x + y), W = w.map(x => x / sw);
    for (let k = 0; k <= seg; k++) { const t = k / seg, x = Math.min(GK - 1, t * len * (GK - 1)), b = Math.min(GK - 2, Math.floor(x)), f = x - b; let p = [0, 0, 0]; id.forEach(([, m], c) => { const g = Gd[m].pts; p = V.add(p, V.mix(g[b], g[b + 1], f), W[c]); }); const l = L * t * len, thin = 1 - .75 * S(.45, 1, t), o = .55 * thin; p = V.add(p, [Math.cos(ph + a * 3) * o * S(0, .2, t) + (R() - .5) * .06, 0, Math.sin(ph + a * 3) * o * S(0, .2, t)]); p = V.add(p, [Math.sin(l * .55 + ph) * st.wave * S(1, 8, l), 0, Math.cos(l * .5 + ph) * st.wave * S(1, 8, l)]); if (wavy) { const w = l * Math.min(1.35, f0) + ph, c = (cfg.curl) * .75 * S(.5, 8, l); p = V.add(p, [Math.cos(w) * c, 0, Math.sin(w) * c]); } pts.push(p); }
    rb.put(i, pts, V.norm(V.add(V.mul(ax, Math.cos(a) * r), [0, .2, -1], .4)), st.w * (.7 + .6 * R()), .35 + .65 * r, z); rb.follow(i, id.map(x => x[1]), W, len * (GK - 1) / seg, L / (GK - 1));
  }
  rb.done(); rb.texture = sim.tex; if (!bun) rb.sim = sim;
  // the elastic
  const m = new THREE.MeshPhysicalNodeMaterial(); m.positionNode = skinNode(bones); m.colorNode = mix(vec3(.018, .017, .02), vec3(.5), stage.clay); m.roughnessNode = float(.8);
  const tg = new THREE.TorusGeometry(bun ? 1.25 : 1.12, .30, 10, 28), tp = tg.attributes.position, tn = tg.attributes.normal, nv = tp.count, si = new Uint16Array(nv * 4), sw = new Uint16Array(nv * 4), at = V.add(T, N, .15); for (let i = 0; i < nv; i++) { const e = v => V.add(V.add(V.mul(ax, v[0]), ay, v[1]), N, v[2]), p = V.add(at, e([tp.getX(i), tp.getY(i), tp.getZ(i)])), n = e([tn.getX(i), tn.getY(i), tn.getZ(i)]); tp.setXYZ(i, ...p); tn.setXYZ(i, ...n); si[i * 4] = joints.c_head; sw[i * 4] = 65535; }
  tg.setAttribute('si', new THREE.BufferAttribute(si, 4)); tg.setAttribute('sw', new THREE.BufferAttribute(sw, 4, true)); const tie = new THREE.Mesh(tg, m); tie.frustumCulled = false; tie.castShadow = tie.receiveShadow = true; rb.mesh.add(tie); return rb;
}
// ---------------------------------------------------------------- brows and lashes: rebuilt on the moving face every frame
export class FaceHair {
  constructor(stage, bones, u, head, eyes, J, cfg = {}) {
    this.head = head; this.eyes = eyes; const R = rng(5), roots = this.roots = new Roots(head.d, 1), n = 1400; this.J = J;
    this.br = new Ribbons(stage, bones, u, n, 4, { dynamic: true, minPx: .3, shadow: false, taper: .8, alpha: .8, lite: 1.25 }); this.list = [];
    for (let i = 0; i < n; i++) { const r = roots.pick(R), p = roots.at(r, head.d.pos), s = Math.sign(p[0]), x = (Math.abs(p[0]) - 1.35) / 4.2, up = Math.max(0, 1 - x * 2.4) * .95 + .12, below = (p[1] - (164.05 + .85 * Math.sin(Math.min(1, Math.max(0, x)) * 2.25) - .55 * x ** 3)) * 1.3;
      this.list.push({ r, s, d: V.norm([s * (.35 + .75 * Math.min(1, x * 2.6)), up - below * .9 - .25 * Math.max(0, x - .55) + (R() - .5) * .22, -.12 - .45 * x]), L: (.42 + .42 * R()) * (1 - .38 * Math.max(0, x - .4)), w: .011 + .007 * R(), h: .02 + .05 * R(), z: R() }); }
    this.lash = []; const d = head.d, re = d.re; for (const s of [0, 1]) { const c = eyes[s].c, side = eyes[s].side, P = []; for (let i = 0; i < head.n; i++) if ((re[i] === 5) && Math.sign(d.pos[i * 3]) === side) { const x = d.pos[i * 3] - c.x, y = d.pos[i * 3 + 1] - c.y, z = d.pos[i * 3 + 2] - c.z; P.push([Math.atan2(x, z), Math.asin(y / Math.hypot(x, y, z)), i]); }
      P.sort((a, b) => a[0] - b[0]); const a0 = P[0], a1 = P[P.length - 1], line = a => a0[1] + (a1[1] - a0[1]) * (a - a0[0]) / (a1[0] - a0[0]); const U = P.filter(p => p[1] > line(p[0]) + .02), Lo = P.filter(p => p[1] < line(p[0]) - .02);
      const add = (Q, cnt, upper) => { let cj = 0; for (let i = 0; i < cnt; i++) { if (R() < .38) cj = (R() - .5) * .5; const f = (upper ? .08 : .12) + (upper ? .90 : .84) * (i + R() * .9) / cnt, o = side < 0 ? 1 - f : f, x = o * (Q.length - 1), k = Math.min(Q.length - 2, Math.floor(x)); this.lash.push({ s, upper, a: Q[k][2], b: Q[k + 1][2], f: x - k, out: f, L: (upper ? .36 + .26 * f + .16 * R() : .18 + .14 * R()) * (upper ? S(0, .25, f) * .5 + .5 : 1), j: [cj + (R() - .5) * .2, (R() - .5) * .22], z: R() }); } }; add(U, 120, true); add(Lo, 54, false); }
    this.la = new Ribbons(stage, bones, u, this.lash.length, 5, { dynamic: true, minPx: .3, shadow: false, taper: .85 }); this.group = [this.br.mesh, this.la.mesh]; this.first = true; this.lashK = 1; this.browK = 1;
  }
  update() {
    const H = this.head, C = H.cur, N = H.nrm, si = [this.J.c_head, 0, 0, 0], sw = [65535, 0, 0, 0], f = this.first;
    this.list.forEach((b, i) => { const p = this.roots.at(b.r, C), n = V.norm(this.roots.at(b.r, N)), d = V.norm(V.add(b.d, n, -V.dot(b.d, n))), L = b.L * this.browK, P = []; for (let k = 0; k <= 4; k++) { const t = k / 4; P.push(V.add(V.add(p, d, L * t), n, b.h * Math.sin(t * 2.6) * 1.3 + .012 - .10 * t * t * L)); } this.br.put(i, P, n, b.w, .85, b.z, f ? si : null, sw); });
    this.lash.forEach((l, i) => { const c = this.eyes[l.s].c, a = l.a * 3, b = l.b * 3, p = [C[a] + (C[b] - C[a]) * l.f, C[a + 1] + (C[b + 1] - C[a + 1]) * l.f, C[a + 2] + (C[b + 2] - C[a + 2]) * l.f], o = V.norm([p[0] - c.x, p[1] - c.y, p[2] - c.z]), sd = this.eyes[l.s].side, up = [0, 1, 0], u2 = V.norm(V.add(up, o, -o[1])), lat = [sd * (l.out - .38) * 1.05 + l.j[0], 0, 0], P = [p], K = l.upper ? 1 : -1; let q = p; const L = l.L * this.lashK;
      for (let k = 1; k <= 5; k++) { const t = k / 5, curl = (l.upper ? -.55 + 1.45 * t : .25 + .75 * t) + l.j[1]; const dir = V.norm(V.add(V.add(o, u2, K * curl), lat)); q = V.add(q, dir, L / 5); P.push(q); } this.la.put(i, P, o, l.upper ? .017 : .011, .75, l.z, f ? si : null, sw); });
    this.first = false; this.br.done(f); this.la.done(f); if (f) return;
  }
}
