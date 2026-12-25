// Controls for hands, nails and teeth. They are used by the Body, Makeup, Pose and Face tabs.
import { el } from './el.js';
import { NAIL } from '../nails.js';
import { expand } from '../face.js';
const pm = v => (Math.abs(v) < .005 ? '' : v > 0 ? '+' : '−') + Math.abs(v * 100).toFixed(0) + '%';
export const handRows = ed => [ed.h('Hands'), ed.s('Hand size', 'scale', 'hands', -1, 1, pm), ed.s('Finger length', 'scale', 'fingers', -1, 1, pm), ed.s('Finger thickness', 'hand', 'thick', -1, 1, pm), ed.s('Finger joints', 'hand', 'joints', -1, 1, pm), ed.s('Knuckles', 'hand', 'knuckles', 0, 2), ed.s('Tendons', 'hand', 'tendons', 0, 2), el('p', { class: 'note' }, 'Tendons show when the fingers stretch, knuckles in a fist. Try both under Pose.')];
// how far a nail reaches beyond the finger, in millimetres
const mm = v => ((-.05 + 1.35 * v ** 1.35) * 10).toFixed(0).replace('-', '−') + ' mm';
export const nailRows = ed => [ed.h('Nails'), ed.s('Nail length', 'nails', 'length', 0, 1, mm), ed.choice('Nail shape', Object.entries(NAIL), () => ed.lab.r.nails.form, v => ed.edit(r => r.nails.form = v))];
export function teethRows(ed) {
  const face = ed.lab.human.face; let on = false; const show = v => { on = v; face.show = v ? expand({ lipCornerPuller_L: .9, lipCornerPuller_R: .9, upperLipRaiser_L: .55, upperLipRaiser_R: .55, lowerLipDepressor_L: .75, lowerLipDepressor_R: .75, lipStretcher_L: .3, lipStretcher_R: .3 }) : null; ed.live(); };
  ed.tabHooks.push(t => { if (t !== 'Face' && on) show(false); });
  return [ed.h('Teeth'), ed.choice('Teeth', [[false, 'As they are'], [true, 'Show them']], () => on, show), ed.s('Tooth size', 'teeth', 'size', -1, 1, pm), ed.s('Tooth length', 'teeth', 'long', -1, 1, pm), ed.s('Gap in front', 'teeth', 'gap', 0, 1), ed.s('Crooked', 'teeth', 'crooked', 0, 1), ed.s('Whiteness', 'teeth', 'white', 0, 1)];
}
// every finger by itself, on top of the chosen pose: left of the middle it stretches, right of it it bends
export const fingerRows = (ed, side) => ['Index', 'Middle', 'Ring', 'Little', 'Thumb'].map((n, i) => ed.slider(`${n} finger`.replace('Thumb finger', 'Thumb'), -1, 1, .01, () => ed.lab.r.fingers[side][i], (r, v) => { const a = [...r.fingers[side]]; a[i] = Math.abs(v) < .02 ? 0 : Math.round(v * 100) / 100; r.fingers = { ...r.fingers, [side]: a }; }, v => Math.abs(v) < .02 ? 'as posed' : pm(v)));
