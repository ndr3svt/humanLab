// From flat pattern pieces to a sewn mesh: outlines are sampled, filled with evenly spaced points, triangulated, and joined
// along their seams. Everything physical (thread length, bending) is measured in the flat pattern, as it is in real fabric.
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const rand = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// an outline edge as a dense polyline. e: { from:[x,y], to:[x,y], c:[[x,y],[x,y]]? } with cubic handles
export function trace(e, n = 40) { const { from: a, to: b, c } = e; if (!c) return [a, b]; const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; o.push([0, 1].map(q => k[0] * a[q] + k[1] * c[0][q] + k[2] * c[1][q] + k[3] * b[q])); } return o; }
export const lengthOf = P => { let s = 0; for (let i = 1; i < P.length; i++) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return s; };
function sample(P, n) { // n equal steps along a polyline: n + 1 points
  const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = s.at(-1), o = []; let k = 1; for (let i = 0; i <= n; i++) { const d = L * i / n; while (k < P.length - 1 && s[k] < d) k++; const t = (d - s[k - 1]) / ((s[k] - s[k - 1]) || 1); o.push([P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t]); } return o;
}
export function inside(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
export function distTo(L, x, y) { let b = 1e9; for (let i = 1; i < L.length; i++) { const ax = L[i - 1][0], ay = L[i - 1][1], ux = L[i][0] - ax, uy = L[i][1] - ay, l = ux * ux + uy * uy || 1e-9, t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / l)), d = (ax + ux * t - x) ** 2 + (ay + uy * t - y) ** 2; if (d < b) b = d; } return Math.sqrt(b); }
// Delaunay triangulation, points inserted one by one and located by walking from the last triangle
export function delaunay(P) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } const n = P.length, d = Math.max(x1 - x0, y1 - y0) * 20, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, Q = [...P, [mx - d, my - d], [mx + d, my - d], [mx, my + d]];
  const T = [n, n + 1, n + 2], A = [-1, -1, -1], dead = [false], or = (a, b, c) => (Q[b][0] - Q[a][0]) * (Q[c][1] - Q[a][1]) - (Q[b][1] - Q[a][1]) * (Q[c][0] - Q[a][0]);           // A[t*3+k]: neighbour across the edge opposite corner k
  const inC = (t, p) => { const a = Q[T[t * 3]], b = Q[T[t * 3 + 1]], c = Q[T[t * 3 + 2]], ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1], cx = c[0] - p[0], cy = c[1] - p[1]; return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 1e-10; };
  let last = 0; for (let i = 0; i < n; i++) {
    const p = Q[i]; let t = last, g = 0; walk: for (; g < 4 * n + 50; g++) { for (let k = 0; k < 3; k++) { const a = T[t * 3 + (k + 1) % 3], b = T[t * 3 + (k + 2) % 3]; if (or(a, b, i) < 0 && A[t * 3 + k] >= 0) { t = A[t * 3 + k]; continue walk; } } break; }
    const bad = [t], seen = new Set(bad), rim = []; for (let q = 0; q < bad.length; q++) for (let k = 0; k < 3; k++) { const o = A[bad[q] * 3 + k]; if (o >= 0 && !seen.has(o) && inC(o, p)) { seen.add(o); bad.push(o); } }
    for (const b of bad) { dead[b] = true; for (let k = 0; k < 3; k++) { const o = A[b * 3 + k]; if (o < 0 || !seen.has(o)) rim.push([T[b * 3 + (k + 1) % 3], T[b * 3 + (k + 2) % 3], o, b]); } }
    const at = new Map(); for (const [a, b, o, was] of rim) { const m = T.length / 3; T.push(a, b, i); A.push(-1, -1, o); dead.push(false); if (o >= 0) for (let k = 0; k < 3; k++) if (A[o * 3 + k] === was && T[o * 3 + (k + 1) % 3] === b) A[o * 3 + k] = m; at.set(a, m); last = m; }
    for (const [a, b] of rim) { const m = at.get(a), r = at.get(b); A[m * 3] = r; A[r * 3 + 1] = m; }
  }
  const o = []; for (let t = 0; t < dead.length; t++) if (!dead[t] && T[t * 3] < n && T[t * 3 + 1] < n && T[t * 3 + 2] < n) o.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); return o;
}
/* garment: { panels: [{ id, edges: [{ id, from, to, c, kind }], place(x, y) -> [X, Y, Z], tag, fine }], seams: [[panel, edge, panel, edge, { flip, stiff }]] }
   Edges run around the outline, one after the other. kind: 'hem' (open, folded in), 'waist', or nothing for seams.
   Returns flat arrays for the solver and for drawing. */
export function sew(g, h) {
  const R = rand(7), pn = g.panels.map(p => ({ ...p, E: Object.fromEntries(p.edges.map(e => [e.id, { ...e, line: trace(e) }])) })), by = Object.fromEntries(pn.map(p => [p.id, p])), find = (p, e) => by[p].E[e];
  // both sides of a seam need the same number of steps
  const par = new Map(), key = (p, e) => p + '.' + e, root = k => { while (par.get(k) !== undefined && par.get(k) !== k) k = par.get(k); return k; }; for (const p of pn) for (const e of p.edges) par.set(key(p.id, e.id), key(p.id, e.id)); for (const [a, b, c, d] of g.seams) par.set(root(key(a, b)), root(key(c, d)));
  const steps = new Map(); for (const p of pn) for (const e of p.edges) { const k = root(key(p.id, e.id)); steps.set(k, Math.max(steps.get(k) || 1, Math.round(lengthOf(p.E[e.id].line) / (h * (p.fine || 1))))); }
  let nv = 0; const uv = [], pan = [], pos = [], faces = [], free = [];      // before joining
  for (const p of pn) {
    const pts = [], rim = []; p.at = nv; for (const e of p.edges) { const q = p.E[e.id], n = q.n = Math.max(1, steps.get(root(key(p.id, e.id)))), s = sample(q.line, n); q.pts = s; q.idx = []; for (let i = 0; i < n; i++) { q.idx.push(nv + pts.length); pts.push(s[i]); } rim.push(...s.slice(0, n)); }
    p.edges.forEach((e, i) => { const nx = p.E[p.edges[(i + 1) % p.edges.length].id]; p.E[e.id].idx.push(nx.idx[0]); }); p.rim = rim; const nb = pts.length, hh = h * (p.fine || 1);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of rim) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const loop = [...rim, rim[0]], cx = (x0 + x1) / 2; let row = 0; for (let y = y0 + hh * .4; y < y1; y += hh * .866, row++) for (let k = -Math.ceil((x1 - x0) / hh / 2) - 1; k <= Math.ceil((x1 - x0) / hh / 2) + 1; k++) { const x = cx + (k + (row % 2) * .5) * hh + (R() - .5) * hh * .16, yy = y + (R() - .5) * hh * .16; if (inside(rim, x, yy) && distTo(loop, x, yy) > hh * .62) pts.push([x, yy]); }
    const T = delaunay(pts); for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [pts[T[t]], pts[T[t + 1]], pts[T[t + 2]]], mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3, ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(ar) < hh * hh * .01 || !inside(rim, mx, my)) continue; if ((ar > 0) === !p.back) faces.push(nv + T[t], nv + T[t + 1], nv + T[t + 2]); else faces.push(nv + T[t], nv + T[t + 2], nv + T[t + 1]); }
    pts.forEach((q, i) => { uv.push(q); pan.push(pn.indexOf(p)); pos.push(p.place(q[0], q[1])); }); nv += pts.length; p.count = pts.length; p.nb = nb;
  }
  // join
  const up = Int32Array.from({ length: nv }, (_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seamV = new Set(), stiff = new Map();
  for (const [a, b, c, d, o = {}] of g.seams) { const A = find(a, b).idx, B = o.flip ? find(c, d).idx : find(c, d).idx.slice().reverse(); A.forEach((v, i) => { const x = top(v), y = top(B[i]); if (x !== y) up[Math.max(x, y)] = Math.min(x, y); seamV.add(v); seamV.add(B[i]); }); }
  const id = new Int32Array(nv).fill(-1); let n = 0; for (let i = 0; i < nv; i++) if (top(i) === i) id[i] = n++; const of = Int32Array.from({ length: nv }, (_, i) => id[top(i)]);
  const X = new Float32Array(n * 3), cnt = new Float32Array(n); for (let i = 0; i < nv; i++) { const k = of[i]; cnt[k]++; for (let q = 0; q < 3; q++) X[k * 3 + q] += pos[i][q]; } for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) X[k * 3 + q] /= cnt[k];
  // threads, bends, areas
  const F = []; for (let t = 0; t < faces.length; t += 3) { const a = of[faces[t]], b = of[faces[t + 1]], c = of[faces[t + 2]]; if (a !== b && b !== c && a !== c) F.push(faces[t], faces[t + 1], faces[t + 2]); }
  const area = new Float32Array(n), ed = new Map(), len = (a, b) => Math.hypot(uv[a][0] - uv[b][0], uv[a][1] - uv[b][1]);
  for (let t = 0; t < F.length; t += 3) { const v = [F[t], F[t + 1], F[t + 2]], ar = Math.abs((uv[v[1]][0] - uv[v[0]][0]) * (uv[v[2]][1] - uv[v[0]][1]) - (uv[v[1]][1] - uv[v[0]][1]) * (uv[v[2]][0] - uv[v[0]][0])) / 2; for (let k = 0; k < 3; k++) { area[of[v[k]]] += ar / 3; const a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], i = Math.min(of[a], of[b]), j = Math.max(of[a], of[b]), q = i * 65536 + j; let e = ed.get(q); if (!e) ed.set(q, e = { i, j, L: [], dir: [], tri: [] }); e.L.push(len(a, b)); e.dir.push(Math.abs(uv[a][0] - uv[b][0]) / (len(a, b) || 1)); e.tri.push({ a, b, c, ar }); } }
  const E = [...ed.values()], bends = []; E.forEach((e, k) => { e.id = k; e.len = e.L.reduce((a, b) => a + b) / e.L.length; e.bias = e.dir.map(x => 4 * x * x * (1 - x * x)).reduce((a, b) => a + b) / e.dir.length; e.across = e.dir.reduce((a, b) => a + b) / e.dir.length; e.seam = e.tri.length === 2 && pan[e.tri[0].a] !== pan[e.tri[1].a];
    if (e.tri.length !== 2) return; const cot = (p, q, r) => { const a = len(p, q), b = len(p, r), c = len(q, r), co = (a * a + b * b - c * c) / (2 * a * b), si = Math.sqrt(Math.max(1e-6, 1 - co * co)); return Math.max(-3, Math.min(3, co / si)); }, [s, t] = e.tri, at0 = (tr, v) => of[tr.a] === v ? [tr.a, tr.b, tr.c] : [tr.b, tr.a, tr.c];
    const [s0, s1, s2] = at0(s, e.i), [t0, t1, t2] = at0(t, e.i), c01 = cot(s0, s1, s2), c03 = cot(s1, s0, s2), c02 = cot(t0, t1, t2), c04 = cot(t1, t0, t2); bends.push({ v: [e.i, e.j, of[s2], of[t2]], K: [c03 + c04, c01 + c02, -c01 - c03, -c02 - c04], A: s.ar + t.ar, seam: e.seam, crease: 0, pan: pan[s.a], uv: [(uv[s.a][0] + uv[s.b][0]) / 2, (uv[s.a][1] + uv[s.b][1]) / 2] }); });
  // an open edge is folded over and stitched: a stiff ribbon that wants to be an even curve. Three neighbours along it make one bend
  { const nx = new Map(); for (const e of E) if (e.tri.length === 1) for (const [a, b] of [[e.i, e.j], [e.j, e.i]]) (nx.get(a) || nx.set(a, []).get(a)).push([b, e.len]); const seen = new Set(); for (const s0 of nx.keys()) { if (seen.has(s0)) continue; const loop = [s0]; let L = 0, c = s0; seen.add(c); for (;;) { const q = nx.get(c).find(([v]) => !seen.has(v)); if (!q) break; seen.add(q[0]); loop.push(q[0]); L += q[1]; c = q[0]; }
      if (loop.length < 6 || !nx.get(c).some(([v]) => v === s0)) continue; const R = L * loop.length / (loop.length - 1) / 6.2832; loop.forEach((v, i) => { const a = loop.at(i - 1), b = loop[(i + 1) % loop.length], l = (nx.get(v).find(q => q[0] === a)[1] + nx.get(v).find(q => q[0] === b)[1]) / 2; bends.push({ v: [a, b, v, v], K: [1, 1, 0, -2], hem: l ** 3, crease: l * l / R, pan: 0, uv: [0, 0] }); }); } }
  // long threads: from each point to the one several steps up and across in the same piece
  const long = []; pn.forEach((p, q) => { const H = h * (p.fine || 1), C = H * 1.5, grid = new Map(), k = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C); for (let i = p.at; i < p.at + p.count; i++) { const c = k(...uv[i]); (grid.get(c) || grid.set(c, []).get(c)).push(i); }
    const near = (x, y) => { let b = H * H, v = -1; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const i of grid.get(k(x + a * C, y + c * C)) || []) { const d = (uv[i][0] - x) ** 2 + (uv[i][1] - y) ** 2; if (d < b) { b = d; v = i; } } return v; };
    for (let i = p.at; i < p.at + p.count; i++) for (const [dx, dy, m] of [[0, 1, 4], [0, 1, 11], [1, 0, 6]]) { const x = uv[i][0] + dx * H * m, y = uv[i][1] + dy * H * m, j = near(x, y); if (j < 0 || of[i] === of[j]) continue; let ok = true; for (let t = 1; t < m && ok; t++) ok = inside(p.rim, uv[i][0] + (uv[j][0] - uv[i][0]) * t / m, uv[i][1] + (uv[j][1] - uv[i][1]) * t / m); if (ok) long.push([of[i], of[j], len(i, j), dx, q]); } });
  return { n, nv, X, uv, pan, of, F, E, ed, bends, long, area, panels: pn, seams: g.seams, h };
}
// Drawing data: every triangle in four, vertices split where the pattern changes at a seam, and a folded-in strip along open edges
export function dress(s, { hem = 1.3, thick = .16 } = {}) {
  const { n, uv, pan, of, F, ed, panels } = s, src = [], ref = [], k = [], U = [], P = [], map = new Map(), tri = [], cornerDist = [];
  const lines = panels.map(p => { const o = { seam: [], hem: [], waist: [] }; for (const e of p.edges) { const q = p.E[e.id]; (e.kind === 'hem' ? o.hem : e.kind === 'waist' ? o.waist : e.kind === 'none' ? [] : o.seam).push(q.pts); } return o; });
  const dist = (p, x, y) => { const L = lines[p], f = a => a.reduce((m, l) => Math.min(m, distTo(l, x, y)), 99); return [f(L.seam), f(L.hem), f(L.waist)]; };
  const vert = (key, a, b, t, th, u, p) => { let i = map.get(key); if (i === undefined) { map.set(key, i = src.length); src.push(a); ref.push(b); k.push([t, th]); U.push(u); P.push(p); cornerDist.push(dist(p, u[0], u[1])); } return i; };
  const eid = (a, b) => { const i = Math.min(a, b), j = Math.max(a, b); return n + ed.get(i * 65536 + j).id; };
  const V = i => vert('v' + i, of[i], of[i], 0, 0, uv[i], pan[i]), M = (a, b) => { const i = Math.min(a, b), j = Math.max(a, b); return vert('m' + i + ',' + j, eid(of[a], of[b]), eid(of[a], of[b]), 0, 0, [(uv[a][0] + uv[b][0]) / 2, (uv[a][1] + uv[b][1]) / 2], pan[a]); };
  for (let t = 0; t < F.length; t += 3) { const [a, b, c] = [F[t], F[t + 1], F[t + 2]], A = V(a), B = V(b), C = V(c), x = M(a, b), y = M(b, c), z = M(c, a); tri.push(x, y, z);
    // where two seams meet, a small triangle can lie between them with all its corners on a seam: a point in its middle tells it apart from the seam
    for (const [v, V0, p, q, m] of [[a, A, x, z, [b, c]], [b, B, y, x, [c, a]], [c, C, z, y, [a, b]]]) { if (cornerDist[V0][0] > .02 || cornerDist[p][0] > .02 || cornerDist[q][0] > .02) { tri.push(V0, p, q); continue; } const o = vert('c' + v + ',' + t, of[v], eid(of[m[0]], of[m[1]]), .3, 0, [0, 1].map(k => uv[v][k] * .7 + (uv[m[0]][k] + uv[m[1]][k]) * .15), pan[v]); tri.push(V0, p, o, p, q, o, q, V0, o); } }
  // open edges: a rim as thick as the cloth and a strip that goes back up on the inside
  const inner = new Map(); for (let t = 0; t < F.length; t += 3) for (let q = 0; q < 3; q++) { const a = F[t + q]; (inner.get(a) || inner.set(a, []).get(a)).push(F[t + (q + 1) % 3], F[t + (q + 2) % 3]); }
  for (const p of panels) for (const e of p.edges) { const q = p.E[e.id]; if (e.kind !== 'hem' && e.kind !== 'waist' && e.kind !== 'none') continue; const pt = q.pts, dep = Math.min(hem, e.hem ?? hem), rimSet = new Set(q.idx);
    const toward = (v, i) => { const a = pt[Math.max(0, i - 1)], b = pt[Math.min(pt.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; let bd = -9, bv = v; for (const w of inner.get(v) || []) { if (rimSet.has(w)) continue; const dx = uv[w][0] - uv[v][0], dy = uv[w][1] - uv[v][1], d = Math.hypot(dx, dy), g = Math.abs(dx * nx + dy * ny) / d; if (g > bd) { bd = g; bv = w; } } const d = Math.max(.1, Math.hypot(uv[bv][0] - uv[v][0], uv[bv][1] - uv[v][1])); return [bv, Math.min(1, dep / d)]; };
    const row = []; q.idx.forEach((v, i) => { const [w, t] = toward(v, i), key = e.id + p.id + i; row.push([V(v), vert('r' + key, of[v], of[v], 0, thick, uv[v], pan[v]), vert('s' + key, of[v], of[w], t, thick, uv[v].map((x, c) => x + (uv[w][c] - x) * t), pan[v])]); if (i < q.idx.length - 1) { const u = q.idx[i + 1], [w2, t2] = toward(u, i + 1), mu = [(uv[v][0] + uv[u][0]) / 2, (uv[v][1] + uv[u][1]) / 2], me = M(v, u), ms = ed.has(Math.min(of[v], of[u]) * 65536 + Math.max(of[v], of[u])) ? eid(of[v], of[u]) : of[v], wi = t < t2 ? w : w2; row.push([me, vert('q' + key, ms, ms, 0, thick, mu, pan[v]), vert('w' + key, ms, of[wi], Math.min(t, t2) * .9, thick, mu, pan[v])]); } });
    const flip = !p.back; for (let i = 0; i + 1 < row.length; i++) for (let c = 0; c < 2; c++) { const a = row[i][c], b = row[i + 1][c], d = row[i][c + 1], f = row[i + 1][c + 1]; if (flip) tri.push(b, a, d, b, d, f); else tri.push(a, b, d, b, f, d); }
  }
  const nr = src.length, uvO = new Float32Array(nr * 2), da = new Float32Array(nr * 4); for (let i = 0; i < nr; i++) { uvO.set(U[i], i * 2); const [a, b, c] = cornerDist[i]; da.set([a, b, c, P[i]], i * 4); }
  return { nr, src: Uint32Array.from(src), ref: Uint32Array.from(ref), k: Float32Array.from(k.flat()), uv: uvO, da, tri: nr > 65535 ? Uint32Array.from(tri) : Uint16Array.from(tri) };
}
export { S };
