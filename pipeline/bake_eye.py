# Iris and sclera maps. python3 bake_eye.py [folder]    -> iris.png (1024 x 256, angle by radius) and sclera.jpg (1024 x 1024)
# An iris is a muscle under thin tissue. From the pupil outwards: the frilled edge, the sphincter as a smooth ring with fine radial folds, the collarette, a raised zigzag where the two zones meet, then the
# strands over the dilator muscle, which part around dark openings (Fuchs' crypts), and near the rim shallow furrows that run around where the iris folds as the pupil widens.
# iris.png: red = how high and bright the tissue is, green = how deep the openings are, blue = patches of the second colour
import sys, numpy as np, cv2
out = sys.argv[1] if len(sys.argv) > 1 else __file__.rsplit('/', 2)[0] + '/site/data'; rng = np.random.default_rng(11); W, H, S = 1024, 256, 2; w, h = W * S, H * S
A, R = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); G = lambda x, s: cv2.GaussianBlur(x, (0, 0), s) if np.isscalar(s) else cv2.sepFilter2D(x, -1, cv2.getGaussianKernel(int(s[0] * 6) | 1, s[0]), cv2.getGaussianKernel(int(s[1] * 6) | 1, s[1]))
def around(f, *a): # filters that go around the circle without a seam
    p = w // 4; return f(np.hstack([a[0][:, -p:], a[0], a[0][:, :p]]), *a[1:])[:, p:-p]
def field(sx, sy, seed): r = np.random.default_rng(seed).normal(size=(h, w)).astype(np.float32); v = around(G, r, (sx * S, sy * S)); return v / v.std()
def ring(n, amp, seed): r = np.random.default_rng(seed); return sum(a * np.cos(2 * np.pi * k * A[0] + p) for k, a, p in zip(range(2, n), amp / np.sqrt(np.arange(2, n)) * r.normal(size=n - 2), r.uniform(0, 6.3, n - 2)))
# strands: each runs from the collarette to the rim, wandering a little, some twisting around each other
high = np.zeros((h, w), np.float32); col = .47 + ring(26, .016, 3)      # the collarette's radius at every angle
def strand(a0, r0, r1, thick, light, seed, sway):
    q = np.random.default_rng(seed); n = 26; r = np.linspace(r0, r1, n); d = np.cumsum(q.normal(0, sway, n)); d = np.convolve(np.pad(d, 3, 'edge'), np.ones(7) / 7, 'valid') + .0025 * q.normal() * np.sin(np.linspace(0, q.uniform(3, 9), n)); a = a0 + d - d[0]
    for off in (-1, 0, 1): cv2.polylines(high, [np.round(np.stack([(a + off) * w, r * h], 1) * 16).astype(np.int32)], False, float(light), max(1, int(round(thick * S))), cv2.LINE_AA, 4)
for k in range(3): # deep ones first, dark and wide; then finer, brighter ones on top
    n, t, l = [(150, 5.5, .34), (300, 3.0, .55), (430, 1.5, .85)][k]
    for i in range(n): a = (i + rng.uniform(-.7, .7)) / n; strand(a, col[int(a % 1 * w) % w] + rng.uniform(-.015, .10 * (k > 0)), (1.06 if k == 0 else rng.uniform(.9, 1.05)) if rng.random() < .8 else rng.uniform(.62, .9), t * rng.uniform(.6, 1.35), l * rng.uniform(.6, 1.15), int(rng.integers(1 << 30)), .0016)
high = around(G, high, (.5 * S, 1.2 * S))
# the openings lie in the net of the strands, most of them just outside the collarette, some at the rim
crypt = np.zeros_like(high)
for i in range(34):
    a, near = rng.uniform(), rng.random() < .72; r = col[int(a * w) % w] + (rng.uniform(.04, .14) if near else rng.uniform(.30, .42)); ra, rr = rng.uniform(.006, .016) * (1 if near else .6), rng.uniform(.03, .075) * (1 if near else .55); da = (A - a + .5) % 1 - .5; e = np.abs(da / ra) ** 1.5 + np.abs((R - r) / rr) ** 1.5; crypt = np.maximum(crypt, np.clip(1.25 - e, 0, 1) * rng.uniform(.55, 1))
edge = around(G, crypt, (2.2 * S, 2.2 * S)); high = high * (1 - .85 * crypt) + .30 * np.clip(edge - crypt, 0, 1)
# sphincter: smooth, slightly folded, brighter towards the collarette; the collarette itself; the furrows
inner = np.clip((col[None] - R) / .03, 0, 1); fold = .5 + .10 * field(1.6, 26, 5) + .07 * field(5, 30, 6); rim = np.exp(-((R - col[None]) / .018) ** 2) * (.75 + .35 * field(9, 5, 8).clip(-1, 1)); sph = fold * (.62 + .5 * np.clip((R - .30) / .17, 0, 1)); high = high * (1 - inner) + sph * inner; high += .34 * rim.clip(0, 1.2)
for r0, k in [(.74, .5), (.82, .8), (.90, .7)]: c = r0 + ring(9, .008, int(r0 * 100)); high *= 1 - .22 * k * np.exp(-((R - c[None]) / .010) ** 2) * np.clip(.6 + .5 * field(60, 8, int(r0 * 200)), 0, 1)
high = np.clip(.10 + .95 * high * (.92 + .10 * field(14, 30, 9)), 0, 1); blue = np.clip(.5 + .19 * field(26, 30, 12) + .10 * field(7, 16, 13), 0, 1)
im = np.stack([blue, crypt, high], 2).astype(np.float32); cv2.imwrite(out + '/iris.png', (cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])
# sclera: vessels come from the corners and the folds under the lids, wind, fork and thin out before they reach the iris; a fine net lies between them
N = 1024; v = np.zeros((N, N), np.float32)
def walk(p, d, t, n, curl):
    ph, k = rng.uniform(0, 6.3), rng.uniform(.25, .6)
    for i in range(n):
        d = d + rng.normal(0, .05, 2); d /= np.hypot(*d); a = curl * np.sin(ph + i * k); q = p + 4 * np.array([d[0] * np.cos(a) - d[1] * np.sin(a), d[0] * np.sin(a) + d[1] * np.cos(a)]); m = (p + q) / 2; far = np.hypot((m[0] - N / 2) / N, (m[1] - N / 2) / N)
        if far < .165: return
        layer = float(np.clip(.16 + t * .22, 0, 1)) * min(1, (far - .165) / .05 + .15); cv2.line(v, tuple(np.round(p * 16).astype(int).tolist()), tuple(np.round(q * 16).astype(int).tolist()), layer, max(1, int(round(t))), cv2.LINE_AA, 4); p = q
        if t > .5 and rng.random() < .10: s = rng.choice([-1, 1]) * rng.uniform(.35, .9); walk(p.copy(), np.array([d[0] * np.cos(s) - d[1] * np.sin(s), d[0] * np.sin(s) + d[1] * np.cos(s)]), t * .62, int(n * .55), curl * 1.15)
        t *= .985
for i in range(64): s = rng.choice([0, 1], p=[.5, .5]); side = rng.random() < .8; p = np.array([N * (.03 if s == 0 else .97), N * rng.uniform(.27, .73)]) if side else np.array([N * rng.uniform(.12, .88), N * (.12 if s == 0 else .88)]); d = np.array([N / 2, N / 2]) + rng.normal(0, 90, 2) - p; walk(p, d / np.hypot(*d), rng.choice([.8, 1.2, 1.9, 2.8], p=[.45, .3, .17, .08]), int(rng.uniform(30, 85)), rng.uniform(.25, .75))
v = np.maximum(cv2.GaussianBlur(v, (0, 0), .8), .55 * cv2.GaussianBlur(v, (0, 0), 3)); cv2.imwrite(out + '/sclera.jpg', (np.clip(v, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 86])
