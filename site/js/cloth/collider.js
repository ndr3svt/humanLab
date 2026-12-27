// What cloth and hair can touch: the skin of the current person, thinned out to evenly spaced points that still carry
// the original joint weights. Only these few thousand positions travel to the physics thread each frame.
export const LIMB = { torso: 0, armL: 1, armR: 2, legL: 3, legR: 4, head: 5, hand: 6, under: 7 };
export class Collider {
  // sets: [{ m: a mesh with .cur positions and .d data, limb(i, x, y, z) -> label or -1, cell: spacing in cm }]
  constructor(sets) {
    this.sets = sets; const refs = [], label = [], tris = [], si = [], sw = [];
    for (const s of sets) {
      const { m, limb, cell } = s, d = m.d, P = d.pos, n = m.n, tri = m.triAll || m.tri, N = restNormals(P, tri, n), key = new Map(), id = new Int32Array(n).fill(-1), sum = [];
      for (let i = 0; i < n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], l = limb(i, x, y, z); if (l < 0) continue;
        const c = typeof cell === 'function' ? cell(l, y) : cell, a = [0, 1, 2].map(q => N[i * 3 + q]), big = a.map(Math.abs), ax = big.indexOf(Math.max(...big)), side = ax * 2 + (a[ax] < 0 ? 1 : 0);  // both sides of a thin finger stay apart
        const k = l + '|' + side + '|' + Math.floor(x / c) + '|' + Math.floor(y / c) + '|' + Math.floor(z / c); let g = key.get(k); if (g === undefined) { key.set(k, g = sum.length); sum.push({ l, x: 0, y: 0, z: 0, n: 0, v: [] }); }
        const o = sum[g]; o.x += x; o.y += y; o.z += z; o.n++; o.v.push(i); id[i] = g;
      }
      const base = refs.length, of = new Int32Array(sum.length);
      sum.forEach((g, k) => { let b = 1e9, v = g.v[0]; for (const i of g.v) { const e = (P[i * 3] - g.x / g.n) ** 2 + (P[i * 3 + 1] - g.y / g.n) ** 2 + (P[i * 3 + 2] - g.z / g.n) ** 2; if (e < b) { b = e; v = i; } } of[k] = base + k; refs.push([m, v]); label.push(g.l); for (let q = 0; q < 4; q++) { si.push(d.si[v * 4 + q]); sw.push(d.sw[v * 4 + q] / 65535); } });
      const seen = new Set(); for (let t = 0; t < tri.length; t += 3) { const a = id[tri[t]], b = id[tri[t + 1]], c = id[tri[t + 2]]; if (a < 0 || b < 0 || c < 0 || a === b || b === c || a === c) continue; const q = [a, b, c], lo = q.indexOf(Math.min(...q)), k = q[lo] + ',' + q[(lo + 1) % 3] + ',' + q[(lo + 2) % 3]; if (seen.has(k)) continue; seen.add(k);
        // thinning can turn a triangle at a border over; its face has to agree with the skin it stands for
        const [A, Bv, Cv] = [a, b, c].map(g => refs[of[g]][1]), e = [0, 1, 2].map(q => P[Bv * 3 + q] - P[A * 3 + q]), f = [0, 1, 2].map(q => P[Cv * 3 + q] - P[A * 3 + q]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; if ([A, Bv, Cv].some(v => (n[0] * N[v * 3] + n[1] * N[v * 3 + 1] + n[2] * N[v * 3 + 2]) / l < .3)) continue;
        tris.push(of[a], of[b], of[c]); }
    }
    // points that lost all their triangles in the thinning have no surface to offer
    { const used = new Uint8Array(refs.length); for (const v of tris) used[v] = 1; const to = new Int32Array(refs.length); let n = 0; for (let i = 0; i < refs.length; i++) if (used[i]) { to[i] = n; refs[n] = refs[i]; label[n] = label[i]; for (let q = 0; q < 4; q++) { si[n * 4 + q] = si[i * 4 + q]; sw[n * 4 + q] = sw[i * 4 + q]; } n++; } refs.length = label.length = n; si.length = sw.length = n * 4; tris.forEach((v, i) => tris[i] = to[v]); }
    this.refs = refs; this.n = refs.length; this.label = Uint8Array.from(label); this.tri = Uint32Array.from(tris); this.si = Uint8Array.from(si); this.sw = Float32Array.from(sw); this.rest = new Float32Array(this.n * 4);
    { const N = new Map(sets.map(({ m }) => [m, null])); this.nor = new Float32Array(this.n * 3); this.low = []; refs.forEach(([m, v], i) => { if (m.d.pos[v * 3 + 1] > 17) return; if (!N.get(m)) N.set(m, restNormals(m.d.pos, m.triAll || m.tri, m.n)); this.low.push(i); for (let c = 0; c < 3; c++) this.nor[i * 3 + c] = N.get(m)[v * 3 + c]; }); }
    this.groups = []; for (let i = 0; i < refs.length;) { const m = refs[i][0]; let j = i; while (j < refs.length && refs[j][0] === m) j++; this.groups.push([m, i, Int32Array.from(refs.slice(i, j), r => r[1] * 3)]); i = j; }
  }
  // how far the shoe (a mesh with .pos) stands off the skin, measured along the skin's normals
  shod(shoe) {
    if (!shoe) { this.over = Float32Array.from(this.low, i => { const [m, v] = this.refs[i]; return (m.base || m.d.pos)[v * 3 + 1] < 12 ? .5 : 0; }); return; } const S = shoe.pos, // bare feet: a little air, or the heel's sharp edge comes through long trousers
      N = this.nor, O = this.over = new Float32Array(this.low.length);
    this.low.forEach((i, k) => { const v = this.refs[i][1] * 3, m = this.refs[i][0], F = m.base || m.d.pos, x = F[v], y = F[v + 1], z = F[v + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2]; let t = 0; for (let j = 0; j < S.length; j += 3) { const p = S[j] - x, q = S[j + 1] - y, r = S[j + 2] - z, d = p * a + q * b + r * c; if (d > t && d < 5 && p * p + q * q + r * r - d * d < 1.1) t = d; } O[k] = t ? t + .15 : y < 9 ? .4 : 0; });
  }
  // marks the points of a mesh that the collider reads, so that they keep moving even when clothes hide them
  uses(m) { const u = new Uint8Array(m.n); for (const [q, , v] of this.groups) if (q === m) for (const i of v) u[i / 3] = 1; return u; }
  // the corrective shapes, cut down to the points that are read here
  few(m, v) { const M = this.cuts ||= new Map(); let T = M.get(m); if (T !== undefined) return T; const d = m.d; if (!d.co_st || d.ui) { M.set(m, null); return null; } const to = new Int32Array(m.n).fill(-1); v.forEach((i, k) => to[i / 3] = k); const st = new Uint32Array(3001), I = [], D = []; for (let u = 0; u < 3000; u++) { st[u] = I.length; for (let k = d.co_st[u]; k < d.co_st[u + 1]; k++) { const t = to[d.co_i[k]]; if (t >= 0) { I.push(t); D.push(d.co_d[k * 3], d.co_d[k * 3 + 1], d.co_d[k * 3 + 2]); } } } st[3000] = I.length; M.set(m, T = { st, i: Uint16Array.from(I), d: Int16Array.from(D) }); return T; }
  // rest positions with the current shape, expression and muscle bulges; src: 'cur' while moving, 'base' for the resting shape
  // more: how much each corrective shape will grow until the pose that is asked for; the mesh itself is not there yet
  gather(src = 'cur', out = this.rest, more) { for (const [m, at, v] of this.groups) { const P = m[src] || m.cur; for (let k = 0, o = at * 4; k < v.length; k++, o += 4) { const i = v[k]; out[o] = P[i]; out[o + 1] = P[i + 1]; out[o + 2] = P[i + 2]; out[o + 3] = 1; }
      if (more) { const T = this.few(m, v), s = m.d.co_s; if (T) for (let u = 0; u < 3000; u++) { const w = more[u] * s[u]; if (w > 2e-7 || w < -2e-7) for (let k = T.st[u], e = T.st[u + 1]; k < e; k++) { const o = (at + T.i[k]) * 4, j = k * 3; out[o] += w * T.d[j]; out[o + 1] += w * T.d[j + 1]; out[o + 2] += w * T.d[j + 2]; } } } }
    // a shoe is the foot, as much thicker as the shoe stands off it
    if (this.over) this.low.forEach((i, k) => { const o = i * 4, w = this.over[k]; out[o] += this.nor[i * 3] * w; out[o + 1] += this.nor[i * 3 + 1] * w; out[o + 2] += this.nor[i * 3 + 2] * w; }); return out; }
}
export function restNormals(P, tri, n) {
  const N = new Float32Array(n * 3); for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } }
  for (let i = 0; i < N.length; i += 3) { const l = 1 / (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l; } return N;
}
// the sets used for clothes: torso, legs, arms with hands, the neck and the head above it, and the feet or shoes
export function bodySets(h, names) {
  const leg = /_(upleg|lowleg|foot|talocrural|subtalar|transversetarsal|ball)/, limbOf = d => { const own = names.map(n => leg.test(n) ? (n[0] === 'l' ? LIMB.legL : LIMB.legR) : LIMB.torso); return i => { let b = 0; for (let q = 1; q < 4; q++) if (d.sw[i * 4 + q] > d.sw[i * 4 + b]) b = q; return own[d.si[i * 4 + b]]; }; }, body = limbOf(h.body.d), hand = names.map(n => /_(wrist|thumb|index|middle|ring|pinky)/.test(n) && !/twist/.test(n));
  const isHand = i => { const d = h.arms.d; let b = 0; for (let q = 1; q < 4; q++) if (d.sw[i * 4 + q] > d.sw[i * 4 + b]) b = q; return hand[d.si[i * 4 + b]]; };
  return [
    { m: h.body, limb: i => body(i), cell: 1.5 },
    { m: h.arms, limb: (i, x) => isHand(i) ? LIMB.hand : x > 0 ? LIMB.armL : LIMB.armR, cell: l => l === LIMB.hand ? 1.25 : 1.9 },
    { m: h.head, limb: (i, x, y, z) => y < 152 && z < (y > 149 ? 5 : 9) ? LIMB.torso : LIMB.head, cell: l => l === LIMB.head ? 2.7 : 1.6 },
    { m: h.feet, limb: (i, x) => x > 0 ? LIMB.legL : LIMB.legR, cell: 1.7 },
  ];
}
