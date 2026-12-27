// Where a body's weight sits: seventeen segments that hang on the joints of the rig, each with its share of the mass, its centre and how it resists turning
// (de Leva 1996, Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters; women and men). Used to solve movements in Node and to work out efforts on the page.
// name, joint it moves with, where it begins and ends, share of the mass, centre along it, radii of gyration across and along (as parts of its length)
const W = { head: [.0668, .4841, .32, .26], trunk: [.4257, .4964, .345, .32], ua: [.0255, .5754, .269, .148], fa: [.0138, .4559, .259, .094], ha: [.0056, .7474, .48, .34], th: [.1478, .3612, .367, .162], sh: [.0481, .4416, .269, .093], ft: [.0129, .45, .27, .13] };
const M = { head: [.0694, .5002, .31, .26], trunk: [.4346, .4486, .34, .19], ua: [.0271, .5772, .278, .158], fa: [.0162, .4574, .270, .121], ha: [.0061, .79, .58, .40], th: [.1416, .4095, .329, .149], sh: [.0433, .4459, .252, .103], ft: [.0137, .45, .25, .12] };
export const SEGMENTS = ['pelvis', 'belly', 'chest', 'neck', 'head', ...['l', 'r'].flatMap(s => ['ua', 'fa', 'ha', 'th', 'sh', 'ft'].map(n => s + n))];
export class Mass {
  // f: 0 a man, 1 a woman; anything between is a mixture. The rig must know the person's proportions (p: 204 parameters, the pose in it is ignored)
  constructor(rig, p, f = .5) {
    this.rig = rig; const keep = rig.param.slice(), z = Float32Array.from(p); z.fill(0, 0, 136); rig.fk(z); const J = rig.J, { t, q, s } = rig, at = n => [0, 1, 2].map(c => t[J[n] * 3 + c]), mix = n => W[n].map((v, i) => v * f + M[n][i] * (1 - f)), S = this.seg = [];
    const put = (name, joint, a, b, m, c, kt, kl) => { const A = at(a), B = typeof b === 'string' ? at(b) : A.map((v, i) => v + b[i]), d = B.map((v, i) => v - A[i]), L = Math.hypot(...d), u = d.map(v => v / L), j = J[joint], Q = [q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], back = v => turn([-Q[0], -Q[1], -Q[2], Q[3]], v).map(x => x / s[j]); S.push({ name, j, m, L, com: back(A.map((v, i) => v + d[i] * c - t[j * 3 + i])), axis: back(u).map(x => x * s[j]), it: (kt * L) ** 2, il: (kl * L) ** 2, from: J[a] }); };
    const tr = mix('trunk'), hd = mix('head');       // the trunk in three: pelvis, belly, chest with the shoulders
    put('pelvis', 'root', 'root', 'c_spine1', tr[0] * .30, .35, .55, .60); put('belly', 'c_spine1', 'c_spine1', 'c_spine2', tr[0] * .33, .55, .62, .62); put('chest', 'c_spine3', 'c_spine2', 'c_neck', tr[0] * .37, .52, .42, .42);
    put('neck', 'c_neck', 'c_neck', 'c_head', .012, .5, .3, .4); put('head', 'c_head', 'c_head', 'c_head_null', hd[0] - .012, .52, .34, .3);
    for (const e of 'lr') { const k = (n, ...a) => { const [m, c, kt, kl] = mix(n); put(e + n, ...a.map(x => typeof x === 'string' ? e + '_' + x : x), m, c, kt, kl); }; k('ua', 'uparm', 'uparm', 'lowarm'); k('fa', 'lowarm', 'lowarm', 'wrist'); k('ha', 'wrist', 'wrist', 'middle1'); k('th', 'upleg', 'upleg', 'lowleg'); k('sh', 'lowleg', 'lowleg', 'foot'); k('ft', 'transversetarsal', 'foot', 'ball'); }
    const sum = S.reduce((a, g) => a + g.m, 0); for (const g of S) g.m /= sum; this.n = S.length; this.com = new Float64Array(this.n * 3); this.leg = Math.hypot(...at('l_upleg').map((v, i) => v - at('l_lowleg')[i])) + Math.hypot(...at('l_lowleg').map((v, i) => v - at('l_foot')[i])); rig.fk(keep); this.by = Object.fromEntries(S.map((g, i) => [g.name, i]));
  }
  // centres of all segments in the pose the rig is in; returns the centre of the whole body
  place(out = this.com) { const { t, q, s } = this.rig, all = [0, 0, 0]; this.seg.forEach((g, i) => { const j = g.j, v = turn([q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], g.com); for (let c = 0; c < 3; c++) { const x = t[j * 3 + c] + v[c] * s[j]; out[i * 3 + c] = x; all[c] += g.m * x; } }); return all; }
}
export const turn = ([x, y, z, w], v) => { const a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2]; return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)]; };
