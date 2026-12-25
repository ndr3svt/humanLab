// Teeth, gums, tongue and the dark interior. The lower set and the tongue follow the jaw motion that is
// measured from the jaw expression shapes; the lining hangs from the live inner lip rim.
import { THREE, T } from './gfx.js';
const { Fn, vec3, vec4, float, uniform, attribute, mix, smoothstep, exp, positionLocal, abs } = T;
const arch = x => 13.02 - .36 * x * x - .012 * x ** 4;
function archPath(n = 200, xm = 2.75) { const P = [[0, arch(0), 0]]; let s = 0, x = 0; const D = xm / n; for (let i = 0; i < n; i++) { const a = arch(x); x += D; s += Math.hypot(D, arch(x) - a); P.push([x, arch(x), s]); } return s0 => { const s1 = Math.min(Math.abs(s0), s); let i = 1; while (i < P.length - 1 && P[i][2] < s1) i++; const a = P[i - 1], b = P[i], t = (s1 - a[2]) / (b[2] - a[2]), g = Math.sign(s0) || 1; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x: g * (a[0] + dx * t), z: a[1] + dz * t, tx: dx / l, tz: g * dz / l }; }; }
// what can differ from mouth to mouth. size and long: -1 to 1; gap: between the front teeth, 0 to 1; crooked: 0 to 1
export const TEETH = { size: 0, long: 0, gap: 0, crooked: .25, white: .5 };
const widths = (upper, o) => (upper ? [.86, .66, .77, .69, .67, .98, .92] : [.54, .60, .70, .70, .70, 1.04, .98]).map((w, k) => w * (1 + .10 * o.size * (k < 4 ? 1 : .4))), start = (upper, o) => .008 + .11 * o.gap * (upper ? 1 : .25), odd = (k, s, q) => { const x = Math.sin(k * 12.9898 + s * 4.1414 + q * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
function teeth(upper, o = TEETH) {
  const path = archPath(), W = widths(upper, o), H = (upper ? [1.02, .88, .98, .82, .76, .70, .66] : [.86, .88, .98, .84, .78, .70, .66]).map((h, k) => h * (1 + .16 * o.long * (k < 3 ? 1 : .3))), D = [.5, .45, .62, .78, .86, 1.0, 1.0];
  const p = [], c = [], ix = [], back = upper ? 0 : .22, edge = upper ? 155.42 : 155.60, dir = upper ? 1 : -1;
  for (const s of [-1, 1]) { let a = start(upper, o); for (let k = 0; k < 7; k++) {
    const w = W[k], h = H[k], d = D[k], q = path(s * (a + w / 2)), m = o.crooked * (k < 5 ? 1 : .3) * (upper ? .8 : 1.15), turn = m * odd(k, s, upper ? 1 : 2) * .42, out = m * odd(k, s, upper ? 3 : 4) * .10, tilt = m * odd(k, s, upper ? 5 : 6) * .13, drop = m * odd(k, s, upper ? 7 : 8) * .09, ct = Math.cos(turn), sn1 = Math.sin(turn); a += w + .012; const NU = 18, NV = 14, b = p.length / 3, step = [0, .07, -.02, .05, .09, .12, .16][k] * (upper ? 1 : .6), jit = Math.sin(k * 7.3 + s * 2.1 + (upper ? 0 : 3)) * .5;
    for (let j = 0; j <= NV; j++) { const v = j / NV; // 0 cutting edge, 1 under the gum
      const wide = .80 + .20 * Math.sin(Math.min(1, v * 1.7 + .32) * 1.57) - .20 * Math.max(0, v - .5) ** 1.4 * 1.8, thick = k > 2 ? .92 - .15 * v : .26 + .74 * Math.min(1, v * 1.15) ** .8, cap = j === 0 ? .25 : 1, rnd = Math.min(1, .62 + v * 5);
      for (let i = 0; i <= NU; i++) { const f = i / NU * 2 * Math.PI, e = .62, cs = Math.cos(f), sn = Math.sin(f), sx = Math.sign(cs) * Math.abs(cs) ** e * w * .5 * wide * cap * (j === 0 ? 1 : rnd), sz = Math.sign(sn) * Math.abs(sn) ** e * d * .5 * thick * cap - .02 * (1 - v) * 2;
        const bulge = sn > 0 ? .035 * Math.sin(Math.min(1, v * 1.3) * Math.PI) : 0, can = k === 2 ? .10 * Math.abs(cs) * (1 - Math.min(1, v * 3)) : .02 * cs * cs * (1 - Math.min(1, v * 4)); const zz = sz + bulge - d * .5;
        const X = (sx + jit * .01) * ct - (zz + d * .5) * sn1 + tilt * v * h, Z = (sx + jit * .01) * sn1 + (zz + d * .5) * ct - d * .5 + out; p.push(q.x + q.tx * X - q.tz * Z, edge + dir * (v * h * 1.18 + step + can + drop - .16 * o.long * (k < 3 ? .5 : .1) * (1 - v)), q.z + q.tz * X + q.tx * Z - back + jit * .02);
        const g = v; c.push(1 - g * .05, 1 - g * .13 - .015 * k, 1 - g * .26 - .035 * k, k < 3 ? v : 1); } }       // the fourth number: how far from the cutting edge, where enamel lets light through
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const m = b + j * (NU + 1) + i, n = m + NU + 1; if (upper) ix.push(m, m + 1, n, m + 1, n + 1, n); else ix.push(m, n, m + 1, m + 1, n, n + 1); }
  } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function gums(upper, o = TEETH) {
  const path = archPath(), W = widths(upper, o), cum = [start(upper, o) - .008]; W.forEach(w => cum.push(cum.at(-1) + w + .012)); const S = cum.at(-1), N = 160, M = 12, p = [], ix = [], dir = upper ? 1 : -1, y0 = upper ? 155.42 + .84 : 155.60 - .74, back = upper ? 0 : .22;
  for (let i = 0; i <= N; i++) { const s = (i / N * 2 - 1) * S, q = path(s), a = Math.abs(s); let k = 0; while (k < 6 && a > cum[k + 1]) k++; const u = Math.max(0, (a - cum[k]) / W[k]), sc = .15 * (1 - Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) ** .7);
    for (let j = 0; j <= M; j++) { const f = j / M, an = -.35 + f * 3.8, r = .36; const zz = Math.sin(an + .5) * r - .28 - f * .18, yy = -Math.cos(an) * .34 + .42 + Math.min(1, f * 1.2) * .3; p.push(q.x + -q.tz * zz, y0 + dir * (yy - (j < 4 ? sc : 0)), q.z + q.tx * zz - back + .03); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function tongue() {
  const p = [], ix = [], N = 40, M = 28; for (let i = 0; i <= N; i++) { const t = i / N; for (let j = 0; j <= M; j++) { const f = j / M * 2 * Math.PI, w = 1.95 * Math.pow(Math.sin(Math.min(1, (1 - t) * 1.35 + .03) * 1.57), .75) * (t > .995 ? .05 : 1), h = .62 * Math.pow(Math.max(0, 1 - t ** 3), .5) + .04, cs = Math.cos(f), sn = Math.sin(f); const groove = -.13 * Math.exp(-((cs * w / .35) ** 2)) * (sn > 0 ? 1 : 0) * (1 - t * .5); p.push(cs * w, 154.72 + .42 * Math.sin(t * 2.4) * (1 - t * .55) + sn * h * (sn > 0 ? 1 : .8) + groove, 6.4 + 5.75 * t); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export class Mouth {
  constructor(stage, head) {
    this.head = head; this.group = []; this.open = uniform(0); const d = head.d;
    // light only reaches the front of the mouth, and only when it is open
    const depth = positionLocal.z.toVarying(), dark = Fn(() => { const f = exp(depth.sub(13.1).mul(.62)).min(1); return f.mul(smoothstep(-.05, 1.2, this.open).mul(.72).add(.14)); })();
    const mk = (col, rough, cc, lit = dark) => { const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = vec4(mix(col.mul(lit), vec3(.5).mul(lit), stage.clay), 1); m.roughness = rough; m.clearcoat = cc; m.clearcoatRoughness = .08; m.clearcoatNode = lit.mul(cc); m.aoNode = lit; return m; };
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.frustumCulled = false; o.receiveShadow = true; this.group.push(o); return o; };
    this.white = uniform(.5); const tint = attribute('tint', 'vec4').toVarying(), glass = smoothstep(.30, .02, tint.w), shine = Fn(() => exp(depth.sub(12.9).mul(.55)).min(1).mul(smoothstep(-.05, .6, this.open).mul(.80).add(.14)))(), enamel = mix(mix(vec3(.76, .62, .45), vec3(.95, .915, .87), this.white).mul(mix(tint.xyz, vec3(1), this.white.sub(.5).max(0).mul(1.1))), vec3(.66, .69, .73), glass.mul(.38)), tm = mk(enamel, .17, 1, shine), gm = mk(vec3(.52, .17, .155), .35, .8);
    this.up = [add(teeth(true), tm), add(gums(true), gm)]; this.lo = [add(teeth(false), tm), add(gums(false), gm)];
    const pn = T.mx_noise_float(positionLocal.mul(9)).mul(.12).add(1); this.tg = add(tongue(), mk(vec3(.62, .21, .19).mul(pn), .5, .28)); this.tg.material.specularIntensity = .5;
    // lining: rings from the live rim to the throat
    this.rim = d.rimM; const n = this.rim.length, K = 6; this.K = K; const g = new THREE.BufferGeometry(); this.lp = new Float32Array((n * K + 1) * 3); g.setAttribute('position', this.la = new THREE.BufferAttribute(this.lp, 3)); const ix = []; for (let k = 0; k < K - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; ix.push(a, b, a + n, b, b + n, a + n); } for (let i = 0; i < n; i++) ix.push((K - 1) * n + i, (K - 1) * n + (i + 1) % n, K * n); g.setIndex(ix); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n * K + 1) * 3).map((_, i) => i % 3 === 2 ? 1 : 0), 3));       // closed at the throat
    this.lining = add(g, mk(vec3(.40, .10, .09), .62, .05)); this.lining.material.specularIntensity = .15;
    // rigid jaw motion of each jaw shape, measured at the chin
    const sel = []; for (let i = 0; i < head.n; i++) { const x = d.pos[i * 3], y = d.pos[i * 3 + 1], z = d.pos[i * 3 + 2]; if (Math.abs(x) < 1.8 && y > 151.6 && y < 153.6 && z > 12) sel.push(i); } this.jaw = {};
    const S = new Set(sel); for (const e of [24, 25, 26, 27]) { const m = [0, 0, 0]; for (let k = d.ex_st[e]; k < d.ex_st[e + 1]; k++) if (S.has(d.ex_i[k])) for (let c = 0; c < 3; c++) m[c] += d.ex_d[k * 3 + c] * d.ex_s[e] / sel.length; this.jaw[e] = m; }
    this.piv = [0, 158.6, 2.4]; this.chin = [0, 152.6, 13.4];
  }
  // o: see TEETH. New teeth need new gums
  shape(o) { this.white.value = o.white; const k = JSON.stringify([o.size, o.long, o.gap, o.crooked]); if (k === this.cast) return; this.cast = k; for (const [set, upper] of [[this.up, true], [this.lo, false]]) [teeth, gums].forEach((f, i) => { set[i].geometry.dispose(); set[i].geometry = f(upper, o); }); }
  fit() {                                         // place the teeth for this identity
    const h = this.head, d = h.d, avg = (y0, y1) => { const m = [0, 0, 0]; let n = 0; for (let i = 0; i < h.n; i++) { const x = d.pos[i * 3], y = d.pos[i * 3 + 1], z = d.pos[i * 3 + 2]; if (Math.abs(x) < 1.5 && y > y0 && y < y1 && z > 12.4) { for (let c = 0; c < 3; c++) m[c] += h.base[i * 3 + c] - d.pos[i * 3 + c]; n++; } } return m.map(v => v / n); };
    this.uo = avg(155.9, 157.2); this.lw = avg(153.8, 155.2); let a = -9, b = 9, a0 = -9, b0 = 9; for (const i of this.rim) { a = Math.max(a, h.base[i * 3]); b = Math.min(b, h.base[i * 3]); a0 = Math.max(a0, d.pos[i * 3]); b0 = Math.min(b0, d.pos[i * 3]); } this.sx = Math.min(1.12, Math.max(.9, (a - b) / (a0 - b0)));
    this.lw[1] = this.uo[1] * .7 + this.lw[1] * .3; this.lw[2] = this.uo[2] * .7 + this.lw[2] * .3;
  }
  update(E, headM) {
    const c = [0, 0, 0]; for (const e of [24, 25, 26, 27]) for (let k = 0; k < 3; k++) c[k] += this.jaw[e][k] * E[e];
    const P = this.piv, q = this.chin, ry = q[1] - P[1], rz = q[2] - P[2], th = Math.atan2(-c[1], rz) * .98; const cs = Math.cos(th), sn = Math.sin(th), ny = ry * cs - rz * sn, nz = ry * sn + rz * cs, t = [c[0], c[1] - (ny - ry), c[2] - (nz - rz)];
    const J = new THREE.Matrix4().makeTranslation(P[0] + t[0], P[1] + t[1], P[2] + t[2]).multiply(new THREE.Matrix4().makeRotationX(th)).multiply(new THREE.Matrix4().makeTranslation(-P[0], -P[1], -P[2]));
    const mv = (o, s) => new THREE.Matrix4().makeTranslation(o[0], o[1], o[2] - .14).multiply(new THREE.Matrix4().makeScale(s, 1, 1));
    const U = headM.clone().multiply(mv(this.uo, this.sx)), L = headM.clone().multiply(J).multiply(mv(this.lw, this.sx)); for (const m of this.up) { m.matrix.copy(U); m.matrixWorldNeedsUpdate = true; } for (const m of this.lo) { m.matrix.copy(L); m.matrixWorldNeedsUpdate = true; } this.tg.matrix.copy(L); this.tg.matrixWorldNeedsUpdate = true; this.lining.matrix.copy(headM); this.lining.matrixWorldNeedsUpdate = true;
    const C = this.head.cur, n = this.rim.length, o = this.lp; let y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++) { const a = this.rim[i] * 3; y0 = Math.min(y0, C[a + 1]); y1 = Math.max(y1, C[a + 1]); } const my = (y0 + y1) / 2; this.open.value = y1 - y0;
    for (let k = 0; k < this.K; k++) { const f = k / (this.K - 1), w = f * f; for (let i = 0; i < n; i++) { const a = this.rim[i] * 3, b = (k * n + i) * 3, x = C[a], y = C[a + 1], z = C[a + 2], up = y > my ? 1 : -1, g = Math.sin(Math.min(1, f * 1.6) * 1.57); o[b] = x * (1 + .75 * g - .6 * w) + (k ? 0 : Math.sign(x) * .03); o[b + 1] = y + up * (k ? 0 : .03) + up * (1.35 * g + (up < 0 ? .35 * g : 0)) * (1 - .4 * w) * Math.min(1, .25 + Math.abs(y - my) * 2 + .4 * (1 - Math.abs(x) / 2.6)); o[b + 2] = z - 8 * f - .25 * g - (k ? 0 : .02); } } { const c = this.K * n * 3; o[c] = o[c + 1] = o[c + 2] = 0; for (let i = (this.K - 1) * n * 3; i < c; i++) o[c + i % 3] += o[i] / n; o[c + 2] -= .8; } this.la.needsUpdate = true;
  }
}
