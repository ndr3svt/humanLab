// Hair: elastic fibres with a groomed shape, four strands at a time.
//  - discrete elastic rods (Bergou et al. 2008) reduced to positions: a hair with a free end has no twist to keep, so the frame of every
//    segment is the root's frame carried along the strand and only bending is left to solve. The stiffness is that of real hair
//  - length and bending as small XPBD steps (Macklin et al. 2019), swept from root to tip
//  - contact with the head (a distance field with ears and all), the body and the clothes, with Coulomb friction
//  - hairs rub on each other and keep their volume through a coarse grid of mass and speed (after Petrovic et al. 2005)
#include "core.h"
IN v4 vdiv(v4 a, v4 b) { return wasm_f32x4_div(a, b); }
IN v4 vsqrt(v4 a) { return wasm_f32x4_sqrt(a); }
IN v4 vmin(v4 a, v4 b) { return wasm_f32x4_pmin(a, b); }
IN v4 vmax(v4 a, v4 b) { return wasm_f32x4_pmax(a, b); }
IN v4 pick(v4 m, v4 a, v4 b) { return wasm_v128_bitselect(a, b, m); }
typedef struct { v4 x, y, z; } P3;
IN P3 pad(P3 a, P3 b) { return (P3){ add(a.x, b.x), add(a.y, b.y), add(a.z, b.z) }; }
IN P3 psub(P3 a, P3 b) { return (P3){ sub(a.x, b.x), sub(a.y, b.y), sub(a.z, b.z) }; }
IN P3 pmul(P3 a, v4 k) { return (P3){ mul(a.x, k), mul(a.y, k), mul(a.z, k) }; }
IN P3 pmad(P3 a, P3 b, v4 k) { return (P3){ mad(a.x, b.x, k), mad(a.y, b.y, k), mad(a.z, b.z, k) }; }
IN v4 pdot(P3 a, P3 b) { return mad(mad(mul(a.x, b.x), a.y, b.y), a.z, b.z); }
IN P3 pcross(P3 a, P3 b) { return (P3){ sub(mul(a.y, b.z), mul(a.z, b.y)), sub(mul(a.z, b.x), mul(a.x, b.z)), sub(mul(a.x, b.y), mul(a.y, b.x)) }; }
typedef struct { P3 n, u; v4 off; } Plane;                    // n·x >= off at the end of the frame; u: how the surface moves during it
typedef struct { P3 way, go; v4 along, held, clear; } Fixed;   // what a point keeps through all small steps of a frame (hair_step)
static struct {
  i32 cap, kcap, n, k, nb, head, fresh, lean, fell, when; f32 *in, *lay, *g, *out, pr[32];
  P3 *p, *q, *r, *e, *h, *a, *b, *dl, *d1; u8 *si; f32 *sw; i32 *nb4; f32 *raw; v4 *hold, *calm, *clear, *len, *stiff, *thick, *mass, *rho, *rho0; P3 *push, *from, *way, *near; v4 *flip, *pace; Plane *c; i32 *tuck; u8 *lid, *has; Fixed *fix; f32 idle, H[16], H0[16];
} S;
// room for n guides of k points. in: rest place in the head's space and how firmly it is kept (1/s2); lay: groomed height over the scalp;
// g: per guide segment length, stiffness, thickness of the layer it lies in on the body, weight (below zero: this one keeps the shape in `in` in any
// case); si, sw: joints that carry its root
#define FAR_CELLS 40000
static u8 *air = 0; static i32 a0[3], an[3];
EXPORT(hair_new) void hair_new(i32 n, i32 k) {
  n = (n + 3) & ~3; S.cap = n; S.kcap = k; i32 m = n / 4 * k; S.in = NEW(f32, n * k * 4); S.lay = NEW(f32, n * k); S.g = NEW(f32, n * 4); S.out = NEW(f32, n * k * 4); S.raw = NEW(f32, n * k * 4); S.nb4 = NEW(i32, n * 4);
  S.p = NEW(P3, m); S.q = NEW(P3, m); S.r = NEW(P3, m); S.e = NEW(P3, m); S.h = NEW(P3, m); S.a = NEW(P3, m); S.b = NEW(P3, m); S.hold = NEW(v4, m); S.calm = NEW(v4, m); S.dl = NEW(P3, n / 4); S.d1 = NEW(P3, n / 4); S.si = NEW(u8, n * 4); S.sw = NEW(f32, n * 4); S.clear = NEW(v4, m); S.rho = NEW(v4, m); S.rho0 = NEW(v4, m); S.push = NEW(P3, m); S.from = NEW(P3, m); S.way = NEW(P3, m); S.flip = NEW(v4, m); S.near = NEW(P3, m); S.pace = NEW(v4, m); S.c = NEW(Plane, m * 3); S.tuck = NEW(i32, n); S.lid = NEW(u8, m); S.has = NEW(u8, m); S.fix = NEW(Fixed, m);
  S.len = NEW(v4, n / 4); S.stiff = NEW(v4, n / 4); S.thick = NEW(v4, n / 4); S.mass = NEW(v4, n / 4); S.n = 0; air = NEW(u8, FAR_CELLS);
}
EXPORT(hair_ptr) void *hair_ptr(i32 f) { void *a[] = { S.in, S.lay, S.g, S.out, S.pr, S.si, S.sw, S.tuck }; return a[f]; }
#define LANE(arr, i) (((f32 *)&(arr))[i])
// straight: the hair would like to go on in the direction it leaves the skin; otherwise the shape in `in`, curls and all, is what it was born with
EXPORT(hair_load) void hair_load(i32 n, i32 k, i32 head, i32 straight) {
  S.n = n; S.k = k; S.nb = (n + 3) / 4; S.head = head; S.fresh = 1; S.lean = 0;
  for (i32 b = 0; b < S.nb; b++) for (i32 l = 0; l < 4; l++) { i32 i = mini(n - 1, b * 4 + l); const f32 *g = S.g + i * 4; LANE(S.len[b], l) = g[0]; LANE(S.stiff[b], l) = g[1]; LANE(S.thick[b], l) = g[2]; LANE(S.mass[b], l) = b * 4 + l < n ? absf(g[3]) * g[0] : 0.f;
    for (i32 j = 0; j < k; j++) { const f32 *s = S.in + (i * k + j) * 4; i32 o = b * k + j; LANE(S.e[o].x, l) = LANE(S.r[o].x, l) = s[0]; LANE(S.e[o].y, l) = LANE(S.r[o].y, l) = s[1]; LANE(S.e[o].z, l) = LANE(S.r[o].z, l) = s[2]; LANE(S.hold[o], l) = s[3]; LANE(S.calm[o], l) = .8f * sqrtf_(s[3]); LANE(S.clear[o], l) = S.lay[i * k + j]; } }
  for (i32 b = 0; b < S.nb; b++) { v4 own = sp(0); for (i32 l = 0; l < 4; l++) LANE(own, l) = !straight || S.g[mini(n - 1, b * 4 + l) * 4 + 3] < 0.f ? 1.f : 0.f; own = wasm_f32x4_gt(own, sp(.5f)); P3 r = psub(S.r[b * k + 1], S.r[b * k]);
    for (i32 j = 0; j < k; j++) { i32 o = b * k + j; P3 d = j < k - 1 ? psub(S.r[o + 1], S.r[o]) : psub(S.r[o], S.r[o - 1]); d = (P3){ pick(own, d.x, r.x), pick(own, d.y, r.y), pick(own, d.z, r.z) }; S.h[o] = pmul(d, vdiv(sp(1), vsqrt(vmax(pdot(d, d), sp(1e-12f))))); } }
}
// The shape hair has come to rest in becomes the place it is measured from. What pulls it back stays the shape it was groomed in, so it
// keeps still when nothing moves. The new shape is written back to `in`
EXPORT(hair_rebase) void hair_rebase(void) { for (i32 b = 0; b < S.nb; b++) for (i32 j = 0; j < S.k; j++) for (i32 l = 0; l < 4; l++) { i32 i = mini(S.n - 1, b * 4 + l), o = b * S.k + j; const f32 *u = S.out + (i * S.k + j) * 4; if (j > 1) { LANE(S.e[o].x, l) += u[0]; LANE(S.e[o].y, l) += u[1]; LANE(S.e[o].z, l) += u[2]; } f32 *s = S.in + (i * S.k + j) * 4; s[0] = LANE(S.e[o].x, l); s[1] = LANE(S.e[o].y, l); s[2] = LANE(S.e[o].z, l); } S.fresh = 1; S.lean = 1;
  // who hangs next to whom: near at the root and near half way down
  i32 h = S.k / 2; for (i32 i = 0; i < S.n; i++) { f32 bd[4] = { 1e9f, 1e9f, 1e9f, 1e9f }; i32 *o = S.nb4 + i * 4; o[0] = o[1] = o[2] = o[3] = i; const f32 *a = S.in + i * S.k * 4, *am = a + h * 4; for (i32 j = 0; j < S.n; j++) { if (j == i) continue; const f32 *b = S.in + j * S.k * 4, *bm = b + h * 4; v4 u = xyz(sub(ld(a), ld(b))), w = xyz(sub(ld(am), ld(bm))); f32 d = dot3(u, u) + .5f * dot3(w, w); for (i32 q = 0; q < 4; q++) if (d < bd[q]) { for (i32 z = 3; z > q; z--) { bd[z] = bd[z - 1]; o[z] = o[z - 1]; } bd[q] = d; o[q] = j; break; } } } }
// how far the skin at each root has moved against the head: hair low on the neck follows the neck. The point next to the root goes with that skin too, turned and all: only shifted, it dived under when the head was turned
static void roots(void) { const f32 *H = B.col + S.head * 16; for (i32 b = 0; b < S.nb; b++) for (i32 l = 0; l < 4; l++) for (i32 t = 0; t < 2; t++) { i32 i = mini(S.n - 1, b * 4 + l), o = b * S.k + t; P3 *u = (t ? S.d1 : S.dl) + b; f32 x = LANE(S.r[o].x, l), y = LANE(S.r[o].y, l), z = LANE(S.r[o].z, l); v4 p = skin(S.si + i * 4, S.sw + i * 4, wasm_f32x4_make(x, y, z, 1)), h = add(add(mul(ld(H), sp(x)), mul(ld(H + 4), sp(y))), add(mul(ld(H + 8), sp(z)), ld(H + 12))), d = sub(p, h); LANE(u->x, l) = lx(d); LANE(u->y, l) = ly(d); LANE(u->z, l) = lz(d); } }
static void lean(P3 *o) { for (i32 b = 0; b < S.nb; b++) for (i32 j = 0; j < S.k; j++) o[b * S.k + j] = j == 1 ? pad(o[b * S.k + j], S.d1[b]) : pmad(o[b * S.k + j], S.dl[b], sp(1.f - (f32)j / (S.k - 1))); }
// ---------------------------------------------------------------- the head as a distance field, in its own space
static struct { f32 *d, h, o[3]; i32 n[3], cap; } F;
EXPORT(field_new) void field_new(i32 cells) { F.cap = cells; F.d = NEW(f32, cells); F.n[0] = 0; }
IN v4 l3(const f32 *p) { return wasm_f32x4_make(p[0], p[1], p[2], 0); }
static v4 closest(v4 p, v4 a, v4 b, v4 c, f32 *u, f32 *v) {   // nearest point of a triangle, with its weights on b and c (Ericson 2005)
  v4 ab = sub(b, a), ac = sub(c, a), ap = sub(p, a); f32 d1 = dot3(ab, ap), d2 = dot3(ac, ap); *u = *v = 0; if (d1 <= 0 && d2 <= 0) return a;
  v4 bp = sub(p, b); f32 d3 = dot3(ab, bp), d4 = dot3(ac, bp); if (d3 >= 0 && d4 <= d3) { *u = 1; return b; }
  f32 vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { *u = d1 / (d1 - d3); return mad(a, ab, sp(*u)); }
  v4 cp = sub(p, c); f32 d5 = dot3(ab, cp), d6 = dot3(ac, cp); if (d6 >= 0 && d5 <= d6) { *v = 1; return c; }
  f32 vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { *v = d2 / (d2 - d6); return mad(a, ac, sp(*v)); }
  f32 va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { *v = (d4 - d3) / ((d4 - d3) + (d5 - d6)); *u = 1 - *v; return mad(b, sub(c, b), sp(*v)); }
  f32 k = 1.f / (va + vb + vc); *u = vb * k; *v = vc * k; return add(a, add(mul(ab, sp(*u)), mul(ac, sp(*v))));
}
// P: n*3 positions, N: n*3 normals, tri: nt*3; the field starts at height y0, inside the neck
EXPORT(field_build) void field_build(const f32 *P, const f32 *N, i32 n, const u32 *tri, i32 nt, f32 y0) {
  f32 lo[3] = { 1e9f, y0, 1e9f }, hi[3] = { -1e9f, -1e9f, -1e9f }; for (i32 i = 0; i < n * 3; i += 3) if (P[i + 1] > y0) for (i32 c = 0; c < 3; c++) { if (c != 1) lo[c] = minf(lo[c], P[i + c]); hi[c] = maxf(hi[c], P[i + c]); }
  f32 m = 2.2f, h = .55f; for (;;) { usize t = 1; for (i32 c = 0; c < 3; c++) { F.o[c] = lo[c] - (c == 1 ? 0 : m); F.n[c] = floori((hi[c] + m - F.o[c]) / h) + 2; t *= (usize)F.n[c]; } if (t <= (usize)F.cap) break; h *= 1.06f; } F.h = h;
  i32 X = F.n[0], Y = F.n[1], Z = F.n[2], T = X * Y * Z; f32 *D = F.d, far = 1e6f; for (i32 i = 0; i < T; i++) D[i] = far; const f32 band = h * 2.1f;
  for (i32 t = 0; t < nt * 3; t += 3) { const f32 *pa = P + tri[t] * 3, *pb = P + tri[t + 1] * 3, *pc = P + tri[t + 2] * 3; i32 a0[3], a1[3], skip = 0;
    for (i32 c = 0; c < 3; c++) { f32 l = minf(pa[c], minf(pb[c], pc[c])) - band, u = maxf(pa[c], maxf(pb[c], pc[c])) + band; a0[c] = maxi(0, floori((l - F.o[c]) / h) + 1); a1[c] = mini(F.n[c] - 1, floori((u - F.o[c]) / h)); if (a0[c] > a1[c]) skip = 1; } if (skip) continue;
    v4 a = l3(pa), b = l3(pb), c = l3(pc), na = l3(N + tri[t] * 3), nb = l3(N + tri[t + 1] * 3), nc = l3(N + tri[t + 2] * 3);
    for (i32 x = a0[0]; x <= a1[0]; x++) for (i32 y = a0[1]; y <= a1[1]; y++) for (i32 z = a0[2]; z <= a1[2]; z++) { v4 p = wasm_f32x4_make(F.o[0] + x * h, F.o[1] + y * h, F.o[2] + z * h, 0); f32 u, v; v4 e = sub(p, closest(p, a, b, c, &u, &v)); f32 l = dot3(e, e); f32 *o = D + (x * Y + y) * Z + z; if (l >= *o * *o || l > band * band) continue; l = sqrtf_(l); *o = dot3(e, add(na, add(mul(sub(nb, na), sp(u)), mul(sub(nc, na), sp(v))))) >= 0 ? l : -l; } }
  // what the surface has not reached: outside if a way leads there from the border of the box, inside otherwise
  static i32 stack[1 << 15]; i32 s = 0; const f32 OUT = 2e6f;
#define PUSH(i) { i32 k_ = (i); if (D[k_] == far && s < (1 << 15)) { D[k_] = OUT; stack[s++] = k_; } }
  for (i32 pass = 0; pass < 3; pass++) { for (i32 x = 0; x < X; x++) for (i32 y = 0; y < Y; y++) for (i32 z = 0; z < Z; z++) { i32 i = (x * Y + y) * Z + z; int edge = x == 0 || x == X - 1 || z == 0 || z == Z - 1 || y == Y - 1; if (D[i] == far && (edge || (pass && ((x && D[i - Y * Z] == OUT) || (z && D[i - 1] == OUT) || (y && D[i - Z] == OUT))))) PUSH(i)
    while (s) { i32 j = stack[--s], jz = j % Z, jy = j / Z % Y, jx = j / Z / Y; if (jx) PUSH(j - Y * Z) if (jx < X - 1) PUSH(j + Y * Z) if (jy) PUSH(j - Z) if (jy < Y - 1) PUSH(j + Z) if (jz) PUSH(j - 1) if (jz < Z - 1) PUSH(j + 1) } } }
  for (i32 i = 0; i < T; i++) if (D[i] == far) D[i] = -OUT;
  for (i32 pass = 0; pass < 2; pass++) { // distances further out, by the shortest way along the grid
    for (i32 x = 0; x < X; x++) for (i32 y = 0; y < Y; y++) for (i32 z = 0; z < Z; z++) { f32 *o = D + (x * Y + y) * Z + z, sgn = *o < 0 ? -1.f : 1.f, d = *o * sgn; if (x) d = minf(d, maxf(0, o[-Y * Z] * sgn) + h); if (y) d = minf(d, maxf(0, o[-Z] * sgn) + h); if (z) d = minf(d, maxf(0, o[-1] * sgn) + h); *o = d * sgn; }
    for (i32 x = X - 1; x >= 0; x--) for (i32 y = Y - 1; y >= 0; y--) for (i32 z = Z - 1; z >= 0; z--) { f32 *o = D + (x * Y + y) * Z + z, sgn = *o < 0 ? -1.f : 1.f, d = *o * sgn; if (x < X - 1) d = minf(d, maxf(0, o[Y * Z] * sgn) + h); if (y < Y - 1) d = minf(d, maxf(0, o[Z] * sgn) + h); if (z < Z - 1) d = minf(d, maxf(0, o[1] * sgn) + h); *o = d * sgn; } }
}
// distance and its direction at a point of the head's space; far away from the box: 1e3
static f32 field(const f32 *p, f32 *g) {
  f32 x = (p[0] - F.o[0]) / F.h, y = (p[1] - F.o[1]) / F.h, z = (p[2] - F.o[2]) / F.h; i32 i = floori(x), j = floori(y), k = floori(z); if (i < 0 || j < 0 || k < 0 || i > F.n[0] - 2 || j > F.n[1] - 2 || k > F.n[2] - 2) return 1e3f; x -= i; y -= j; z -= k;
  i32 Z = F.n[2], YZ = F.n[1] * Z; const f32 *o = F.d + i * YZ + j * Z + k; f32 a = o[0], b = o[1], c = o[Z], d = o[Z + 1], e = o[YZ], f = o[YZ + 1], q = o[YZ + Z], r = o[YZ + Z + 1];
  f32 ab = a + (b - a) * z, cd = c + (d - c) * z, ef = e + (f - e) * z, qr = q + (r - q) * z, l = ab + (cd - ab) * y, u = ef + (qr - ef) * y;
  g[0] = u - l; g[1] = (cd - ab) + ((qr - ef) - (cd - ab)) * x; f32 z0 = (b - a) + ((d - c) - (b - a)) * y, z1 = (f - e) + ((r - q) - (f - e)) * y; g[2] = z0 + (z1 - z0) * x; f32 s = 1.f / sqrtf_(g[0] * g[0] + g[1] * g[1] + g[2] * g[2] + 1e-12f); g[0] *= s; g[1] *= s; g[2] *= s; return l + (u - l) * x;
}
EXPORT(field_at) f32 field_at(f32 x, f32 y, f32 z, f32 *g) { f32 p[3] = { x, y, z }; return field(p, g); }
// ---------------------------------------------------------------- mass and speed of all hair on a grid
#define GD 44
static v4 grid[GD * GD * GD]; static f32 go[3]; static const f32 GH = 1.7f; static i32 gn[3];
static void spread(const P3 *P, const P3 *Q) {
  v4 lo[3] = { sp(1e9f), sp(1e9f), sp(1e9f) }, hi[3] = { sp(-1e9f), sp(-1e9f), sp(-1e9f) }; i32 m = S.nb * S.k; for (i32 i = 0; i < m; i++) { lo[0] = vmin(lo[0], P[i].x); hi[0] = vmax(hi[0], P[i].x); lo[1] = vmin(lo[1], P[i].y); hi[1] = vmax(hi[1], P[i].y); lo[2] = vmin(lo[2], P[i].z); hi[2] = vmax(hi[2], P[i].z); }
  for (i32 c = 0; c < 3; c++) { f32 a = minf(minf(lx(lo[c]), ly(lo[c])), minf(lz(lo[c]), lw(lo[c]))), b = maxf(maxf(lx(hi[c]), ly(hi[c])), maxf(lz(hi[c]), lw(hi[c]))); go[c] = a - GH; gn[c] = mini(GD, floori((b - a) / GH) + 4); }
  for (i32 x = 0; x < gn[0]; x++) for (i32 y = 0; y < gn[1]; y++) { v4 *o = grid + (x * GD + y) * GD; for (i32 z = 0; z < gn[2]; z++) o[z] = sp(0); }
  for (i32 b = 0; b < S.nb; b++) for (i32 j = 0; j < S.k; j++) { i32 o = b * S.k + j; for (i32 l = 0; l < 4; l++) { f32 w = LANE(S.mass[b], l); if (w == 0.f) continue; f32 px = LANE(P[o].x, l), py = LANE(P[o].y, l), pz = LANE(P[o].z, l), x = (px - go[0]) / GH, y = (py - go[1]) / GH, z = (pz - go[2]) / GH; i32 X = floori(x), Y = floori(y), Z = floori(z); if (X < 0 || Y < 0 || Z < 0 || X > gn[0] - 2 || Y > gn[1] - 2 || Z > gn[2] - 2) continue; x -= X; y -= Y; z -= Z;
    v4 v = mul(wasm_f32x4_make(1, px - LANE(Q[o].x, l), py - LANE(Q[o].y, l), pz - LANE(Q[o].z, l)), sp(w)), *g = grid + (X * GD + Y) * GD + Z; f32 a = (1 - x) * (1 - y), c = (1 - x) * y, d = x * (1 - y), e = x * y;
    g[0] = mad(g[0], v, sp(a * (1 - z))); g[1] = mad(g[1], v, sp(a * z)); g[GD] = mad(g[GD], v, sp(c * (1 - z))); g[GD + 1] = mad(g[GD + 1], v, sp(c * z)); g[GD * GD] = mad(g[GD * GD], v, sp(d * (1 - z))); g[GD * GD + 1] = mad(g[GD * GD + 1], v, sp(d * z)); g[GD * GD + GD] = mad(g[GD * GD + GD], v, sp(e * (1 - z))); g[GD * GD + GD + 1] = mad(g[GD * GD + GD + 1], v, sp(e * z)); } }
}
static v4 sample(f32 px, f32 py, f32 pz, f32 *gr) {             // mass and momentum around a point, and the slope of the mass
  f32 x = (px - go[0]) / GH, y = (py - go[1]) / GH, z = (pz - go[2]) / GH; i32 X = floori(x), Y = floori(y), Z = floori(z); if (X < 0 || Y < 0 || Z < 0 || X > gn[0] - 2 || Y > gn[1] - 2 || Z > gn[2] - 2) { gr[0] = gr[1] = gr[2] = 0; return sp(0); } x -= X; y -= Y; z -= Z;
  const v4 *g = grid + (X * GD + Y) * GD + Z; v4 a = mad(g[0], sub(g[1], g[0]), sp(z)), b = mad(g[GD], sub(g[GD + 1], g[GD]), sp(z)), c = mad(g[GD * GD], sub(g[GD * GD + 1], g[GD * GD]), sp(z)), d = mad(g[GD * GD + GD], sub(g[GD * GD + GD + 1], g[GD * GD + GD]), sp(z)), l = mad(a, sub(b, a), sp(y)), u = mad(c, sub(d, c), sp(y));
  gr[0] = lx(u) - lx(l); gr[1] = (lx(b) - lx(a)) * (1 - x) + (lx(d) - lx(c)) * x; v4 z0 = mad(sub(g[1], g[0]), sub(sub(g[GD + 1], g[GD]), sub(g[1], g[0])), sp(y)), z1 = mad(sub(g[GD * GD + 1], g[GD * GD]), sub(sub(g[GD * GD + GD + 1], g[GD * GD + GD]), sub(g[GD * GD + 1], g[GD * GD])), sp(y)); gr[2] = lx(z0) + (lx(z1) - lx(z0)) * x; return mad(l, sub(u, l), sp(x));
}
// The surface close to a hair, as a blend of the tangent planes there. Skin is layer 0, garments count from 1 on, from the inside outwards, and the outermost that lies under the point is what the hair lies on:
// next to a collar the nearest point is often one of the shirt below it. A garment lies under a point if that is less than ASIDE off the nearest of its points, along the cloth: beside its edge there is none.
// Who begins under a garment (tuck: the first such layer) is kept from outside by it, in `lid`. far: nothing was near, look again as far as something fast gets in a step, or something lost is deep
#define LAYERS 6
#define ON 0x3A7u      // what hair lies on: chest and back, arms, neck, and what is worn
static const f32 ASIDE = 1.7f, GAP = .2f;      // GAP: so far a garment has to stand off for hair to fall in between
IN i32 layer_of(i32 id) { i32 l = 0; while (l < B.lays && id >= B.lay[l]) l++; return mini(l, LAYERS - 1); }
static i32 plane(v4 p, const i32 *hit, const f32 *hd, const u8 *hl, i32 n, i32 l, i32 id, f32 best, f32 fall, Contact *out) {
  v4 n0 = ld(B.N + id * 4), N = sp(0), U = sp(0); f32 W = 0, H = 0; for (i32 q = 0; q < n; q++) { if (hl[q] != l) continue; f32 w = 1.f - (hd[q] - best) * fall; if (w <= 0.f) continue; i32 i = hit[q]; v4 ni = ld(B.N + i * 4); f32 g = dot3(ni, n0); if (g < .25f) continue; w = w * w * g; H += w * dot3(sub(p, ld(B.S + i * 4)), ni); N = mad(N, ni, sp(w)); U = mad(U, sub(ld(B.P + i * 4), ld(B.Q + i * 4)), sp(w)); W += w; }
  if (W <= 0.f) return 0; W = 1.f / W; out->n = xyz(norm3(N)); out->u = xyz(mul(U, sp(W))); out->d = H * W; out->off = dot3(p, out->n) - H * W; out->label = l; return 1;
}
static i32 touch(v4 p, i32 far, i32 tuck, Contact *out, Contact *lid) {
  static i32 hit[160]; static f32 hd[160]; static u8 hl[160]; const f32 r = far ? 5.f : 1.9f; f32 gx = (lx(p) - B.ox) / CELL, gy = (ly(p) - B.oy) / CELL, gz = (lz(p) - B.oz) / CELL, e = r / CELL, d4[4], best[LAYERS]; i32 n = 0, near[LAYERS]; for (i32 l = 0; l < LAYERS; l++) { best[l] = 1e9f; near[l] = -1; } v4 px = sp(lx(p)), py = sp(ly(p)), pz = sp(lz(p)), r2 = sp(r * r);
  i32 x0 = maxi(0, floori(gx - e)), x1 = mini(B.gx - 1, floori(gx + e)), y0 = maxi(0, floori(gy - e)), y1 = mini(B.gy - 1, floori(gy + e)), z0 = maxi(0, floori(gz - e)), z1 = mini(B.gz - 1, floori(gz + e)); if (z0 > z1) return 0;
  for (i32 x = x0; x <= x1; x++) for (i32 y = y0; y <= y1; y++) { i32 row = (x * B.gy + y) * B.gz, a = B.at[row + z0], e = B.at[row + z1 + 1]; for (i32 j = a; j < e; j += 4) { v4 u = sub(ld(B.sx + j), px), v = sub(ld(B.sy + j), py), w = sub(ld(B.sz + j), pz), d = add(add(mul(u, u), mul(v, v)), mul(w, w)); i32 m = wasm_i32x4_bitmask(wasm_f32x4_lt(d, r2)); if (e - j < 4) m &= (1 << (e - j)) - 1; if (!m) continue; st(d4, d);
    while (m) { i32 q = __builtin_ctz(m), k = j + q; m &= m - 1; if (!(ON >> B.sl[k] & 1) || n == 160) continue; i32 id = B.id[k], l = id < B.nv ? 0 : layer_of(id); hit[n] = id; hl[n] = l; hd[n++] = d4[q]; if (d4[q] < best[l]) { best[l] = d4[q]; near[l] = id; } } } }
  if (!n) return 0; const f32 fall = far ? .15f : .36f, side = far ? 9.f : ASIDE * ASIDE; i32 got = 0;
  for (i32 l = mini(B.lays, LAYERS - 1); l >= tuck; l--) if (near[l] >= 0) { v4 e = sub(p, ld(B.S + near[l] * 4)); f32 d = dot3(e, ld(B.N + near[l] * 4)); if (best[l] - d * d < side && plane(p, hit, hd, hl, n, l, near[l], best[l], fall, lid)) { got |= 2; } }      // the innermost of those above it
  for (i32 l = mini(mini(B.lays, LAYERS - 1), tuck - 1); l >= 0; l--) if (near[l] >= 0) { v4 e = sub(p, ld(B.S + near[l] * 4)); f32 d = dot3(e, ld(B.N + near[l] * 4)); if (l && best[l] - d * d > side) continue; if (plane(p, hit, hd, hl, n, l, near[l], best[l], fall, out)) { got |= 1; break; } }
  return got;
}
// Nothing near: the surface as seen from the middle of the cell, looked up once a step for all points in it. What would be near by this plane, and was not found, is only the plane going on beside the body
typedef struct { i32 key, when, got; Contact k; } Far;
static i32 beyond(v4 p, i32 cx, i32 cy, i32 cz, Contact *out) {
  static Far memo[1024]; i32 key = (cx * 512 + cy) * 512 + cz; Far *f = memo + ((u32)(cx * 73 + cy * 179 + cz * 283) & 1023); if (f->key != key || f->when != S.when) { Contact lid; f->key = key; f->when = S.when; f->got = touch(wasm_f32x4_make(B.ox + (cx + .5f) * CELL, B.oy + (cy + .5f) * CELL, B.oz + (cz + .5f) * CELL, 0), 1, LAYERS, &f->k, &lid); }
  if (!f->got) return 0; *out = f->k; out->d = dot3(p, out->n) - out->off; return absf(out->d) > 1.9f;
}
// Most hair is nowhere near anything but the head it grows on. Which cells have a piece of body or cloth next to them (2), which one within reach of `beyond` (4)? All others need no search, and the answer is the same
static void clear_air(void) {
  if (!air) return; v4 lo[3] = { sp(1e9f), sp(1e9f), sp(1e9f) }, hi[3] = { sp(-1e9f), sp(-1e9f), sp(-1e9f) }; for (i32 i = 0, m = S.nb * S.k; i < m; i++) { const P3 *P = S.p + i; lo[0] = vmin(lo[0], P->x); hi[0] = vmax(hi[0], P->x); lo[1] = vmin(lo[1], P->y); hi[1] = vmax(hi[1], P->y); lo[2] = vmin(lo[2], P->z); hi[2] = vmax(hi[2], P->z); }
  const f32 o[3] = { B.ox, B.oy, B.oz }; const i32 g[3] = { B.gx, B.gy, B.gz }; for (i32 c = 0; c < 3; c++) { f32 a = minf(minf(lx(lo[c]), ly(lo[c])), minf(lz(lo[c]), lw(lo[c]))), b = maxf(maxf(lx(hi[c]), ly(hi[c])), maxf(lz(hi[c]), lw(hi[c]))); a0[c] = maxi(-1, floori((a - o[c]) / CELL)); an[c] = mini(g[c], floori((b - o[c]) / CELL)) - a0[c] + 1; if (an[c] < 1) { an[0] = an[1] = an[2] = 0; return; } }
  if (an[0] * an[1] * an[2] > FAR_CELLS) { an[0] = -1; return; } for (i32 i = 0, m = an[0] * an[1] * an[2]; i < m; i++) air[i] = 0;
  for (i32 x = maxi(0, a0[0] - 2); x < mini(B.gx, a0[0] + an[0] + 2); x++) for (i32 y = maxi(0, a0[1] - 2); y < mini(B.gy, a0[1] + an[1] + 2); y++) for (i32 z = maxi(0, a0[2] - 2); z < mini(B.gz, a0[2] + an[2] + 2); z++) {
    i32 c = (x * B.gy + y) * B.gz + z, full = 0; for (i32 j = B.at[c]; j < B.at[c + 1] && !full; j++) full = ON >> B.sl[j] & 1; if (!full) continue;
    for (i32 u = maxi(a0[0], x - 2); u <= mini(a0[0] + an[0] - 1, x + 2); u++) for (i32 v = maxi(a0[1], y - 2); v <= mini(a0[1] + an[1] - 1, y + 2); v++) for (i32 w = maxi(a0[2], z - 2); w <= mini(a0[2] + an[2] - 1, z + 2); w++) { i32 near = u - x < 2 && x - u < 2 && v - y < 2 && y - v < 2 && w - z < 2 && z - w < 2; air[((u - a0[0]) * an[1] + v - a0[1]) * an[2] + w - a0[2]] |= near ? 6 : 4; } }
}
IN i32 around(i32 x, i32 y, i32 z) { if (!air || an[0] < 0) return 6; x -= a0[0]; y -= a0[1]; z -= a0[2]; return x < 0 || y < 0 || z < 0 || x >= an[0] || y >= an[1] || z >= an[2] ? 6 : air[(x * an[1] + y) * an[2] + z]; }
// ---------------------------------------------------------------- one frame
EXPORT(hair_carry) void hair_carry(f32 X, f32 Z, f32 cs, f32 sn, f32 dx, f32 dy, f32 dz) {
  v4 x0 = sp(X), z0 = sp(Z), c = sp(cs), s = sp(sn), ax = sp(X + dx), ay = sp(dy), az = sp(Z + dz); i32 m = S.nb * S.k; for (i32 i = 0; i < m; i++) for (i32 t = 0; t < 2; t++) { P3 *p = (t ? S.q : S.p) + i; v4 x = sub(p->x, x0), z = sub(p->z, z0); p->x = add(ax, add(mul(c, x), mul(s, z))); p->y = add(p->y, ay); p->z = add(az, sub(mul(c, z), mul(s, x))); }
  for (i32 k = 0; k < 4; k++) { f32 *h = S.H + k * 4, x = h[0] - (k == 3 ? X : 0), z = h[2] - (k == 3 ? Z : 0); h[0] = cs * x + sn * z + (k == 3 ? X + dx : 0); h[2] = cs * z - sn * x + (k == 3 ? Z + dz : 0); if (k == 3) h[1] += dy; }
  for (i32 b = 0; b < S.nb; b++) for (i32 t = 0; t < 2; t++) { P3 *o = (t ? S.d1 : S.dl) + b, d = *o; o->x = add(mul(c, d.x), mul(s, d.z)); o->z = sub(mul(c, d.z), mul(s, d.x)); }
}
static void posed(const f32 *H, const P3 *r, P3 *o, i32 m) { v4 h[12]; for (i32 k = 0; k < 4; k++) for (i32 c = 0; c < 3; c++) h[k * 3 + c] = sp(H[k * 4 + c]); for (i32 i = 0; i < m; i++) { P3 a = r[i]; o[i].x = mad(mad(mad(h[9], h[0], a.x), h[3], a.y), h[6], a.z); o[i].y = mad(mad(mad(h[10], h[1], a.x), h[4], a.y), h[7], a.z); o[i].z = mad(mad(mad(h[11], h[2], a.x), h[5], a.y), h[8], a.z); } }
static void turn(const f32 *H, f32 *q) {                        // the rotation in a matrix, as a quaternion
  f32 s = 1.f / sqrtf_(H[0] * H[0] + H[1] * H[1] + H[2] * H[2]), a = H[0] * s, b = H[4] * s, c = H[8] * s, d = H[1] * s, e = H[5] * s, f = H[9] * s, g = H[2] * s, h = H[6] * s, i = H[10] * s, t = a + e + i;
  if (t > 0) { f32 r = sqrtf_(1 + t), k = .5f / r; q[0] = (h - f) * k; q[1] = (c - g) * k; q[2] = (d - b) * k; q[3] = .5f * r; } else if (a > e && a > i) { f32 r = sqrtf_(1 + a - e - i), k = .5f / r; q[0] = .5f * r; q[1] = (b + d) * k; q[2] = (c + g) * k; q[3] = (h - f) * k; } else if (e > i) { f32 r = sqrtf_(1 - a + e - i), k = .5f / r; q[0] = (b + d) * k; q[1] = .5f * r; q[2] = (f + h) * k; q[3] = (c - g) * k; } else { f32 r = sqrtf_(1 - a - e + i), k = .5f / r; q[0] = (c + g) * k; q[1] = (f + h) * k; q[2] = .5f * r; q[3] = (d - b) * k; }
}
// the head a part of the way from one place to another
static void between(const f32 *A, const f32 *C, f32 f, f32 *o) {
  f32 a[4], b[4], q[4], l = 0, s = 0, u = 0; turn(A, a); turn(C, b); f32 d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1.f : 1.f; for (i32 i = 0; i < 4; i++) { q[i] = a[i] + (b[i] * d - a[i]) * f; l += q[i] * q[i]; } l = 1.f / sqrtf_(l + 1e-12f); for (i32 i = 0; i < 4; i++) q[i] *= l; for (i32 i = 0; i < 3; i++) { s += A[i] * A[i]; u += C[i] * C[i]; } s = sqrtf_(s); s += (sqrtf_(u) - s) * f;
  f32 x = q[0], y = q[1], z = q[2], w = q[3]; const f32 R[9] = { 1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y) }; for (i32 k = 0; k < 3; k++) { for (i32 i = 0; i < 3; i++) o[k * 4 + i] = R[k * 3 + i] * s; o[k * 4 + 3] = 0; } for (i32 i = 0; i < 4; i++) o[12 + i] = A[12 + i] + (C[12 + i] - A[12 + i]) * f;
}
IN P3 rot(P3 v, P3 q, v4 w) { P3 t = pmul(pcross(q, v), sp(2)); return pad(pmad(v, t, w), pcross(q, t)); }
IN P3 off_surface(P3 p, P3 q, const Plane *c, v4 al, v4 thick, v4 hf, v4 mu) {
  v4 d = sub(sub(pdot(p, c->n), c->off), sub(thick, mul(pdot(c->u, c->n), sub(sp(1), al)))), in = wasm_f32x4_lt(d, sp(0)); if (!wasm_v128_any_true(in)) return p;
  P3 a = pmad(p, c->n, mul(d, sp(-1))), s = psub(psub(a, q), pmul(c->u, hf)); s = pmad(s, c->n, mul(pdot(s, c->n), sp(-1))); v4 l = vsqrt(add(pdot(s, s), sp(1e-14f))), m = mul(vmin(mul(d, sp(-1)), sp(.03f)), mu), f = vmin(sp(1), vdiv(m, l)); a = pmad(a, s, mul(f, sp(-1)));
  return (P3){ pick(in, a.x, p.x), pick(in, a.y, p.y), pick(in, a.z, p.z) };
}
// Four guides side by side, as rods (Rod), from one link to the next (bend): the corner at j is bent towards the one it was groomed with, the link gets its length back, and the frame is carried on along it. in1, in2: whether the two points before it are free
typedef struct { P3 *p; const P3 *hd; v4 L, iL, D[3]; P3 R; v4 Rw; } Rod;
IN Rod rod_of(i32 b, i32 K, f32 sc, f32 st, P3 R, v4 Rw) { const v4 one = sp(1), L = mul(S.len[b], sp(sc)), soft = vdiv(mul(mul(L, L), mul(L, L)), mul(S.stiff[b], sp(st))); return (Rod){ S.p + b * K, S.h + b * K, L, vdiv(one, L), { vdiv(L, add(one, soft)), vdiv(L, add(sp(4), add(one, soft))), vdiv(L, add(sp(5), add(one, soft))) }, R, Rw }; }
IN void bend(Rod *r, i32 j, i32 in2, i32 in1) {
  const v4 one = sp(1), two = sp(2), zero = sp(0), eps = sp(1e-9f), low = sp(.02f); P3 *p = r->p, a = p[j], b = p[j + 1], tg = rot(r->hd[j], r->R, r->Rw), e = psub(b, a), C = pmul(psub(pmul(e, r->iL), tg), r->D[in1 + in2]); b = psub(b, C); if (in1) a = pmad(a, C, two); if (in2) p[j - 1] = psub(p[j - 1], C);
  e = psub(b, a); v4 f = sub(one, vdiv(r->L, vsqrt(add(pdot(e, e), eps)))); if (in1) f = mul(f, sp(.5f)); b = pmad(b, e, mul(f, sp(-1))); if (in1) a = pmad(a, e, f); p[j + 1] = b; p[j] = a;
  e = psub(b, a); P3 d = pmul(e, vdiv(one, vsqrt(add(pdot(e, e), eps)))), x = pcross(tg, d); v4 c1 = add(one, pdot(tg, d)), ok = wasm_f32x4_gt(c1, low), s = vdiv(one, vsqrt(vmax(mul(two, c1), low))); x = pmul(x, s); v4 w = mul(c1, s);
  x.x = pick(ok, x.x, zero); x.y = pick(ok, x.y, zero); x.z = pick(ok, x.z, zero); w = pick(ok, w, one); const P3 R = r->R; const v4 Rw = r->Rw; P3 xr = pcross(x, R); r->Rw = sub(mul(w, Rw), pdot(x, R)); r->R = (P3){ add(xr.x, add(mul(w, R.x), mul(Rw, x.x))), add(xr.y, add(mul(w, R.y), mul(Rw, x.y))), add(xr.z, add(mul(w, R.z), mul(Rw, x.z))) };
}
IN i32 some(v4 off) { return wasm_v128_any_true(wasm_f32x4_gt(off, sp(-9e5f))); }
// What lies too deep when a step begins is lifted out with its speed left as it was, and no faster than SOFT cm a step. Left to the small steps that follow, a centimetre made up for in 1/600 s counted
// as 600 cm/s, and tips were shot off the back
static const f32 SOFT = .3f, LID = .1f, CREEP = 12.f, CATCH = 30.f, PULL = .3f;
IN void ease(i32 i, i32 l, Plane *c, f32 deep, f32 x, f32 y, f32 z) { if (deep <= 0.f) return; f32 e = minf(deep, SOFT); LANE(S.p[i].x, l) += x * e; LANE(S.p[i].y, l) += y * e; LANE(S.p[i].z, l) += z * e; LANE(S.q[i].x, l) += x * e; LANE(S.q[i].y, l) += y * e; LANE(S.q[i].z, l) += z * e; LANE(c->off, l) -= deep - e; }
// pr: 0 dt, 1 steps, 2 gravity cm/s2, 3 air drag 1/s, 4-6 wind cm/s, 7 time, 8 friction, 9 rubbing on other hair, 10 volume, 11 stiffness, 12 gap over the body, 13 hold, 14 how much it goes along with the head, 1/s, 15 how much the body moves, 0 to 1, 16 sleep, as for cloth, 17 whether hair may stick where it is, 0 or 1
EXPORT(hair_step) i32 hair_step(void) {
  if (!S.n) return 0; const f32 *pr = S.pr; i32 K = S.k, m = S.nb * K, N = maxi(1, (i32)pr[1]); f32 dt = pr[0], h = dt / N; const f32 *Hn = B.col + S.head * 16;
  if (S.fresh) for (i32 i = 0; i < 16; i++) S.H[i] = Hn[i]; for (i32 i = 0; i < 16; i++) { S.H0[i] = S.H[i]; S.H[i] = Hn[i]; } if (S.fresh) roots(); posed(S.H0, S.r, S.a, m); lean(S.a); roots(); posed(S.H, S.r, S.b, m); lean(S.b);
  // A head that is somewhere else at once, or turned faster than any neck can, takes its hair along: only the last part of the way is left for the hair to swing
  if (!S.fresh) { v4 far = sp(0); for (i32 i = 0; i < m; i++) { P3 d = psub(S.b[i], S.a[i]); far = vmax(far, pdot(d, d)); } f32 l = maxf(maxf(LANE(far, 0), LANE(far, 1)), maxf(LANE(far, 2), LANE(far, 3))), can = 420.f * dt; if (l > can * can) { f32 N1[16]; between(S.H0, S.H, 1.f - can / sqrtf_(l), N1);
    f32 k = 1.f / (S.H0[0] * S.H0[0] + S.H0[1] * S.H0[1] + S.H0[2] * S.H0[2]), I[16]; for (i32 c = 0; c < 3; c++) { for (i32 r = 0; r < 3; r++) I[c * 4 + r] = S.H0[r * 4 + c] * k; I[c * 4 + 3] = 0; } for (i32 r = 0; r < 3; r++) I[12 + r] = -(I[r] * S.H0[12] + I[4 + r] * S.H0[13] + I[8 + r] * S.H0[14]); posed(I, S.p, S.p, m); posed(N1, S.p, S.p, m); posed(I, S.q, S.q, m); posed(N1, S.q, S.q, m); for (i32 i = 0; i < 16; i++) S.H0[i] = N1[i]; posed(S.H0, S.r, S.a, m); lean(S.a); } }
  f32 sc = sqrtf_(S.H[0] * S.H[0] + S.H[1] * S.H[1] + S.H[2] * S.H[2]), i0 = 1.f / (S.H0[0] * S.H0[0] + S.H0[1] * S.H0[1] + S.H0[2] * S.H0[2]);
  if (S.fresh) { posed(S.H, S.e, S.p, m); lean(S.p); for (i32 i = 0; i < m; i++) S.q[i] = S.p[i]; spread(S.p, S.q); f32 g[3]; for (i32 i = 0; i < m; i++) for (i32 l = 0; l < 4; l++) LANE(S.rho0[i], l) = maxf(1e-6f, lx(sample(LANE(S.p[i].x, l), LANE(S.p[i].y, l), LANE(S.p[i].z, l), g))); for (i32 i = 0; i < m; i++) { S.rho[i] = S.rho0[i]; S.push[i] = S.way[i] = S.near[i] = (P3){ sp(0), sp(0), sp(0) }; S.flip[i] = S.pace[i] = sp(0); } S.fresh = 0; S.fell = 1; S.idle = 0; }
  for (i32 i = 0; i < m; i++) S.from[i] = pad(S.p[i], psub(S.b[i], S.a[i]));        // where it would be if it only went along with the head
  // Hair hangs together: each guide is drawn towards its neighbours a little, and one that strays a lot. Moved is where it is, not how fast, a bit in every small step, so that contact has the last word
  if (S.lean) for (i32 i = 0; i < m; i++) { if (i % K < 2) continue; P3 d = S.near[i], w; w.x = mad(mad(mul(d.x, sp(S.H0[0])), d.y, sp(S.H0[4])), d.z, sp(S.H0[8])); w.y = mad(mad(mul(d.x, sp(S.H0[1])), d.y, sp(S.H0[5])), d.z, sp(S.H0[9])); w.z = mad(mad(mul(d.x, sp(S.H0[2])), d.y, sp(S.H0[6])), d.z, sp(S.H0[10])); S.near[i] = pmul(w, sp(1.f / N)); }
  // hair rubs on hair: speeds draw together, and where it is packed tighter than it was groomed it moves apart. The push builds up and fades
  // over a quarter of a second, and packing that lasts is accepted within a few seconds: a force that answered at once would never let hair rest
  if (pr[9] > 0 || pr[10] > 0) { spread(S.p, S.q); const f32 soon = 1.f - 1.f / (1.f + dt * 4.f), late = 1.f - 1.f / (1.f + dt * .7f); for (i32 i = 0; i < m; i++) { if (i % K < 2) continue; for (i32 l = 0; l < 4; l++) { f32 g[3], x[3] = { LANE(S.p[i].x, l), LANE(S.p[i].y, l), LANE(S.p[i].z, l) }; v4 s = sample(x[0], x[1], x[2], g); f32 M = lx(s), *ux = &LANE(S.push[i].x, l), *uy = &LANE(S.push[i].y, l), *uz = &LANE(S.push[i].z, l); if (M < 1e-6f) { *ux = *uy = *uz = 0; continue; }
      f32 k = 1.f / M, *r = &LANE(S.rho[i], l), r0 = LANE(S.rho0[i], l), ex = M / *r - 1.05f, gl = sqrtf_(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) + 1e-9f, f = ex > 0 ? -minf(.10f, ex * .3f) * pr[10] * minf(1.f, gl * k * 2.f) / gl : 0; *r += (maxf(r0, minf(r0 * 6.f, M)) - *r) * late; *ux += (g[0] * f - *ux) * soon; *uy += (g[1] * f - *uy) * soon; *uz += (g[2] * f - *uz) * soon;
      f32 *px = &LANE(S.p[i].x, l), *qx = &LANE(S.q[i].x, l), *py = &LANE(S.p[i].y, l), *qy = &LANE(S.q[i].y, l), *pz = &LANE(S.p[i].z, l), *qz = &LANE(S.q[i].z, l); *qx -= (ly(s) * k - (*px - *qx)) * pr[9]; *qy -= (lz(s) * k - (*py - *qy)) * pr[9]; *qz -= (lw(s) * k - (*pz - *qz)) * pr[9]; *px += *ux; *qx += *ux; *py += *uy; *qy += *uy; *pz += *uz; *qz += *uz; } } }
  // what each point may touch during this frame: one plane of the head, one of the body or the clothes, and one of the collar it is tucked into
  body_slice(1.f, ON); S.when++; clear_air(); f32 most = 0; if (S.fell) { S.fell = 0; for (i32 i = 0; i < S.cap; i++) S.tuck[i] = LAYERS; } const f32 *A = S.H0, *C = S.H;
  for (i32 i = 0; i < m; i++) { Plane *c = S.c + i * 3; c[0].n = c[0].u = c[1].n = c[1].u = c[2].n = c[2].u = (P3){ sp(0), sp(0), sp(0) }; c[0].off = c[1].off = c[2].off = sp(-1e6f); S.lid[i] = 0; if (i % K < 2) continue; for (i32 l = 0; l < 4; l++) { f32 x[3] = { LANE(S.p[i].x, l), LANE(S.p[i].y, l), LANE(S.p[i].z, l) }, r[3], g[3], e[3] = { x[0] - A[12], x[1] - A[13], x[2] - A[14] }; for (i32 q = 0; q < 3; q++) r[q] = (A[q * 4] * e[0] + A[q * 4 + 1] * e[1] + A[q * 4 + 2] * e[2]) * i0;
      f32 d = field(r, g); if (d < 5.f) { f32 y[3], n[3]; for (i32 q = 0; q < 3; q++) { y[q] = C[q] * r[0] + C[4 + q] * r[1] + C[8 + q] * r[2] + C[12 + q]; n[q] = (C[q] * g[0] + C[4 + q] * g[1] + C[8 + q] * g[2]) / sc; } LANE(c[0].n.x, l) = n[0]; LANE(c[0].n.y, l) = n[1]; LANE(c[0].n.z, l) = n[2]; LANE(c[0].u.x, l) = y[0] - x[0]; LANE(c[0].u.y, l) = y[1] - x[1]; LANE(c[0].u.z, l) = y[2] - x[2]; LANE(c[0].off, l) = n[0] * y[0] + n[1] * y[1] + n[2] * y[2] - d * sc; ease(i, l, c, LANE(S.clear[i], l) * sc - d * sc, n[0], n[1], n[2]); }
      v4 p = wasm_f32x4_make(x[0], x[1], x[2], 0); i32 cx, cy, cz, t = S.tuck[mini(S.n - 1, i / K * 4 + l)], got; Contact k[2]; if (!cell_of(p, &cx, &cy, &cz)) continue; const i32 full = around(cx, cy, cz); if (!full) continue; got = full & 2 ? touch(p, 0, t, k, k + 1) : 0; if (!got) got = beyond(p, cx, cy, cz, k);
      for (i32 w = 0; w < 2; w++) if (got >> w & 1) { most = maxf(most, dot3(k[w].u, k[w].u)); f32 s = w ? -1.f : 1.f; v4 n = mul(k[w].n, sp(s)); Plane *o = c + 1 + w; LANE(o->n.x, l) = lx(n); LANE(o->n.y, l) = ly(n); LANE(o->n.z, l) = lz(n); LANE(o->u.x, l) = lx(k[w].u); LANE(o->u.y, l) = ly(k[w].u); LANE(o->u.z, l) = lz(k[w].u); LANE(o->off, l) = k[w].off * s; ease(i, l, o, (w ? LID : LANE(S.thick[i / K], l) + pr[12]) - k[w].d * s - dot3(k[w].u, n), lx(n), ly(n), lz(n)); if (w) S.lid[i] = 1; } } }
  f32 q0[4], q1[4]; turn(S.H0, q0); turn(S.H, q1); if (q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3] < 0) for (i32 i = 0; i < 4; i++) q1[i] = -q1[i];
  const f32 dr = minf(.5f, pr[3] * h), vmax_ = 900.f * h; const v4 with = sp(pr[14]), keep = sp(1.f - dr), G = sp(-pr[2] * h * h), hf = sp(1.f / N), mu = sp(pr[8]), one = sp(1), zero = sp(0), eps = sp(1e-9f);
  // what stays the same in all small steps is worked out once: how far the head takes a point, how firmly it goes along, how firmly it is held, and which surfaces it has at all
  for (i32 i = 0; i < m; i++) { Fixed *o = S.fix + i; o->way = psub(S.b[i], S.a[i]); o->go = pmul(o->way, hf); v4 f = mul(add(S.calm[i], with), sp(h)), r = mul(S.hold[i], sp(h * h * pr[13])); o->along = vdiv(f, add(one, f)); o->held = vdiv(r, add(one, r)); o->clear = mul(S.clear[i], sp(sc)); const Plane *c = S.c + i * 3; S.has[i] = some(c->off) | some(c[1].off) << 1 | (S.lid[i] ? 4 : 0); }
  for (i32 t = 1; t <= N; t++) { f32 a = (f32)t / N, T = pr[7] - dt + a * dt, Q[4], ql = 0; for (i32 i = 0; i < 4; i++) { Q[i] = q0[i] + (q1[i] - q0[i]) * a; ql += Q[i] * Q[i]; } ql = 1.f / sqrtf_(ql); v4 al = sp(a); const P3 R = { sp(Q[0] * ql), sp(Q[1] * ql), sp(Q[2] * ql) }; const v4 Rw = sp(Q[3] * ql);
    for (i32 b = 0; b < S.nb; b++) { P3 *p = S.p + b * K, *q = S.q + b * K; const P3 *ga = S.a + b * K, *near = S.near + b * K; const Fixed *x = S.fix + b * K; f32 ph = b * 1.7f, gu = (1.f + .55f * sinf_(T * 2.1f + ph) + .35f * sinf_(T * 5.3f + ph * 2.3f)) * dr * h; v4 wx = sp(pr[4] * gu), wy = sp(pr[5] * gu), wz = sp(pr[6] * gu);
      for (i32 j = 0; j < 2; j++) { q[j] = p[j]; p[j] = pmad(ga[j], x[j].way, al); }
      for (i32 j = 2; j < K; j++) { P3 v = pmul(psub(p[j], q[j]), keep); if (S.lean) p[j] = pad(p[j], near[j]); q[j] = p[j]; v = pmad(v, psub(x[j].go, v), x[j].along); v.x = add(v.x, wx); v.y = add(v.y, wy); v.z = add(v.z, wz); v4 l = add(pdot(v, v), eps); if (wasm_v128_any_true(wasm_f32x4_gt(l, sp(vmax_ * vmax_)))) v = pmul(v, vmin(one, vdiv(sp(vmax_), vsqrt(l)))); v.y = add(v.y, G); p[j] = pad(p[j], v); p[j] = pmad(p[j], psub(pmad(ga[j], x[j].way, al), p[j]), x[j].held); } }
    // A strand is a chain: every link waits for the one before it, and the processor waits with it. Two bundles in turns, and it works on one while it waits for the other
    for (i32 b = 0; b < S.nb; b += 2) { const i32 both = b + 1 < S.nb; Rod r = rod_of(b, K, sc, pr[11] * h * h, R, Rw), s = both ? rod_of(b + 1, K, sc, pr[11] * h * h, R, Rw) : r;
      if (!both) { bend(&r, 1, 0, 0); bend(&r, 2, 0, 1); for (i32 j = 3; j < K - 1; j++) bend(&r, j, 1, 1); } else { bend(&r, 1, 0, 0); bend(&s, 1, 0, 0); bend(&r, 2, 0, 1); bend(&s, 2, 0, 1); for (i32 j = 3; j < K - 1; j++) { bend(&r, j, 1, 1); bend(&s, j, 1, 1); } } }
    for (i32 b = 0; b < S.nb; b++) { P3 *p = S.p + b * K, *q = S.q + b * K; const P3 *near = S.near + b * K; const Plane *c = S.c + b * K * 3; const u8 *has = S.has + b * K; const Fixed *x = S.fix + b * K; v4 th = add(S.thick[b], sp(pr[12]));
      for (i32 j = 2; j < K; j++) { const i32 e = has[j]; if (e & 4) p[j] = off_surface(p[j], q[j], c + j * 3 + 2, al, sp(LID), hf, mu); if (e & 2) p[j] = off_surface(p[j], S.lean ? psub(q[j], near[j]) : q[j], c + j * 3 + 1, al, th, hf, mu); if (e & 1) p[j] = off_surface(p[j], q[j], c + j * 3, al, x[j].clear, hf, mu); } } }
  // what goes back and forth from frame to frame settles in the middle, while the body moves only if it is little (the clothes do the same), or if it has turned round in most of the last dozen: no hair swings thirty times a second, but behind an ear it can be caught between two surfaces
  // Hair at rest sticks to itself and to what it lies on. While the body stands, what has moved slower than CREEP cm/s of late is caught, the slower the firmer: it would creep over a shoulder for seconds otherwise
  // What swings is faster than that, and at the turning point of a swing the last quarter of a second counts
  // Stands means: neither the head nor anything the hair lies on goes faster than 3 cm/s. After half a second nearly everything sticks, so that nothing trembles between two surfaces
  for (i32 i = 0; i < S.nb; i++) { P3 d = psub(S.b[i * K], S.a[i * K]); v4 l = pdot(d, d); most = maxf(most, maxf(maxf(LANE(l, 0), LANE(l, 1)), maxf(LANE(l, 2), LANE(l, 3)))); } S.idle = most > 9.f * dt * dt || pr[17] == 0.f ? 0.f : S.idle + dt; const f32 rest = minf(1.f, maxf(0.f, S.idle - .15f) * 5.f), deep = minf(1.f, maxf(0.f, S.idle - .5f) * 2.5f) * 40.f;
  const v4 run = sp(9.f * minf(1.f, pr[15] * 8.f)), held = sp(CATCH * rest), slow = sp(1.f / (CREEP * dt)), soon4 = sp(1.f - 1.f / (1.f + dt * 6.f));
  for (i32 i = 0; i < m; i++) { if (i % K < 2) continue; P3 d = psub(S.p[i], S.from[i]); v4 dd = pdot(d, d), t = mul(S.flip[i], sp(.92f)); t = add(t, wasm_v128_and(wasm_f32x4_lt(pdot(d, S.way[i]), zero), one)); S.flip[i] = t; S.way[i] = d; S.pace[i] = mad(S.pace[i], sub(vsqrt(dd), S.pace[i]), soon4); v4 e = mul(vmax(zero, sub(t, sp(2.2f))), vmax(zero, sub(one, mul(dd, run)))), c0 = vmax(zero, sub(t, sp(5.f))), c = mul(held, vmax(zero, sub(one, mul(S.pace[i], slow)))); e = sub(vdiv(one, add(add(mad(one, vmax(e, c0), sp(2.5f)), c), sp(maxf(deep, pr[16])))), one); P3 o = pmul(d, e); S.p[i] = pad(S.p[i], o); S.q[i] = pad(S.q[i], o);
    // but nobody is held inside of something: a millimetre is let go, more is not. The firmer it is held, the slower it is lifted: all at once, a hair behind the ear sank and was put back for ever
    v4 part = vmax(add(one, e), sp(.05f));
    const Plane *k = S.c + i * 3; for (i32 w = 1; w >= 0; w--) { v4 in = sub(sub(w ? add(S.thick[i / K], sp(pr[12])) : mul(S.clear[i], sp(sc)), sp(.1f)), sub(pdot(S.p[i], k[w].n), k[w].off)); in = mul(vmax(in, zero), part); S.p[i] = pmad(S.p[i], k[w].n, in); S.q[i] = pmad(S.q[i], k[w].n, in); } }
  // and whatever happened: no hair is ever longer than it is
  for (i32 b = 0; b < S.nb; b++) { P3 *p = S.p + b * K, *q = S.q + b * K; v4 L = mul(S.len[b], sp(sc * 1.2f)); for (i32 j = 1; j < K - 1; j++) { P3 e = psub(p[j + 1], p[j]); v4 l = vsqrt(add(pdot(e, e), eps)), f = sub(vmin(one, vdiv(L, l)), one); e = pmul(e, f); p[j + 1] = pad(p[j + 1], e); q[j + 1] = pad(q[j + 1], e); } }
  // back into the head's space, as the distance from the groomed place
  f32 i1 = 1.f / (sc * sc); i32 bad = 0; for (i32 b = 0; b < S.nb; b++) for (i32 j = 0; j < K; j++) { i32 o = b * K + j; for (i32 l = 0; l < 4; l++) { i32 i = b * 4 + l; if (i >= S.n) break; f32 e[3] = { LANE(S.p[o].x, l) - C[12], LANE(S.p[o].y, l) - C[13], LANE(S.p[o].z, l) - C[14] }, *u = S.raw + (i * K + j) * 4, r[3] = { LANE(S.e[o].x, l), LANE(S.e[o].y, l), LANE(S.e[o].z, l) }; for (i32 q = 0; q < 3; q++) { u[q] = (C[q * 4] * e[0] + C[q * 4 + 1] * e[1] + C[q * 4 + 2] * e[2]) * i1 - r[q]; if (!(absf(u[q]) < 400.f)) bad = 1; } u[3] = 0; } }
  // how far each guide is from the middle of its neighbours, for the next step
  for (i32 i = 0; i < S.n; i++) { const i32 *o4 = S.nb4 + i * 4; i32 b[4]; for (i32 q = 0; q < 4; q++) b[q] = S.tuck[o4[q]] == S.tuck[i] ? o4[q] : i; for (i32 j = 0; j < K; j++) { v4 a = ld(S.raw + (i * K + j) * 4), m = mul(add(add(ld(S.raw + (b[0] * K + j) * 4), ld(S.raw + (b[1] * K + j) * 4)), add(ld(S.raw + (b[2] * K + j) * 4), ld(S.raw + (b[3] * K + j) * 4))), sp(.25f)), d = sub(m, a); f32 l = sqrtf_(dot3(d, d)), f = .22f + .62f * maxf(0, minf(1.f, (l - 2.f) * .2f)); d = mul(d, sp(minf(f, PULL / (l + 1e-6f)))); P3 *o = S.near + i / 4 * K + j; LANE(o->x, i & 3) = lx(d); LANE(o->y, i & 3) = ly(d); LANE(o->z, i & 3) = lz(d); st(S.out + (i * K + j) * 4, a); } }
  if (bad) { S.fresh = 1; for (i32 i = 0; i < S.n * K * 4; i++) S.out[i] = 0; return -1; } return 0;
}
EXPORT(hair_fresh) void hair_fresh(void) { S.fresh = 1; }
// Hair that has fallen between the neck and a collar stays in there, as when a coat is put on over it. Asked once, when hair and clothes hang on the body as it stands: which guides come from inside a garment,
// followed from the root? Left to choose at every point, they came out again through the cloth
EXPORT(hair_tuck) void hair_tuck(void) {
  body_slice(1.f, ON); for (i32 i = 0; i < S.n; i++) { S.tuck[i] = LAYERS; for (i32 t = 1; t <= B.lays && t < LAYERS && S.tuck[i] == LAYERS; t++) for (i32 j = 1; j < S.k; j++) {
    P3 *q = S.p + i / 4 * S.k + j; i32 l = i & 3, n = -1; v4 p = wasm_f32x4_make(LANE(q->x, l), LANE(q->y, l), LANE(q->z, l), 0); f32 b = 9.f; for (i32 k = B.lay[t - 1], e = t < B.lays ? B.lay[t] : B.n; k < e; k++) { v4 u = xyz(sub(p, ld(B.S + k * 4))); f32 d = dot3(u, u); if (d < b) { b = d; n = k; } }
    if (n < 0) continue; f32 d = dot3(sub(p, ld(B.S + n * 4)), ld(B.N + n * 4)); if (b - d * d > 2.f * ASIDE * ASIDE) continue; if (d < -GAP) S.tuck[i] = t; if (d < -GAP || d > 0.f) break; } }
}

// ---------------------------------------------------------------- grooming aids
// lift points (x, y, z, any; head's space) to their clearance over the head, and off the body as it stands now
EXPORT(hair_lift) void hair_lift(f32 *p, const f32 *clear, i32 n, f32 gap) {
  const f32 *H = B.col + S.head * 16; f32 g[3], s = 1.f / (H[0] * H[0] + H[1] * H[1] + H[2] * H[2]);
  for (i32 i = 0; i < n; i++, p += 4) { if (clear[i] < -1.f) continue; for (i32 t = 0; t < 3; t++) { f32 d = field(p, g); if (d >= clear[i]) break; for (i32 c = 0; c < 3; c++) p[c] += g[c] * (clear[i] - d); }
    v4 x = add(add(mul(ld(H), sp(p[0])), mul(ld(H + 4), sp(p[1]))), add(mul(ld(H + 8), sp(p[2])), ld(H + 12))); i32 a, b, c; Contact k[2]; if (!cell_of(x, &a, &b, &c) || !body_near(x, a, b, c, 0x87, 0, k) || k[0].d >= gap || k[0].d < -4.f) continue; v4 e = mul(k[0].n, sp((gap - k[0].d) * s)); for (i32 q = 0; q < 3; q++) p[q] += dot3(ld(H + q * 4), e); }
}
// How much light reaches each point through the rest of the hair and past the head, from every side: a mean and a direction per point,
// so that hair shades itself softly and correctly for any lamp. P: n strands of k points (x, y, z, width); out: 4 bytes per point
EXPORT(hair_shade) void hair_shade(const f32 *P, i32 n, i32 k, f32 absorb, u8 *out) {
  f32 lo[3] = { 1e9f, 1e9f, 1e9f }, hi[3] = { -1e9f, -1e9f, -1e9f }; for (i32 i = 0; i < n * k * 4; i += 4) for (i32 c = 0; c < 3; c++) { lo[c] = minf(lo[c], P[i + c]); hi[c] = maxf(hi[c], P[i + c]); }
  f32 h = .45f; i32 N[3]; for (;;) { usize t = 1; for (i32 c = 0; c < 3; c++) { N[c] = floori((hi[c] - lo[c]) / h) + 5; t *= (usize)N[c]; } if (t < 420000) break; h *= 1.05f; } for (i32 c = 0; c < 3; c++) lo[c] -= 2 * h;
  usize keep_ = mark(); i32 X = N[0], Y = N[1], Z = N[2], T = X * Y * Z; f32 *D = NEW(f32, T), *E1 = NEW(f32, T), *E2 = NEW(f32, T), *E3 = NEW(f32, T), *V = NEW(f32, T); v4 *M = NEW(v4, T); for (i32 i = 0; i < T; i++) { D[i] = 0; M[i] = sp(0); }
  for (i32 i = 0; i < n; i++) for (i32 j = 0; j < k - 1; j++) { const f32 *a = P + (i * k + j) * 4, *b = a + 4; f32 dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], area = sqrtf_(dx * dx + dy * dy + dz * dz) * a[3]; i32 m = 1 + (area > 0 ? floori(sqrtf_(dx * dx + dy * dy + dz * dz) / h) : 0); area /= m; for (i32 s = 0; s < m; s++) { f32 t = (s + .5f) / m, x = (a[0] + dx * t - lo[0]) / h, y = (a[1] + dy * t - lo[1]) / h, z = (a[2] + dz * t - lo[2]) / h; i32 u = floori(x), v = floori(y), w = floori(z); x -= u; y -= v; z -= w; f32 *d = D + (u * Y + v) * Z + w; f32 A = area * (1 - x), C = area * x;
      d[0] += A * (1 - y) * (1 - z); d[1] += A * (1 - y) * z; d[Z] += A * y * (1 - z); d[Z + 1] += A * y * z; d += Y * Z; d[0] += C * (1 - y) * (1 - z); d[1] += C * (1 - y) * z; d[Z] += C * y * (1 - z); d[Z + 1] += C * y * z; } }
  for (i32 x = 0; x < X; x++) for (i32 y = 0; y < Y; y++) for (i32 z = 0; z < Z; z++) { i32 i = (x * Y + y) * Z + z; f32 g[3], p[3] = { lo[0] + x * h, lo[1] + y * h, lo[2] + z * h }, d = field(p, g), t = D[i] / (h * h * h) * absorb * h + (d < -.5f ? 9.f : 0.f), e = 1.f / (1.f + t + .5f * t * t + .1667f * t * t * t); D[i] = t; E1[i] = e; E2[i] = 1.f / (1.f + 1.414f * t + t * t + .4714f * t * t * t); E3[i] = 1.f / (1.f + 1.732f * t + 1.5f * t * t + .866f * t * t * t); }
  for (i32 a = -1; a <= 1; a++) for (i32 b = -1; b <= 1; b++) for (i32 c = -1; c <= 1; c++) { i32 q = (a != 0) + (b != 0) + (c != 0); if (!q) continue; const f32 *E = q == 1 ? E1 : q == 2 ? E2 : E3; f32 il = 1.f / sqrtf_(q); v4 w = mul(wasm_f32x4_make(a * il * 3.f, b * il * 3.f, c * il * 3.f, 1), sp(1.f / 26.f)); i32 st_ = (a * Y + b) * Z + c;   // light comes from (a, b, c)
    for (i32 xi = 0; xi < X; xi++) { i32 x = a > 0 ? X - 1 - xi : xi; for (i32 yi = 0; yi < Y; yi++) { i32 y = b > 0 ? Y - 1 - yi : yi; for (i32 zi = 0; zi < Z; zi++) { i32 z = c > 0 ? Z - 1 - zi : zi, i = (x * Y + y) * Z + z; i32 in = x + a >= 0 && x + a < X && y + b >= 0 && y + b < Y && z + c >= 0 && z + c < Z; f32 v = in ? V[i + st_] * E[i + st_] : 1.f; V[i] = v; M[i] = mad(M[i], w, sp(v)); } } } }
  for (i32 i = 0; i < n * k; i++) { const f32 *a = P + i * 4; f32 x = (a[0] - lo[0]) / h, y = (a[1] - lo[1]) / h, z = (a[2] - lo[2]) / h; i32 u = floori(x), v = floori(y), w = floori(z); x -= u; y -= v; z -= w; const v4 *g = M + (u * Y + v) * Z + w, *f = g + Y * Z; v4 p = mad(g[0], sub(g[1], g[0]), sp(z)), q = mad(g[Z], sub(g[Z + 1], g[Z]), sp(z)), r = mad(f[0], sub(f[1], f[0]), sp(z)), s = mad(f[Z], sub(f[Z + 1], f[Z]), sp(z)); p = mad(p, sub(q, p), sp(y)); r = mad(r, sub(s, r), sp(y)); p = mad(p, sub(r, p), sp(x));
    f32 o[4] = { lx(p) * .5f + .5f, ly(p) * .5f + .5f, lz(p) * .5f + .5f, lw(p) }; for (i32 c = 0; c < 4; c++) out[i * 4 + c] = (u8)(minf(1.f, maxf(0.f, o[c])) * 255.f + .5f); }
  release(keep_);
}
