// The heavy part of the solver: Cholesky on square blocks of doubles. Built with:
// clang --target=wasm32 -O3 -ffast-math -msimd128 -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,--export-memory -o blocks.wasm blocks.c
#include <wasm_simd128.h>
typedef double d; typedef v128_t v; typedef __SIZE_TYPE__ z;
#define E(n) __attribute__((export_name(#n)))
#define ld wasm_v128_load
#define mad(a, b, c) wasm_f64x2_add(a, wasm_f64x2_mul(b, c))
extern unsigned char __heap_base; static z top;
E(room) d *room(int n) { if (!top) top = ((z)&__heap_base + 15) & ~15ul; z p = top; top += (z)n * 8; z have = (z)__builtin_wasm_memory_size(0) * 65536; if (top > have) __builtin_wasm_memory_grow(0, (top - have + 65535) / 65536); return (d *)p; }
E(empty) void empty(void) { top = 0; }
static inline d sum(v a) { return wasm_f64x2_extract_lane(a, 0) + wasm_f64x2_extract_lane(a, 1); }
static inline d dot(const d *a, const d *b, int n) { v s = wasm_f64x2_splat(0), t = s; int k = 0; for (; k + 3 < n; k += 4) { s = mad(s, ld(a + k), ld(b + k)); t = mad(t, ld(a + k + 2), ld(b + k + 2)); } d r = sum(wasm_f64x2_add(s, t)); for (; k < n; k++) r += a[k] * b[k]; return r; }
E(chol) int chol(d *A, int n) { for (int i = 0; i < n; i++) { d *I = A + i * n; for (int j = 0; j < i; j++) I[j] = (I[j] - dot(I, A + j * n, j)) / A[j * n + j]; d s = I[i] - dot(I, I, i); if (!(s > 0)) return 0; I[i] = __builtin_sqrt(s); } return 1; }
E(right) void right(d *B, const d *L, int n) { for (int r = 0; r < n; r++) { d *R = B + r * n; for (int i = 0; i < n; i++) R[i] = (R[i] - dot(L + i * n, R, i)) / L[i * n + i]; } }
E(sub) void sub(d *T, const d *A, const d *B, int n, int half) {
  int n2 = n & ~1; for (int i = 0; i < n; i += 2) { int I = i + 1 < n; const d *a = A + i * n, *b = I ? a + n : a; int m = half ? i + 2 : n; if (m > n) m = n;
    for (int j = 0; j < m; j += 2) { int J = j + 1 < n; const d *c = B + j * n, *e = J ? c + n : c; v s0 = wasm_f64x2_splat(0), s1 = s0, s2 = s0, s3 = s0; for (int k = 0; k < n2; k += 2) { v x = ld(a + k), y = ld(b + k), p = ld(c + k), q = ld(e + k); s0 = mad(s0, x, p); s1 = mad(s1, x, q); s2 = mad(s2, y, p); s3 = mad(s3, y, q); }
      d r0 = sum(s0), r1 = sum(s1), r2 = sum(s2), r3 = sum(s3); if (n & 1) { int k = n - 1; r0 += a[k] * c[k]; r1 += a[k] * e[k]; r2 += b[k] * c[k]; r3 += b[k] * e[k]; } d *t = T + i * n + j; t[0] -= r0; if (J) t[1] -= r1; if (I) { t[n] -= r2; if (J) t[n + 1] -= r3; } } } }
