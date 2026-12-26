// From colours in a photo to the numbers of the recipe. The rule is the same for skin, eyes and hair: choose what looks here, in studio light, as it looks there.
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
// Hair lies in its own shade: what shows is about half of its colour, of light hair only a quarter. A dark tone without any warmth is shine on black hair, combed back tightly
// for example; grey hair is much lighter than that
export function hair(c) { if (!c.hair) return null; const E = exposure(c), m = c.hair.map(v => v / E), shine = clamp((1.7 - m[0] / max(m[2], .001)) / .5, 0, 1) * clamp((.13 - lum(m)) / .06, 0, 1); return hex(m.map(v => { const y = clamp((v - .004) * (1 - .7 * shine), .001, .125); return y * (1.8 + 30 * y); })); }
