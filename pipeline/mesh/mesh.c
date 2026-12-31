// What the page does with the skin in every frame: add up the changes of shape, bend it with the joints, take the light from the bent shape instead of the straight one, and lift the points
// between those of the model onto the curve their neighbours ask for. The graphics card bends everything once more, so positions and normals go back into the straight pose they are stored in.
// No memory of its own: site/js/posed.js lays everything out and writes sizes and addresses into m[k].
#include "../physics/core.h"
typedef struct { i32 n, r, nt, ne, nl; f32 *base, *cur, *nrm, *P, *M, *N; u8 *si; f32 *sw; u32 *tri, *vm; f32 *op, *on, *tuck; u32 *cst; u16 *ci; short *cd; f32 *cs; u32 *est; u16 *ei; short *ed; f32 *es; u32 *ea, *eb; u8 *rim; f32 *relief; u32 *live; f32 *uw; u16 *ui; f32 *cage; f32 *area, *tight; } Mesh;       // area: of the skin around each point at rest, tight: how much larger it is now
static Mesh m[8]; static f32 J[128 * 12], A[3000], X[72];
EXPORT(mesh) i32 *mesh(i32 k) { return (i32 *)(m + k); }
EXPORT(shared) f32 *shared(i32 i) { return i == 0 ? J : i == 1 ? A : X; }
extern u8 __heap_base; EXPORT(heap) u8 *heap(void) { return &__heap_base; }

IN v4 ld3(const f32 *p) { return wasm_v128_load32_lane(p + 2, wasm_v128_load64_zero(p), 2); }
IN void st3(f32 *p, v4 a) { wasm_v128_store64_lane(p, a, 0); wasm_v128_store32_lane(p + 2, a, 2); }
IN v4 ld3i(const short *p) { v4 a = wasm_v128_load32_zero(p); a = wasm_v128_load16_lane(p + 2, a, 2); return wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(a)); }
static void pile(f32 *c, const u32 *at, const u16 *ix, const short *d, i32 u, f32 w) { v4 W = sp(w); for (u32 k = at[u], e = at[u + 1]; k < e; k++) { f32 *p = c + ix[k] * 3; st3(p, add(ld3(p), mul(ld3i(d + k * 3), W))); } }
// base shape, expressions, pose correctives
EXPORT(mesh_morph) void mesh_morph(i32 k, i32 face, i32 act) {
  Mesh *q = m + k; __builtin_memcpy(q->cur, q->base, (usize)q->n * 12); if (face && q->est) for (i32 e = 0; e < 72; e++) if (X[e] != 0.f) pile(q->cur, q->est, q->ei, q->ed, e, X[e] * q->es[e]);
  if (act && q->cst) for (i32 u = 0; u < 3000; u++) { f32 w = A[u] * q->cs[u]; if (w > 5e-8f) pile(q->cur, q->cst, q->ci, q->cd, u, w); }       // 5e-8: nowhere more than 16 thousandths of a millimetre
}
// feet and shoes follow a coarse cage, each point six of its points
EXPORT(mesh_cage) void mesh_cage(i32 k) { Mesh *q = m + k; for (i32 i = 0; i < q->n; i++) { v4 p = ld3(q->base + i * 3); const f32 *w = q->uw + i * 6; const u16 *u = q->ui + i * 6; for (i32 j = 0; j < 6; j++) p = add(p, mul(ld3(q->cage + u[j] * 3), sp(w[j]))); st3(q->cur + i * 3, p); } }

IN void blend(const Mesh *q, i32 i, v4 *r) { r[0] = r[1] = r[2] = sp(0); for (i32 j = 0; j < 4; j++) { f32 w = q->sw[i * 4 + j]; if (w == 0.f) continue; const f32 *b = J + q->si[i * 4 + j] * 12; v4 W = sp(w); r[0] = add(r[0], mul(W, ld(b))); r[1] = add(r[1], mul(W, ld(b + 4))); r[2] = add(r[2], mul(W, ld(b + 8))); } }
IN v4 by(const v4 *r, v4 p) { return wasm_f32x4_make(dot4(r[0], p), dot4(r[1], p), dot4(r[2], p), 0.f); }
// each point where the joints put it, with its own blend of their turns
EXPORT(mesh_pose) void mesh_pose(i32 k) { Mesh *q = m + k; for (i32 i = 0; i < q->n; i++) { v4 r[3]; blend(q, i, r); st(q->M + i * 12, r[0]); st(q->M + i * 12 + 4, r[1]); st(q->M + i * 12 + 8, r[2]); st(q->P + i * 4, by(r, wasm_f32x4_replace_lane(ld3(q->cur + i * 3), 3, 1.f))); } }
// normals of the bent surface, turned back by the inverse of the blend, because the graphics card will turn them forward again
EXPORT(mesh_light) void mesh_light(i32 k) {
  Mesh *q = m + k; f32 *N = q->N, *P = q->P; __builtin_memset(N, 0, (usize)q->n * 16); const u32 *t = q->tri;
  for (i32 i = 0; i < q->nt; i++, t += 3) { u32 a = t[0] * 4, b = t[1] * 4, c = t[2] * 4; v4 O = ld(P + a), n = cross(sub(ld(P + b), O), sub(ld(P + c), O)); st(N + a, add(ld(N + a), n)); st(N + b, add(ld(N + b), n)); st(N + c, add(ld(N + c), n)); }
  if (q->area) for (i32 i = 0; i < q->n; i++) { v4 n = ld(N + i * 4); f32 a = q->area[i]; if (a > 0.f) q->tight[i] = maxf(.45f, minf(1.9f, sqrtf_(dot3(n, n)) / a)); }
  for (i32 i = 0; i < q->n; i++) { v4 n = ld(N + i * 4); const f32 *M = q->M + i * 12; v4 a = ld(M), b = ld(M + 4), c = ld(M + 8); st3(q->nrm + i * 3, norm3(xyz(add(add(mul(cross(b, c), sp(lx(n))), mul(cross(c, a), sp(ly(n)))), mul(cross(a, b), sp(lz(n))))))); }
}
// The finer mesh g of a mesh k: its own points first, then one for every edge, on the curve that the normals at both ends ask for (curved PN triangles, Vlachos 2001), with the relief of what lies under the skin
EXPORT(mesh_curve) void mesh_curve(i32 k, i32 g) {
  Mesh *q = m + k, *f = m + g; i32 n = q->n; f32 *U = q->N; __builtin_memcpy(f->P, q->P, (usize)n * 16); __builtin_memcpy(f->M, q->M, (usize)n * 48); __builtin_memcpy(f->cur, q->cur, (usize)n * 12);
  for (i32 i = 0; i < n; i++) { const f32 *M = q->M + i * 12; st(U + i * 4, norm3(by((v4[]){ ld(M), ld(M + 4), ld(M + 8) }, ld3(q->nrm + i * 3)))); }
  for (i32 l = 0; l < f->nl; l++) {
    u32 e = f->live[l], a = f->ea[e], b = f->eb[e], i = (u32)n + e; v4 pa = ld(q->P + a * 4), pb = ld(q->P + b * 4), x = mul(add(pa, pb), sp(.5f));
    if (!f->rim[e]) { v4 na = ld(U + a * 4), nb = ld(U + b * 4), d = sub(pb, pa); f32 u = dot3(d, na) * .125f, v = -dot3(d, nb) * .125f, r = f->relief ? (f->relief[i] - (f->relief[a] + f->relief[b]) * .5f) * .5f : 0.f; x = add(x, add(mul(na, sp(r - u)), mul(nb, sp(r - v)))); }
    v4 r[3]; blend(f, (i32)i, r); st(f->M + i * 12, r[0]); st(f->M + i * 12 + 4, r[1]); st(f->M + i * 12 + 8, r[2]); st(f->P + i * 4, xyz(x));
    v4 A0 = cross(r[1], r[2]), A1 = cross(r[2], r[0]), A2 = cross(r[0], r[1]); f32 D = dot3(r[0], A0); if (D < .01f) { st3(f->cur + i * 3, mul(add(ld3(q->cur + a * 3), ld3(q->cur + b * 3)), sp(.5f))); st(f->P + i * 4, by(r, wasm_f32x4_replace_lane(ld3(f->cur + i * 3), 3, 1.f))); continue; }
    v4 y = sub(x, wasm_f32x4_make(lw(r[0]), lw(r[1]), lw(r[2]), 0.f)); st3(f->cur + i * 3, mul(add(add(mul(A0, sp(lx(y))), mul(A1, sp(ly(y)))), mul(A2, sp(lz(y)))), sp(1.f / D)));
  }
}
// the skin as it lies now counts as unstretched
EXPORT(mesh_keep) void mesh_keep(i32 k) { Mesh *q = m + k; for (i32 i = 0; i < q->n; i++) { v4 n = ld(q->N + i * 4); q->area[i] = sqrtf_(dot3(n, n)); q->tight[i] = 1.f; } }
// one entry for every corner of the texture map, as it goes to the graphics card. The length of a normal tells how far the skin is stretched there
EXPORT(mesh_split) void mesh_split(i32 k, i32 tuck) { Mesh *q = m + k; for (i32 i = 0; i < q->r; i++) { u32 v = q->vm[i] * 3; v4 p = ld3(q->cur + v), n = ld3(q->nrm + v); if (tuck) p = add(p, ld3(q->tuck + v)); if (q->area) n = mul(n, sp(q->tight[v / 3])); st3(q->op + i * 3, p); st3(q->on + i * 3, n); } }
// ---- Skin gives way to the clothes (site/js/cloth/give.js, in an instance of its own). A point of the skin looks along its normal for the cloth that lies over it, and where that is further in than the skin, the skin is
// drawn further in too. Which triangle it met last is remembered for every piece: from there it is only a few triangles, from neighbour to neighbour, to the one it meets now.
typedef struct { i32 n, nt; u32 *tri; i32 *side; u8 *si; f32 *sw, *v0, *v1, *x; i32 *when; i32 nc; i32 *from, *mid; f32 *wide, *cx, *cy, *cz; u8 *trunk; } Piece;       // side: the neighbour across each edge, or -1; v0, v1: the two states the picture lies between, eight numbers a point; x: where the point is in this picture, worked out when it is first asked for
// patches of the piece, a few dozen triangles each that lie together. from: where each begins; mid: the point in its middle; wide: how far its triangles reach from there; cx, cy, cz: where that is in this picture. trunk: triangles that hang on the trunk alone. A leg that had none of those over it when the clothes were sewn lies on top of those when a knee is pressed into the belly, it never gives way to them
static Piece G[4]; static f32 K[2][128 * 12]; static v4 KC[2][128 * 4]; static i32 now, laid[4];
EXPORT(give_piece) i32 *give_piece(i32 k) { return (i32 *)(G + k); }
EXPORT(give_bones) f32 *give_bones(i32 i) { return K[i]; }
IN v4 all(v4 a, i32 j) { return j == 0 ? wasm_i32x4_shuffle(a, a, 0, 0, 0, 0) : j == 1 ? wasm_i32x4_shuffle(a, a, 1, 1, 1, 1) : wasm_i32x4_shuffle(a, a, 2, 2, 2, 2); }
IN v4 spot(Piece *c, u32 i, f32 w) {
  f32 *x = c->x + i * 4; if (c->when[i] == now) return ld(x); c->when[i] = now; v4 o = sp(0); const f32 *sw = c->sw + i * 4; const u8 *si = c->si + i * 4;
  for (i32 s = 0; s < 2; s++) { f32 u = s ? w : 1.f - w; if (u <= 1e-3f) continue; v4 p = ld((s ? c->v1 : c->v0) + i * 8), X = all(p, 0), Y = all(p, 1), Z = all(p, 2), r = sp(0); for (i32 j = 0; j < 4; j++) { if (sw[j] == 0.f) continue; const v4 *b = KC[s] + si[j] * 4; r = mad(r, sp(sw[j]), add(add(mul(b[0], X), mul(b[1], Y)), add(mul(b[2], Z), b[3]))); } o = mad(o, sp(u), r); }
  st(x, o); return o;
}
// what a point of the skin sees when it looks straight out: right, up and away from it, as x, y, z
typedef struct { v4 a, b, c, o; } Eye;
IN v4 see(const Eye *e, v4 x) { return add(add(mul(e->a, all(x, 0)), mul(e->b, all(x, 1))), add(mul(e->c, all(x, 2)), e->o)); }
static Eye eye(v4 p, v4 u) {
  f32 x = lx(u), y = ly(u), z = lz(u), s = z < 0.f ? -1.f : 1.f, a = -1.f / (s + z), b = x * y * a; Eye e = { wasm_f32x4_make(1.f + s * x * x * a, b, x, 0), wasm_f32x4_make(s * b, s + y * y * a, y, 0), wasm_f32x4_make(-s * x, -y, z, 0), sp(0) }; e.o = sub(sp(0), see(&e, p)); return e;
}
IN f32 turned2(v4 a, v4 b) { return lx(a) * ly(b) - ly(a) * lx(b); }
// how far out triangle a, b, c lies there, if it faces away from the skin, more than edge on. e: twice the areas of its three parts
IN i32 depth(v4 a, v4 b, v4 c, const f32 *e, f32 *s) { f32 sum = e[0] + e[1] + e[2]; if (sum <= 0.f) return 0; v4 h = cross(sub(b, a), sub(c, a)); if (sum * sum < .01f * dot3(h, h)) return 0; *s = (e[1] * lz(a) + e[2] * lz(b) + e[0] * lz(c)) / sum; return *s < 9.f && *s > -15.f; }
// from triangle t of a piece to the one that lies straight ahead: on across the edge that is farthest off, or another one that leads there. Returns 1 if there is one, and how far out it is in s. At the rim of the piece it ends, and the search
// begins there the next time. Two of the three corners are known from the triangle before
static i32 meets(Piece *g, i32 *at, const Eye *y, i32 far, i32 top, f32 w, f32 *s) {
  i32 t = *at, was = -1; const u32 *O = 0; v4 X[3]; for (i32 go = 0; go < far; go++) {
    const u32 *T = g->tri + t * 3; v4 N[3]; for (i32 j = 0; j < 3; j++) N[j] = O && T[j] == O[0] ? X[0] : O && T[j] == O[1] ? X[1] : O && T[j] == O[2] ? X[2] : see(y, spot(g, T[j], w)); X[0] = N[0]; X[1] = N[1]; X[2] = N[2]; O = T;
    f32 e[3] = { turned2(X[0], X[1]), turned2(X[1], X[2]), turned2(X[2], X[0]) }, f = e[0] + e[1] + e[2] < 0.f ? -1.f : 1.f, low = -1e-5f; i32 to = -1, off = 0;
    for (i32 j = 0; j < 3; j++) if (e[j] * f < -1e-5f) { off = 1; i32 z = g->side[t * 3 + j]; if (z >= 0 && z != was && e[j] * f < low) { low = e[j] * f; to = z; } }
    if (!off) { *at = t; return !(top && g->trunk[t]) && depth(X[0], X[1], X[2], e, s); }
    if (to < 0) { *at = t; return 0; } was = t; t = to; } return 0;
}
// The same without a hint, and complete: every patch the line passes through, and every triangle of those. The nearest one outside counts, and only if there is none the one that is least far in, by most at most
static i32 seek(Piece *g, i32 *at, const Eye *y, v4 p, v4 u, f32 most, i32 top, f32 w, f32 *s) {
  if (laid[g - G] != now) { laid[g - G] = now; for (i32 c = 0; c < g->nc; c++) { v4 x = spot(g, (u32)g->mid[c], w); g->cx[c] = lx(x); g->cy[c] = ly(x); g->cz[c] = lz(x); } }
  v4 px = all(p, 0), py = all(p, 1), pz = all(p, 2), ux = all(u, 0), uy = all(u, 1), uz = all(u, 2); f32 best = 1e9f; i32 found = 0;
  for (i32 c = 0; c < g->nc; c += 4) {
    v4 dx = sub(ld(g->cx + c), px), dy = sub(ld(g->cy + c), py), dz = sub(ld(g->cz + c), pz), l = add(add(mul(dx, ux), mul(dy, uy)), mul(dz, uz)), r = ld(g->wide + c), d2 = sub(add(add(mul(dx, dx), mul(dy, dy)), mul(dz, dz)), mul(l, l));
    i32 in = wasm_i32x4_bitmask(wasm_v128_and(wasm_f32x4_lt(d2, mul(r, r)), wasm_v128_and(wasm_f32x4_gt(add(l, r), sp(-most)), wasm_f32x4_lt(sub(l, r), sp(3.f)))));
    for (; in; in &= in - 1) { i32 k = c + __builtin_ctz((u32)in); if (k >= g->nc) break; for (i32 t = g->from[k]; t < g->from[k + 1]; t++) { if (top && g->trunk[t]) continue;
      const u32 *T = g->tri + t * 3; v4 a = see(y, spot(g, T[0], w)), b = see(y, spot(g, T[1], w)), d = see(y, spot(g, T[2], w)); f32 e[3] = { turned2(a, b), turned2(b, d), turned2(d, a) }, z; if (e[0] < -1e-5f || e[1] < -1e-5f || e[2] < -1e-5f || !depth(a, b, d, e, &z) || z > 3.f || z < -most) continue;
      f32 v = z >= 0.f ? z : 100.f - z; if (v < best) { best = v; *s = z; *at = t; found = 1; } } } }
  return found;
}
// n points of mesh k, for each four remembered triangles (at), whether it met them (met), its neighbours on the skin (near, up to six) and how far it may give way (most): cloth that is further in than that belongs to another place, the chest behind an arm. w: how far the picture lies between the two states.
// room: how far below the cloth skin is drawn. out: how far along the normal each point goes in, on top of its tuck, in the straight pose. A point with plenty of room is left alone for up to three pictures (rest). One that has lost the cloth, in a fold or because a hem slid off it, asks the points
// around it where they have it. If that is no help and it was covered when the clothes were sewn, or was a picture ago, all of the clothes are searched, for so many points a picture (tries); one that has none by itself and stands among points that do goes as far in as they do, or it would stick out between them
EXPORT(give) void give(i32 k, i32 n, i32 *at, const i32 *sewn, u8 *met, u8 *rest, const i32 *near, const f32 *most, const u8 *top, f32 *out, f32 w, f32 room, i32 tries) {
  static i32 turn[4]; Mesh *q = m + k; now++; for (i32 s = 0; s < 2; s++) for (i32 j = 0; j < 128; j++) { const f32 *b = K[s] + j * 12; v4 *c = KC[s] + j * 4; c[0] = ld(b); c[1] = ld(b + 4); c[2] = ld(b + 8); c[3] = sp(0); turn4(c, c + 1, c + 2, c + 3); }
  i32 *any = (i32 *)met, lost = 0, seeks = 0, fresh = 0, from = turn[k & 3]; for (i32 i = 0; i < n; i++) {
    if (rest[i]) { rest[i]--; continue; }
    const i32 *by6 = near + i * 6; i32 *A = at + i * 4, had = any[i], some = had; for (i32 j = 0; j < 6 && by6[j] >= 0; j++) some |= any[by6[j]]; if (!some && (A[0] & A[1] & A[2] & A[3]) < 0) { out[i] = 0.f; continue; }
    v4 r[3]; blend(q, i, r); v4 N = ld3(q->nrm + i * 3), T = ld3(q->tuck + i * 3), p = by(r, wasm_f32x4_replace_lane(add(ld3(q->cur + i * 3), T), 3, 1.f)), u = by(r, xyz(N)); f32 L = sqrtf_(dot3(u, u)) + 1e-9f, need = -1e9f, cap = most[i] + dot3(T, N) * L; i32 all4 = 1, ask = ((i + now) & 7) == 0; u = mul(u, sp(1.f / L)); Eye y = eye(p, u);
    for (i32 c = 0; c < 4; c++) {
      Piece *g = G + c; if (!g->nt) continue; f32 s = 99.f, z; const i32 was = met[i * 4 + c]; if (A[c] >= 0 && meets(g, A + c, &y, 60, top[i], w, &z) && room - z < cap) s = z;
      // cloth a hand's breadth further out may be the other leg's: is there any nearer? That need not be asked in every picture
      if (s > 90.f ? some && (was || ask) : s > 3.f && ask) for (i32 j = 0; s > 3.f && j < 7; j++) { i32 t = j < 6 ? by6[j] >= 0 && met[by6[j] * 4 + c] ? at[by6[j] * 4 + c] : -1 : sewn[i * 4 + c]; if (t >= 0 && meets(g, &t, &y, 24, top[i], w, &z) && room - z < cap && z < s) { s = z; A[c] = t; } }
      // each piece by itself: trousers further out are no help to a belly that has lost the shirt
      if (s > 90.f && (was || (sewn[i * 4 + c] >= 0 && dot3(T, T) > 0.f))) { i32 go = 0; if (was && fresh < tries * 2) { fresh++; go = 1; } else if (++lost > from && seeks < tries) { seeks++; go = 1; } if (go && seek(g, A + c, &y, p, u, cap - room, top[i], w, &z)) s = z; else if (sewn[i * 4 + c] >= 0) all4 = 0; }
      met[i * 4 + c] = s < 99.f; if (s < 99.f) need = maxf(need, room - s);
    }
    out[i] = need > 0.f ? need / L : 0.f; if (all4 && need > -1e8f && need < -1.f) { f32 z = -need; rest[i] = z > 3.f ? 3 : z > 2.f ? 2 : 1; }
  }
  turn[k & 3] = from + tries < lost ? from + tries : 0;
  for (i32 go = 0; go < 2; go++) for (i32 i = 0; i < n; i++) { f32 sum = 0.f; i32 c = 0, lost = 0; for (i32 j = 0; j < 6 && near[i * 6 + j] >= 0; j++) { i32 o = near[i * 6 + j]; if (any[o]) { c++; sum += out[o]; } if (any[o] & ~any[i]) lost++; } if (lost > 1 && sum > out[i] * (f32)c) out[i] = sum / (f32)c; }
}
