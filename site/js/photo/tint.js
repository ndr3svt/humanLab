// From colours in a photo to the numbers of the recipe. The rule for skin and eyes: choose what looks here, in studio light, as it looks there.
// The tables say how our renderer shows each value (tools/marks.mjs measures them). All colours in linear light.
const { min, max, log, exp, abs, round } = Math, lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722, clamp = (x, a, b) => min(b, max(a, x));
export const hex = c => '#' + c.map(v => { v = clamp(v, 0, 1); return round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0'); }).join('');
// melanin, and the cheek it makes
const SKIN = [[.3, .856, .611, .546], [.5, .839, .589, .506], [.75, .816, .561, .457], [1.05, .788, .527, .400], [1.5, .745, .475, .324], [2, .693, .418, .252], [2.7, .616, .340, .176], [3.5, .528, .262, .119], [4.5, .422, .186, .079], [5.6, .321, .130, .058], [7, .223, .088, .048], [8.5, .153, .065, .043], [10, .108, .054, .042]].map(([t, ...c]) => [log(t), log(lum(c)), log(c[0] / c[1]), log(c[1] / c[2])]);
// How bright the photo was taken: the white of the eye is about equally bright in everyone. It lies in the shade of the lids, so it only counts in part
export const exposure = c => c.white ? clamp((lum(c.white) / .44) ** .4, .7, 1.35) : 1;
// Melanin darkens the skin and turns it from rose to brown. Each sign has its own doubts: brightness hangs on the exposure, red on the blood in the cheeks, and both hues on the
// colour of the light, which moves them together. Looked for is the melanin that explains all three best, with a slight pull towards what is common
export function tone(c) {
  const s = c.skin.map(v => max(v, .003)), Y = log(lum(s) / exposure(c)), a = log(s[0] / s[1]), b = log(s[1] / s[2]), cast = .11 ** 2, u = .13 ** 2 + cast, v = .10 ** 2 + cast, det = u * v - cast * cast; let best = 1e9, at = 0;
  for (let i = 1; i < SKIN.length; i++) for (let k = 0; k < 24; k++) { const f = k / 24, [t, y, p, q] = SKIN[i].map((x, j) => SKIN[i - 1][j] + (x - SKIN[i - 1][j]) * f), da = a - p, db = b - q, e = ((Y - y) / .26) ** 2 + (v * da * da - 2 * cast * da * db + u * db * db) / det + ((t - log(1.4)) / 1.1) ** 2; if (e < best) { best = e; at = t; } } return round(exp(at) * 100) / 100;
}
// An iris shows three quarters outer and a quarter inner ring, darker than their colour, under a thin veil of reflections
export function irises(c) { const E = exposure(c), m = c.iris.map(v => max(.004, (v / E - .012) / .58)), blue = clamp((m[2] / m[0] - .3) / .5, 0, 1), y = lum(m), inner = [0, 1, 2].map(i => m[i] * [1.22, 1.15, 1.05][i] * (1 - blue) + y * [1.4, .98, .45][i] * blue); return [hex(m.map((v, i) => max(.003, (v - .25 * inner[i]) / .75))), hex(inner)]; }
// Hair is taken as it shows, its brighter half: that is what we call its colour. The white of the eye tells the colour of the light. Dark hair that looks grey is shine on black
// or brown hair, since hair never reflects more blue than red by itself: the grey part is taken off. Really grey hair is much lighter than that
export function hair(c) {
  if (!c.hair) return null; const E = exposure(c), cast = c.white ? clamp(c.white[0] / max(c.white[2], .01) / 1.3, .7, 2.4) ** .35 : 1, h = [c.hair[0] / E / cast, c.hair[1] / E, c.hair[2] / E * cast], y = lum(h), dark = clamp((.17 - y) / .1, 0, 1), shine = clamp((h[2] - h[0] / 1.7) / (1 - 1 / 1.7), 0, min(...h) * .85) * dark, m = h.map(v => v - shine), Y = lum(m);
  // blue and violet only count if they are plain to see: then it is dye
  if (m[2] > m[0] ? m[2] < m[0] * 1.8 || Y < .05 : m[2] > m[1] && (m[2] < m[1] * 1.6 || Y < .02)) { m[0] = max(m[0], Y * 1.05); m[1] = min(m[1], Y); m[2] = m[1] * .92; }
  return hex(m.map(v => clamp(v, .004, .8)));
}
