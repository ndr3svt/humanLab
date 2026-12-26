// A second way to move cloth, as an experiment beside our own: the Neural Deformable Optimizer (NeDO; Zhou, Zhou, Cao, Macklin and Chen 2026). A step in
// time is written as an energy that wants to be small: inertia, stretched threads, bends, contact. A tiny network, the same for every point of the
// cloth, looks at the slope of that energy at a point and at its neighbours and says where to go next; a handful of such rounds make one step.
// It runs on the graphics card (WebGPU), from the physics thread. What the cloth touches is still found by our own core, once per slice of a frame.
// The shaders follow three-drape by Serdar Öztürk, which ports the authors' code; both are under the Apache License 2.0, see licenses/NeDO-Apache-2.0.txt.
// Units in here: metres, kilograms, seconds.
const GUARD = 3, PARTS = 256, BINS = 64, TILE = 4, OUTS = 2;
const COMMON = /* wgsl */`
struct Params {
  gravity: vec4f,                                  // w: how much of its neighbours' speed a point takes on
  wind: vec4f,
  dt: f32, keep: f32, radius: f32, press: f32,     // keep: what is left of the speed after damping; radius and press: how contact grows with depth
  eps: f32, floor: f32, apart: f32, cap: f32,      // eps: slip under which friction fades out; apart: how layers push each other; cap: log of the longest stride
  at: f32, span: f32, steps: f32, free: f32,       // where in the frame this slice begins, how much of it it covers, in how many steps; how many points can move
  top: f32, a0: f32, a1: f32, a2: f32,             // top: fastest a point may get
  nv: u32, nf: u32, nh: u32, vf: u32,              // counts, then where each table begins in adj
  vh: u32, nb: u32, lf: u32, lh: u32,
  ln: u32, u0: u32, u1: u32, u2: u32,
}
@group(0) @binding(0) var<uniform> u: Params;
const TINY = 1.1754944e-38; const BIG = 1e30;
fn well(last: f32, before: f32) -> bool { return last <= ${GUARD}.0 * min(before, last); }
`;
const ACT = /* wgsl */`
fn tanhs(v: vec3f) -> vec3f { return tanh(clamp(v, vec3f(-20.0), vec3f(20.0))); }
fn soft(v: vec3f) -> vec3f { return 10.0 * tanhs(v * 0.1); }
fn silu(v: vec4f) -> vec4f { return v / (1.0 + exp(-v)); }
fn gelu(v: vec4f) -> vec4f { let z = v * 0.70710678; let a = abs(z); let t = 1.0 / (1.0 + 0.3275911 * a); let p = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t; return 0.5 * v * (1.0 + sign(z) * (1.0 - p * exp(-a * a))); }
`;
const IN = (...names) => names.map(([n, name, type, w]) => `@group(0) @binding(${n}) var<storage, ${w ? 'read_write' : 'read'}> ${name}: array<${type}>;`).join('\n');
const PER = (body, size = 64) => /* wgsl */`\n@compute @workgroup_size(${size}) fn main(@builtin(global_invocation_id) id: vec3u) { let i = id.x; if (i >= u.nv) { return; }${body}}\n`;
// ---------------------------------------------------------------- the physics
// once per step: a step that ran away starts over with short strides
const begin = COMMON + IN([1, 'g', 'vec4f', 1]) + /* wgsl */`
@compute @workgroup_size(1) fn main() { if (!well(g[0].x, g[2].x)) { g[1] = vec4f(vec3f(g[2].y), 0.0); } g[0].x = BIG; g[2].x = BIG; g[4].x += 1.0 + 0.0 * u.dt; }`;
// where inertia, air and gravity take each point, and where the surfaces near it are at the end of this step
const prepare = COMMON + IN(
  [1, 'pos', 'vec4f'], [2, 'vel', 'vec4f'],        // pos.w: how rough the cloth is here
  [3, 'goal', 'vec4f'],                            // three per point: where the skeleton had it (w: mass), where it will have it (w: pull towards it), which way it faces (w: air)
  [4, 'con', 'vec4f'],                             // four per point: two surfaces at the end of the slice, each with its motion during the frame (w: along its normal)
  [5, 'g', 'vec4f'], [6, 'y', 'vec4f', 1],         // y.w: how firmly it wants to be there; 0: it only follows the skeleton
  [7, 'plane', 'vec4f', 1],                        // four per point: the surfaces at the end of this step, each with the place a point would have that moves along with it
  [8, 'x', 'vec4f', 1]) + PER(/* wgsl */`
  let part = g[4].x / u.steps; let now = u.at + u.span * part; let left = u.span * (1.0 - part);
  let A = goal[3u * i]; let B = goal[3u * i + 1u]; let N = goal[3u * i + 2u]; let at = mix(A.xyz, B.xyz, now);
  if (A.w == 0.0) { y[i] = vec4f(at, 0.0); x[i] = vec4f(at, 0.0); return; }
  let p = pos[i].xyz; var v = vel[i].xyz * u.keep; let vn = dot(v - u.wind.xyz, N.xyz); v -= N.xyz * vn * min(0.5, N.w * (abs(vn) + 0.14) * u.dt);
  var to = p + v * u.dt; var raised = 0.0;
  for (var k = 0u; k < 2u; k++) { let a = con[4u * i + 2u * k]; let b = con[4u * i + 2u * k + 1u]; let off = a.w - left * b.w; let lack = off - dot(to, a.xyz);
    plane[4u * i + 2u * k] = vec4f(a.xyz, off); plane[4u * i + 2u * k + 1u] = vec4f(p + b.xyz * u.span / u.steps, pos[i].w); if (lack > 0.0) { to += a.xyz * lack; raised += f32(k + 1u); } }
  plane[4u * i + 3u].w = raised; to.y = max(to.y, u.floor); x[i] = vec4f(to, 0.0);
  y[i] = vec4f((to + u.gravity.xyz * u.dt * u.dt + at * B.w) / (1.0 + B.w), A.w * (1.0 + B.w) / (u.dt * u.dt));`);
// the slope of the energy inside the cloth: threads per triangle, bends per pair of triangles
const elements = COMMON + /* wgsl */`
struct Face { i: vec4u, d: vec4f, m: vec4f }       // corners; the flat triangle turned round; area, shear and area stiffness, slope of a collapsed one
struct Hinge { i: vec4u, w: vec4f }                // the two far corners, then the shared edge; stiffness, angle it was pressed into
` + IN([1, 'x', 'vec4f'], [2, 'face', 'Face'], [3, 'hinge', 'Hinge'], [4, 'elem', 'vec4f', 1]) + /* wgsl */`
fn turn(n: vec3f, l: f32, d: vec3f) -> vec3f { return (d - n * dot(n, d)) / l; }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x;
  if (k < u.nf) {
    let F = face[k]; let o = x[F.i.x].xyz; let a = x[F.i.y].xyz - o; let b = x[F.i.z].xyz - o; let f0 = a * F.d.x + b * F.d.z; let f1 = a * F.d.y + b * F.d.w;
    let c = cross(f0, f1); let det = dot(c, c); let r = sqrt(max(det, 1e-20)); var s = (F.m.z * (r - 1.0) - F.m.y) / (2.0 * r); if (det < 1e-20) { s = F.m.w; }
    let p0 = F.m.x * (F.m.y * f0 + 2.0 * s * cross(f1, c)); let p1 = F.m.x * (F.m.y * f1 + 2.0 * s * cross(c, f0));
    elem[2u * k] = vec4f(p0 * F.d.x + p1 * F.d.y, 0.0); elem[2u * k + 1u] = vec4f(p0 * F.d.z + p1 * F.d.w, 0.0);
  }
  if (k < u.nh) {
    let H = hinge[k]; let x0 = x[H.i.x].xyz; let x1 = x[H.i.y].xyz; let x2 = x[H.i.z].xyz; let x3 = x[H.i.w].xyz; let a = x2 - x0; let b = x3 - x0; let c = x3 - x1; let d = x2 - x1;
    let p = cross(a, b); let q = cross(c, d); let e = x3 - x2; let pl = length(p); let ql = length(q); let el = length(e); var gi = vec3f(0.0); var gj = gi; var gk = gi; var gl = gi;
    if (pl > 1e-9 && ql > 1e-9 && el > 1e-6) {
      let n1 = p / pl; let n2 = q / ql; let t = e / el; let nn = cross(n1, n2); let co = dot(n1, n2); let si = dot(t, nn); let angle = atan2(si, co);
      let s = H.w.x * (angle - sign(angle) * H.w.y) / max(co * co + si * si, 1e-12); let dc = -si * s; let ds = co * s;
      let g1 = turn(n1, pl, dc * n2 + ds * cross(n2, t)); let g2 = turn(n2, ql, dc * n1 + ds * cross(t, n1)); let ge = turn(t, el, ds * nn);
      let ga = cross(b, g1); let gb = cross(g1, a); let gc = cross(d, g2); let gd = cross(g2, c); gi = -ga - gb; gj = -gc - gd; gk = ga + gd - ge; gl = gb + gc + ge;
    }
    let o = 2u * u.nf + 4u * k; elem[o] = vec4f(gi, 0.0); elem[o + 1u] = vec4f(gj, 0.0); elem[o + 2u] = vec4f(gk, 0.0); elem[o + 3u] = vec4f(gl, 0.0);
  }
}`;
// all of it together at each point: inertia, the body, other layers, and its share of the triangles and bends around it
const gradient = COMMON + IN([1, 'x', 'vec4f'], [2, 'y', 'vec4f'], [3, 'plane', 'vec4f'], [4, 'adj', 'u32'], [5, 'elem', 'vec4f'], [6, 'pair', 'u32'], [7, 'raw', 'vec4f', 1]) + /* wgsl */`
fn touch(p: vec3f, a: vec4f, rest: vec3f, rough: f32) -> vec3f {
  let deep = a.w - dot(p, a.xyz); if (!(deep > 0.0)) { return vec3f(0.0); } let load = u.press * deep * min(deep / u.radius, 3.0); var f = -load * a.xyz;
  let d = p - rest; let s = d - dot(d, a.xyz) * a.xyz; let l = length(s); if (l > 0.0) { let r = min(l / u.eps, 1.0); f += s / l * rough * load * r * (2.0 - r); } return f;
}` + PER(/* wgsl */`
  let w = y[i].w; if (w == 0.0) { raw[i] = vec4f(0.0); return; }
  let p = x[i].xyz; var f = (p - y[i].xyz) * w; let rough = plane[4u * i + 1u].w;
  f += touch(p, plane[4u * i], plane[4u * i + 1u].xyz, rough) + touch(p, plane[4u * i + 2u], plane[4u * i + 3u].xyz, rough * 0.6) + touch(p, vec4f(0.0, 1.0, 0.0, u.floor), plane[4u * i + 1u].xyz, 1.0);
  for (var e = adj[u.vf + i]; e < adj[u.vf + i + 1u]; e++) { let q = adj[u.lf + e]; let a = elem[2u * (q >> 2u)].xyz; let b = elem[2u * (q >> 2u) + 1u].xyz; let c = q & 3u; if (c == 0u) { f -= a + b; } else if (c == 1u) { f += a; } else { f += b; } }
  for (var e = adj[u.vh + i]; e < adj[u.vh + i + 1u]; e++) { f += elem[2u * u.nf + adj[u.lh + e]].xyz; }
  for (var e = pair[i]; e < pair[i + 1u]; e++) { let j = pair[u.nv + 1u + 2u * e]; let R = bitcast<f32>(pair[u.nv + 2u + 2u * e]); let d = p - x[j].xyz; let l = length(d); if (l < R && l > 1e-6) { f -= d / l * (R - l) * u.apart * w; } }
  raw[i] = vec4f(f, 0.0);`);
// how steep the slope is on average (g[0].x); the smallest so far is remembered together with the place it was found at
const reduce = COMMON + IN([1, 'raw', 'vec4f'], [2, 'stat', 'vec4f', 1]) + /* wgsl */`
@compute @workgroup_size(${PARTS}) fn main(@builtin(local_invocation_id) id: vec3u) {
  var top = 0.0; for (var i = id.x; i < u.nv; i += ${PARTS}u) { let a = abs(raw[i].xyz); top = max(top, max(a.x, max(a.y, a.z))); if (!(a.x + a.y + a.z < BIG)) { top = BIG; } }
  var s = 0.0; let k = select(1.0, top, top > 0.0); for (var i = id.x; i < u.nv; i += ${PARTS}u) { let a = raw[i].xyz / k; s += dot(a, a); } stat[id.x] = vec4f(top, s, 0.0, 0.0);
}`;
const rms = COMMON + IN([1, 'stat', 'vec4f'], [2, 'g', 'vec4f', 1]) + /* wgsl */`
@compute @workgroup_size(1) fn main() {
  g[2].x = min(g[2].x, g[0].x); var top = 0.0; for (var p = 0u; p < ${PARTS}u; p++) { top = max(top, stat[p].x); } let k = select(1.0, top, top > 0.0);
  var m = 0.0; for (var p = 0u; p < ${PARTS}u; p++) { let r = stat[p].x / k; m += stat[p].y * r * r; } m /= max(3.0 * u.free, 1.0); var v = max(top * sqrt(max(m, TINY)), TINY); if (!(v < BIG) || top >= BIG) { v = BIG; } g[0].x = v;
}`;
const keep = COMMON + IN([1, 'g', 'vec4f'], [2, 'x', 'vec4f'], [3, 'best', 'vec4f', 1]) + PER(` if (g[0].x < g[2].x) { best[i] = x[i]; } `);
// ---------------------------------------------------------------- the network: one dispatch per layer, features in groups of four, weights in blocks of 4 x 4
const NET = half => (half ? 'enable f16;\n' : '') + COMMON + `alias Act = ${half ? 'vec4<f16>' : 'vec4f'}; alias Block = ${half ? 'mat4x4<f16>' : 'mat4x4f'};\n`;
const encode = (o, half) => NET(half) + ACT + IN([1, 'raw', 'vec4f'], [2, 'lastG', 'vec4f'], [3, 'lastU', 'vec4f'], [4, 'g', 'vec4f'], [5, 'vecs', 'vec4f'], [6, 'a', 'Act', 1]) + PER(/* wgsl */`
  let r = g[0].x; let p = soft(raw[i].xyz / r); let q = soft(lastG[i].xyz / r); let s = soft(lastU[i].xyz / max(exp(g[1].xyz), vec3f(TINY)));
  let f0 = vec4f(p, q.x); let f1 = vec4f(q.yz, s.xy); let f2 = vec4f(s.z, 0.0, 0.0, 0.0);
  for (var m = 0u; m < ${o.Q}u; m++) { var c = vecs[${o.b1}u + m]; for (var k = 0u; k < 4u; k++) { let row = ${o.w1}u + (4u * m + k) * 3u; c[k] += dot(vecs[row], f0) + dot(vecs[row + 1u], f1) + dot(vecs[row + 2u], f2); } a[i * ${o.Q}u + m] = Act(silu(c)); }`);
// b = act(W a + bias) [+ rest]. Every call works on four points and two outputs, so that each block of weights is fetched once for all of them
const dense = (half, inQ, outQ, mat, bias, act, rest) => { const T = [...Array(TILE).keys()], O = [...Array(OUTS).keys()]; return NET(half) + ACT + IN([1, 'a', 'Act'], [2, 'mats', 'Block'], [3, 'vecs', 'vec4f'], [4, 'b', 'Act', 1], ...(rest ? [[5, 'rest', 'Act']] : [])) + /* wgsl */`
@compute @workgroup_size(16, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x * ${TILE}u; let m = id.y * ${OUTS}u; if (i >= u.nv || m >= ${outQ}u) { return; } let row = ${mat}u + m * ${inQ}u; let base = i * ${inQ}u; ${O.map(q => T.map(t => `var s${q}${t} = vec4f(0.0);`).join(' ')).join(' ')}
  for (var k = 0u; k < ${inQ}u; k++) { ${T.map(t => `let x${t} = a[base + ${t * inQ}u + k];`).join(' ')} ${O.map(q => `let w${q} = mats[row + ${q * inQ}u + k]; ${T.map(t => `s${q}${t} += vec4f(w${q} * x${t});`).join(' ')}`).join(' ')} }
  let to = i * ${outQ}u + m; ${O.map(q => `let c${q} = vecs[${bias}u + m + ${q}u]; ` + T.map(t => { const s = `s${q}${t} + c${q}`, at = `to + ${t * outQ + q}u`; return `b[${at}] = Act(${act ? `${act}(${s})` : s}${rest ? ` + vec4f(rest[${at}])` : ''});`; }).join(' ')).join(' ')}
}`; };
const level = (half, Q, gain, bias) => NET(half) + IN([1, 'a', 'Act'], [2, 'vecs', 'vec4f'], [3, 'b', 'Act', 1]) + PER(/* wgsl */`
  var s = vec4f(0.0); for (var k = 0u; k < ${Q}u; k++) { s += vec4f(a[i * ${Q}u + k]); } let m = dot(s, vec4f(1.0)) / ${4 * Q}.0; var v = vec4f(0.0); for (var k = 0u; k < ${Q}u; k++) { let d = vec4f(a[i * ${Q}u + k]) - m; v += d * d; }
  let n = inverseSqrt(dot(v, vec4f(1.0)) / ${4 * Q}.0 + 1e-5); for (var k = 0u; k < ${Q}u; k++) { b[i * ${Q}u + k] = Act((vec4f(a[i * ${Q}u + k]) - m) * n * vecs[${gain}u + k] + vecs[${bias}u + k]); }`);
const around = (half, Q) => NET(half) + IN([1, 'a', 'Act'], [2, 'adj', 'u32'], [3, 'b', 'Act', 1]) + PER(/* wgsl */`
  let k = id.y; let e0 = adj[u.nb + i]; let e1 = adj[u.nb + i + 1u]; var s = vec4f(0.0); for (var e = e0; e < e1; e++) { s += vec4f(a[adj[u.ln + e] * ${Q}u + k]); } b[i * ${Q}u + k] = Act(s / f32(max(e1 - e0, 1u)));`);
const direction = (o, half) => NET(half) + ACT + IN([1, 'a', 'Act'], [2, 'vecs', 'vec4f'], [3, 'dir', 'vec4f', 1]) + PER(/* wgsl */`
  var c = vecs[${o.bd2}u].xyz; for (var k = 0u; k < ${o.Q}u; k++) { let v = vec4f(a[i * ${o.Q}u + k]); c += vec3f(dot(vecs[${o.d2}u + k], v), dot(vecs[${o.d2 + o.Q}u + k], v), dot(vecs[${o.d2 + 2 * o.Q}u + k], v)); } dir[i] = vec4f(tanhs(c), 0.0);`);
// how long the strides are is decided once for the whole cloth, from the mean of all features
const pool = (half, Q) => NET(half) + IN([1, 'a', 'Act'], [2, 'pooled', 'vec4f', 1]) + /* wgsl */`
@compute @workgroup_size(${BINS}) fn main(@builtin(local_invocation_id) id: vec3u, @builtin(workgroup_id) w: vec3u) { var s = vec4f(0.0); for (var i = id.x; i < u.nv; i += ${BINS}u) { s += vec4f(a[i * ${Q}u + w.x]); } pooled[id.x * ${Q}u + w.x] = s; }`;
const stride1 = (o, half) => NET(half) + ACT + IN([1, 'pooled', 'vec4f'], [2, 'mats', 'Block'], [3, 'vecs', 'vec4f'], [4, 'hid', 'vec4f', 1]) + /* wgsl */`
var<workgroup> mean: array<vec4f, ${o.Q}>;
@compute @workgroup_size(${o.Q}) fn main(@builtin(local_invocation_id) id: vec3u) {
  let m = id.x; var s = vec4f(0.0); for (var b = 0u; b < ${BINS}u; b++) { s += pooled[b * ${o.Q}u + m]; } mean[m] = s / f32(u.nv); workgroupBarrier();
  var c = vecs[${o.bs1}u + m]; for (var k = 0u; k < ${o.Q}u; k++) { c += vec4f(mats[${o.s1}u + m * ${o.Q}u + k] * Act(mean[k])); } hid[m] = silu(c);
}`;
const stride2 = o => COMMON + ACT + IN([1, 'hid', 'vec4f'], [2, 'vecs', 'vec4f'], [3, 'g', 'vec4f', 1]) + /* wgsl */`
@compute @workgroup_size(1) fn main() {
  var c = vecs[${o.bs2}u].xyz; for (var k = 0u; k < ${o.Q}u; k++) { let v = hid[k]; c += vec3f(dot(vecs[${o.s2}u + k], v), dot(vecs[${o.s2 + o.Q}u + k], v), dot(vecs[${o.s2 + 2 * o.Q}u + k], v)); }
  let s = max(g[1].xyz + 2.0 * tanhs(c * 0.5) - 1.0, vec3f(-20.0)); g[3] = vec4f(s, 0.0); g[1] = vec4f(min(s, vec3f(u.cap)), 0.0);
}`;
const apply = COMMON + IN([1, 'dir', 'vec4f'], [2, 'g', 'vec4f'], [3, 'y', 'vec4f'], [4, 'raw', 'vec4f'], [5, 'x', 'vec4f', 1], [6, 'lastG', 'vec4f', 1], [7, 'lastU', 'vec4f', 1]) + PER(/* wgsl */`
  let m = exp(u.cap) * 2.0; var d = clamp(exp(g[3].xyz) * dir[i].xyz, vec3f(-m), vec3f(m)); if (y[i].w == 0.0) { d = vec3f(0.0); } x[i] = vec4f(x[i].xyz + d, 0.0); lastU[i] = vec4f(d, 0.0); lastG[i] = raw[i];`);
// the end of a step: a point does not end inside the body, and what the body pushed out does not fly on
const finish = COMMON + IN([1, 'x', 'vec4f'], [2, 'best', 'vec4f'], [3, 'g', 'vec4f'], [4, 'plane', 'vec4f'], [5, 'y', 'vec4f'], [6, 'pos', 'vec4f', 1], [7, 'fresh', 'vec4f', 1]) + /* wgsl */`
fn sane(v: vec3f) -> bool { return abs(v.x) + abs(v.y) + abs(v.z) < 1e6; }` + PER(/* wgsl */`
  let was = pos[i]; var q = x[i].xyz; if (!well(g[0].x, g[2].x) || !sane(q)) { q = best[i].xyz; } if (!sane(q)) { q = was.xyz; }
  if (y[i].w != 0.0) { for (var k = 2u; k > 0u; k--) { let a = plane[4u * i + 2u * k - 2u]; q += a.xyz * max(a.w - 0.25 * u.radius - dot(q, a.xyz), 0.0); } }
  var d = q - was.xyz; let raised = u32(plane[4u * i + 3u].w); if (y[i].w != 0.0) { for (var k = 0u; k < 2u; k++) { if (((raised >> k) & 1u) == 1u) { let a = plane[4u * i + 2u * k].xyz; let m = plane[4u * i + 2u * k + 1u].xyz - was.xyz; d -= a * max(dot(d - m, a), 0.0); } } }
  let l = length(d) / u.dt; if (l > u.top) { d *= u.top / l; } fresh[i] = vec4f(d / u.dt, 0.0); pos[i] = vec4f(q, was.w);`);
const calm = COMMON + IN([1, 'fresh', 'vec4f'], [2, 'adj', 'u32'], [3, 'y', 'vec4f'], [4, 'vel', 'vec4f', 1]) + PER(/* wgsl */`
  if (y[i].w == 0.0 || u.gravity.w == 0.0) { vel[i] = fresh[i]; return; } let e0 = adj[u.nb + i]; let e1 = adj[u.nb + i + 1u]; var s = vec3f(0.0); for (var e = e0; e < e1; e++) { s += fresh[adj[u.ln + e]].xyz; } vel[i] = vec4f(mix(fresh[i].xyz, s / f32(e1 - e0), u.gravity.w), 0.0);`);
// ---------------------------------------------------------------- weights
function toHalf(v) { const o = new Uint16Array(v.length), b = new Uint32Array(v.buffer, v.byteOffset, v.length); for (let i = 0; i < v.length; i++) { const x = b[i], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112, m = x & 0x7fffff; o[i] = e >= 31 ? s | 0x7c00 : e <= 0 ? (e < -10 ? s : s | ((m | 0x800000) >> 1 - e) + 0x1000 >> 13) : (s | e << 10 | m >> 13) + (m >> 12 & 1); } return o; }
// the file: 'NEDO', length of the header, the header as JSON, then the numbers
export function weights(file) {
  const b = new Uint8Array(file); if (String.fromCharCode(...b.subarray(0, 4)) !== 'NEDO') throw Error('not a NeDO file'); const n = new DataView(file).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))), f = new Float32Array(file.slice(8 + n)), W = H.config.width;
  if (W % 8 || H.config.depth !== 1) throw Error('a network of another shape'); const t = k => { const i = H.tensors[k]; return f.subarray(i.offset, i.offset + i.shape.reduce((a, b) => a * b, 1)); }, vecs = [], mats = []; let nv = 0, nm = 0;
  const vec = k => { const s = t(k), d = new Float32Array(Math.ceil(s.length / 4) * 4), at = nv; d.set(s); vecs.push(d); nv += d.length / 4; return at; };
  const rows = (k, out, inn) => { const w = Math.ceil(inn / 4) * 4, d = new Float32Array(out * w), s = t(k), at = nv; for (let r = 0; r < out; r++) d.set(s.subarray(r * inn, r * inn + inn), r * w); vecs.push(d); nv += d.length / 4; return at; };
  const block = (k, out, inn) => { const O = out / 4, I = inn / 4, d = new Float32Array(O * I * 16), s = t(k), at = nm; for (let m = 0; m < O; m++) for (let j = 0; j < I; j++) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) d[(m * I + j) * 16 + c * 4 + r] = s[(4 * m + r) * inn + 4 * j + c]; mats.push(d); nm += O * I; return at; };
  const o = { W, Q: W / 4, scale: H.config.initial_scale, w1: rows('input_encoder.0.weight', W, 9), b1: vec('input_encoder.0.bias'), b2: vec('input_encoder.2.bias'), n1g: vec('blocks.0.norm1.weight'), n1b: vec('blocks.0.norm1.bias'), bp: vec('blocks.0.projection.bias'), n2g: vec('blocks.0.norm2.weight'), n2b: vec('blocks.0.norm2.bias'), b3: vec('blocks.0.mlp.0.bias'), b4: vec('blocks.0.mlp.2.bias'), ong: vec('output_norm.weight'), onb: vec('output_norm.bias'), bd1: vec('direction_head.0.bias'), d2: rows('direction_head.2.weight', 3, W), bd2: vec('direction_head.2.bias'), bs1: vec('scale_head.0.bias'), s2: rows('scale_head.2.weight', 3, W), bs2: vec('scale_head.2.bias'),
    w2: block('input_encoder.2.weight', W, W), p: block('blocks.0.projection.weight', W, W), w3: block('blocks.0.mlp.0.weight', 4 * W, W), w4: block('blocks.0.mlp.2.weight', W, 4 * W), d1: block('direction_head.0.weight', W, W), s1: block('scale_head.0.weight', W, W) };
  const flat = a => { const r = new Float32Array(a.reduce((s, v) => s + v.length, 0)); let k = 0; for (const v of a) { r.set(v, k); k += v.length; } return r; }; o.vecs = flat(vecs); o.mats = flat(mats); return o;
}
// name, shader, the buffers it binds in order, and how many groups: 'v' one per 64 points, 'e' per 64 triangles or bends, or numbers
const stages = (o, half) => { const Q = o.Q, D = (name, a, b, inQ, outQ, mat, bias, act, rest) => [name, dense(half, inQ, outQ, mat, bias, act, rest), [a, 'mats', 'vecs', b, ...(rest ? [rest] : [])], { tile: Math.ceil(outQ / OUTS / 4) }], L = (name, a, b, g, c) => [name, level(half, Q, g, c), [a, 'vecs', b], 'v']; return [
  ['begin', begin, ['g'], 1], ['prepare', prepare, ['pos', 'vel', 'goal', 'con', 'g', 'y', 'plane', 'x'], 'v'],
  ['elements', elements, ['x', 'face', 'hinge', 'elem'], 'e'], ['gradient', gradient, ['x', 'y', 'plane', 'adj', 'elem', 'pair', 'raw'], 'v'], ['reduce', reduce, ['raw', 'stat'], 1], ['rms', rms, ['stat', 'g'], 1], ['keep', keep, ['g', 'x', 'best'], 'v'],
  ['encode', encode(o, half), ['raw', 'lastG', 'lastU', 'g', 'vecs', 'e1'], 'v'], D('encode2', 'e1', 'h0', Q, Q, o.w2, o.b2), L('level1', 'h0', 'n1', o.n1g, o.n1b), ['around', around(half, Q), ['n1', 'adj', 'me'], { by: Q }], D('project', 'me', 're', Q, Q, o.p, o.bp, '', 'h0'), L('level2', 're', 'mi', o.n2g, o.n2b),
  D('wide', 'mi', 'mh', Q, 4 * Q, o.w3, o.b3, 'gelu'), D('narrow', 'mh', 'mo', 4 * Q, Q, o.w4, o.b4, '', 're'), L('level3', 'mo', 'on', o.ong, o.onb), D('direction1', 'on', 'he', Q, Q, o.d1, o.bd1, 'silu'), ['direction', direction(o, half), ['he', 'vecs', 'dir'], 'v'],
  ['pool', pool(half, Q), ['on', 'pooled'], Q], ['stride1', stride1(o, half), ['pooled', 'mats', 'vecs', 'hid'], 1], ['stride2', stride2(o), ['hid', 'vecs', 'g'], 1], ['apply', apply, ['dir', 'g', 'y', 'raw', 'x', 'lastG', 'lastU'], 'v'],
  ['finish', finish, ['x', 'best', 'g', 'plane', 'y', 'pos', 'fresh'], 'v'], ['calm', calm, ['fresh', 'adj', 'y', 'vel'], 'v']]; };
const ONCE = ['begin', 'prepare'], LAST = ['finish', 'calm'], ROUND = ['elements', 'gradient', 'reduce', 'rms', 'keep', 'encode', 'encode2', 'level1', 'around', 'project', 'level2', 'wide', 'narrow', 'level3', 'direction1', 'direction', 'pool', 'stride1', 'stride2', 'apply'];
export class Nedo {
  // file: the weights as an ArrayBuffer. Throws, in plain words, where this browser or machine cannot do it
  static async open(file, { half } = {}) {
    if (!globalThis.navigator?.gpu) throw Error('this browser has no WebGPU here'); const net = weights(file), err = [];
    for (const h of [true, false]) { const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!a) throw Error('no graphics card that WebGPU can use'); if (h && (half === false || !a.features.has('shader-f16'))) continue; try { const device = await a.requestDevice({ requiredFeatures: h ? ['shader-f16'] : [] }), N = new Nedo(device, net, h); N.on = a.info?.description || a.info?.vendor || ''; await N.build(); return N; } catch (e) { err.push(e.message); } } throw Error(err.join('; '));
  }
  constructor(device, net, half) { this.device = device; this.net = net; this.half = half; this.pipes = {}; device.lost.then(i => { if (i.reason !== 'destroyed') this.lost = i.message || 'the graphics card let go'; }); device.onuncapturederror = e => { this.fault ||= e.error.message; }; }
  async build() {
    const d = this.device; await Promise.all(stages(this.net, this.half).map(async ([name, code, use, groups]) => { const module = d.createShaderModule({ label: name, code }), pipe = await d.createComputePipelineAsync({ label: name, layout: 'auto', compute: { module, entryPoint: 'main' } }); this.pipes[name] = { pipe, use, groups, params: /\bu\.\w/.test(code.slice(code.indexOf('@group(0) @binding(1)'))) }; }));
    this.mats = this.buf(this.half ? toHalf(this.net.mats) : this.net.mats); this.vecs = this.buf(this.net.vecs);
  }
  buf(v, usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC) { const size = Math.max(16, Math.ceil((typeof v === 'number' ? v : v.byteLength) / 4) * 4), b = this.device.createBuffer({ size, usage }); if (typeof v !== 'number') this.device.queue.writeBuffer(b, 0, v); return b; }
  // One garment. n points; face: [{ i: [a, b, c], uv: [[x, y] x 3] in metres, mu, area }]; hinge: [{ i: [far, far, edge, edge], w, rest }]
  sheet({ n, face, hinge }) {
    const nf = face.length, nh = hinge.length, F = new ArrayBuffer(nf * 48), Fu = new Uint32Array(F), Ff = new Float32Array(F), H = new ArrayBuffer(Math.max(1, nh) * 32), Hu = new Uint32Array(H), Hf = new Float32Array(H), vf = Array.from({ length: n }, () => []), vh = Array.from({ length: n }, () => []), nb = Array.from({ length: n }, (_, i) => new Set([i]));
    face.forEach((f, t) => { const [p, q, r] = f.uv, m00 = q[0] - p[0], m10 = q[1] - p[1], m01 = r[0] - p[0], m11 = r[1] - p[1], det = m00 * m11 - m01 * m10, bulk = f.stiff + f.mu; Fu.set(f.i, t * 12); Ff.set([m11 / det, -m01 / det, -m10 / det, m00 / det, Math.abs(det) / 2, f.mu, bulk, (bulk * (1e-10 - 1) - f.mu) / 2e-10], t * 12 + 4); f.i.forEach((v, c) => { vf[v].push(t * 4 + c); for (const w of f.i) nb[v].add(w); }); });
    hinge.forEach((h, t) => { Hu.set(h.i, t * 8); Hf.set([h.w, h.rest || 0], t * 8 + 4); h.i.forEach((v, c) => vh[v].push(t * 4 + c)); });
    const tab = [vf, vh, nb.map(s => [...s])], adj = [], start = []; for (const T of tab) { start.push(adj.length); let s = 0; adj.push(0); for (const l of T) adj.push(s += l.length); } for (const T of tab) { start.push(adj.length); for (const l of T) for (const v of l) adj.push(v); }
    const S = { n, nf, nh, start, B: {}, bind: {} }, B = S.B, v4 = n * 16, pad = Math.ceil(n / TILE) * TILE * this.net.Q * (this.half ? 8 : 16);
    B.u = this.buf(144, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST); B.mats = this.mats; B.vecs = this.vecs; B.face = this.buf(Fu); B.hinge = this.buf(Hu); B.adj = this.buf(Uint32Array.from(adj)); B.elem = this.buf((2 * nf + 4 * nh) * 16); B.goal = this.buf(n * 48); B.con = this.buf(n * 64); B.plane = this.buf(n * 64); B.pair = this.buf((n + 1) * 4 + 16); B.stat = this.buf(PARTS * 16); B.g = this.buf(80); B.pooled = this.buf(BINS * this.net.Q * 16); B.hid = this.buf(this.net.Q * 16);
    for (const k of ['pos', 'vel', 'x', 'y', 'raw', 'best', 'lastG', 'lastU', 'dir', 'fresh']) B[k] = this.buf(v4); for (const k of ['e1', 'h0', 'n1', 'me', 're', 'mi', 'mo', 'on', 'he']) B[k] = this.buf(pad); B.mh = this.buf(pad * 4); B.out = this.buf(n * 32, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
    for (const k in this.pipes) this.tie(S, k); this.restart(S); return S;
  }
  tie(S, k) { const p = this.pipes[k], e = p.use.map((b, i) => ({ binding: i + 1, resource: { buffer: S.B[b] } })); if (p.params) e.unshift({ binding: 0, resource: { buffer: S.B.u } }); S.bind[k] = this.device.createBindGroup({ layout: p.pipe.getBindGroupLayout(0), entries: e }); }
  // forget what earlier steps have taught about the length of a stride
  restart(S) { const l = Math.log(this.net.scale); this.device.queue.writeBuffer(S.B.g, 0, new Float32Array([1e30, 0, 0, 0, l, l, l, 0, 1e30, l, 0, 0])); }
  drop(S) { for (const k in S.B) if (k !== 'mats' && k !== 'vecs') S.B[k].destroy(); }
  // some steps in time. o: { dt, steps, rounds, at, span, gravity, damp, calm, wind, radius, press, eps, floor, apart }; pos, vel, goal, con: see the shader 'prepare'; pair: a table of close
  // points, first where the list of each point begins, then other point and distance to keep. Resolves to pos and vel, one after the other
  async step(S, o, { pos, vel, goal, con, pair, free }) {
    const d = this.device, q = d.queue, B = S.B, n = S.n; if (pair.byteLength > B.pair.size) { B.pair.destroy(); B.pair = this.buf(Math.ceil(pair.byteLength * 1.5 / 16) * 16); this.tie(S, 'gradient'); }
    const P = new ArrayBuffer(144), f = new Float32Array(P), w = new Uint32Array(P); f.set([...o.gravity, o.calm ?? 0, ...(o.wind || [0, 0, 0]), 0, o.dt, Math.exp(-(o.damp ?? 0) * o.dt), o.radius, o.press, (o.eps ?? .01) * o.dt, o.floor ?? -99, o.apart ?? .5, Math.log(o.cap ?? .0085), o.at ?? 0, o.span ?? 1, o.steps, free, o.top ?? 9, 0, 0, 0]); w.set([n, S.nf, S.nh, ...S.start], 24);
    q.writeBuffer(B.u, 0, P); q.writeBuffer(B.pos, 0, pos); q.writeBuffer(B.vel, 0, vel); q.writeBuffer(B.goal, 0, goal); q.writeBuffer(B.con, 0, con); q.writeBuffer(B.pair, 0, pair); q.writeBuffer(B.g, 64, new Float32Array(4));
    const e = d.createCommandEncoder(), p = e.beginComputePass(), run = k => { const { pipe, groups: g } = this.pipes[k]; p.setPipeline(pipe); p.setBindGroup(0, S.bind[k]); g === 'v' ? p.dispatchWorkgroups(Math.ceil(n / 64)) : g === 'e' ? p.dispatchWorkgroups(Math.ceil(Math.max(S.nf, S.nh) / 64)) : g.tile ? p.dispatchWorkgroups(Math.ceil(n / TILE / 16), g.tile) : g.by ? p.dispatchWorkgroups(Math.ceil(n / 64), g.by) : p.dispatchWorkgroups(g); };
    for (let s = 0; s < o.steps; s++) { ONCE.forEach(run); for (let r = 0; r < o.rounds; r++) ROUND.forEach(run); LAST.forEach(run); } p.end(); e.copyBufferToBuffer(B.pos, 0, B.out, 0, n * 16); e.copyBufferToBuffer(B.vel, 0, B.out, n * 16, n * 16); q.submit([e.finish()]);
    await B.out.mapAsync(GPUMapMode.READ); const r = new Float32Array(B.out.getMappedRange()).slice(); B.out.unmap(); if (this.fault) throw Error(this.fault); return r;
  }
}
