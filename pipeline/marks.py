"""What the page needs to read a face off a photo: site/data/marks.bin.

    node tools/marks.mjs work/own 0 240                          # random people of ours
    node tools/marks.mjs work/real 2000 2160 faces.json          # our people with the shapes of scanned faces, see ways.py
    node tools/foreign.mjs work/foreign 101 420 && python3 pipeline/foreign.py work/foreign     # people from another program, see there
    node tools/marks.mjs --photos work/photos.json pictures/*                # adults nobody measured, in pictures that look like photos
    python3 pipeline/marks.py work/own work/real work/foreign --photos work/photos.json

The face tracker gives 468 points. Which places on our head are they, and how wrong is it? People of known shape were rendered and shown to it. From that follow, for every point: the
vertex it means, how far beside it the point lies on average, how much more or less than the head itself it moves with each shape of the face (unusual faces are drawn towards the usual),
and the patterns in which the remaining mistakes come. photo/fit.js uses them all. The tracker makes other mistakes with other heads and another way of drawing them: every folder counts
the same, however many people it holds, and what differs between the folders ends up in the patterns, as something that cannot be trusted.
Photos are yet another kind of picture. Nobody knows the true faces in them, but on average they must be average faces: where that average ends up elsewhere, it is the tracker's doing.
Half of it is believed. We took 305 adults from the example pictures of the SFHQ datasets (MIT, by D. Beniaguev), who look like photographed people and do not exist.
"""
import glob, gzip, json, struct, sys
import numpy as np

SIDES = lambda *names: [n + s for n in names for s in ('Left', 'Right')]
# the 52 expression values in the order of site/js/track/face.js
SHAPES = SIDES('browDown') + ['browInnerUp'] + SIDES('browOuterUp') + ['cheekPuff'] + SIDES('cheekSquint', 'eyeBlink', 'eyeLookDown', 'eyeLookIn', 'eyeLookOut', 'eyeLookUp', 'eyeSquint', 'eyeWide') + ['jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose'] + SIDES('mouthDimple', 'mouthFrown') + ['mouthFunnel', 'mouthLeft'] + SIDES('mouthLowerDown', 'mouthPress') + ['mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper'] + SIDES('mouthSmile', 'mouthStretch', 'mouthUpperUp', 'noseSneer') + ['_neutral']
MEAN = {'m': {20: -.1, 24: -.8, 25: -.7, 26: -.4}, 'f': {20: -1.35, 24: -.35, 25: -.6, 26: .15}}   # as in photo/fit.js
# PATTERNS, and how much larger than measured they are taken, because a photo is yet another kind of picture. DOUBT: cm, what a single point may be off beyond all patterns. BELIEF: how much of the average over photos is believed
POINTS, PATTERNS, CAUTION, DOUBT, REACH, BELIEF = 468, 32, 1.6, .15, 3.6, .5


def unpack(f):
    b = open(f, 'rb').read(); b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b; n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n])
    T = dict(f32=np.float32, u16=np.uint16, i16=np.int16, u8=np.uint8, i8=np.int8, u32=np.uint32, i32=np.int32, f64=np.float64)
    return {k: np.frombuffer(b, T[t], size, 4 + n + off).reshape(shape or -1) for k, (t, off, size, shape) in h['arrays'].items()}


def views(folder, nv, skip=lambda seed: False):
    for f in sorted(glob.glob(folder + '/marks-*.json')):
        R = json.load(open(f)); V = np.memmap(f[:-4] + 'bin', np.float32, 'r'); V = V[:len(V) // (nv * 3) * nv * 3].reshape(-1, nv, 3)
        for r, head in zip(R, V):
            if skip(r['seed']): continue
            for v in r['views']:
                if v: yield r, head, v


def align(a, b):   # size, turn and place that bring a to b
    ma, mb = a.mean(0), b.mean(0); A, B = a - ma, b - mb; U, s, V = np.linalg.svd(B.T @ A); d = np.array([1, 1, np.sign(np.linalg.det(U @ V))]); R = U * d @ V; k = (s * d).sum() / (A * A).sum(); return k, R, mb - k * R @ ma


class Face:
    """the 468 places on the mean head, and how each shape of the face moves them: MHR's twenty and those of ways.bin"""
    def __init__(s, at):
        D, W = unpack('site/data/head.bin'), unpack('site/data/ways.bin'); n = len(D['pos']); s.at, s.n = at, n; s.mean = D['pos'][at].astype(float); q = len(W['spots']) // 3; spots = W['spots'].reshape(-1, 3) / 1000 + [0, 160, 0]
        d = np.minimum(np.linalg.norm(s.mean[:, None] - spots[None], axis=2) / REACH, 1); ways = np.einsum('ij,kjc->kic', (1 - d) ** 4 * (4 * d + 1), W['ways'].reshape(-1, q, 3) * W['big'][:, None, None].astype(float))
        s.move = np.concatenate([D['id'].reshape(-1, n, 3)[20:40][:, at] * D['ids'][20:40][:, None, None].astype(float), ways]); s.T = len(s.move); s.X = s.move.reshape(s.T, -1).T; s.usual = np.r_[np.full(20, 1 / .8 ** 2), np.ones(s.T - 20)]; s.H = s.X.T @ s.X + np.diag(s.usual) * .0025
    def mu(s, sex): return np.array([MEAN[sex].get(20 + k, 0.) if k < 20 else 0. for k in range(s.T)])
    def see(s, places, sex):   # the shapes that come closest to these places, and where such a face has them
        mu = s.mu(sex); w = mu
        for _ in range(6): k, R, t = align(places, s.mean + np.tensordot(w, s.move, 1)); w = np.linalg.solve(s.H, s.X.T @ (k * places @ R.T + t - s.mean).ravel() + .0025 * s.usual * mu)
        h = s.mean + np.tensordot(w, s.move, 1); k, R, t = align(h, places); return w - mu, k * h @ R.T + t


def left(q, mid, see):
    """what is left over between places q in front of the camera and points in the picture, in cm at the middle of the head, without what turn, place, size and distance can explain; and that part"""
    k = -mid[2] / -q[:, 2]; x, y, z = (q - mid).T; B = np.zeros((POINTS, 2, 7)); far = 1 / -mid[2]
    for a, (dx, dy, dz) in enumerate(((0 * x, -z, y), (z, 0 * x, -x), (-y, x, 0 * x))): B[:, 0, a] = dx * k + x * k * k * far * dz; B[:, 1, a] = dy * k + y * k * k * far * dz
    B[:, 0, 3] = B[:, 1, 4] = 1; B[:, 0, 5] = x * k; B[:, 1, 5] = y * k; B[:, 0, 6] = x * z * k * k; B[:, 1, 6] = y * z * k * k; Q, U = np.linalg.qr(B.reshape(-1, 7)); e = (see - np.c_[q[:, 0] * k, q[:, 1] * k]).ravel(); return e - Q @ (Q.T @ e), np.linalg.solve(U, Q.T @ e)


def mistakes(face, folder, skip=lambda seed: False):
    """for every picture what is left over between the points and the true places, in cm of the picture, and the shapes. Turn, place, size and distance are the solver's business: taken out"""
    Z, C, calm, last = [], [], [], None
    for r, head, v in views(folder, face.n, skip):
        if last is not r: last = r; c, h = face.see(np.array(head[face.at], float), r['sex'])
        M = np.array(v['view']).reshape(4, 4).T; q = h @ M[:3, :3].T + M[:3, 3]; mid = M[:3, :3] @ np.array(v.get('mid', [0, 159, 6])) + M[:3, 3]; s = v['f'] / -mid[2]; at = np.array(v['at']).reshape(-1, 2)[:POINTS]
        Z.append(left(q, mid, np.c_[at[:, 0] - v['cx'], v['cy'] - at[:, 1]] / s)[0]); C.append(c); calm.append([v['shapes'].get(k, 0) for k in SHAPES])
    return np.array(Z), np.array(C), np.array(calm)


def photographed(face, file, usual):
    """the same for photos of unknown people, on average: calm faces that look at the camera, and the usual face in place of the true one"""
    P = face.mean + np.tensordot(usual, face.move, 1) - [0, 159, 6]; Z = []
    for r in json.load(open(file)):
        s = r['shapes']; top = lambda *n: max(s.get(k, 0) for k in n)
        if top('mouthSmileLeft', 'mouthSmileRight') > .35 or top('jawOpen') > .06 or top('eyeBlinkLeft', 'eyeBlinkRight') > .5 or top('mouthPucker') > .6: continue
        at = np.array(r['at']).reshape(-1, 2) * [1, -1]; o = at.mean(0); size = at.std() / P[:, :2].std(); R, far = np.eye(3), .011
        for _ in range(12):   # turn, place, size and distance of this head
            mid = np.array([0, 0, -1 / far]); e, d = left(P @ R.T + mid, mid, (at - o) / size); a = np.clip(d[:3], -.4, .4); n = np.linalg.norm(a) + 1e-12; x, y, z = a / n; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); R = (np.eye(3) + np.sin(n) * K + (1 - np.cos(n)) * K @ K) @ R; o = o + d[3:5] * size; size *= np.exp(np.clip(d[5], -.4, .4)); far = np.clip(far + d[6], 1 / 400, 1 / 35)
        if abs(np.degrees(np.arctan2(R[0, 2], R[2, 2]))) < 14 and abs(np.degrees(np.arcsin(R[1, 2]))) < 16: Z.append(e)
    print('photos: %d calm faces from the front, on average %.2f mm from where the usual face has its points' % (len(Z), 10 * np.linalg.norm(np.mean(Z, 0).reshape(-1, 2), axis=1).mean())); return np.mean(Z, 0)


def vertices(folder):
    """the vertex whose projections come closest to each point, over all pictures at once. Heads turned away count less. Only needed once: --places folder"""
    P0 = unpack('site/data/head.bin')['pos'].astype(float); front = np.where((P0[:, 2] > -2) & (P0[:, 1] > 146) & (P0[:, 1] < 172))[0]; E = np.zeros((POINTS, len(front)))
    for r, head, v in views(folder, len(P0)): M = np.array(v['view']).reshape(4, 4).T; q = np.array(head[front], float) @ M[:3, :3].T + M[:3, 3]; mid = M[:3, :3] @ [0, 159, 6] + M[:3, 3]; s = v['f'] / -mid[2]; at = np.array(v['at']).reshape(-1, 2)[:POINTS]; E += np.minimum(((np.c_[v['f'] * q[:, 0] / -q[:, 2], v['f'] * q[:, 1] / -q[:, 2]][None] / s - np.c_[at[:, 0] - v['cx'], v['cy'] - at[:, 1]][:, None] / s) ** 2).sum(2), 4) * (.6 if abs(v['yaw']) > 24 else 1)
    return front[E.argmin(1)]


def learn(face, sets, out, photos=None):
    n = sum(len(z) for z, *_ in sets); Z, C = (np.vstack([q[i] for q in sets]) for i in (0, 1)); w = np.sqrt(np.concatenate([np.full(len(z), n / len(sets) / len(z)) for z, *_ in sets]))[:, None]
    # how the mistakes follow the shapes; what is usual; the patterns of the rest
    X = np.c_[np.ones(n), C] * w; ridge = np.eye(face.T + 1) * 8; ridge[0, 0] = 1e-6; more = np.linalg.solve(X.T @ X + ridge, X.T @ (Z * w))[1:].T; off = np.mean([(z - c @ more.T).mean(0) for z, c, *_ in sets], 0); rest = (Z - off - C @ more.T) * w
    if photos: usual = sets[1][1].mean(0); off = off + BELIEF * (photographed(face, photos, usual + (face.mu('m') + face.mu('f')) / 2) - off - more @ usual)   # the second folder holds the scanned faces
    _, s, V = np.linalg.svd(rest / np.sqrt(n), full_matrices=False); pat = V[:PATTERNS].T * s[:PATTERNS] * CAUTION; doubt = np.maximum((rest ** 2).mean(0) - (pat ** 2).sum(1) / CAUTION ** 2, 0) * CAUTION ** 2 + DOUBT ** 2; rms = lambda a: 10 * np.sqrt((a ** 2).mean())
    print('mistakes in %s pictures, mm: %.2f, without the usual ones %.2f, without what follows the shape %.2f, without the patterns %.2f' % (' + '.join(str(len(z)) for z, *_ in sets), rms(Z * w), rms((Z - off) * w), rms(rest), rms(rest - rest @ V[:PATTERNS].T @ V[:PATTERNS])))
    size, step, calm = np.abs(pat).max(0), np.abs(more).max() / 127, sets[0][2].mean(0)
    b = struct.pack('<HHf', PATTERNS, face.T, step) + face.at.astype('<u2').tobytes() + np.round(off * 1000).astype('<i2').tobytes() + np.round(np.minimum(1 / doubt, 255)).astype(np.uint8).tobytes() + np.round(calm * 255).astype(np.uint8).tobytes()
    b += size.astype('<f4').tobytes() + np.round(more / step).astype(np.int8).tobytes() + np.round(pat / size * 127).astype(np.int8).tobytes(); open(out, 'wb').write(b); print(out, len(b), 'bytes')


if __name__ == '__main__':
    out, a = 'site/data/marks.bin', sys.argv[1:]; photos = a.pop(a.index('--photos') + 1) if '--photos' in a else None; at = vertices(a.pop(a.index('--places') + 1)) if '--places' in a else np.frombuffer(open(out, 'rb').read(), '<u2', POINTS, 8).astype(int); face = Face(at)
    learn(face, [mistakes(face, f) for f in a if not f.startswith('--')], out, photos)
