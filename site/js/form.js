// What makes a body a woman's beyond its girths. The space of scanned bodies knows a direction from men to women, and most of the difference is in there: hips, waist, bust, seat. What it hardly knows is how
// shoulders and arms are built: along that direction an upper arm gets thinner by about 1 %, and between measured women and men it is 15 % (ANSUR II, see README; tools/body.mjs has the tape). So these are
// drawn here, as one smooth field over the skin in the model's own pose: whatever lies at a place moves the same way, whether it belongs to the head, the arms or the trunk, and no seam opens.
//  soft: 0 as scanned, 1 a woman's arms, shoulders, ribs and waist; bust: how much fuller than the scans have it, 1 adds 1.3 cm to the girth; face: 1 a woman's features, see features()
// Lengths in centimetres of the average body. Nothing here touches the DOM
const { min, max, abs, hypot, exp } = Math, S = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, bell = (x, s) => exp(-((x / s) ** 2));
export const FORM = { soft: 0, bust: 0, face: 0 };
// how far the measures that sliders speak of change with it, in cm: [soft, bust, face] (tools/body.mjs measures the girths; the face is a sum, pipeline/measures.py says between which places)
export const GIRTH = { shoulders: [-2, 0, 0], chest: [-3.6, 1.3, 0], waist: [-6.2, 0, 0], hips: [-2.2, 0, 0], thigh: [-.8, 0, 0], arms: [-3.6, 0, 0], jawWidth: [0, 0, -.11], chinWidth: [0, 0, -.48], chinOut: [0, 0, .11], noseWidth: [0, 0, -.09], noseBridge: [0, 0, -.24], eyeHeight: [0, 0, .06], eyeWidth: [0, 0, .04], eyeTilt: [0, 0, .07], lipOut: [0, 0, .12], browHeight: [0, 0, .06], browRidge: [0, 0, -.24], foreheadHeight: [0, 0, .49] };
export const beyond = (n, f) => { const g = GIRTH[n]; return g && f ? g[0] * f.soft + g[1] * f.bust + g[2] * f.face : 0; };
const SHOULDER = [17.6, 141.9, -3.2], ELBOW = [34.8, 122.9, -1.9], WRIST = [54, 111.3, 13.2];
// how high the edge of the jaw lies on the average head, from the chin (z 12) back to the ear (z 3): the neck is what is below it
const JAW = [[3, 158], [4.5, 155.6], [6, 153.3], [8, 153], [10, 152.3], [12, 151.3], [14, 150.8]], jaw = z => { if (z <= 3) return 158; for (let i = 1; i < JAW.length; i++) if (z < JAW[i][0]) { const [a, b] = JAW[i - 1], [c, d] = JAW[i]; return b + (d - b) * (z - a) / (c - a); } return 150.8; };
// along a bone: how far, 0 to 1 and beyond, and the way from the point to its axis
const bone = (A, B) => { const u = [0, 1, 2].map(i => B[i] - A[i]), l = hypot(...u), e = u.map(v => v / l); return (x, y, z, o) => { const s = (x - A[0]) * e[0] + (y - A[1]) * e[1] + (z - A[2]) * e[2], c = min(l, max(0, s)); o[0] = A[0] + e[0] * c - x; o[1] = A[1] + e[1] * c - y; o[2] = A[2] + e[2] * c - z; return s / l; }; };
const upper = bone(SHOULDER, ELBOW), fore = bone(ELBOW, WRIST), o = [0, 0, 0];
// B: positions of one part of the skin in the pose of the model, changed in place. Q: the same places on the average head, where B is a head: there each place knows whether it is neck or jaw
export function shape(B, { soft = 0, bust = 0 } = {}, Q = B, top = 158) {
  if (!soft && !bust) return; for (let i = 0; i < B.length; i += 3) {
    const y = B[i + 1]; if (y > top || y < 40) continue; const sg = B[i] < 0 ? -1 : 1, x = abs(B[i]), z = B[i + 2]; let dx = 0, dy = 0, dz = 0;
    if (soft) {
      // arms: thinner all the way, the wrist as it is
      const arm = S(13.5, 19, x + .35 * (y - 139)) * S(95, 104, y); if (arm > 0) { const t = upper(x, y, z, o), w = .12 * arm * S(-.05, .42, t) * S(1.1, .9, t); dx += o[0] * w; dy += o[1] * w; dz += o[2] * w; if (x > 30) { const t = fore(x, y, z, o), w = .03 * arm * S(-.1, .12, t) * S(.8, .5, t) * S(30, 36, x); dx += o[0] * w; dy += o[1] * w; dz += o[2] * w; } }
      // the ball of the shoulder: smaller, and a little lower
      const r = hypot(x - SHOULDER[0], y - SHOULDER[1], z - SHOULDER[2]); if (r < 15) { const w = .10 * S(14, 3, r) * S(9, 16, x); dx += (SHOULDER[0] - x) * w; dy += (SHOULDER[1] - y) * w - 1.15 * S(15, 4, r) * S(137, 147, y) * S(7, 13, x); dz += (SHOULDER[2] - z) * w; }
      // from the neck down to the shoulder the line falls, instead of standing on a muscle
      if (y > 138) { const w = .8 * S(3.8, 8, x) * S(20, 11, x) * S(138, 143.5, y) * S(155, 148, y) * S(9, 2, z) * 1.15; dy -= w; dz += .25 * w * S(0, -5, z); }
      // the neck itself is thinner on the scans of women than on women: round it out where it is thinnest, and leave its foot slender
      if (y > 143 && x < 9) { const c = (y - 147) * .4 - .5, w = bell(y - 151.5, 4.2) * S(9, 6.5, hypot(x, z - c)) * S(.3, 2.2, jaw(Q[i + 2]) - Q[i + 1]); dx += .09 * x * w; dz += .09 * (z - c) * w; }
      // ribs and the broad muscle of the back, then the waist
      if (y > 110 && x < 22) { const w = S(113, 122, y) * S(146, 136, y) * S(22, 15, x); dx -= .055 * x * w * S(4, 10, x); dz -= .07 * (z + 1) * w * S(0, -6, z); } if (x < 23) { const w = .05 * bell(y - 110.5, 6.5) * S(22, 17, x); dx -= x * w; dz -= (z - .5) * .55 * w; }
      // between waist and hips the scans spread out at once; on people that takes a hand's breadth. And the hips themselves are 5 % narrower for what such a body weighs
      if (x < 26) { const in_ = S(26, 20, x), w = bell(y - 102.5, 6.2) * in_, v = bell(y - 88, 10) * in_; dx -= x * (.065 * w + .03 * v) * S(1, 7, x); dz -= (z + 1) * (.05 * w + .015 * v); }
      // the seat rounder and a little higher, the knee smaller
      { const w = .7 * bell(x - 7.5, 6.5) * bell(y - 91.5, 7.5) * S(-3, -9, z); dz -= w; dy += .35 * w; } if (y < 66) { const w = .04 * bell(y - 49, 7); dx += (13.2 - x) * w; dz += (-1 - z) * w; }
      dx *= soft; dy *= soft; dz *= soft;
    }
    // the bust: its weight hangs, so it is fuller below the middle than above it
    if (bust && z > 3 && y > 105 && y < 142) { const q = y - 121.8, w = 1.9 * bust * bell(x - 8, 5.3) * bell(q, q > 0 ? 7 : 4.6) * S(3, 8, z); dz += w; dx += .28 * w * S(6, 12, x); dy -= .22 * w; }
    B[i] += sg * dx; B[i + 1] += dy; B[i + 2] += dz;
  }
}
// A woman's face beside a man's with the same features: a steeper, rounder forehead, hardly a ridge at the brows, brows that lie a little higher and eyes less deep, fuller cheeks under them, a lower bridge of the nose
// with the tip turned up, a narrower jaw without corners and a smaller chin. These are the places and directions in which the faces of 2,446 and 342 measured adults differ (see README); how far, tools/faces.mjs
// says. Soft bumps on the average head, so they stay with their place on every face: middle, reach sideways, up and to the front, way; in cm. Both halves get the same
const WAY = [
  [0, 169.6, 11.4, 4.2, 2.1, 4, 0, 0, .34], [3.6, 169, 10, 2.5, 2.2, 4, 0, 0, .16],                                                                                   // forehead
  [2.6, 165.2, 12.2, 2.2, .95, 3, 0, .05, -.24], [4.9, 164.9, 10.6, 1.3, 1, 3, -.06, .08, -.14], [0, 165, 13.2, 1.2, 1.1, 3, 0, 0, -.1],                               // ridge
  [4.4, 165.6, 11, 1.9, 1, 3, 0, .2, 0], [2.2, 165.2, 12.2, 1.2, .9, 3, 0, .08, 0],                                                                                    // brows
  [3.1, 162.5, 12, 2.3, 1.7, 3, 0, 0, .1], [3.1, 163.1, 11.9, 1.5, .45, 2, 0, .07, 0], [3.1, 161.7, 11.7, 1.5, .45, 2, 0, -.03, 0], [4.6, 162.4, 10.8, .8, .7, 2, .05, .08, 0],   // eyes
  [0, 161.6, 13.9, 1, 1.3, 2, 0, 0, -.2], [0, 163.2, 13.1, .9, .8, 2, 0, 0, -.06], [0, 159, 15.3, 1.2, 1, 2, 0, .12, -.06], [.9, 161, 13.2, .6, 1.6, 1.5, -.05, 0, 0], [1.7, 158.4, 13.3, .7, .8, 1.2, -.07, .04, 0],   // nose
  [0, 157, 14.1, 1.8, .7, 2, 0, 0, -.06], [0, 156.2, 14.2, 1.6, .42, 1.5, 0, 0, .06], [0, 154.9, 14.1, 1.5, .5, 1.5, 0, 0, .07], [2.4, 155.5, 12.4, .6, .5, 1.5, 0, .05, 0],   // lips
  [2.2, 151.8, 12.2, 1.5, 1.6, 2.5, -.3, .03, 0], [0, 151, 12.8, 2.4, 1.2, 2.5, 0, 0, -.04],                                                                        // chin
  [5.5, 153.4, 6, 1.9, 2, 3, -.1, .2, 0], [4.3, 152.4, 9.6, 1.6, 1.5, 2.5, -.16, .1, 0],                                                                             // jaw
  [4.4, 159.8, 11.2, 1.9, 1.5, 2.5, .04, .05, .2], [5.2, 156.8, 9.4, 1.6, 1.6, 2.5, .12, 0, .14], [3.4, 156.2, 11.7, 1.2, 1.5, 2, .02, 0, .1],                         // cheeks
  [6.9, 165.3, 6, 1, 2.4, 3, .12, 0, .05]                                                                                                                             // temples
];
// Q: the average head, x y z each. What of it moves, and where to
export function features(Q, way = WAY) { const F = new Float32Array(Q.length); for (let i = 0; i < Q.length; i += 3) { const y = Q[i + 1], z = Q[i + 2]; if (y < 146 || z < -2) continue; for (const [a, b, c, u, v, w, dx, dy, dz] of way) for (const sg of a ? [1, -1] : [1]) { const q = ((Q[i] - a * sg) / u) ** 2 + ((y - b) / v) ** 2 + ((z - c) / w) ** 2; if (q > 9) continue; const k = exp(-q); F[i] += sg * dx * k; F[i + 1] += dy * k; F[i + 2] += dz * k; } } return F; }
