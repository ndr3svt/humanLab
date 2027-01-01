// Cloth: extended position-based dynamics (Macklin et al. 2016) with many small steps instead of many iterations.
//  - threads: one compliant length constraint per edge of the pattern mesh, stiffer along warp and weft than on the bias
//  - bending: the quadratic isometric energy (Bergou et al. 2006) as a linear vector constraint per pair of triangles
//  - contact: planes from the posed body, moving during the step, with Coulomb friction; layers of clothes lie on each other
//  - air: quadratic drag on the moving, wind-blown surface
#include "core.h"
typedef struct {
  i32 n, ne, nb, nt, nm, nr, nl, np, cap; f32 *p, *q, *g0, *g1, *r, *N, *a, *c; u8 *si, *home, *leaf, *hid, *bare; u16 *mask; f32 *sw, *fr;
  u32 *e, *b, *tri, *m, *rm, *l; f32 *ll, *el, *bk, *rk, *out, *ten; u32 *pair; f32 *pd; i32 fresh; f32 *pr, *mp, *gu, *slack, *sum;
  f32 *tang, *knot, *from, *way, *reach; u32 *fi, *fan; i32 turn, shown; u8 *pin; f32 *snag, *inset, *dip, *ax, *x0, *x1, *side, *turned; u8 *bin; i32 nv; u32 *tv, *tm; f32 *tk, *T; i32 fv; u32 *ft, *fm; f32 *fk, *fs; i32 e4, b4, l4; u8 *slow;      // ft, fk: for every triangle of the pattern its corners and how the flat cloth lies in it, fs: how the cloth is stretched and squeezed there, fm: which points of the pattern a drawn vertex belongs to; tang: points where the cloth has passed through itself; knot: how often that has happened here; fan: the triangles around each point; ax: the middle of the arm or leg beside a point of its sleeve, side: the plane that keeps the point on its own side of it
} Cloth;
#define BINS 66
void body_wear(const f32 *p, const f32 *q, const f32 *nrm, const f32 *keep, const u8 *home, const u8 *si, const f32 *sw, i32 n);
static Cloth C[8]; static i32 *H, *Hn; static i32 Hcap;
// n particles, ne edges, nb bends, nt triangles, nm midpoints for drawing, nr drawn vertices
EXPORT(cloth_new) void cloth_new(i32 k, i32 n, i32 ne, i32 nb, i32 nt, i32 nm, i32 nr, i32 nl) {
  usize from = mark(); Cloth *c = C + k; c->n = n; c->ne = ne; c->nb = nb; c->nt = nt; c->nm = nm; c->nr = nr; c->nl = nl; c->l = NEW(u32, nl * 2); c->ll = NEW(f32, nl); c->cap = n * 7; c->np = 0; c->fresh = 1;
  c->p = NEW(f32, n * 4); c->q = NEW(f32, n * 4); c->g0 = NEW(f32, n * 4); c->g1 = NEW(f32, n * 4); c->r = NEW(f32, n * 4); c->N = NEW(f32, (n + nm) * 4); c->a = NEW(f32, n * 4); c->c = NEW(f32, n * 16);
  c->si = NEW(u8, n * 4); c->sw = NEW(f32, n * 4); c->home = NEW(u8, n); c->mask = NEW(u16, n); c->fr = NEW(f32, n); c->e = NEW(u32, ne * 2); c->el = NEW(f32, ne * 2); c->b = NEW(u32, nb * 4); c->bk = NEW(f32, nb * 8); c->tri = NEW(u32, nt * 3);
  c->m = NEW(u32, nm * 2); c->rm = NEW(u32, nr * 2); c->rk = NEW(f32, nr * 2); c->out = NEW(f32, nr * 8); c->ten = NEW(f32, n); c->pair = NEW(u32, c->cap * 2); c->pd = NEW(f32, c->cap); c->pr = NEW(f32, 32); c->mp = NEW(f32, nm * 4); c->gu = NEW(f32, n); c->slack = NEW(f32, n + nm); c->sum = NEW(f32, n); c->tang = NEW(f32, n); c->knot = NEW(f32, n); c->from = NEW(f32, n * 4); c->way = NEW(f32, n * 4); c->fi = NEW(u32, n + 1); c->fan = NEW(u32, nt * 3); c->pin = NEW(u8, n); c->reach = NEW(f32, n); c->leaf = NEW(u8, n); c->hid = NEW(u8, n); c->bare = NEW(u8, n); c->slow = NEW(u8, n); c->snag = NEW(f32, n); c->inset = NEW(f32, n); c->dip = NEW(f32, n * 4); c->ax = NEW(f32, n * 4); c->x0 = NEW(f32, n * 4); c->x1 = NEW(f32, n * 4); c->side = NEW(f32, n * 8); c->bin = NEW(u8, n); c->turned = NEW(f32, BINS * 2); c->nv = 0; c->fv = 0; c->e4 = c->b4 = c->l4 = 0;
  __builtin_memset((void *)from, 0, mark() - from);
}
// for fabrics whose shine has a direction: nv points of the flat pattern, each with two neighbours that span the weft, and which of them a drawn vertex belongs to
EXPORT(cloth_weft) void cloth_weft(i32 k, i32 nv) { Cloth *c = C + k; c->nv = nv; c->tv = NEW(u32, nv * 3); c->tk = NEW(f32, nv * 2); c->T = NEW(f32, nv * 4); c->tm = NEW(u32, c->nr * 2); }
// for folds that know where they run: how much the cloth is squeezed, and in which direction of its own pattern
EXPORT(cloth_fold) void cloth_fold(i32 k, i32 nv) { Cloth *c = C + k; c->fv = nv; c->ft = NEW(u32, c->nt * 3); c->fk = NEW(f32, c->nt * 4); c->fs = NEW(f32, nv * 8); c->fm = NEW(u32, c->nr * 2); for (i32 i = 0; i < nv * 8; i++) c->fs[i] = 0; }
EXPORT(cloth_ptr) void *cloth_ptr(i32 k, i32 f) { Cloth *c = C + k; void *a[] = { c->p, c->q, c->r, c->si, c->sw, c->home, c->mask, c->fr, c->e, c->el, c->b, c->bk, c->tri, c->m, c->rm, c->rk, c->out, c->ten, c->N, c->pr, c->g1, c->l, c->ll, c->tang, c->tv, c->tk, c->tm, c->reach, c->c, c->pair, c->pd, c->g0, c->leaf, c->inset, c->ax, c->bin, c->turned, c->x1, c->side, c->ft, c->fk, c->fm, c->bare }; return a[f]; }
// Cloth that is covered by the next layer only follows the skeleton: its points weigh nothing (w = 0), and threads and bends between such points are left out
EXPORT(cloth_active) void cloth_active(i32 k, i32 ne, i32 nb, i32 nl) { Cloth *c = C + k; c->ne = ne; c->nb = nb; c->nl = nl; }
// Threads, bends and long threads stand in the lists so that the first e4, b4 and l4 fours have no point in common. Each four is solved in one go: the same sums as one after the other, in less than half the time
EXPORT(cloth_fours) void cloth_fours(i32 k, i32 e4, i32 b4, i32 l4) { Cloth *c = C + k; c->e4 = e4; c->b4 = b4; c->l4 = l4; }
static void threads4(f32 *p, const u32 *e, const f32 *el, f32 cs, f32 soft, f32 om) {
  f32 *P[8]; v4 a[4], b[4]; for (i32 i = 0; i < 4; i++) { P[i] = p + e[i * 2]; P[4 + i] = p + e[i * 2 + 1]; a[i] = ld(P[i]); b[i] = ld(P[4 + i]); } turn4(a, a + 1, a + 2, a + 3); turn4(b, b + 1, b + 2, b + 3);
  v4 k0 = ld(el), k1 = ld(el + 4), L = wasm_i32x4_shuffle(k0, k1, 0, 2, 4, 6), cp = mul(wasm_i32x4_shuffle(k0, k1, 1, 3, 5, 7), sp(cs)), x = sub(a[0], b[0]), y = sub(a[1], b[1]), z = sub(a[2], b[2]), l = add(wasm_f32x4_sqrt(add(add(mul(x, x), mul(y, y)), mul(z, z))), sp(1e-9f)), far = sub(l, L);
  far = wasm_v128_bitselect(mul(far, sp(soft)), far, wasm_f32x4_lt(far, sp(0))); v4 k = wasm_f32x4_div(mul(sp(om), far), add(mul(l, add(add(a[3], b[3]), cp)), sp(1e-12f))), ka = mul(k, a[3]), kb = mul(k, b[3]);
  a[0] = sub(a[0], mul(x, ka)); a[1] = sub(a[1], mul(y, ka)); a[2] = sub(a[2], mul(z, ka)); b[0] = add(b[0], mul(x, kb)); b[1] = add(b[1], mul(y, kb)); b[2] = add(b[2], mul(z, kb));
  turn4(a, a + 1, a + 2, a + 3); turn4(b, b + 1, b + 2, b + 3); for (i32 i = 0; i < 4; i++) { st(P[i], a[i]); st(P[4 + i], b[i]); }
}
static void long4(f32 *p, const u32 *e, const f32 *ll, f32 give) {
  f32 *P[8]; v4 a[4], b[4]; for (i32 i = 0; i < 4; i++) { P[i] = p + e[i * 2]; P[4 + i] = p + e[i * 2 + 1]; a[i] = ld(P[i]); b[i] = ld(P[4 + i]); } turn4(a, a + 1, a + 2, a + 3); turn4(b, b + 1, b + 2, b + 3);
  v4 L = mul(ld(ll), sp(give)), x = sub(a[0], b[0]), y = sub(a[1], b[1]), z = sub(a[2], b[2]), l = add(add(mul(x, x), mul(y, y)), mul(z, z)), on = wasm_f32x4_gt(l, mul(L, L)); if (!wasm_v128_any_true(on)) return;
  l = wasm_f32x4_sqrt(l); v4 k = wasm_v128_and(on, wasm_f32x4_div(sub(l, L), add(mul(l, add(a[3], b[3])), sp(1e-12f)))), ka = mul(k, a[3]), kb = mul(k, b[3]);
  a[0] = sub(a[0], mul(x, ka)); a[1] = sub(a[1], mul(y, ka)); a[2] = sub(a[2], mul(z, ka)); b[0] = add(b[0], mul(x, kb)); b[1] = add(b[1], mul(y, kb)); b[2] = add(b[2], mul(z, kb));
  turn4(a, a + 1, a + 2, a + 3); turn4(b, b + 1, b + 2, b + 3); for (i32 i = 0; i < 4; i++) { st(P[i], a[i]); st(P[4 + i], b[i]); }
}
static void bends4(f32 *p, const u32 *b, const f32 *bk, f32 bs) {
  v4 a[4][4], K[4], M[4], w[4], x = sp(0), y = x, z = x, s; for (i32 i = 0; i < 4; i++) { K[i] = ld(bk + i * 8); M[i] = ld(bk + i * 8 + 4); } turn4(K, K + 1, K + 2, K + 3); turn4(M, M + 1, M + 2, M + 3); s = mul(M[0], sp(bs));
  for (i32 q = 0; q < 4; q++) { v4 *A = a[q]; for (i32 i = 0; i < 4; i++) A[i] = ld(p + b[i * 4 + q]); turn4(A, A + 1, A + 2, A + 3); x = mad(x, A[0], K[q]); y = mad(y, A[1], K[q]); z = mad(z, A[2], K[q]); w[q] = mul(A[3], K[q]); s = mad(s, w[q], K[q]); }
  v4 f = wasm_f32x4_div(sp(-1), s), bent = wasm_f32x4_gt(M[1], sp(0));
  if (wasm_v128_any_true(bent)) { v4 l = wasm_f32x4_sqrt(add(add(mul(x, x), mul(y, y)), mul(z, z))), g = wasm_v128_and(wasm_f32x4_gt(l, sp(1e-6f)), wasm_f32x4_div(sub(l, M[1]), wasm_f32x4_pmax(l, sp(1e-6f)))); f = wasm_v128_bitselect(mul(f, g), f, bent); }
  x = mul(x, f); y = mul(y, f); z = mul(z, f); for (i32 q = 0; q < 4; q++) { v4 *A = a[q]; A[0] = mad(A[0], x, w[q]); A[1] = mad(A[1], y, w[q]); A[2] = mad(A[2], z, w[q]); turn4(A, A + 1, A + 2, A + 3); for (i32 i = 0; i < 4; i++) st(p + b[i * 4 + q], A[i]); }
}
EXPORT(cloth_pairs) i32 cloth_pairs(i32 k) { return C[k].np; }
EXPORT(hash_new) void hash_new(i32 n) { Hcap = 16384; H = NEW(i32, Hcap); Hn = NEW(i32, n); }
IN u32 hkey(i32 x, i32 y, i32 z) { return ((u32)(x * 73856093) ^ (u32)(y * 19349663) ^ (u32)(z * 83492791)) & 16383; }

static void normals(Cloth *c, const f32 *p) {
  f32 *N = c->N; v4 z = sp(0); for (i32 i = 0; i < c->n; i++) st(N + i * 4, z);
  for (i32 t = 0; t < c->nt * 3; t += 3) { u32 a = c->tri[t] * 4, b = c->tri[t + 1] * 4, g = c->tri[t + 2] * 4; v4 A = ld(p + a), n = xyz(cross(sub(ld(p + b), A), sub(ld(p + g), A))); st(N + a, add(ld(N + a), n)); st(N + b, add(ld(N + b), n)); st(N + g, add(ld(N + g), n)); }
  for (i32 i = 0; i < c->n; i++) st(N + i * 4, norm3(ld(N + i * 4)));
}
// Skin turns with the hand, a sleeve does not: it hangs on the shoulder and slips round the arm. How far each piece of a sleeve, as long as a hand is wide, has turned against the skin
// as a whole is measured here, and where its points belong is turned by the same angle. Otherwise every point would be pulled after the skin, straight through the arm.
// bin: which piece of which limb a point belongs to, 16 for each, starting at 1; ax, x1: the middle of the limb beside it
static void slip(Cloth *c) {
  static f32 M[BINS * 4], D[BINS * 4], R[BINS * 4], W[BINS * 2]; f32 *T = c->turned; for (i32 i = 0; i < BINS * 4; i++) M[i] = R[i] = 0; if (c->fresh || T[2] == 0.f) for (i32 b = 0; b < BINS; b++) { T[b * 2] = 1.f; T[b * 2 + 1] = 0.f; }
  for (i32 i = 0; i < c->n; i++) { i32 b = c->bin[i]; if (b) st(M + b * 4, add(ld(M + b * 4), wasm_f32x4_replace_lane(ld(c->x1 + i * 4), 3, 1.f))); }
  for (i32 b = 1; b < BINS - 1; b++) { if (M[b * 4 + 3] == 0.f) continue; i32 k = (b - 1) & 15, u = k && M[b * 4 - 1] > 0.f ? b - 1 : b, v = k < 15 && M[b * 4 + 7] > 0.f ? b + 1 : b; st(D + b * 4, sp(0)); if (u != v) st(D + b * 4, norm3(xyz(sub(mul(ld(M + v * 4), sp(1.f / M[v * 4 + 3])), mul(ld(M + u * 4), sp(1.f / M[u * 4 + 3])))))); }
  if (!c->fresh) for (i32 i = 0; i < c->n; i++) { i32 b = c->bin[i]; if (!b || c->p[i * 4 + 3] == 0.f) continue; v4 d = ld(D + b * 4), g = xyz(sub(ld(c->g1 + i * 4), ld(c->x1 + i * 4))), v = xyz(sub(ld(c->p + i * 4), ld(c->x0 + i * 4))); g = sub(g, mul(d, sp(dot3(g, d)))); v = sub(v, mul(d, sp(dot3(v, d)))); f32 *r = R + b * 4; r[0] += dot3(g, v); r[1] += dot3(d, cross(g, v)); r[2] += sqrtf_(dot3(g, g) * dot3(v, v)); }
  for (i32 b = 0; b < BINS * 2; b++) W[b] = T[b]; for (i32 b = 1; b < BINS - 1; b++) { i32 k = (b - 1) & 15; f32 x = 2.f * R[b * 4], y = 2.f * R[b * 4 + 1], w = 2.f * R[b * 4 + 2]; if (w == 0.f) continue; if (k) { x += R[b * 4 - 4]; y += R[b * 4 - 3]; w += R[b * 4 - 2]; } if (k < 15) { x += R[b * 4 + 4]; y += R[b * 4 + 5]; w += R[b * 4 + 6]; }
    x /= w; y /= w; f32 r = sqrtf_(x * x + y * y); T[b * 2] += .5f * (x - r * T[b * 2]); T[b * 2 + 1] += .5f * (y - r * T[b * 2 + 1]); f32 l = sqrtf_(T[b * 2] * T[b * 2] + T[b * 2 + 1] * T[b * 2 + 1]); if (l > .1f) { T[b * 2] /= l; T[b * 2 + 1] /= l; } }       // a piece that lies on one side of the arm says nothing about its turn: then the last answer holds
  for (i32 i = 0; i < c->n; i++) { i32 b = c->bin[i]; if (!b) continue; v4 a = ld(c->x1 + i * 4), d = ld(D + b * 4), g = xyz(sub(ld(c->g1 + i * 4), a)), h = mul(d, sp(dot3(g, d))), s = sub(g, h); st(c->g1 + i * 4, xyz(add(add(a, h), add(mul(s, sp(T[b * 2])), mul(cross(d, s), sp(T[b * 2 + 1]))))));
    // the place of a frame ago gets the same turn: what lies between the two is how the skeleton has moved, and the cloth slipping round is no part of that. Resting cloth keeps to the skeleton, and would drive itself round and round
    f32 u = T[b * 2] * W[b * 2] + T[b * 2 + 1] * W[b * 2 + 1], v = T[b * 2 + 1] * W[b * 2] - T[b * 2] * W[b * 2 + 1]; a = ld(c->x0 + i * 4); g = xyz(sub(ld(c->g0 + i * 4), a)); h = mul(d, sp(dot3(g, d))); s = sub(g, h); st(c->g0 + i * 4, xyz(add(add(a, h), add(mul(s, sp(u)), mul(cross(d, s), sp(v)))))); }
}
// where the draped garment would be if it only followed the skeleton
EXPORT(cloth_goal) void cloth_goal(i32 k) { Cloth *c = C + k; f32 *t = c->g0; c->g0 = c->g1; c->g1 = t; for (i32 i = 0; i < c->n; i++) st(t + i * 4, skin(c->si + i * 4, c->sw + i * 4, ld(c->r + i * 4))); if (c->fresh) for (i32 i = 0; i < c->n * 4; i++) c->g0[i] = t[i];
  t = c->x0; c->x0 = c->x1; c->x1 = t; for (i32 i = 0; i < c->n; i++) if (c->ax[i * 4 + 3] > 0.f) st(t + i * 4, xyz(skin(c->si + i * 4, c->sw + i * 4, ld(c->ax + i * 4)))); if (c->fresh) for (i32 i = 0; i < c->n * 4; i++) c->x0[i] = t[i];
  slip(c); if (c->fresh) for (i32 i = 0; i < c->n * 4; i++) c->g0[i] = c->g1[i]; }
EXPORT(cloth_reset) void cloth_reset(i32 k) { Cloth *c = C + k; for (i32 i = 0; i < c->n; i++) { f32 w = c->p[i * 4 + 3]; v4 g = wasm_f32x4_replace_lane(ld(c->g1 + i * 4), 3, w); st(c->p + i * 4, g); st(c->q + i * 4, g); st(c->g0 + i * 4, ld(c->g1 + i * 4)); st(c->x0 + i * 4, ld(c->x1 + i * 4)); } c->fresh = 0; normals(c, c->p); }
void carry_points(f32 *p, i32 n, f32 X, f32 Z, f32 cs, f32 sn, f32 dx, f32 dy, f32 dz);
EXPORT(cloth_carry) void cloth_carry(i32 k, f32 X, f32 Z, f32 cs, f32 sn, f32 dx, f32 dy, f32 dz) { Cloth *c = C + k; f32 *a[] = { c->p, c->q, c->g1, c->x1 }; for (i32 i = 0; i < 4; i++) carry_points(a[i], c->n, X, Z, cs, sn, dx, dy, dz); }

// A shirt that is squeezed between arms and chest creeps around the body in steps too small for friction to stop. What the shoulders of the garment
// (everything above y0) have turned or shifted as a whole is taken back little by little; folds and swing are left alone
EXPORT(cloth_center) void cloth_center(i32 k, f32 y0, f32 f) {
  Cloth *c = C + k; const f32 *g = c->g1; f32 *p = c->p, *q = c->q, n = 0, gx = 0, gz = 0, dx = 0, dz = 0, a = 0, b = 1e-3f; const u8 *hm = c->home;
  for (i32 i = 0; i < c->n; i++) if (!hm[i] && c->r[i * 4 + 1] > y0) { i32 o = i * 4; n++; gx += g[o]; gz += g[o + 2]; dx += p[o] - g[o]; dz += p[o + 2] - g[o + 2]; } if (n < 8.f) return;
  n = 1.f / n; gx *= n; gz *= n; dx *= n; dz *= n; for (i32 i = 0; i < c->n; i++) if (!hm[i] && c->r[i * 4 + 1] > y0) { i32 o = i * 4; f32 X = g[o] - gx, Z = g[o + 2] - gz; a += (p[o] - g[o] - dx) * Z - (p[o + 2] - g[o + 2] - dz) * X; b += X * X + Z * Z; }
  a = maxf(-.02f, minf(.02f, f * a / b)); dx = maxf(-.3f, minf(.3f, dx * f)); dz = maxf(-.3f, minf(.3f, dz * f));
  for (i32 i = 0; i < c->n; i++) if (!hm[i]) { i32 o = i * 4; f32 X = p[o] - gx, Z = p[o + 2] - gz, sx = -dx - a * Z, sz = -dz + a * X; p[o] += sx; p[o + 2] += sz; q[o] += sx; q[o + 2] += sz; }
}
// An arm that has slipped between two neighbours in the cloth would tear them apart for good: each is held on its own side. Such a pair lets go of every limb but its own, and the one
// that is farther from where it belongs lets go of everything and goes back there, even if that leads through the arm. snag: 1 for the one, 2 for the other, fading.
// If it ends up on the wrong side again and again, it is left alone until the arm moves: a knot, as with tangles
static void snags(Cloth *c) {
  f32 *S = c->snag; const f32 *p = c->p; for (i32 i = 0; i < c->n; i++) S[i] = S[i] > .02f ? S[i] * .9f : 0.f;
  if (c->pr[24] <= 0.f) return;
  for (i32 o = 0; o < c->ne; o++) { u32 a = c->e[o * 2], b = c->e[o * 2 + 1]; v4 A = ld(p + a), Bv = ld(p + b), d = sub(A, Bv); f32 L = c->el[o * 2] * 1.8f + .5f; if (dot3(d, d) <= L * L) continue; v4 u = sub(A, ld(c->g1 + a)), v = sub(Bv, ld(c->g1 + b)); i32 w = dot3(u, u) > dot3(v, v); u32 far = (w ? a : b) >> 2, near = (w ? b : a) >> 2; f32 *Kn = c->knot + far; if (S[far] < .5f) { if (*Kn > .9f) continue; *Kn = minf(1.f, *Kn + .3f); } S[far] = 2.f; S[near] = maxf(S[near], 1.f); }
}
// A sleeve goes round its arm. A fast arm could still slip through it between two points, and from then on the skin would hold the cloth on the wrong side for good.
// So every point of a sleeve keeps to its own side of the arm, the side on which it was sewn, and the same holds for trouser legs. It may turn round the limb by a good right
// angle, as sleeves do, but not get past its middle to the other side. ax: the middle beside the point, w: 10 + how far the point has to stay in front of it. end: at which fraction of the frame
static void inside(Cloth *c, f32 end, i32 which) {
  for (i32 i = 0; i < c->n; i++) { if (which && c->slow[i] != (which == 1)) continue; f32 m = c->ax[i * 4 + 3] - 10.f, *S = c->side + i * 8; if (m <= -10.f) continue; v4 a = ld(c->x0 + i * 4), da = xyz(sub(ld(c->x1 + i * 4), a)), g = ld(c->g0 + i * 4); a = mad(a, da, sp(end)); g = mad(g, sub(ld(c->g1 + i * 4), g), sp(end)); v4 u = xyz(sub(g, a)); f32 l = dot3(u, u);
    if (l < .4f || c->p[i * 4 + 3] == 0.f) { st(S, sp(0)); st(S + 4, sp(0)); continue; } u = mul(u, sp(1.f / sqrtf_(l))); st(S, wasm_f32x4_replace_lane(u, 3, dot3(a, u) + m)); st(S + 4, wasm_f32x4_replace_lane(da, 3, dot3(da, u))); }
}
IN v4 aside(v4 x, v4 *Q, const f32 *S, f32 back) { v4 u = ld(S); f32 d = dot3(x, u) - lw(u) + back * S[7]; if (d >= 0.f) return x; u = mul(xyz(u), sp(minf(-d, 2.5f))); *Q = add(*Q, u); return add(x, u); }      // back through the arm, without gaining speed
// which surfaces every point can touch during the coming slice. which: 0 all points, 1 only the slow ones, 2 only the others
static void contacts(Cloth *c, f32 ahead, f32 thick, i32 which) {
  const v4 none = wasm_f32x4_make(0, 0, 0, -1e9f), zero = sp(0);
  for (i32 i = 0; i < c->n; i++) {
    if (which && c->slow[i] != (which == 1)) continue; f32 *o = c->c + i * 16; v4 p = xyz(ld(c->p + i * 4)), v = mul(xyz(sub(ld(c->g1 + i * 4), ld(c->g0 + i * 4))), sp(ahead)); f32 l = dot3(v, v); if (l > 36.f) v = mul(v, sp(6.f / sqrtf_(l))); p = add(p, v);     // asked where the skeleton will have taken it by the end of the slice
    const u8 wp = c->pin[i]; st(o, none); st(o + 4, zero); st(o + 8, none); st(o + 12, zero); c->pin[i] = 0; if (c->p[i * 4 + 3] == 0.f || c->snag[i] > 1.4f) continue; i32 x, y, z; if (!cell_of(p, &x, &y, &z)) continue; Contact k[2]; i32 m = body_near(p, x, y, z, c->mask[i], c->home[i], k); if (!m) { f32 *S = c->side + i * 8; if (S[3] != 0.f && dot3(p, ld(S)) < S[3]) S[3] += 3.f; continue; }
    // an arm may press a shirt against the chest, but never carry it around its outer side; the same for one trouser leg and the other
    i32 hm = c->home[i], torn = c->snag[i] > .3f; f32 *S = c->side + i * 8; i32 lost = 0; if (S[3] != 0.f && !(m == 2 && k[0].label == k[1].label)) { lost = dot3(p, ld(S)) < S[3]; for (i32 j = 0; j < m && !lost; j++) { i32 l = LIMB_OF(k[j].label); lost = (l == hm || (l == 6 && hm < 3)) && k[j].d < 0.f && dot3(k[j].n, ld(S)) < 0.f; } if (lost) S[3] += 3.f; }      // in the wrong half, or in the arm and nearer to its wrong side: led right through to its own side, and neither the skin nor the chest beside it has a say until then
    for (i32 j = 0; j < m; j++) { i32 l = LIMB_OF(k[j].label); if (lost && dot3(k[j].n, ld(S)) < 0.f) { if (!j) k[0] = k[1]; m--; j--; continue; } if (torn && l != hm && (l == 1 || l == 2 || l == 6 || hm == 1 || hm == 2)) { if (!j) k[0] = k[1]; m--; j--; continue; } if (l == hm || !((l == 1 || l == 2 || l == 6) ? hm == 0 : (l == 3 || l == 4) && (hm == 3 || hm == 4))) continue; const f32 *g = B.mid + (hm * 40 + mini(39, maxi(0, floori((ly(p) - B.oy) / BIN)))) * 4; f32 ux = g[0] - lx(p), uz = g[1] - lz(p), w = (lx(k[j].n) * ux + lz(k[j].n) * uz) / (sqrtf_(ux * ux + uz * uz) + 1e-3f);
      if (w < .2f) { if (!j) k[0] = k[1]; m--; j--; } else if (w < .6f && k[j].d < thick) { w = (w - .2f) * 2.5f; k[j].off += (k[j].d - thick) * (1.f - w); } }      // and with its front or back it only leans on it: pushed forwards by one arm and backwards by the other, a shirt would wind itself up around the body
    if (!m) continue;
    // between two limbs, such as a sleeve and the chest it hangs beside: each cloth keeps to its own half of the gap, however narrow that gets. Even where
    // the skin of both overlaps, the layers meet on one smooth surface in the middle instead of pushing each other about
    f32 fc = m == 2 ? -dot3(k[0].n, k[1].n) : 0.f; if (fc > (wp ? .08f : .2f) && !(k[1].label == 6 && (hm == 1 || hm == 2))) { f32 half = (k[0].d + k[1].d) * .5f, w = maxf(0.f, minf(1.f, 2.5f - half)), g = minf(1.f, (fc - .08f) * 4.f); k[0].off += minf(0.f, half - .06f - thick) * g; f32 t = half + .06f - thick; k[1].off += (t < 0.f ? t : t * w) * g; c->pin[i] = 1; }
    for (i32 j = 0; j < m; j++) { if (k[j].label >= 7) k[j].off += .14f;       // a garment underneath is only known at its points; between them it may stand out a little
      st(o + j * 8, wasm_f32x4_replace_lane(k[j].n, 3, k[j].off)); st(o + j * 8 + 4, wasm_f32x4_replace_lane(k[j].u, 3, dot3(k[j].u, k[j].n))); }
  }
}
// What lies on top of another piece of the same garment, such as a cape on a shirt, is a leaf of its own. It rests on the other pieces as it would on a garment
// underneath: they are a surface with an outer side, which it cannot get through between two points
static void leaves(Cloth *c, f32 ahead, i32 look) {
  i32 n = c->n, any = 0; for (i32 i = 0; i < n; i++) any |= c->leaf[i]; if (!any) return; const f32 R = 3.2f, ih = 1.f / R; f32 *S = c->mp; static i32 hit[96]; static f32 hd[96];
  for (i32 i = 0; i < n; i++) { v4 v = mul(xyz(sub(ld(c->g1 + i * 4), ld(c->g0 + i * 4))), sp(ahead)); f32 l = dot3(v, v); if (l > 36.f) v = mul(v, sp(6.f / sqrtf_(l))); st(S + i * 4, xyz(add(ld(c->p + i * 4), v))); }
  for (i32 i = 0; i < Hcap; i++) H[i] = -1;
  for (i32 i = 0; i < n; i++) { if (c->leaf[i]) continue; const f32 *K = c->c + i * 16; if (K[3] > -1e8f && dot3(ld(K), ld(c->N + i * 4)) < .1f) continue; const f32 *a = S + i * 4; u32 q = hkey(floori(a[0] * ih), floori(a[1] * ih), floori(a[2] * ih)); Hn[i] = H[q]; H[q] = i; }
  // Where one part of the garment looks closely at another, a sleeve at the chest beside it, nothing can lie on it. It does not carry then, and what an arm has caught there is let out
  if (look) for (i32 i = 0; i < n; i++) { c->hid[i] = 0; if (c->leaf[i]) continue; const f32 *a = S + i * 4; v4 P = ld(a), M = ld(c->N + i * 4), Q = ld(c->r + i * 4); i32 x = floori(a[0] * ih), y = floori(a[1] * ih), z = floori(a[2] * ih);
    for (i32 u = x - 1; u <= x + 1; u++) for (i32 v = y - 1; v <= y + 1; v++) for (i32 w = z - 1; w <= z + 1; w++) for (i32 j = H[hkey(u, v, w)]; j >= 0; j = Hn[j]) { v4 d = sub(ld(S + j * 4), P); f32 l = dot3(d, d), t = dot3(d, M); if (l > R * R || t <= 0.f || t * t < .2f * l || dot3(M, ld(c->N + j * 4)) > -.3f) continue; v4 e = sub(Q, ld(c->r + j * 4)); if (dot3(e, e) < 36.f) continue; c->hid[i] = 1; goto seen; }
    seen:; }
  for (i32 i = 0; i < n; i++) { if (!c->leaf[i] || c->p[i * 4 + 3] == 0.f) continue; const f32 *a = S + i * 4; v4 P = ld(a); i32 x = floori(a[0] * ih), y = floori(a[1] * ih), z = floori(a[2] * ih), m = 0, near = -1; f32 best = R * R;
    for (i32 u = x - 1; u <= x + 1; u++) for (i32 v = y - 1; v <= y + 1; v++) for (i32 w = z - 1; w <= z + 1; w++) for (i32 j = H[hkey(u, v, w)]; j >= 0; j = Hn[j]) { if (c->hid[j]) continue; v4 d = sub(P, ld(S + j * 4)); f32 l = dot3(d, d); if (l >= R * R || m == 96) continue; hit[m] = j; hd[m++] = l; if (l < best) { best = l; near = j; } }
    if (near < 0) continue; v4 n0 = ld(c->N + near * 4), N = sp(0), U = sp(0); f32 W = 0, D = 0; for (i32 q = 0; q < m; q++) { f32 w = 1.f - (hd[q] - best) * .22f; if (w <= 0.f) continue; i32 j = hit[q]; v4 nj = ld(c->N + j * 4); f32 g = dot3(nj, n0); if (g < .25f) continue; w = w * w * g; D += w * dot3(sub(P, ld(S + j * 4)), nj); N = mad(N, nj, sp(w)); U = mad(U, sub(ld(c->g1 + j * 4), ld(c->g0 + j * 4)), sp(w)); W += w; }
    if (W <= 0.f) continue; f32 *K = c->c + i * 16; st(K + 8, ld(K)); st(K + 12, ld(K + 4)); N = xyz(norm3(N)); U = xyz(mul(U, sp(ahead / W))); st(K, wasm_f32x4_replace_lane(N, 3, dot3(P, N) - D / W + .2f + .22f * minf(1.f, (c->leaf[i] - 1) * .01f))); st(K + 4, wasm_f32x4_replace_lane(U, 3, dot3(U, N))); }
}
// points of the same garment that may touch during this slice although they are not neighbours in the fabric
static void pairs(Cloth *c, f32 R, f32 margin) {
  // cells twice as wide as the reach: what is near lies in this cell or in the one on the side the point is closer to, which makes eight to look into and not twenty-seven
  f32 h = R + margin, ih = .5f / h; i32 n = c->n, np = 0; const f32 *p = c->p, *r = c->r; for (i32 i = 0; i < Hcap; i++) H[i] = -1;
  for (i32 i = 0; i < n; i++) { const f32 *a = p + i * 4; if (a[3] == 0.f) continue; const f32 fx = a[0] * ih, fy = a[1] * ih, fz = a[2] * ih; const i32 x = floori(fx - .5f), y = floori(fy - .5f), z = floori(fz - .5f); v4 A = ld(a), Ra = ld(r + i * 4);
    for (i32 u = x; u <= x + 1; u++) for (i32 v = y; v <= y + 1; v++) for (i32 w = z; w <= z + 1; w++) for (i32 j = H[hkey(u, v, w)]; j >= 0; j = Hn[j]) {
      v4 d = sub(A, ld(p + j * 4)); f32 l2 = dot3(d, d); if (l2 > h * h) continue; if (c->pin[i] && c->pin[j]) continue; v4 e = sub(Ra, ld(r + j * 4)); f32 r2 = dot3(e, e); if (r2 < h * h * 1.7f || !c->leaf[i] != !c->leaf[j]) continue; if (np >= c->cap) goto full; c->pair[np * 2] = i * 4; c->pair[np * 2 + 1] = j * 4; c->pd[np++] = R * maxf(0.f, minf(1.f, (.8f - maxf(c->tang[i], c->tang[j])) * 2.5f)); }
    u32 q = hkey(floori(fx), floori(fy), floori(fz)); Hn[i] = H[q]; H[q] = i; }
  full: c->np = np;
}
// Fast hands and fallen folds can push cloth through itself, and from then on the same repulsion that keeps layers apart would hold the tangle
// together. Where an edge pierces a triangle nearby, repulsion pauses, and the cloth drifts back to the way it was sewn until it has come loose
static i32 pierces(v4 a, v4 b, v4 p0, v4 p1, v4 p2) { v4 d = sub(b, a), e1 = sub(p1, p0), e2 = sub(p2, p0), q = cross(d, e2); f32 det = dot3(e1, q); if (absf(det) < 1e-9f) return 0; f32 f = 1.f / det; v4 t = sub(a, p0); f32 u = f * dot3(t, q); if (u < 0.f || u > 1.f) return 0; v4 r = cross(t, e1); f32 v = f * dot3(d, r); if (v < 0.f || u + v > 1.f) return 0; f32 w = f * dot3(e2, r); return w > 0.f && w < 1.f; }
static void tangles(Cloth *c, i32 every) {
  const f32 *p = c->p; f32 *T = c->tang; i32 n = c->n; if (!c->fi[n]) { for (i32 i = 0; i < c->nt * 3; i++) c->fi[c->tri[i]]++; u32 s = 0; for (i32 i = 0; i <= n; i++) { s += c->fi[i]; c->fi[i] = s; } for (i32 i = c->nt * 3 - 1; i >= 0; i--) c->fan[--c->fi[c->tri[i]]] = i; }
  // cloth squeezed under an arm can tangle, come loose and tangle again without end. Every time makes a knot there, which holds it to its place until the arm moves
  f32 *Kn = c->knot; for (i32 i = 0; i < n; i++) { T[i] = T[i] > .04f ? T[i] * .96f : 0.f; if (Kn[i] > 0.f) { v4 d = sub(ld(c->g1 + i * 4), ld(c->g0 + i * 4)); Kn[i] -= Kn[i] * .001f + minf(.05f, sqrtf_(dot3(d, d)) * .012f); if (Kn[i] < 0.f) Kn[i] = 0.f; } }
  for (i32 o = 0; o < c->ne; o++) { u32 a = c->e[o * 2] >> 2, b = c->e[o * 2 + 1] >> 2; f32 x = maxf(T[a], T[b]) * .8f; if (x > T[a]) T[a] = x; if (x > T[b]) T[b] = x; }      // a tangle that stays grows a larger region around it
  for (i32 o = c->turn++ % every; o < c->np; o += every) for (i32 side = 0; side < 2; side++) { u32 i = c->pair[o * 2 + side] >> 2, j = c->pair[o * 2 + 1 - side] >> 2; if ((T[i] > .9f && T[j] > .9f)) continue; v4 A = ld(p + i * 4);
    for (u32 s = c->fi[i]; s < c->fi[i + 1]; s++) { u32 k = c->fan[s], b = c->tri[k - k % 3 + (k + 1) % 3]; v4 Bv = ld(p + b * 4); for (u32 t = c->fi[j]; t < c->fi[j + 1]; t++) { u32 z = c->fan[t], x0 = c->tri[z - z % 3], x1 = c->tri[z - z % 3 + 1], x2 = c->tri[z - z % 3 + 2]; if (x0 == i || x1 == i || x2 == i || x0 == b || x1 == b || x2 == b || !pierces(A, Bv, ld(p + x0 * 4), ld(p + x1 * 4), ld(p + x2 * 4))) continue; { const u32 w[5] = { i, b, x0, x1, x2 }; for (i32 y = 0; y < 5; y++) { if (T[w[y]] < .75f) Kn[w[y]] = minf(1.f, Kn[w[y]] + .25f); T[w[y]] = 1.f; } } goto next; } }
    next:; }
}
IN v4 against(v4 p, v4 q, const f32 *k, f32 back, f32 hf, f32 thick, f32 mu) {
  v4 n = ld(k), u = ld(k + 4); f32 d = dot3(p, n) - lw(n) + back * lw(u) - thick; if (d >= 0) return p; n = xyz(n); u = xyz(u);
  p = sub(p, mul(n, sp(d))); v4 s = sub(xyz(sub(p, q)), mul(u, sp(hf))); s = sub(s, mul(n, sp(dot3(s, n)))); f32 l = dot3(s, s), m = minf(-d, .035f) * mu; if (l <= m * m) return sub(p, s); return sub(p, mul(s, sp(m / sqrtf_(l))));
}
// pr: 0 dt, 1 steps, 2 gravity, 3 damping per second, 4-6 wind cm/s, 7 areal density g/cm2, 8 distance to the skin, 9 friction, 10 stretch compliance scale,
//     11 bend scale, 12 own thickness, 13 hold (how strongly it returns to the drape), 14 whether every point keeps within its reach (cm) of the skeleton's idea of it, 15 slices, 16 compression softness, 17 time, 18 floor, 19 slack of the long threads, 20 over-relaxation,
//     21 how fast tangled cloth goes back to its place, per second, 22 whether trembling is calmed, 23 how much the body moves, 0 to 1, 24 whether torn pairs are looked for: only while something moves,
//     25 sleep: when nothing has moved for a while, cloth gets slower and slower, 26 how far the skeleton may take a point that is looked up only once a step, 27 whether slow forces take turns
EXPORT(cloth_step) f32 cloth_step(i32 k) {
  Cloth *c = C + k; const f32 *pr = c->pr; if (c->fresh) cloth_reset(k); f32 dt = pr[0]; i32 slices = (i32)pr[15], steps = (i32)pr[1], per = maxi(1, (steps + slices - 1) / slices); steps = per * slices; f32 h = dt / steps, ih2 = 1.f / (h * h), damp = maxf(0.f, 1.f - pr[3] * h);
  f32 *p = c->p, *q = c->q; const i32 n = c->n; u32 limbs = 0; for (i32 i = 0; i < n; i++) limbs |= c->mask[i]; v4 G = wasm_f32x4_make(0, -pr[2] * h * h, 0, 0); f32 air = .00078f / pr[7], vmax = 1.6f, thick = pr[8], cs = pr[10] * ih2, bs = (pr[27] > 0.f ? .5f : 1.f) * ih2 / maxf(pr[11], 1e-4f), soft = pr[16], om = pr[20]; i32 at = 0;
  const f32 *fr = c->fr; for (i32 i = 0; i < n * 4; i++) c->from[i] = p[i]; snags(c);
  // A step is cut into slices for the sake of a few points, a hem at the ankle or a cuff. All that the skeleton takes no farther than pr[26] in the whole step look up once what they touch, for its end; the planes move
  // there meanwhile. What belongs to a leaf lies on cloth and is looked up every time
  i32 calm = 0; for (i32 i = 0; i < n; i++) { v4 d = sub(ld(c->g1 + i * 4), ld(c->g0 + i * 4)); calm += c->slow[i] = slices > 1 && !c->leaf[i] && dot3(d, d) <= pr[26] * pr[26]; }
  for (i32 s = 0; s < slices; s++) {
    f32 end = (f32)(s + 1) / slices; if (!s && calm) { body_slice(1.f, limbs); inside(c, 1.f, 1); contacts(c, 1.f, thick, 1); } body_slice(end, limbs); inside(c, end, calm ? 2 : 0); contacts(c, 1.f / slices, thick, calm ? 2 : 0); leaves(c, 1.f / slices, !s); if (pr[12] > 0) { pairs(c, pr[12], .55f); if (!s) tangles(c, 4); } else c->np = 0;
    { f32 T = pr[17] + end * dt; for (i32 i = 0; i < n; i++) { const f32 *P = p + i * 4; c->gu[i] = .75f + .35f * sinf_(T * 3.1f + P[0] * .035f + P[1] * .021f) + .2f * sinf_(T * 7.7f + P[2] * .06f); } }
    for (i32 t = 0; t < per; t++) {
      at++; f32 al = (f32)at / steps, back = end - al, hf = 1.f / steps;
      for (i32 i = 0; i < n * 4; i += 4) { v4 P = ld(p + i), Q = ld(q + i); f32 w = lw(P); st(q + i, P); if (w == 0.f) { v4 a = ld(c->g0 + i); st(p + i, xyz(mad(a, sub(ld(c->g1 + i), a), sp(al)))); continue; } v4 v = mul(xyz(sub(P, Q)), sp(damp)); { f32 kn = maxf(c->knot[i >> 2], c->pin[i >> 2] ? .25f : 0.f); if (kn > 0.f) { v4 gv = mul(xyz(sub(ld(c->g1 + i), ld(c->g0 + i))), sp(hf)); v = mad(v, sub(gv, v), sp(minf(.6f, 60.f * h * kn))); } }
        // air pushes on the side it meets: gusts travel over the surface
        v4 N = ld(c->N + i); f32 gust = c->gu[i >> 2]; v4 rel = sub(mul(v, sp(1.f / h)), wasm_f32x4_make(pr[4] * gust, pr[5] * gust, pr[6] * gust, 0)); f32 vn = dot3(rel, N), f = air * (absf(vn) + 14.f) * h; if (f > .5f) f = .5f; v = sub(v, mul(N, sp(vn * f * h)));
        f32 l = dot3(v, v); if (l > vmax * vmax) v = mul(v, sp(vmax / sqrtf_(l))); st(p + i, add(add(P, v), G)); }
      // threads. Every other step runs the list backwards, so that pulls travel both ways
      const u32 *e = c->e; const f32 *el = c->el; i32 ne = c->ne;
      const i32 up = at & 1, e4 = c->e4, l4 = c->l4; if (up) for (i32 o = 0; o < e4; o++) threads4(p, e + o * 8, el + o * 8, cs, soft, om);
      for (i32 o = 0, m = ne - e4 * 4; o < m; o++) { i32 j = up ? e4 * 4 + o : ne - 1 - o; f32 *A = p + e[j * 2], *Bp = p + e[j * 2 + 1]; v4 a = ld(A), b = ld(Bp), d = xyz(sub(a, b)); f32 wa = lw(a), wb = lw(b), L = el[j * 2], l = sqrtf_(dot3(d, d)) + 1e-9f, x = l - L, cp = el[j * 2 + 1] * cs; if (x < 0) x *= soft; f32 k2 = om * x / (l * (wa + wb + cp) + 1e-12f); st(A, sub(a, mul(d, sp(wa * k2)))); st(Bp, add(b, mul(d, sp(wb * k2)))); }
      if (!up) for (i32 o = e4 - 1; o >= 0; o--) threads4(p, e + o * 8, el + o * 8, cs, soft, om);
      // Forces that change slowly need not be asked in every round: on clothes that are worn, bending and the long threads take turns, and bending pushes twice as much for it (bs). Molecules have been moved like that for
      // a long time (r-RESPA, Tuckerman et al. 1992). Threads and contact are stiff and stay in every round. Not while cloth is being sewn and falls into place: it came out with up to eighty threads through each other
      const i32 alt = pr[27] > 0.f, longs = !alt || at & 1, bends = !alt || !(at & 1);
      // long threads of the weave: they only stop the cloth from stretching, and carry a pull across it in one go. Every other time from the other end
      if (longs) { const i32 up = alt ? at >> 1 & 1 : at & 1; if (up) for (i32 o = 0; o < l4; o++) long4(p, c->l + o * 8, c->ll + o * 4, pr[19]);
      for (i32 o = 0, m = c->nl - l4 * 4; o < m; o++) { i32 j = up ? l4 * 4 + o : c->nl - 1 - o; f32 *A = p + c->l[j * 2], *Bp = p + c->l[j * 2 + 1]; v4 a = ld(A), b = ld(Bp), d = xyz(sub(a, b)); f32 l = dot3(d, d), L = c->ll[j] * pr[19]; if (l <= L * L) continue; l = sqrtf_(l); f32 wa = lw(a), wb = lw(b), k2 = (l - L) / (l * (wa + wb) + 1e-12f); st(A, sub(a, mul(d, sp(wa * k2)))); st(Bp, add(b, mul(d, sp(wb * k2)))); }
      if (!up) for (i32 o = l4 - 1; o >= 0; o--) long4(p, c->l + o * 8, c->ll + o * 4, pr[19]); }
      const u32 *b4 = c->b; const f32 *bk = c->bk; if (bends) { for (i32 o = 0; o < c->b4; o++) bends4(p, b4 + o * 16, bk + o * 32, bs);
      for (i32 o = c->b4 * 4; o < c->nb; o++) { const u32 *b = b4 + o * 4; const f32 *K = bk + o * 8; v4 a0 = ld(p + b[0]), a1 = ld(p + b[1]), a2 = ld(p + b[2]), a3 = ld(p + b[3]), x = add(add(mul(a0, sp(K[0])), mul(a1, sp(K[1]))), add(mul(a2, sp(K[2])), mul(a3, sp(K[3])))); x = xyz(x);
        f32 w0 = lw(a0) * K[0], w1 = lw(a1) * K[1], w2 = lw(a2) * K[2], w3 = lw(a3) * K[3], f = -1.f / (w0 * K[0] + w1 * K[1] + w2 * K[2] + w3 * K[3] + K[4] * bs);
        if (K[5] > 0) { f32 l = sqrtf_(dot3(x, x)); f *= l > 1e-6f ? (l - K[5]) / l : 0; }   // a pressed crease keeps its curvature
        x = mul(x, sp(f)); st(p + b[0], mad(a0, x, sp(w0))); st(p + b[1], mad(a1, x, sp(w1))); st(p + b[2], mad(a2, x, sp(w2))); st(p + b[3], mad(a3, x, sp(w3))); } }
      for (i32 o = 0; o < c->np; o++) { f32 *A = p + c->pair[o * 2], *Bp = p + c->pair[o * 2 + 1]; v4 a = ld(A), b = ld(Bp), d = xyz(sub(a, b)); f32 l = dot3(d, d), R = c->pd[o]; if (l >= R * R || l < 1e-10f) continue; l = sqrtf_(l); d = mul(d, sp(.5f * (R - l) / l)); a = add(a, d); b = sub(b, d);
        v4 va = xyz(sub(a, ld(q + c->pair[o * 2]))), vb = xyz(sub(b, ld(q + c->pair[o * 2 + 1]))), m = mul(sub(vb, va), sp(.12f)); st(A, add(a, m)); st(Bp, sub(b, m)); }
      f32 hold = pr[13], far = pr[14], heal = pr[21] * h; v4 AL = sp(al);
      for (i32 i = 0; i < n; i++) { f32 *P = p + i * 4; v4 x = ld(P); f32 w = lw(x); if (w == 0.f) continue; v4 Q = ld(q + i * 4); f32 gk = c->r[i * 4 + 3]; gk = gk + (1.f - gk) * hold;
        if (gk > 0 || far > 0) { v4 g0 = ld(c->g0 + i * 4), g = mad(g0, sub(ld(c->g1 + i * 4), g0), AL), dg = xyz(sub(g, x)); if (gk > 0) x = add(x, mul(dg, sp(gk))); if (c->snag[i] > 1.4f) { v4 b = mul(dg, sp(minf(.3f, 9.f * h))); x = add(x, b); Q = add(Q, b); st(q + i * 4, Q); } if (c->tang[i] > 0.f || c->knot[i] > 0.f) { v4 b = mul(dg, sp(minf(.3f, c->tang[i] * heal + c->knot[i] * 12.f * h))); x = add(x, b); Q = add(Q, b); st(q + i * 4, Q); } f32 l = dot3(dg, dg), fa = c->reach[i] * far; if (far > 0 && l > fa * fa) x = add(x, mul(dg, sp(1.f - fa / sqrtf_(l)))); }
        const f32 till = c->slow[i] ? 1.f - al : back; { v4 q1 = Q; x = aside(x, &q1, c->side + i * 8, till); if (c->ax[i * 4 + 3] > 0.f) { Q = q1; st(q + i * 4, Q); } } const f32 *K = c->c + i * 16; f32 mu = pr[9] * fr[i]; x = against(x, Q, K + 8, till, hf, thick, mu * .6f); x = against(x, Q, K, till, hf, thick, mu); if (ly(x) < pr[18]) { x = wasm_f32x4_replace_lane(x, 1, pr[18]); x = wasm_f32x4_replace_lane(wasm_f32x4_replace_lane(x, 0, lx(Q)), 2, lz(Q)); }
        st(P, wasm_f32x4_replace_lane(x, 3, w)); }
    }
  }
  // a point that goes back and forth from frame to frame is caught between two answers: it settles in the middle. way: the last move, and how often it turned round of late.
  // While the body moves, only what trembles by less than three millimetres: in a leg that walks, points turn round as often, and one that stood still for that would be a tooth in the cloth
  f32 run = 11.f * minf(1.f, pr[23] * 8.f); if (pr[22] > 0.f) for (i32 i = 0; i < n * 4; i += 4) { v4 P = ld(p + i); f32 w = lw(P); if (w == 0.f) continue; v4 b = xyz(add(ld(c->from + i), sub(ld(c->g1 + i), ld(c->g0 + i)))), d = xyz(sub(P, b)), o = ld(c->way + i); f32 t = lw(o) * .92f; if (dot3(d, o) < 0.f) t += 1.f; st(c->way + i, wasm_f32x4_replace_lane(d, 3, t)); f32 e = (t - 2.2f) * (1.f - dot3(d, d) * run); e = (e <= 0.f || t < 2.2f ? 0.f : 2.5f * e) + pr[25]; if (e <= 0.f) continue; v4 m = mul(d, sp(1.f / (1.f + e) - 1.f)); st(p + i, add(P, m)); st(q + i, add(ld(q + i), m)); }
  f32 bad = 0; for (i32 i = 0; i < n * 4; i += 4) { f32 x = p[i] + p[i + 1] + p[i + 2]; if (!(x < 1e6f && x > -1e6f)) { bad = 1; break; } } if (bad) { cloth_reset(k); return -1; }
  normals(c, p); return sqrtf_(ih2) * 0.f;
}
// Nobody needs cloth that lies still worked out sixty times a second. moves: which part of its points went further than `far` cm in the last step, beyond what the skeleton took them. ride: this step it only goes along with the skeleton
EXPORT(cloth_moves) f32 cloth_moves(i32 k, f32 far) { const Cloth *c = C + k; i32 m = 0; for (i32 i = 0; i < c->n * 4; i += 4) { v4 P = ld(c->p + i); if (lw(P) == 0.f) continue; v4 d = xyz(sub(sub(P, ld(c->from + i)), sub(ld(c->g1 + i), ld(c->g0 + i)))); m += dot3(d, d) > far * far; } return (f32)m / c->n; }
EXPORT(cloth_ride) void cloth_ride(i32 k) { Cloth *c = C + k; for (i32 i = 0; i < c->n * 4; i += 4) { v4 P = ld(c->p + i), d = xyz(sub(ld(c->g1 + i), ld(c->g0 + i))); st(c->p + i, lw(P) == 0.f ? wasm_f32x4_replace_lane(ld(c->g1 + i), 3, 0.f) : add(P, d)); st(c->q + i, add(ld(c->q + i), d)); } }
// For a solver that runs elsewhere (site/js/cloth/nedo.js). sense: which surfaces every point can touch by the time `end` of the frame, and which points
// of the cloth are close to each other
EXPORT(cloth_sense) i32 cloth_sense(i32 k, f32 end, f32 ahead) { Cloth *c = C + k; if (c->fresh) cloth_reset(k); body_slice(end, ~0u); inside(c, end, 0); contacts(c, ahead, c->pr[8], 0); leaves(c, ahead, 1); if (c->pr[12] > 0) pairs(c, c->pr[12], .55f); else c->np = 0; return c->np; }
// accept: its answer stands in p, and in q where the points were h seconds ago. Threads that have become too long pull it back, nothing strays from the skeleton
// or ends inside the body, and what this takes from the motion over dt seconds is taken from the speed as well. Returns -1 if the answer is not a number
EXPORT(cloth_accept) f32 cloth_accept(i32 k, i32 sweeps, f32 give, f32 h, f32 dt) {
  Cloth *c = C + k; f32 *p = c->p, *q = c->q; const i32 n = c->n; const f32 *pr = c->pr; f32 far = pr[14], thick = pr[8]; for (i32 i = 0; i < n * 4; i += 4) { f32 x = p[i] + p[i + 1] + p[i + 2]; if (!(x < 1e6f && x > -1e6f)) { cloth_reset(k); return -1; } } for (i32 i = 0; i < n * 4; i++) c->from[i] = p[i];
  for (i32 s = 0; s < sweeps; s++) {
    for (i32 o = 0; o < c->ne; o++) { i32 j = s & 1 ? o : c->ne - 1 - o; f32 *A = p + c->e[j * 2], *Bp = p + c->e[j * 2 + 1]; v4 a = ld(A), b = ld(Bp), d = xyz(sub(a, b)); f32 l = dot3(d, d), L = c->el[j * 2] * (1.f + give); if (l <= L * L) continue; l = sqrtf_(l); f32 wa = lw(a), wb = lw(b), k2 = (l - L) / (l * (wa + wb) + 1e-12f); st(A, sub(a, mul(d, sp(wa * k2)))); st(Bp, add(b, mul(d, sp(wb * k2)))); }
    for (i32 o = 0; o < c->nl; o++) { i32 j = s & 1 ? o : c->nl - 1 - o; f32 *A = p + c->l[j * 2], *Bp = p + c->l[j * 2 + 1]; v4 a = ld(A), b = ld(Bp), d = xyz(sub(a, b)); f32 l = dot3(d, d), L = c->ll[j] * (1.f + give); if (l <= L * L) continue; l = sqrtf_(l); f32 wa = lw(a), wb = lw(b), k2 = .5f * (l - L) / (l * (wa + wb) + 1e-12f); st(A, sub(a, mul(d, sp(wa * k2)))); st(Bp, add(b, mul(d, sp(wb * k2)))); }
    for (i32 i = 0; i < n; i++) { v4 x = ld(p + i * 4); f32 w = lw(x); if (w == 0.f) continue; if (far > 0) { v4 dg = xyz(sub(ld(c->g1 + i * 4), x)); f32 l = dot3(dg, dg), fa = c->reach[i] * far; if (l > fa * fa) x = add(x, mul(dg, sp(1.f - fa / sqrtf_(l)))); } { v4 q1 = x; x = aside(x, &q1, c->side + i * 8, 0.f); } const f32 *K = c->c + i * 16; x = against(x, x, K + 8, 0.f, 0.f, thick, 0.f); x = against(x, x, K, 0.f, 0.f, thick, 0.f); if (ly(x) < pr[18]) x = wasm_f32x4_replace_lane(x, 1, pr[18]); st(p + i * 4, wasm_f32x4_replace_lane(x, 3, w)); }
  }
  v4 f = sp(1.f - minf(1.f, h / dt)); for (i32 i = 0; i < n * 4; i += 4) st(q + i, add(ld(q + i), mul(xyz(sub(ld(p + i), ld(c->from + i))), f))); c->fresh = 0; normals(c, p); return 0;
}
// let the next garment lie on this one
EXPORT(cloth_wear) void cloth_wear(i32 k) { Cloth *c = C + k; f32 *q0 = c->mp;
  for (i32 i = 0; i < c->n; i++) { const f32 *K = c->c + i * 16; v4 n = ld(K), N = ld(c->N + i * 4); c->gu[i] = c->bare[i] ? 0.f : K[3] < -1e8f || dot3(n, n) < .5f || dot3(n, N) > .1f || (K[11] > -1e8f && dot3(ld(K + 8), N) > .1f); }      // the inner side of a fold is nothing to lie on, but either side of a crease between two limbs is; bare: nor is the rim of a waistband under a tight top, which would catch on it
  for (i32 i = 0; i < c->n * 4; i++) q0[i] = c->a[i]; body_wear(c->p, q0, c->N, c->gu, c->home, c->si, c->sw, c->n); }
EXPORT(cloth_begin) void cloth_begin(i32 k) { Cloth *c = C + k; for (i32 i = 0; i < c->n * 4; i++) c->a[i] = c->p[i]; }
// a direction along the cloth in one float: folded onto an octahedron, twelve bits each way
static f32 packed(v4 t, v4 n, f32 cs, f32 sn) {
  t = sub(t, mul(n, sp(dot3(t, n)))); f32 a = lx(t), b = lz(t), x = cs * a - sn * b, y = ly(t), z = sn * a + cs * b, l = absf(x) + absf(y) + absf(z) + 1e-9f; x /= l; y /= l; if (z < 0.f) { f32 u = (1.f - absf(y)) * (x < 0.f ? -1.f : 1.f); y = (1.f - absf(x)) * (y < 0.f ? -1.f : 1.f); x = u; }
  return (f32)(floori((x * .5f + .5f) * 4095.f + .5f) * 4096 + floori((y * .5f + .5f) * 4095.f + .5f));
}
// drawing: particles, bulged midpoints (Phong tessellation) and the folded edge, back in the body's own frame. The length of a normal tells
// how much the cloth is pushed together there (over one) or pulled tight (under one): creases too fine for the mesh are drawn by the material
EXPORT(cloth_draw) void cloth_draw(i32 k, f32 cs, f32 sn, f32 X, f32 Y, f32 Z) {
  Cloth *c = C + k; const f32 *p = c->p; f32 *N = c->N, *mp = c->mp, *sl = c->slack, *su = c->sum; i32 n = c->n;
  // how tight the cloth is, and how it is squeezed, are averages over a tenth of a second: they are brought up to date in turns, every other time, and go twice as far
  const i32 t2 = c->shown++; if (!t2 || t2 & 1) { for (i32 i = 0; i < n; i++) su[i] = 0; for (i32 j = 0; j < c->ne; j++) { u32 a = c->e[j * 2] >> 2, b = c->e[j * 2 + 1] >> 2; v4 d = sub(ld(p + a * 4), ld(p + b * 4)); f32 s = 1.f - sqrtf_(dot3(d, d)) / c->el[j * 2]; s = s > .004f ? s - .004f : s < -.006f ? (s + .006f) * .75f : 0.f; su[a] += s; su[b] += s; }
  for (i32 i = 0; i < n; i++) sl[i] += (maxf(-.8f, minf(1.f, su[i] * 1.6f)) - sl[i]) * .226f; for (i32 i = 0; i < c->nm; i++) sl[n + i] = (sl[c->m[i * 2]] + sl[c->m[i * 2 + 1]]) * .5f; }
  for (i32 i = 0; i < c->nm; i++) { u32 a = c->m[i * 2] * 4, b = c->m[i * 2 + 1] * 4; v4 A = ld(p + a), Bv = ld(p + b), na = ld(N + a), nb = ld(N + b), d = sub(Bv, A), m = xyz(mul(add(A, Bv), sp(.5f))); f32 ka = dot3(d, na), kb = dot3(d, nb); m = add(m, mul(sub(mul(nb, sp(kb)), mul(na, sp(ka))), sp(.1875f))); st(mp + i * 4, m); st(N + (n + i) * 4, norm3(add(na, nb))); }
  for (i32 i = 0; i < c->nv; i++) { v4 P = ld(p + c->tv[i * 3]); st(c->T + i * 4, norm3(xyz(add(mul(sub(ld(p + c->tv[i * 3 + 1]), P), sp(c->tk[i * 2])), mul(sub(ld(p + c->tv[i * 3 + 2]), P), sp(c->tk[i * 2 + 1])))))); }
  if (c->fv && !(t2 & 1)) { // Cauchy-Green strain in the plane of the pattern, averaged around each of its points and over about a tenth of a second
    f32 *S = c->fs; for (i32 i = 0; i < c->fv; i++) st(S + i * 8 + 4, sp(0));
    for (i32 t = 0; t < c->nt; t++) { const f32 *K = c->fk + t * 4; v4 A = ld(p + c->tri[t * 3] * 4), e1 = xyz(sub(ld(p + c->tri[t * 3 + 1] * 4), A)), e2 = xyz(sub(ld(p + c->tri[t * 3 + 2] * 4), A)), U = add(mul(e1, sp(K[0])), mul(e2, sp(K[1]))), V = add(mul(e1, sp(K[2])), mul(e2, sp(K[3]))); f32 a = dot3(U, U), b = dot3(U, V), d = dot3(V, V); if (a > 4.f || d > 4.f) continue; v4 g = wasm_f32x4_make(a, b, d, 1.f); for (i32 q = 0; q < 3; q++) { f32 *s = S + c->ft[t * 3 + q] * 8 + 4; st(s, add(ld(s), g)); } }
    for (i32 i = 0; i < c->fv; i++) { f32 *s = S + i * 8, w = s[7]; if (w > 0.f) st(s, add(ld(s), mul(sub(mul(ld(s + 4), sp(1.f / w)), ld(s)), sp(s[3] == 0.f ? 1.f : .294f)))); }
  }
  // inset: what the next layer covers is drawn a little deeper, so that it does not show through (and a tight top over a waistband a little further out). And flat: a crumple that stands off the skin,
  // as in the crease of a raised thigh, is pressed down by what lies on it
  f32 *o = c->out, *dip = c->dip; const f32 *in = c->inset; for (i32 i = 0; i < n; i++) { f32 e = in[i]; const f32 *K = c->c + i * 16; v4 D = sp(0); if (e != 0.f) { v4 M = ld(N + i * 4); if (e > 0.f && K[3] > -1e8f && p[i * 4 + 3] != 0.f) { v4 g = xyz(ld(K)); f32 h = dot3(ld(p + i * 4), g) - K[3] - c->pr[8] - .12f; if (dot3(M, g) < 0.f) M = g; if (h > 0.f) D = mul(g, sp(minf(h, 2.5f) * minf(1.f, e * 2.5f))); } D = add(D, mul(M, sp(e))); } st(dip + i * 4, xyz(D)); }
  for (i32 i = 0; i < c->nr; i++, o += 8) { u32 s = c->rm[i * 2]; const f32 *P = s < (u32)n ? p + s * 4 : mp + (s - n) * 4; v4 x = ld(P), nn = ld(N + s * 4); f32 t = c->rk[i * 2], th = c->rk[i * 2 + 1]; if (th != 0.f || t != 0.f) { u32 r = c->rm[i * 2 + 1]; x = add(x, mul(sub(ld(r < (u32)n ? p + r * 4 : mp + (r - n) * 4), x), sp(t))); x = sub(x, mul(nn, sp(th))); if (th > 0.f) nn = sub(sp(0), nn); }
    x = sub(x, s < (u32)n ? ld(dip + s * 4) : mul(add(ld(dip + c->m[(s - n) * 2] * 4), ld(dip + c->m[(s - n) * 2 + 1] * 4)), sp(.5f)));
    nn = mul(nn, sp(1.f + sl[s])); f32 a = lx(x) - X, b = lz(x) - Z, u = lx(nn), w = lz(nn); o[0] = cs * a - sn * b; o[1] = ly(x) - Y; o[2] = sn * a + cs * b; o[3] = cs * u - sn * w; o[4] = ly(nn); o[5] = sn * u + cs * w; o[6] = c->nv ? packed(add(ld(c->T + c->tm[i * 2] * 4), ld(c->T + c->tm[i * 2 + 1] * 4)), ld(N + s * 4), cs, sn) : 0.f;
    // squeezed by how much, and along which way: as a vector of twice the angle, which has no front and back, twelve bits for either part
    o[7] = 0.f; if (c->fv) { const f32 *A = c->fs + c->fm[i * 2] * 8, *D = c->fs + c->fm[i * 2 + 1] * 8; f32 e = .5f * (A[0] + D[0]), g = .5f * (A[1] + D[1]), h = .5f * (A[2] + D[2]), f = sqrtf_((e - h) * (e - h) + 4.f * g * g), lo = .5f * (e + h - f), q = 1.f - sqrtf_(maxf(lo, 0.f)) - .012f; q = maxf(0.f, minf(.5f, q)) / (f + 1e-6f); f32 x = -(e - h) * q, y = -2.f * g * q; o[7] = (f32)(floori((x + .5f) * 4095.f + .5f) * 4096 + floori((y + .5f) * 4095.f + .5f)); } }
}
// how far each point is stretched, for the inspector
EXPORT(cloth_tension) f32 cloth_tension(i32 k) { Cloth *c = C + k; f32 *t = c->ten, peak = 0; for (i32 i = 0; i < c->n; i++) t[i] = 0; for (i32 j = 0; j < c->ne; j++) { u32 a = c->e[j * 2] >> 2, b = c->e[j * 2 + 1] >> 2; v4 d = sub(ld(c->p + a * 4), ld(c->p + b * 4)); f32 s = sqrtf_(dot3(d, d)) / c->el[j * 2] - 1.f; t[a] = maxf(t[a], s); t[b] = maxf(t[b], s); peak = maxf(peak, s); } return peak; }
// grab: pull everything within a radius of a point; used by the pull tool
EXPORT(cloth_pull) void cloth_pull(i32 k, i32 i, f32 x, f32 y, f32 z, f32 s) { Cloth *c = C + k; f32 *p = c->p + i * 4; if (i < 0 || i >= c->n) return; p[0] += (x - p[0]) * s; p[1] += (y - p[1]) * s; p[2] += (z - p[2]) * s; }
