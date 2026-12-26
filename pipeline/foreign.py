"""Where the 468 places of the face tracker really are on people from another program (tools/foreign.mjs): folder/marks-foreign.json and .bin, for marks.py and for tools/photo.mjs.

    python3 pipeline/foreign.py work/foreign

All ara3d people share one skin picture, so a place is a point of that picture: what the tracker means by a point is where it lies there on average, over many people. Our own head is
then laid over each foreign one, as closely as a smooth skin goes: size, place, turn and MHR's twenty shapes first, then 300 spots that pull the skin the rest of the way, as in ways.py.
Where our places end up is the truth. Needs numpy and scipy; about 4 s a person and core.
"""
import json, os, struct, sys
from multiprocessing import Pool
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ways as W
from marks import MEAN

OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
LIDS = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7, 263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]; INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]; OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409]; NOSE = [1, 2, 4, 98, 327, 64, 294, 129, 358, 19, 94]
FEAT = np.array(sorted(LIDS + INNER + OUTER + NOSE)); DEEP = np.where(np.isin(FEAT, LIDS + INNER), 0, .3); CORE = np.setdiff1d(np.arange(468), OVAL)


def skin(f):   # corners in cm, their places on the skin picture, and the triangles of the head
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
    def acc(i, k): a = j['accessors'][i]; w = j['bufferViews'][a['bufferView']]; return np.frombuffer(B, {5126: 'f4', 5125: 'u4', 5123: 'u2'}[a['componentType']], a['count'] * k, w.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    p = next(q for q in j['meshes'][0]['primitives'] if j['materials'][q['material']]['name'] == 'Skin'); v = acc(p['attributes']['POSITION'], 3).astype(float) * 100; uv = acc(p['attributes']['TEXCOORD_0'], 2).astype(float); t = acc(p['indices'], 1).reshape(-1, 3).astype(int); y = v[t].mean(1)[:, 1]; return v, uv, t[y > y.max() - 42]


def seen_at(v, uv, t, view):   # where on the skin picture the points of the tracker lie: the first thing a ray through each point meets
    M = np.linalg.inv(np.array(view['view']).reshape(4, 4).T); xy = np.array(view['at']).reshape(-1, 2)[:468]; d = np.c_[(xy[:, 0] - view['cx']) / view['f'], (view['cy'] - xy[:, 1]) / view['f'], -np.ones(468)] @ M[:3, :3].T; d /= np.linalg.norm(d, axis=1, keepdims=True); a = v[t[:, 0]]; e, f = v[t[:, 1]] - a, v[t[:, 2]] - a; T = M[:3, 3] * 100 - a; Q = np.cross(T, e); out = np.full((468, 2), np.nan)
    for i, r in enumerate(d):
        P = np.cross(r, f); det = (e * P).sum(1); inv = np.where(np.abs(det) > 1e-14, 1 / np.where(det == 0, 1, det), 0); x, y, z = (T * P).sum(1) * inv, (Q @ r) * inv, (f * Q).sum(1) * inv; ok = (x >= 0) & (y >= 0) & (x + y <= 1) & (z > 5) & (inv != 0)
        if ok.any(): k = np.flatnonzero(ok)[z[ok].argmin()]; c = uv[t[k]]; out[i] = c[0] + x[k] * (c[1] - c[0]) + y[k] * (c[2] - c[0])
    return out


def on_skin(v, uv, t, P):   # and back: where these points of the skin picture are in space
    _, I = cKDTree(uv[t].mean(1)).query(P, 40); out = np.zeros((len(P), 3))
    for i, p in enumerate(P):
        best = 1e9
        for k in I[i]:
            a, b, c = uv[t[k]]; m = np.array([b - a, c - a]).T
            if abs(np.linalg.det(m)) < 1e-14: continue
            w = np.linalg.solve(m, p - a); o = max(-w[0], -w[1], w[0] + w[1] - 1, 0)
            if o < best: best = o; x = v[t[k]]; out[i] = x[0] + w[0] * (x[1] - x[0]) + w[1] * (x[2] - x[0])
            if not o: break
    return out


def wrap(a):
    """our head laid over a foreign one. Returns our 23,751 corners there, in the foreign space"""
    f, sex, goal = a; v, uv, t = skin(f); u, k = np.unique(t, return_inverse=True); v, t = v[u], k.reshape(-1, 3); n = W.normals(v, t); see = W.outside(v, n); v, n = v[see], n[see]; T = cKDTree(v); mu = np.array([MEAN[sex].get(20 + k, 0.) for k in range(20)]); c, al = mu, np.zeros((W.SPOTS, 3)); sub = np.arange(0, len(W.FACE), 3); P, S, K, N = W.P[sub], W.S[:, sub], W.K[sub], W.NRM[sub]; places = lambda: W.POS[W.AT] + np.tensordot(c, W.SA, 1) + W.KA @ al + W.OFF; st = W.align(places()[CORE], goal[CORE]); q3 = np.c_[np.ones((len(FEAT), 2)), DEEP]
    for it in range(34):
        k, R, t0 = st; X = P + np.tensordot(c, S, 1) + K @ al; F = places()[FEAT]; d, i = T.query(k * X @ R.T + t0); m = n[i] @ R; ok = (d < (1.2 if it < 10 else .8)) & ((m * N).sum(1) > .45); e = (((v[i] - t0) @ R / k - X) * m).sum(1) * ok; w = ok / (1 + (e / .25) ** 2); el = (goal[FEAT] - t0) @ R / k - F
        dk, dR, dt = W.align(np.vstack([X[ok], F]), np.vstack([X[ok] + e[ok][:, None] * m[ok], F + el * (q3 > 0)]), np.r_[w[ok], np.full(len(FEAT), 2.5)]); st = (k * dk, R @ dR, k * R @ dt + t0) if it < 23 else st
        if it < 14: B = np.einsum('kij,ij->ik', S, m); Bl = W.SA[:, FEAT].reshape(20, -1).T; H = (B * w[:, None]).T @ B; r = (B * w[:, None]).T @ e + 1.5 * Bl.T @ (q3 * el).ravel(); H = H + 1.5 * (Bl * q3.reshape(-1, 1)).T @ Bl; hold = .02 * np.trace(H) / 20; c = np.clip(c + .7 * np.linalg.solve(H + np.eye(20) * hold, r - hold * (c - mu)), -3.2, 3.2)
        else:
            H = np.block([[(K * (w * m[:, a] * m[:, b] + (.003 * w if a == b else 0))[:, None]).T @ K for b in range(3)] for a in range(3)]); r = np.concatenate([K.T @ (w * e * m[:, a]) for a in range(3)]); hold = 1.2 if it < 24 else .5; L = W.KA[FEAT]
            for a in range(3): z = slice(a * W.SPOTS, (a + 1) * W.SPOTS); q = q3[:, a]; H[z, z] += 8 * (L * q[:, None]).T @ L + hold * W.KK; r[z] += 8 * L.T @ (q * el[:, a]) - hold * W.KK @ al[:, a]
            al = al + .8 * np.linalg.solve(H, r).reshape(3, W.SPOTS).T
    k, R, t0 = st; far = np.abs(e[ok]).mean() * 10; return (k * (W.POS + np.tensordot(c, W.SHAPE, 1) + W.soft(W.POS) @ al) @ R.T + t0).astype(np.float32), (k * R @ [0, 159, 6.] + t0).tolist(), far


def main(folder):
    L = [r for r in json.load(open(folder + '/foreign.json')) if r['views'][0]]; file = lambda r: '%s/p%d.glb' % (folder, r['seed'])
    if len(L) < 20: sys.exit('At least 20 people are needed: what a point means is an average over many.')
    U = np.array([seen_at(*skin(file(r)), r['views'][0]) for r in L[:80]]); m = np.nanmedian(U, 0); m = np.nanmean(np.where(np.linalg.norm(U - m, axis=2, keepdims=True) < .03, U, np.nan), 0)
    jobs = [(file(r), r['sex'], on_skin(*skin(file(r)), m)) for r in L]; out = open(folder + '/marks-foreign.bin', 'wb'); far = []
    with Pool(os.cpu_count()) as pool:
        for r, (h, mid, f) in zip(L, pool.imap(wrap, jobs)):
            out.write(h.tobytes()); far.append(f)
            for v in r['views']:
                if v: v['mid'] = mid; M = np.array(v['view']).reshape(4, 4); M[3, :3] *= 100; v['view'] = M.ravel().tolist()
    json.dump(L, open(folder + '/marks-foreign.json', 'w')); print(len(L), 'people, our skin %.2f mm away from theirs' % np.mean(far))


if __name__ == '__main__': main(sys.argv[1])
