// Everything a person can wear. 'cut' pieces are sewn from patterns and simulated (cloth/), 'fit' pieces are drawn on the skin (wear.js). What fits tightly has both: it is sewn, and where
// something else covers most of it (snug) it is only drawn.
import { shoeMaterial } from './cloth.js';
export const TOP = {
  bare: { label: 'None' }, sports: { label: 'Sports top', cut: 'sportsknit', snug: 'sports' }, fitted: { label: 'Fitted tank', cut: 'fittedknit', snug: 'fitted' }, long: { label: 'Base layer', cut: 'baseknit', snug: 'long' }, swim: { label: 'Swimsuit', fit: 'swim', one: true },
  tee: { label: 'T-shirt', cut: 'tee' }, tank: { label: 'Loose tank', cut: 'tank' }, crop: { label: 'Cropped tee', cut: 'crop' }, longsleeve: { label: 'Long sleeve', cut: 'longsleeve' }, blouse: { label: 'Blouse', cut: 'blouse' }, sweater: { label: 'Sweater', cut: 'sweater', spread: 1 }, hoodie: { label: 'Hoodie', cut: 'hoodie', spread: 1.2 },
  dress: { label: 'Dress', cut: 'dress', one: true, open: true, spread: 1.6 }, shift: { label: 'Shift dress', cut: 'shift', one: true, open: true, spread: 1.6 } };
export const BOTTOM = {
  none: { label: 'None' }, cycling: { label: 'Cycling shorts', cut: 'cyclingknit', snug: 'cycling' }, leggings: { label: 'Leggings', cut: 'leggingsknit', snug: 'leggings' }, shorts: { label: 'Shorts', cut: 'shorts' }, denim: { label: 'Denim shorts', cut: 'denim' },
  jeans: { label: 'Jeans', cut: 'jeans', long: true }, chinos: { label: 'Chinos', cut: 'chinos', long: true }, wide: { label: 'Wide trousers', cut: 'wide', long: true }, skirt: { label: 'Skirt', cut: 'skirt', open: true, spread: 1.4 }, circle: { label: 'Circle skirt', cut: 'circle', open: true, spread: 2.4 }, gathered: { label: 'Gathered skirt', cut: 'gathered', full: true, open: true, spread: 2.4 } };
export const OUTER = { none: { label: 'None' }, cardigan: { label: 'Cardigan', cut: 'cardigan', dye: '#b9a98a', spread: 4 }, zip: { label: 'Zip hoodie', cut: 'zip', dye: '#4d5a4c', spread: 4.6 }, jacket: { label: 'Denim jacket', cut: 'jacket', dye: '#3a5478', spread: 5 }, coat: { label: 'Wool coat', cut: 'coat', dye: '#8a6f4e', spread: 8, open: true } };
export const FEET = { bare: { label: 'Barefoot' }, socks: { label: 'Socks', sock: 17 }, trainers: { label: 'Trainers', file: 'shoes', mat: shoeMaterial, sole: 2.12 } };
export const UNDER = { briefs: 'Briefs', trunks: 'Trunks' };
// What a person really wears once the pieces are put together. The recipe keeps every choice, so trousers come back when the
// dress comes off. bare: a flat chest may be uncovered and is shown as it is. Everybody else without a top gets a plain one, drawn on the skin like the painted sports wear, and keeps skin and light as they are.
// The editor and the human both go by this.
// A face that comes from a photo may be that of a real person: such a person always stays dressed.
const COVER = { bare: 'tee', sports: 'tee', swim: 'tee' };
export const covers = (slot, k) => slot === 'top' ? !COVER[k] : k !== 'none';
const drawn = I => I.snug ? { ...I, cut: undefined, fit: I.snug } : I;
export const plainTop = sex => sex === 'f' ? 'sports' : 'fitted';
// paint: tight pieces that could not be sewn well for this body ('top', 'bottom'): these are drawn on the skin instead
export function outfit(c, sex, bare, paint) {
  const top = c.photo && COVER[c.top] ? COVER[c.top] : c.top, plain = top === 'bare' && !bare, tI = paint?.includes('top') ? drawn(TOP[top]) : TOP[top], dress = !!(tI.one && tI.cut), bottom = dress && BOTTOM[c.bottom].cut && !BOTTOM[c.bottom].snug ? 'none' : c.photo && c.bottom === 'none' && !dress ? 'jeans' : c.bottom, bI = dress || paint?.includes('bottom') ? drawn(BOTTOM[bottom]) : BOTTOM[bottom], under = UNDER[c.under] ? c.under : sex === 'f' ? 'briefs' : 'trunks', swim = top === 'swim', over = !!bI.fit;
  return { T: plain ? { ...tI, fit: plainTop(sex) } : tI, B: bI, top, plain, bottom, outer: OUTER[c.outer] && c.outerOn !== false ? c.outer : 'none', feet: c.feet, under, dress, swim, over, cut: over ? bI.fit : swim ? 'swim' : under, pattern: !!tI.cut, underSeen: !swim && !over && (!!bI.open || bottom === 'none') };
}
// everything that decides how the clothes are cut and sewn; colours and prints are not among it
export const sewn = c => JSON.stringify([c.feet, c.under, c.tuck, c.outerOn !== false, ...['top', 'bottom', 'outer'].map(s => [c[s], c[s + 'Cut'], c[s + 'Moves'], c[s + 'Acts'], c[s + 'Fabric'], Object.entries(c[s + 'Parts'] || {}).filter(([, v]) => v.f).map(([k, v]) => k + v.f)])]);
