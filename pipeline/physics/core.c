#include "core.h"
extern unsigned char __heap_base; static usize top;
EXPORT(mark) usize mark(void) { if (!top) top = ((usize)&__heap_base + 15) & ~(usize)15; return top; }
EXPORT(release) void release(usize t) { top = t; }
EXPORT(alloc) void *alloc(usize n) { mark(); usize p = (top + 15) & ~(usize)15; top = p + n; usize have = __builtin_wasm_memory_size(0) << 16; if (top > have) __builtin_wasm_memory_grow(0, ((top - have) >> 16) + 32); return (void *)p; }
void *memset(void *d, int c, usize n) { u8 *p = d; while (n--) *p++ = (u8)c; return d; }
void *memcpy(void *d, const void *s, usize n) { u8 *a = d; const u8 *b = s; while (n--) *a++ = *b++; return d; }
f32 sinf_(f32 x) { x *= .15915494f; x -= __builtin_floorf(x + .5f); f32 y = x * (8.f - 16.f * absf(x)); return y * (.775f + .225f * absf(y)); }

Body B;
// room for the skin plus `extra` points of garments worn underneath
EXPORT(body_new) void body_new(i32 nv, i32 nt, i32 extra) {
  B.nv = nv; B.nt = nt; B.n = nv; B.cap = nv + extra; B.rest = NEW(f32, nv * 4); B.si = NEW(u8, nv * 4); B.sw = NEW(f32, nv * 4); B.tri = NEW(u32, nt * 3); B.label = NEW(u8, B.cap); B.low = NEW(u8, B.cap);
  B.P = NEW(f32, B.cap * 4); B.Q = NEW(f32, B.cap * 4); B.N = NEW(f32, B.cap * 4); B.S = NEW(f32, B.cap * 4); B.cells = 60000; B.at = NEW(i32, B.cells + 1); B.id = NEW(i32, B.cap + 4); B.where = NEW(i32, B.cap); B.sx = NEW(f32, B.cap + 4); B.sy = NEW(f32, B.cap + 4); B.sz = NEW(f32, B.cap + 4); B.sl = NEW(u8, B.cap + 4); B.fresh = 1;
}
EXPORT(body_ptr) void *body_ptr(i32 k) { void *a[] = { B.rest, B.si, B.sw, B.tri, B.label, B.P, B.N, B.Q, B.low, B.leg }; return a[k]; }
// bones: rows of 4, bind to posed in the body's own frame. The body stands at (X,Y,Z) turned by the angle with cosine c, sine s
EXPORT(body_pose) void body_pose(const f32 *bones, i32 nj, f32 c, f32 s, f32 X, f32 Y, f32 Z) {
  for (i32 j = 0; j < nj; j++) { const f32 *b = bones + j * 12; f32 *m = B.col + j * 16; for (i32 k = 0; k < 4; k++) { f32 x = b[k], y = b[4 + k], z = b[8 + k]; m[k * 4] = c * x + s * z; m[k * 4 + 1] = y; m[k * 4 + 2] = c * z - s * x; m[k * 4 + 3] = 0; } m[12] += X; m[13] += Y; m[14] += Z; }
  f32 *t = B.Q; B.Q = B.P; B.P = t; f32 *P = B.P, *N = B.N; f32 sp2 = 0; v4 zero = sp(0);
  for (i32 i = 0; i < B.nv; i++) { v4 p = skin(B.si + i * 4, B.sw + i * 4, ld(B.rest + i * 4)); st(P + i * 4, p); st(N + i * 4, zero); if (!B.fresh) { v4 d = sub(p, ld(B.Q + i * 4)); sp2 = maxf(sp2, dot3(d, d)); } }
  if (B.fresh) { for (i32 i = 0; i < B.nv * 4; i++) B.Q[i] = P[i]; B.fresh = 0; }
  for (i32 i = 0; i < B.nt * 3; i += 3) { u32 a = B.tri[i] * 4, b = B.tri[i + 1] * 4, g = B.tri[i + 2] * 4; v4 A = ld(P + a), n = cross(sub(ld(P + b), A), sub(ld(P + g), A)); st(N + a, add(ld(N + a), n)); st(N + b, add(ld(N + b), n)); st(N + g, add(ld(N + g), n)); }
  for (i32 i = 0; i < B.nv; i++) st(N + i * 4, norm3(ld(N + i * 4)));
  B.speed = sqrtf_(sp2); B.n = B.nv; B.lays = 0;
}
// Clothes get part of a walk or a turn for free, as if the air came along. The skin of a frame ago is moved in the same way, so that
// body and cloth stay in step and only the rest of the motion has to be simulated.
void carry_points(f32 *p, i32 n, f32 X, f32 Z, f32 cs, f32 sn, f32 dx, f32 dy, f32 dz) { for (i32 i = 0; i < n * 4; i += 4) { f32 x = p[i] - X, z = p[i + 2] - Z; p[i] = X + cs * x + sn * z + dx; p[i + 1] += dy; p[i + 2] = Z + cs * z - sn * x + dz; } }
EXPORT(body_carry) void body_carry(f32 X, f32 Z, f32 cs, f32 sn, f32 dx, f32 dy, f32 dz) { carry_points(B.Q, B.nv, X, Z, cs, sn, dx, dy, dz); f32 m = 0; for (i32 i = 0; i < B.nv; i++) { v4 d = sub(ld(B.P + i * 4), ld(B.Q + i * 4)); m = maxf(m, dot3(d, d)); } B.speed = sqrtf_(m); }
EXPORT(body_fresh) void body_fresh(void) { B.fresh = 1; }
EXPORT(body_speed) f32 body_speed(void) { return B.speed; }
// What lies over the skin so far: how many points there are, how many garments, and the first point of each. put: another thread has worked it out, and here it is only laid down
EXPORT(body_over) void body_over(i32 *o, i32 put) { if (put) { B.n = mini(B.cap, o[0]); B.lays = o[1]; for (i32 i = 0; i < 8; i++) B.lay[i] = o[2 + i]; } else { o[0] = B.n; o[1] = B.lays; for (i32 i = 0; i < 8; i++) o[2 + i] = B.lay[i]; } }
// a finished garment becomes part of what the next one lies on
void body_wear(const f32 *p, const f32 *q, const f32 *nrm, const f32 *keep, const u8 *home, const u8 *si, const f32 *sw, i32 n) { if (B.lays < 8) B.lay[B.lays++] = B.n; for (i32 i = 0; i < n && B.n < B.cap; i++) { if (keep[i] == 0.f) continue; i32 k = B.n++; st(B.P + k * 4, xyz(ld(p + i * 4))); st(B.Q + k * 4, xyz(ld(q + i * 4))); st(B.N + k * 4, ld(nrm + i * 4)); B.label[k] = home[i] == 1 ? 8 : home[i] == 2 ? 9 : 7; f32 w = 0; for (i32 j = 0; j < 4; j++) if (B.leg[si[i * 4 + j]]) w += sw[i * 4 + j]; B.low[k] = w > .5f; } }
// put the points, as they are at the fraction a of this frame, into the grid
void body_slice(f32 a, u32 mask) {
  v4 A = sp(a), lo = sp(1e9f), hi = sp(-1e9f); for (i32 i = 0; i < B.n; i++) { v4 q = ld(B.Q + i * 4), p = mad(q, sub(ld(B.P + i * 4), q), A); st(B.S + i * 4, p); lo = wasm_f32x4_pmin(lo, p); hi = wasm_f32x4_pmax(hi, p); } const f32 x0 = lx(lo), y0 = ly(lo), z0 = lz(lo), x1 = lx(hi), y1 = ly(hi), z1 = lz(hi);
  B.ox = x0; B.oy = y0; B.oz = z0; B.gx = mini(64, floori((x1 - x0) / CELL) + 1); B.gy = mini(64, floori((y1 - y0) / CELL) + 1); B.gz = mini(64, floori((z1 - z0) / CELL) + 1);
  while (B.gx * B.gy * B.gz > B.cells) { if (B.gx > B.gz) B.gx--; else B.gz--; }
  for (i32 i = 0; i < LABELS * 40 * 4; i++) B.mid[i] = 0;
  for (i32 i = 0; i < B.nv; i++) { const f32 *p = B.S + i * 4; f32 *m = B.mid + (B.label[i] * 40 + mini(39, maxi(0, floori((p[1] - y0) / BIN)))) * 4; m[0] += p[0]; m[1] += p[2]; m[2] += 1.f; }
  for (i32 l = 0; l < 7; l++) { f32 *m = B.mid + l * 160; i32 last = -1; for (i32 b = 0; b < 40; b++) if (m[b * 4 + 2] > 0) { f32 k = 1.f / m[b * 4 + 2]; m[b * 4] *= k; m[b * 4 + 1] *= k; last = b; } else if (last >= 0) { m[b * 4] = m[last * 4]; m[b * 4 + 1] = m[last * 4 + 1]; } last = -1; for (i32 b = 39; b >= 0; b--) if (m[b * 4 + 2] > 0) last = b; else if (last >= 0) { m[b * 4] = m[last * 4]; m[b * 4 + 1] = m[last * 4 + 1]; m[b * 4 + 2] = 1.f; } }
  i32 L = B.gx * B.gy * B.gz; for (i32 i = 0; i <= L; i++) B.at[i] = 0;
  // limbs the garment never touches, such as the hands of who wears the trousers, stay out of the grid
  i32 in = 0; for (i32 i = 0; i < B.n; i++) { if (!(mask >> B.label[i] & 1)) { B.where[i] = -1; continue; } in++; const f32 *p = B.S + i * 4; i32 x = mini(B.gx - 1, floori((p[0] - x0) / CELL)), y = mini(B.gy - 1, floori((p[1] - y0) / CELL)), z = mini(B.gz - 1, floori((p[2] - z0) / CELL)), c = (x * B.gy + y) * B.gz + z; B.where[i] = c; B.at[c + 1]++; }
  for (i32 i = 0; i < L; i++) B.at[i + 1] += B.at[i];
  for (i32 i = B.n - 1; i >= 0; i--) { i32 c = B.where[i]; if (c < 0) continue; i32 k = --B.at[c + 1]; const f32 *p = B.S + i * 4; B.id[k] = i; B.sx[k] = p[0]; B.sy[k] = p[1]; B.sz[k] = p[2]; B.sl[k] = B.label[i]; }
  // at[c + 1] has run back to the beginning of cell c: shift it into place
  for (i32 i = 0; i < L; i++) B.at[i] = B.at[i + 1]; B.at[L] = in;
}
// The surface near a point, as a smooth blend of the tangent planes of the closest skin points (implicit moving least squares), so that
// cloth glides over the skin instead of catching on its triangles. Of all points found, those of limb l that face about the same way as `to`, the nearest one, b away (squared). half: only
// that half of the limb, -1: both
static i32 hit[256]; static f32 hd[256];
static i32 surface(v4 p, i32 n, i32 l, i32 to, f32 b, i32 half, Contact *o) {
  v4 n0 = ld(B.N + to * 4), N = sp(0), U = sp(0); f32 W = 0, H = 0, k = 1.f / (l == 6 ? 1.6f : 4.6f);
  for (i32 q = 0; q < n; q++) { if (B.sl[hit[q]] != l) continue; f32 w = 1.f - (hd[q] - b) * k; if (w <= 0.f) continue; i32 i = B.id[hit[q]]; if (half >= 0 && B.low[i] != half) continue; v4 ni = ld(B.N + i * 4); f32 g = dot3(ni, n0); if (g < .25f) continue; w = w * w * w * g; H += w * dot3(sub(p, ld(B.S + i * 4)), ni); N = mad(N, ni, sp(w)); U = mad(U, sub(ld(B.P + i * 4), ld(B.Q + i * 4)), sp(w)); W += w; }
  if (W <= 0.f) return 0; f32 iw = 1.f / W; H *= iw; o->n = xyz(norm3(N)); o->u = xyz(mul(U, sp(iw))); o->d = H; o->off = dot3(p, o->n) - H; o->label = l; return 1;
}
// Limbs are kept apart: an arm resting on the chest gives two contacts
i32 body_near(v4 p, i32 cx, i32 cy, i32 cz, u32 mask, i32 own, Contact *out) {
  f32 best[LABELS]; i32 near[LABELS], n = 0; for (i32 l = 0; l < LABELS; l++) { best[l] = CELL * CELL; near[l] = -1; }
  v4 px = sp(lx(p)), py = sp(ly(p)), pz = sp(lz(p)), r2 = sp(CELL * CELL); f32 d4[4]; i32 z0 = maxi(0, cz - 1), z1 = mini(B.gz - 1, cz + 1);
  if (z0 <= z1) for (i32 x = maxi(0, cx - 1); x <= mini(B.gx - 1, cx + 1); x++) for (i32 y = maxi(0, cy - 1); y <= mini(B.gy - 1, cy + 1); y++) {
    i32 row = (x * B.gy + y) * B.gz, a = B.at[row + z0], e = B.at[row + z1 + 1];
    for (i32 j = a; j < e; j += 4) { v4 u = sub(ld(B.sx + j), px), v = sub(ld(B.sy + j), py), w = sub(ld(B.sz + j), pz), d = add(add(mul(u, u), mul(v, v)), mul(w, w)); i32 m = wasm_i32x4_bitmask(wasm_f32x4_lt(d, r2)); if (e - j < 4) m &= (1 << (e - j)) - 1; if (!m) continue; st(d4, d);
      while (m) { i32 q = __builtin_ctz(m), k = j + q, l = B.sl[k]; m &= m - 1; if (!(mask >> l & 1)) continue; if (n < 256) { hit[n] = k; hd[n++] = d4[q]; if (d4[q] < best[l]) { best[l] = d4[q]; near[l] = B.id[k]; } } } } }
  // A sleeve must never lose its own arm to a hip that happens to be closer; and where a garment lies underneath, it hides the skin below
  if (near[7] >= 0) for (i32 i = 0; i < 6; i++) if (i != 1 && i != 2 && near[i] >= 0 && best[7] < best[i] + 4.f) near[i] = -1;
  for (i32 s = 1; s < 3; s++) if (near[7 + s] >= 0 && near[s] >= 0 && best[7 + s] < best[s] + 4.f) near[s] = -1;
  i32 m = 0; for (i32 t = 0; t < 2; t++) {
    i32 l = -1; f32 b = 1e8f, r = 1e8f; for (i32 i = 0; i < LABELS; i++) if (near[i] >= 0) { f32 k = best[i] - (LIMB_OF(i) == own ? 200.f : i == 6 && (own == 1 || own == 2) ? 100.f : i == 7 ? 50.f : 0.f); if (k < r) { r = k; b = best[i]; l = i; } } if (l < 0) break;
    i32 to = near[l]; near[l] = -1; if (!surface(p, n, l, to, b, -1, out + m)) continue; m++;
    // A knee or an elbow that is bent far folds the limb onto itself: thigh and calf face each other, and the cloth of both lies in between. Nearest was then now one, now the other, and pushed the
    // cloth of the thigh into that of the calf until the two had changed places. It is a gap between two limbs like any other. The same goes for what is worn underneath, in the crease of a raised thigh
    if (m > 1 || l < 1 || (l > 4 && l != 7)) continue; i32 far = -1; f32 bf = CELL * CELL; v4 n0 = ld(B.N + to * 4);
    for (i32 q = 0; q < n; q++) { if (B.sl[hit[q]] != l || hd[q] >= bf) continue; i32 i = B.id[hit[q]]; if (B.low[i] == B.low[to] || dot3(ld(B.N + i * 4), n0) > -.2f) continue; bf = hd[q]; far = i; }
    if (far >= 0 && surface(p, n, l, far, bf, B.low[far], out + 1)) return 2;
  }
  return m;
}
