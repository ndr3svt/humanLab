// The Makeup tab: whole looks to start from, and every product on its own.
import { MAKEUP, LOOKS } from '../makeup.js';
import { nailRows } from './hands.js';
export function makeupPane(ed) {
  const m = () => ed.lab.r.makeup, S = (n, k) => ed.slider(n, 0, 1, .01, () => m()[k], (r, v) => r.makeup[k] = Math.round(v * 100) / 100), C = (n, k, sw) => ed.colour(n, () => m()[k], (r, v) => r.makeup[k] = v, sw), full = k => ({ ...MAKEUP, ...LOOKS[k][1] }), same = k => { const f = full(k); return Object.keys(f).every(q => f[q] === m()[q]); };
  return [ed.choice('Look', Object.entries(LOOKS).map(([k, v]) => [k, v[0]]), () => Object.keys(LOOKS).find(same) || '', k => ed.edit(r => r.makeup = full(k))),
    ed.h('Skin'), S('Foundation', 'base'), S('Blush', 'blush'), ed.when(() => m().blush > 0, C('Blush colour', 'blushColor', ['#d47c6e', '#d0685f', '#e0567a', '#c96f4e', '#a4485a'])), S('Contour', 'contour'), S('Highlight', 'light'),
    ed.h('Eyes'), S('Eyeshadow', 'shadow'), ed.when(() => m().shadow > 0, C('Lid', 'shadowColor', ['#b98a74', '#b5683a', '#5b5350', '#2f63b5', '#6f8a5c']), C('Crease', 'shadowDeep', ['#6d4a3e', '#5a2a18', '#1a1716', '#1b2f66', '#33422a']), S('Shimmer', 'shimmer')), S('Liner', 'liner'), ed.when(() => m().liner > 0, S('Wing', 'wing')), S('Kohl', 'kohl'), ed.when(() => m().liner > 0 || m().kohl > 0, C('Liner colour', 'linerColor', ['#15110f', '#3a2014', '#1b2f66', '#e4e2dc'])), S('Mascara', 'mascara'),
    ed.h('Lips'), S('Lipstick', 'lip'), ed.when(() => m().lip > 0, C('Lip colour', 'lipColor', ['#a9524e', '#a3121e', '#a8766a', '#c22a63', '#5a1a2a']), S('Gloss', 'gloss')),
    ...nailRows(ed), S('Varnish', 'nails'), ed.when(() => m().nails > 0, C('Nail colour', 'nailColor', ['#d9a79b', '#8e0f1a', '#1d1a1b', '#2f63b5', '#e4e2dc']), S('Shine', 'nailGloss'))];
}
