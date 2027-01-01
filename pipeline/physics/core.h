// Shared pieces of the physics core. Freestanding C for wasm32 with SIMD: no libc, no allocator but a bump pointer.
// Units: centimetres, grams, seconds. Every vector is stored as four floats so that it fits one SIMD register.
#pragma once
#include <wasm_simd128.h>
typedef float f32; typedef unsigned char u8; typedef unsigned short u16; typedef int i32; typedef unsigned int u32; typedef __SIZE_TYPE__ usize; typedef v128_t v4;
#define EXPORT(n) __attribute__((export_name(#n)))
#define IN static inline __attribute__((always_inline))

IN v4 ld(const f32 *p) { return wasm_v128_load(p); }
IN void st(f32 *p, v4 a) { wasm_v128_store(p, a); }
IN v4 sp(f32 x) { return wasm_f32x4_splat(x); }
IN v4 add(v4 a, v4 b) { return wasm_f32x4_add(a, b); }
IN v4 sub(v4 a, v4 b) { return wasm_f32x4_sub(a, b); }
IN v4 mul(v4 a, v4 b) { return wasm_f32x4_mul(a, b); }
IN v4 mad(v4 a, v4 b, v4 c) { return add(a, mul(b, c)); }
IN v4 xyz(v4 a) { return wasm_f32x4_replace_lane(a, 3, 0.f); }                 // clears w
IN f32 lx(v4 a) { return wasm_f32x4_extract_lane(a, 0); }
IN f32 ly(v4 a) { return wasm_f32x4_extract_lane(a, 1); }
IN f32 lz(v4 a) { return wasm_f32x4_extract_lane(a, 2); }
IN f32 lw(v4 a) { return wasm_f32x4_extract_lane(a, 3); }
IN f32 dot3(v4 a, v4 b) { v4 m = mul(a, b); return lx(m) + ly(m) + lz(m); }
IN f32 dot4(v4 a, v4 b) { v4 m = mul(a, b), s = add(m, wasm_i32x4_shuffle(m, m, 2, 3, 0, 1)); return lx(s) + ly(s); }
IN v4 cross(v4 a, v4 b) { v4 a1 = wasm_i32x4_shuffle(a, a, 1, 2, 0, 3), b1 = wasm_i32x4_shuffle(b, b, 1, 2, 0, 3), c = sub(mul(a, b1), mul(a1, b)); return wasm_i32x4_shuffle(c, c, 1, 2, 0, 3); }
IN f32 sqrtf_(f32 x) { return __builtin_sqrtf(x); }
IN f32 absf(f32 x) { return __builtin_fabsf(x); }
IN f32 minf(f32 a, f32 b) { return a < b ? a : b; }
IN f32 maxf(f32 a, f32 b) { return a > b ? a : b; }
IN i32 mini(i32 a, i32 b) { return a < b ? a : b; }
IN i32 maxi(i32 a, i32 b) { return a > b ? a : b; }
// four points side by side: all x, all y, all z, all w. The same again turns them back
IN void turn4(v4 *a, v4 *b, v4 *c, v4 *d) { v4 s = wasm_i32x4_shuffle(*a, *b, 0, 4, 1, 5), t = wasm_i32x4_shuffle(*a, *b, 2, 6, 3, 7), u = wasm_i32x4_shuffle(*c, *d, 0, 4, 1, 5), v = wasm_i32x4_shuffle(*c, *d, 2, 6, 3, 7);
  *a = wasm_i32x4_shuffle(s, u, 0, 1, 4, 5); *b = wasm_i32x4_shuffle(s, u, 2, 3, 6, 7); *c = wasm_i32x4_shuffle(t, v, 0, 1, 4, 5); *d = wasm_i32x4_shuffle(t, v, 2, 3, 6, 7); }
IN i32 floori(f32 x) { return (i32)__builtin_floorf(x); }
IN v4 norm3(v4 a) { f32 l = dot3(a, a); return l > 1e-20f ? mul(a, sp(1.f / sqrtf_(l))) : a; }

void *alloc(usize n);
usize mark(void);
void release(usize t);
f32 sinf_(f32 x);
#define NEW(T, n) ((T *)alloc(sizeof(T) * (usize)(n)))

// ---------------------------------------------------------------- the moving body, and anything else worn underneath
// torso, left and right arm, left and right leg, neck, hands; 7: a garment underneath, 8 and 9: its left and right sleeve
#define LABELS 10
#define LIMB_OF(l) ((l) == 8 ? 1 : (l) == 9 ? 2 : (l))
typedef struct {
  i32 nv, nt;            // skinned vertices and triangles
  i32 cap, n;            // points in the collider: skin first, then the garments that lie under the current one
  f32 *rest;             // nv*4 rest positions, rewritten when the shape changes
  u8 *si; f32 *sw;       // nv*4 joints and weights
  u32 *tri; u8 *label;   // label: which limb a point belongs to
  u8 *low; u8 leg[128];  // low: 1 beyond the elbow or the knee; on a garment underneath 1 where it goes along with a thigh. leg: the joints that belong to legs
  f32 *P, *Q, *N;        // now, one frame ago, normals now
  f32 *S;                // where the points are at the end of the current slice of the frame
  i32 *at, *id, *where; f32 *sx, *sy, *sz; u8 *sl;      // the same points sorted by grid cell; at[c] is where cell c begins
  i32 lays, lay[8];      // garments put on so far, and the first point of each
  i32 cells, gx, gy, gz; f32 ox, oy, oz;
  f32 speed;             // farthest any skin point moved during this frame
  f32 col[128 * 16];     // joint matrices in the world, as columns
  i32 fresh;
  f32 mid[LABELS * 40 * 4];   // middle of each limb, by height
} Body;
extern Body B;
#define CELL 3.f
typedef struct { v4 n, u; f32 off, d; i32 label; } Contact;      // plane n·x = off, surface motion u over the slice
#define BIN 6.f
void body_slice(f32 a, u32 mask);      // mask: which limbs, a bit for each label
i32 body_near(v4 p, i32 cx, i32 cy, i32 cz, u32 mask, i32 own, Contact *out);          // up to two contacts on different limbs, or on the two halves of one that is folded; the own limb first
IN i32 cell_of(v4 p, i32 *x, i32 *y, i32 *z) { *x = floori((lx(p) - B.ox) / CELL); *y = floori((ly(p) - B.oy) / CELL); *z = floori((lz(p) - B.oz) / CELL); return *x >= -1 && *y >= -1 && *z >= -1 && *x <= B.gx && *y <= B.gy && *z <= B.gz; }
IN v4 skin(const u8 *si, const f32 *sw, v4 p) {
  v4 c0 = sp(0), c1 = c0, c2 = c0, c3 = c0;
  for (i32 k = 0; k < 4; k++) { f32 w = sw[k]; if (w == 0.f) continue; const f32 *m = B.col + si[k] * 16; v4 W = sp(w); c0 = mad(c0, W, ld(m)); c1 = mad(c1, W, ld(m + 4)); c2 = mad(c2, W, ld(m + 8)); c3 = mad(c3, W, ld(m + 12)); }
  return mad(mad(mad(c3, c0, sp(lx(p))), c1, sp(ly(p))), c2, sp(lz(p)));
}
