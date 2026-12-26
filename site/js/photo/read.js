// What can be read off a photo: 478 points of the face, 52 values for its expression, and the colours of skin, eyes and hair. The points come from the face tracker
// that also follows the camera (track/); everything happens in this tab, the picture goes nowhere.
const { min, max, hypot, abs, round } = Math;
// The tracker is made for moving pictures: it takes a few looks until its points settle, and a face that fills the picture is measured best
export async function points(track, picture, size = 1.9) {
  let good = null, box = null, n = 0, sum = null; const t0 = performance.now(), shot = () => createImageBitmap(picture); track.tick = max(track.tick || 0, t0) + 4000;
  for (let k = 0; k < 11 && n < 6; k++) {
    track.tick += 33; const r = await track.look('face', await shot(), track.tick, box); if (r?.fail) throw Error(r.fail); if (!r?.face) { if (box && k > 6) box = null; continue; }
    const f = r.face; n++; good = r; if (!box) { let a = 9, b = -9, c = 9, d = -9; for (let i = 0; i < f.length; i += 4) { a = min(a, f[i]); b = max(b, f[i]); c = min(c, f[i + 1]); d = max(d, f[i + 1]); } box = [(a + b) / 2, (c + d) / 2, max((b - a) * r.w / r.h, d - c) * size]; n = 0; continue; }
    if (n > 2) { sum ||= { f: new Float64Array(f.length), n: 0 }; for (let i = 0; i < f.length; i++) sum.f[i] += f[i]; sum.n++; }
  }
  if (!sum) return null; const at = new Float32Array(478 * 2), depth = new Float32Array(478); for (let i = 0; i < 478; i++) { at[i * 2] = sum.f[i * 4] / sum.n * good.w; at[i * 2 + 1] = sum.f[i * 4 + 1] / sum.n * good.h; depth[i] = -sum.f[i * 4 + 2] / sum.n * good.w; } return { at, depth, shapes: good.shapes, w: good.w, h: good.h };
}
// ---------------------------------------------------------------- colours, all in linear light
const lin = Float32Array.from({ length: 256 }, (_, v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }), lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722, byLight = L => L.sort((a, b) => lum(a) - lum(b)), mean = L => L.length ? [0, 1, 2].map(c => L.reduce((s, p) => s + p[c], 0) / L.length) : null, part = (L, a, b) => L.slice(Math.floor(L.length * a), max(Math.floor(L.length * a) + 1, Math.ceil(L.length * b)));
const EYES = [[468, [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7]], [473, [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]]], inside = (P, x, y) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) o = !o; return o; };
// at: points in pixels of the picture; scalp: places [x, y] where hair would be. Returns { skin, white, iris, hair }, each [r, g, b] or null where it cannot be told
export function colours(picture, w, h, at, scalp) {
  const p = i => [at[i * 2], at[i * 2 + 1]], D = (a, b) => hypot(a[0] - b[0], a[1] - b[1]), wide = D(p(234), p(454)), k = min(1, 900 / wide), box = [p(10)[0] - wide * 1.1, min(p(10)[1], p(152)[1]) - wide * .75, wide * 2.2, abs(p(152)[1] - p(10)[1]) + wide * 1.1], cw = max(8, round(box[2] * k)), ch = max(8, round(box[3] * k)), c = Object.assign(document.createElement('canvas'), { width: cw, height: ch }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(picture, -box[0] * k, -box[1] * k, w * k, h * k); const px = x.getImageData(0, 0, cw, ch).data;
  const at2 = i => { const q = p(i); return [(q[0] - box[0]) * k, (q[1] - box[1]) * k]; }, W = wide * k, get = (a, b) => { const i = (round(b) * cw + round(a)) * 4; return a < 0 || b < 0 || a > cw - 1 || b > ch - 1 || px[i + 3] < 250 ? null : [lin[px[i]], lin[px[i + 1]], lin[px[i + 2]]]; }, disc = ([a, b], r) => { const L = [], s = max(1, r / 7); for (let u = -r; u <= r; u += s) for (let v = -r; v <= r; v += s) if (u * u + v * v <= r * r) { const q = get(a + u, b + v); if (q) L.push(q); } return L; };
  // skin: cheeks and forehead. The brighter half of the places, so that a side in shadow does not count, and of each place the middle, without shine and spots
  const spots = [50, 280, 205, 425, 117, 346, 151, 108, 337].map(i => mean(part(byLight(disc(at2(i), W * .035)), .3, .7))).filter(Boolean), skin = spots.length ? mean(part(byLight(spots), .4, .95)) : null;
  // eyes: the ring of the iris between pupil and dark rim, below the shadow of the lid; and the brighter part of the white
  const ring = [], white = []; let big = 0; for (const [m, L] of EYES) { const o = at2(m), r = [1, 2, 3, 4].reduce((s, q) => s + D(o, at2(m + q)), 0) / 4, P = L.map(at2), open = D(P[4], P[12]) / r; big = max(big, r); if (r < 2.5 || open < .75) continue; const s = max(.5, r / 14); for (let v = -r * 1.1; v <= r * 1.6; v += s) for (let u = -r * 3; u <= r * 3; u += s) { const d = hypot(u, v) / r; if (d < .42 || (d > .86 && d < 1.2) || !inside(P, o[0] + u, o[1] + v)) continue; const q = get(o[0] + u, o[1] + v); if (!q) continue; if (d <= .86) { if (v > -r * .15) ring.push(q); } else white.push(q); } }
  const iris = ring.length > 12 ? mean(part(byLight(ring), .25, .8)) : null, bright = white.length > 12 ? mean(part(byLight(white), .6, .95)) : null;
  // hair: where the scalp lies behind it, so never the background. From the front that is a narrow strip, and some of it is forehead: what looks like the skin is left out,
  // and of the rest the middle counts, neither shine nor shadow. If hardly anything is left, the head is bare
  let hair = null; if (scalp?.length && skin) { const far = c => abs(Math.log(max(lum(c), .001) / lum(skin))) + abs(Math.log(max(c[0], .001) / max(c[2], .001) / (skin[0] / max(skin[2], .001)))), A = scalp.flatMap(([a, b]) => disc([(a - box[0]) * k, (b - box[1]) * k], W * .008)), L = A.filter(c => far(c) > .55); if (A.length > 200 && L.length > A.length * .2) hair = mean(part(byLight(L), .25, .7)); }
  return { skin, white: bright, iris, hair, eye: big / k };
}
