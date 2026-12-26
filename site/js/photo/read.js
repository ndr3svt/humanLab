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
// Hair above the forehead, or null. Narrow columns climb from the forehead to the top of the skull, which is known from the fit. Where the colour changes for good, the hair
// begins. If that is only at the top, there is none; nor if what follows is thin and looks like the wall behind. Columns without any
// change that look nothing like skin are a fringe, if most of them do. get(x, y): colour there; top, chin: points 10 and 152; scalp: where it is seen
export function hairAt(get, top, chin, scalp, skin) {
  const H = hypot(chin[0] - top[0], chin[1] - top[1]), u = [(top[0] - chin[0]) / H, (top[1] - chin[1]) / H], see = (t, k) => get(top[0] + (u[0] * t - u[1] * k) * H, top[1] + (u[1] * t + u[0] * k) * H), S = scalp.map(([a, b]) => [((b - top[1]) * u[0] - (a - top[0]) * u[1]) / H, ((a - top[0]) * u[0] + (b - top[1]) * u[1]) / H]), sign = c => [Math.log(lum(c) + .006), Math.log((c[0] + .006) / (c[2] + .006)) * .9], D = (a, b) => hypot(a[0] - b[0], a[1] - b[1]), like = sign(skin), step = .008, n = 5, hair = [], fringe = []; let all = 0, bare = 0;
  for (let k = -.16; k < .165; k += .02) {
    const near = S.filter(q => abs(q[0] - k) < .02); if (!near.length) continue; const end = max(...near.map(q => q[1])), C = []; for (let t = -.11; t < end + .06; t += step) C.push([-1, 0, 1].map(i => see(t, k + i * .006)).filter(Boolean)); if (C.some(c => !c.length)) continue;
    const M = C.map(mean), of = (a, b) => sign(mean(M.slice(max(0, a), b))), last = M.length; let at = -1, best = .42; all++; for (let i = n; i < last - 2; i++) { const d = D(of(i - n, i), of(i, i + n)); if (d > best) { best = d; at = i; } else if (at > 0 && d < best * .6) break; }
    if (at < 0) { if (D(of(0, last - 10), like) > 1.1) fringe.push([k, -.1, end]); continue; } const t = at * step - .11; const own = of(at + 1, max(at + 2, last - 8)), wall = [0, .03, .06, .09].map(d => see(end + .4 + d, k)).filter(Boolean); if (t > end - .035 || (t > end - .075 && D(own, of(last - 4, last)) < .25 && !(wall.length && D(own, sign(mean(wall))) > .5))) bare++; else hair.push([k, t + .016, end]);
  }
  const use = fringe.length > all * .6 ? fringe : hair, L = []; if (use.length < 4 || use.length <= bare) return null; for (const [k, from, end] of use) for (let t = from; t < end - .012; t += .006) for (const i of [-1, 0, 1]) { const c = see(t, k + i * .006); if (c) L.push(c); } return L.length > 60 ? mean(part(byLight(L), .45, .8)) : null;
}
// at: points in pixels of the picture; scalp: places [x, y] where hair would be. Returns { skin, white, iris, hair }, each [r, g, b] or null where it cannot be told
export function colours(picture, w, h, at, scalp) {
  const p = i => [at[i * 2], at[i * 2 + 1]], D = (a, b) => hypot(a[0] - b[0], a[1] - b[1]), wide = D(p(234), p(454)), k = min(1, 900 / wide), box = [p(10)[0] - wide * 1.1, min(p(10)[1], p(152)[1]) - wide * .75, wide * 2.2, abs(p(152)[1] - p(10)[1]) + wide * 1.1], cw = max(8, round(box[2] * k)), ch = max(8, round(box[3] * k)), c = Object.assign(document.createElement('canvas'), { width: cw, height: ch }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(picture, -box[0] * k, -box[1] * k, w * k, h * k); const px = x.getImageData(0, 0, cw, ch).data;
  const at2 = i => { const q = p(i); return [(q[0] - box[0]) * k, (q[1] - box[1]) * k]; }, W = wide * k, get = (a, b) => { const i = (round(b) * cw + round(a)) * 4; return a < 0 || b < 0 || a > cw - 1 || b > ch - 1 || px[i + 3] < 250 ? null : [lin[px[i]], lin[px[i + 1]], lin[px[i + 2]]]; }, disc = ([a, b], r) => { const L = [], s = max(1, r / 7); for (let u = -r; u <= r; u += s) for (let v = -r; v <= r; v += s) if (u * u + v * v <= r * r) { const q = get(a + u, b + v); if (q) L.push(q); } return L; };
  // skin: cheeks and forehead. The brighter half of the places, so that a side in shadow does not count, and of each place the middle, without shine and spots
  const spots = [50, 280, 205, 425, 117, 346, 151, 108, 337].map(i => mean(part(byLight(disc(at2(i), W * .035)), .3, .7))).filter(Boolean), skin = spots.length ? mean(part(byLight(spots), .4, .95)) : null;
  // eyes: the ring of the iris between pupil and dark rim, below the shadow of the lid; and the brighter part of the white
  const ring = [], white = []; let big = 0; for (const [m, L] of EYES) { const o = at2(m), r = [1, 2, 3, 4].reduce((s, q) => s + D(o, at2(m + q)), 0) / 4, P = L.map(at2), open = D(P[4], P[12]) / r; big = max(big, r); if (r < 2.5 || open < .75) continue; const s = max(.5, r / 14); for (let v = -r * 1.1; v <= r * 1.6; v += s) for (let u = -r * 3; u <= r * 3; u += s) { const d = hypot(u, v) / r; if (d < .42 || (d > .86 && d < 1.2) || !inside(P, o[0] + u, o[1] + v)) continue; const q = get(o[0] + u, o[1] + v); if (!q) continue; if (d <= .86) { if (v > -r * .15) ring.push(q); } else white.push(q); } }
  const iris = ring.length > 12 ? mean(part(byLight(ring), .25, .8)) : null, bright = white.length > 12 ? mean(part(byLight(white), .6, .95)) : null;
  const hair = skin && scalp?.length ? hairAt(get, at2(10), at2(152), scalp.map(([a, b]) => [(a - box[0]) * k, (b - box[1]) * k]), skin) : null;
  return { skin, white: bright, iris, hair, eye: big / k };
}
