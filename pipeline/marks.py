"""What the page needs to read a face off a photo: site/data/marks.bin.

    node tools/marks.mjs work 0 240 && python3 pipeline/marks.py work

The face tracker gives 468 points. Which places on our head are they, and how wrong is it? Random people of known shape were rendered and shown to it
(tools/marks.mjs). From that follow, for every point: the vertex it means, how far beside it the point lies on average, how much more or less than the head itself it
moves with each of the twenty face shapes (unusual faces are drawn towards the usual), and the patterns in which the remaining mistakes come. photo/fit.js uses them all.
"""
import glob, gzip, json, struct, sys
import numpy as np

SIDES = lambda *names: [n + s for n in names for s in ('Left', 'Right')]
# the 52 expression values in the order of site/js/track/face.js
SHAPES = SIDES('browDown') + ['browInnerUp'] + SIDES('browOuterUp') + ['cheekPuff'] + SIDES('cheekSquint', 'eyeBlink', 'eyeLookDown', 'eyeLookIn', 'eyeLookOut', 'eyeLookUp', 'eyeSquint', 'eyeWide') + ['jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose'] + SIDES('mouthDimple', 'mouthFrown') + ['mouthFunnel', 'mouthLeft'] + SIDES('mouthLowerDown', 'mouthPress') + ['mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper'] + SIDES('mouthSmile', 'mouthStretch', 'mouthUpperUp', 'noseSneer') + ['_neutral']
MEAN = {'m': {20: -.1, 24: -.8, 25: -.7, 26: -.4}, 'f': {20: -1.35, 24: -.35, 25: -.6, 26: .15}}   # as in photo/fit.js
POINTS, PATTERNS, SHARE, DOUBT = 468, 32, .7, .15   # DOUBT: cm, what a single point may be off beyond all patterns


def unpack(f):
    b = open(f, 'rb').read(); b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b; n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n])
    T = dict(f32=np.float32, u16=np.uint16, i16=np.int16, u8=np.uint8, i8=np.int8, u32=np.uint32, i32=np.int32, f64=np.float64)
    return {k: np.frombuffer(b, T[t], size, 4 + n + off).reshape(shape or -1) for k, (t, off, size, shape) in h['arrays'].items()}


def views(folder, nv):
    for f in sorted(glob.glob(folder + '/marks-*.json')):
        V = np.memmap(f[:-4] + 'bin', np.float32, 'r').reshape(-1, nv, 3)
        for r, head in zip(json.load(open(f)), V):
            for v in r['views']:
                if v: yield r, np.array(head, np.float64), v


def main(folder, out):
    D = unpack('site/data/head.bin'); P0 = D['pos'].astype(np.float64); nv = len(P0); R = list(views(folder, nv)); print(len(R), 'views of', len({r['seed'] for r, _, _ in R}), 'people')
    # 1. the vertex whose projections come closest to each point, over all pictures at once. Heads turned away count less
    front = np.where((P0[:, 2] > -2) & (P0[:, 1] > 146) & (P0[:, 1] < 172))[0]; E = np.zeros((POINTS, len(front))); cams = []
    for r, head, v in R:
        M = np.array(v['view']).reshape(4, 4).T; q = head @ M[:3, :3].T + M[:3, 3]; mid = M[:3, :3] @ [0, 159, 6] + M[:3, 3]; s = v['f'] / -mid[2]; at = np.array(v['at']).reshape(-1, 2)[:POINTS]
        xy = np.c_[(v['f'] * q[:, 0] / -q[:, 2]), (v['f'] * q[:, 1] / -q[:, 2])] / s; see = np.c_[at[:, 0] - v['cx'], v['cy'] - at[:, 1]] / s; cams.append((M, mid, xy, see)); E += np.minimum(((xy[front][None] - see[:, None]) ** 2).sum(2), 4) * (.6 if abs(v['yaw']) > 24 else 1)
    at = front[E.argmin(1)]
    # 2. what is left over at the true shape, in cm of the picture. Turn, place, size and distance are the solver's business and are taken out first
    Z, C = [], []
    for (r, head, v), (M, mid, xy, see) in zip(R, cams):
        T = M[:3, :3]; q = head[at] @ T.T + M[:3, 3]; k = -mid[2] / -q[:, 2]; x, y, z = (q - mid).T; B = np.zeros((POINTS, 2, 7)); far = 1 / -mid[2]
        for a, (dx, dy, dz) in enumerate(((0 * x, -z, y), (z, 0 * x, -x), (-y, x, 0 * x))): B[:, 0, a] = dx * k + x * k * k * far * dz; B[:, 1, a] = dy * k + y * k * k * far * dz
        B[:, 0, 3] = B[:, 1, 4] = 1; B[:, 0, 5] = x * k; B[:, 1, 5] = y * k; B[:, 0, 6] = x * z * k * k; B[:, 1, 6] = y * z * k * k
        Q = np.linalg.qr(B.reshape(-1, 7))[0]; e = (see - xy[at]).ravel(); Z.append(e - Q @ (Q.T @ e)); C.append([r['coef'].get(str(i), 0) - MEAN[r['sex']].get(i, 0) for i in range(20, 40)])
    Z, C = np.array(Z), np.array(C)
    # 3. how that follows the face shapes; 4. the patterns of the rest
    X = np.c_[np.ones(len(C)), C]; ridge = np.eye(21) * 8; ridge[0, 0] = 1e-6; more = np.linalg.solve(X.T @ X + ridge, X.T @ Z)[1:].T * SHARE; off = (Z - C @ more.T).mean(0); rest = Z - off - C @ more.T
    _, s, Vt = np.linalg.svd(rest / np.sqrt(len(rest)), full_matrices=False); pat = Vt[:PATTERNS].T * s[:PATTERNS]; doubt = np.maximum((rest ** 2).mean(0) - (pat ** 2).sum(1), 0) + DOUBT ** 2
    print('mistakes, mm: %.2f, without the average %.2f, without what follows the shape %.2f, without the patterns %.2f' % tuple(10 * np.sqrt((a ** 2).mean()) for a in (Z, Z - Z.mean(0), rest, rest - rest @ Vt[:PATTERNS].T @ Vt[:PATTERNS])))
    size, step = np.abs(pat).max(0), np.abs(more).max() / 127; calm = [np.mean([v['shapes'].get(k, 0) for _, _, v in R]) for k in SHAPES]
    b = struct.pack('<HHf', PATTERNS, 0, step) + at.astype(np.uint16).tobytes() + np.round(off * 1000).astype(np.int16).tobytes() + np.round(np.minimum(1 / doubt, 255)).astype(np.uint8).tobytes() + np.round(np.array(calm) * 255).astype(np.uint8).tobytes()
    b += size.astype(np.float32).tobytes() + np.round(more / step).astype(np.int8).tobytes() + np.round(pat / size * 127).astype(np.int8).tobytes(); open(out, 'wb').write(b); print(out, len(b), 'bytes')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'work', sys.argv[2] if len(sys.argv) > 2 else 'site/data/marks.bin')
