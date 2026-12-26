"""More ways in which faces differ than the twenty of MHR: site/data/ways.bin, for site/js/ways.js.

    git clone --depth 1 https://github.com/ICT-VGL/ICT-FaceKit
    python3 pipeline/ways.py ICT-FaceKit [faces.json]

ICT-FaceKit (USC Institute for Creative Technologies, MIT) holds the mean of many scanned faces and the hundred most common ways in which they differ. The mean is laid under our own
head once, as closely as a smooth skin goes; from then on every mix of the hundred is a real face on our mesh. What our twenty shapes can say of it is taken off, and of what is left the
thirty-two most common ways are kept, both halves of the face alike. A way is stored as what it does to 300 spots on the face; the skin between them follows softly.
faces.json: 320 such faces for tools/marks.mjs, so that the tracker's mistakes are learned on real shapes as well. Needs numpy and scipy.
"""
import glob, json, os, struct, sys
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from marks import unpack

WAYS, SPOTS, REACH, FIRST = 32, 300, 3.6, 20
# corners of eyes, nose and mouth: the numbers of the usual 68 points and of the face tracker
PAIR = {8: 152, 27: 168, 28: 197, 29: 195, 30: 1, 31: 98, 32: 97, 33: 2, 34: 326, 35: 327, 36: 33, 37: 160, 38: 158, 39: 133, 40: 153, 41: 144, 42: 362, 43: 385, 44: 387, 45: 263, 46: 373, 47: 380, 48: 61, 49: 39, 50: 37, 51: 0, 52: 267, 53: 269, 54: 291, 55: 405, 56: 314, 57: 17, 58: 84, 59: 181, 60: 78, 61: 82, 62: 13, 63: 312, 64: 308, 65: 317, 66: 14, 67: 87}
FINE = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7, 263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 1, 2, 98, 327, 64, 294, 129, 358]
D = unpack('site/data/head.bin'); POS = D['pos'].astype(float); N = len(POS); TRI = (D['vmap'][D['face']] if 'vmap' in D else D['face']).reshape(-1, 3).astype(int); SHAPE = D['id'].reshape(-1, N, 3)[FIRST:FIRST + 20] * D['ids'][FIRST:FIRST + 20][:, None, None].astype(float)
b = open('site/data/marks.bin', 'rb').read(); AT = np.frombuffer(b, '<u2', 468, 8).astype(int); OFF = np.c_[np.frombuffer(b, '<i2', 936, 8 + 936).reshape(-1, 2) / 1000, np.zeros(468)]


def normals(v, t):
    a = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, t[:, k], a)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def align(a, b, w=None):   # size, turn and place that bring a to b
    w = np.ones(len(a)) if w is None else w; w = w / w.sum(); ma, mb = w @ a, w @ b; A, B = a - ma, b - mb; U, s, V = np.linalg.svd((B * w[:, None]).T @ A); d = np.array([1, 1, np.sign(np.linalg.det(U @ V))]); R = U * d @ V; k = (s * d).sum() / (w @ (A * A).sum(1)); return k, R, mb - k * R @ ma


def outside(v, n):   # what can be seen from in front, or half from the side
    see = np.zeros(len(v), bool)
    for a in np.radians((-55, -25, 0, 25, 55)):
        R = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]); w, m = v @ R.T, n @ R.T; g = np.round(w[:, :2] / .12).astype(int); g -= g.min(0); key = g[:, 0] * 4000 + g[:, 1]; z = np.full(key.max() + 4100, -1e9); np.maximum.at(z, key, w[:, 2]); see |= (w[:, 2] > np.max([z[np.clip(key + d, 0, len(z) - 1)] for d in (0, 1, -1, 4000, -4000)], 0) - .18) & (m[:, 2] > .15)
    return see


# the face of our mean head, and 300 spots on it, closer together around eyes, nose and mouth; first those in the middle, then a half and its mirror image
n0 = normals(POS, TRI); lo, hi = POS[AT[152], 1], POS[AT[10], 1]; FACE = np.flatnonzero((POS[:, 1] > lo - 2.2) & (POS[:, 1] < hi + 2.5) & (POS[:, 2] > 1.2) & (np.abs(POS[:, 0]) < 7.9) & ~((POS[:, 1] < lo + 1) & (POS[:, 2] < 6)) & outside(POS, n0))
P, NRM = POS[FACE], n0[FACE]; fine = cKDTree(POS[AT[FINE]]).query(P)[0]; dense = 1 / (.62 + .5 * np.clip((fine - .4) / 2, 0, 1)); CARE = 1 + np.exp(-(fine / 1.2) ** 2)


def spread(I, k):
    L = [I[0]]; d = np.linalg.norm(P[I] - P[I[0]], axis=1)
    while len(L) < k: i = I[(d * dense[I]).argmax()]; L.append(i); d = np.minimum(d, np.linalg.norm(P[I] - P[i], axis=1))
    return P[L]


mid, half = spread(np.flatnonzero(np.abs(P[:, 0]) < .12), 24) * [0, 1, 1], spread(np.flatnonzero(P[:, 0] > .25), (SPOTS - 24) // 2); SPOT = np.vstack([mid, half, half * [-1, 1, 1]]); FLIP = np.r_[np.arange(24), np.arange(24 + len(half), SPOTS), np.arange(24, 24 + len(half))]
def soft(x): r = np.minimum(np.linalg.norm(x[:, None] - SPOT[None], axis=2) / REACH, 1); return (1 - r) ** 4 * (4 * r + 1)
K, KK, KA = soft(P), soft(SPOT) + np.eye(SPOTS) * 1e-4, soft(POS[AT]); S, SA = SHAPE[:, FACE], SHAPE[:, AT]


def load(folder):
    f = folder + '/FaceXModel/'; pts = lambda n: np.array([l.split()[1:4] for l in open(f + n) if l.startswith('v ')], float); mean = pts('generic_neutral_mesh.obj'); quads = [[int(q.split('/')[0]) - 1 for q in l.split()[1:]] for l in open(f + 'generic_neutral_mesh.obj') if l.startswith('f ')]
    return mean, np.array([pts('identity%03d.obj' % k) - mean for k in range(100)]), np.array([(q[0], q[i], q[i + 1]) for q in quads for i in range(1, len(q) - 1) if max(q) < 11248]), json.load(open(f + 'vertex_indices.json'))['idx_to_landmark_verts']


def lay_under(mean, tri, marks):
    """our head on the mean scanned face: size, place, turn and the twenty shapes first, then the spots. Returns the triangle and corner weights below each point of our face, and the way back"""
    n = normals(mean, tri); a = mean[tri]; A = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) * (a.mean(1)[:, 2] > -1); rg = np.random.default_rng(0); i = rg.choice(len(tri), 160000, p=A / A.sum()); r = rg.random((160000, 2)); s = np.sqrt(r[:, :1]); w = np.c_[1 - s, s * (1 - r[:, 1:]), s * r[:, 1:]]; Q = (a[i] * w[:, :, None]).sum(1); QN = (n[tri[i]] * w[:, :, None]).sum(1); QN /= np.linalg.norm(QN, axis=1, keepdims=True); T = cKDTree(Q)
    fi = np.array(list(PAIR.values())); goal = np.array([mean[marks[k]] for k in PAIR]); deep = np.array([0. if 36 <= k <= 47 or k >= 60 else .4 for k in PAIR]); c, al = np.zeros(20), np.zeros((SPOTS, 3)); st = align((POS[AT] + OFF)[fi], goal)   # how deep the edge of a lid or the inner lip lies is anyone's guess
    for it in range(60):
        k, R, t = st; X = P + np.tensordot(c, S, 1) + K @ al; F = (POS[AT] + np.tensordot(c, SA, 1) + KA @ al + OFF)[fi]; d, j = T.query(k * X @ R.T + t); y, m = (Q[j] - t) @ R / k, QN[j] @ R; ok = (d < 1) & ((m * NRM).sum(1) > .45); e = ((y - X) * m).sum(1) * ok; g = ok / (1 + (e / .25) ** 2); el = (goal - t) @ R / k - F
        dk, dR, dt = align(np.vstack([X[ok], F]), np.vstack([X[ok] + e[ok][:, None] * m[ok], F + el * np.c_[np.ones((len(fi), 2)), deep > 0]]), np.r_[g[ok], np.full(len(fi), 4.)]); st = (k * dk, R @ dR, k * R @ dt + t) if it < 34 else st
        if it < 18: B = np.einsum('kij,ij->ik', S, m); q = np.c_[np.ones((len(fi), 2)), deep].ravel(); Bl = SA[:, fi].reshape(20, -1).T; H = (B * g[:, None]).T @ B + 8 * (Bl * q[:, None]).T @ Bl; hold = .01 * np.trace((B * g[:, None]).T @ B) / 20; c = np.clip(c + .7 * np.linalg.solve(H + np.eye(20) * hold, (B * g[:, None]).T @ e + 8 * Bl.T @ (q * el.ravel()) - hold * c), -3.5, 3.5)
        else:
            H = np.block([[(K * (g * m[:, a] * m[:, b] + (.003 * g if a == b else 0))[:, None]).T @ K for b in range(3)] for a in range(3)]); r = np.concatenate([K.T @ (g * e * m[:, a]) for a in range(3)]); hold = 3. if it < 40 else 1.
            for a in range(3): z = slice(a * SPOTS, (a + 1) * SPOTS); q = np.ones(len(fi)) if a < 2 else deep; L = KA[fi]; H[z, z] += 30 * (L * q[:, None]).T @ L + hold * KK; r[z] += 30 * L.T @ (q * el[:, a]) - hold * KK @ al[:, a]
            al = al + .8 * np.linalg.solve(H, r).reshape(3, SPOTS).T
    print('our skin on the mean scanned face: %.2f mm away, eyes, nose and mouth %.2f mm aside' % (10 * np.abs(e[ok]).mean(), 10 * np.linalg.norm(el[:, :2], axis=1).mean())); d, j = T.query(k * X @ R.T + t); return tri[i[j]], w[j], st


_A = S.reshape(20, -1).T; _W = np.repeat(CARE, 3); _H = (_A * _W[:, None]).T @ _A + np.eye(20) * 30; _K = (K * CARE[:, None]).T @ K + 2 * KK
def split(x):   # a face as size and place, our twenty shapes, and what the spots have to do for the rest
    c = np.zeros(20)
    for _ in range(8): k, R, t = align(x[::7], (P + np.tensordot(c, S, 1))[::7]); y = k * x @ R.T + t; c = np.linalg.solve(_H, _A.T @ (_W * (y - P).ravel()))
    return c, np.linalg.solve(_K, (K * CARE[:, None]).T @ (y - P - np.tensordot(c, S, 1)))


def main(folder, faces=None):
    mean, ways, tri, marks = load(folder); below, w, (k, R, t) = lay_under(mean, tri, marks); X = ((mean[below] * w[:, :, None]).sum(1) - t) @ R / k; B = np.einsum('kijc,ij->kic', ways[:, below], w) @ R / k
    real = lambda n, seed: [split(X + np.tensordot(m, B, 1)) for m in np.random.default_rng(seed).standard_normal((n, 100))]; L = real(1500, 11); a = np.array([q[1] for q in L]); a = (a + a[:, FLIP] * [-1, 1, 1]) / 2
    # the most common ways, measured on the skin; what all real faces have in common against ours counts as one of them
    q = K * np.sqrt(CARE / CARE.sum())[:, None]; C = np.linalg.cholesky(q.T @ q + np.eye(SPOTS) * 1e-9); y = np.einsum('ij,pjc->pic', C.T, a).reshape(len(a), -1); _, s, V = np.linalg.svd(y / np.sqrt(len(y)), full_matrices=False); print('beyond our twenty shapes real faces differ by %.2f mm, beyond these %d ways by %.2f mm' % (10 * np.sqrt((s ** 2).sum()), WAYS, 10 * np.sqrt((s[WAYS:] ** 2).sum())))
    M = np.linalg.solve(C.T, (V[:WAYS] * s[:WAYS, None]).reshape(WAYS, SPOTS, 3).transpose(1, 0, 2).reshape(SPOTS, -1)).reshape(SPOTS, WAYS, 3).transpose(1, 0, 2); M *= np.sign((K @ M[:, :, 2].T).sum(0))[:, None, None]; big = np.abs(M).max((1, 2)) / 32000
    write('site/data/ways.bin', dict(spots=np.round((SPOT - [0, 160, 0]) * 1000).astype('<i2').ravel(), big=big.astype('<f4'), ways=np.round(M / big[:, None, None]).astype('<i2').ravel()), {'from': 'ICT-FaceKit, MIT'})
    if faces: json.dump({'spots': np.round(SPOT, 4).tolist(), 'reach': REACH, 'faces': [{'c': np.round(c, 4).tolist(), 'a': np.round(m, 5).tolist()} for c, m in real(320, 7)]}, open(faces, 'w'))


def write(f, arrays, meta):
    names = {'<i2': 'i16', '<f4': 'f32'}; h, body, off = {}, b'', 0
    for k, v in arrays.items():
        pad = -len(body) % 4; body += b'\0' * pad; h[k] = [names[v.dtype.str], len(body), v.size, list(v.shape)]; body += v.tobytes()
    j = json.dumps({'meta': meta, 'arrays': h}).encode(); j += b' ' * (-len(j) % 4); open(f, 'wb').write(struct.pack('<I', len(j)) + j + body); print(f, 4 + len(j) + len(body), 'bytes')


if __name__ == '__main__': main(*sys.argv[1:3])
