// Everything a person can wear. 'mesh' pieces are simulated cloth, loaded when first worn; 'fit' pieces are drawn on the skin (wear.js).
// Add a piece here and it appears in the editor and in recipes.
import { teeMaterial, jeansMaterial, cottonMaterial, shoeMaterial } from './cloth.js';
export const TOP = {
  bare: { label: 'None' }, sports: { label: 'Sports top', fit: 'sports' }, fitted: { label: 'Fitted tank', fit: 'fitted' }, long: { label: 'Base layer', fit: 'long' }, swim: { label: 'Swimsuit', fit: 'swim', one: true },
  tee: { label: 'T-shirt', file: 'tee', mat: teeMaterial, sleeve: 'short', covers: true, spread: 0 }, tank: { label: 'Loose tank', file: 'tank', mat: teeMaterial, sleeve: 'none', covers: true, spread: 1 },
  sweater: { label: 'Sweater', file: 'sweater', mat: teeMaterial, opt: { knit: 3.6, ribbed: true }, sleeve: 'long', covers: true, spread: 1 }, dress: { label: 'Dress', file: 'dress', mat: teeMaterial, opt: { plain: true, sway: 1.8 }, sleeve: 'none', one: true, open: true, low: 97, spread: 3.2 } };
export const BOTTOM = {
  none: { label: 'None' }, cycling: { label: 'Cycling shorts', fit: 'cycling' }, leggings: { label: 'Leggings', fit: 'leggings' },
  shorts: { label: 'Shorts', file: 'shorts', mat: cottonMaterial }, denim: { label: 'Denim shorts', file: 'shorts', mat: jeansMaterial }, jeans: { label: 'Jeans', file: 'jeans', mat: jeansMaterial, long: true }, chinos: { label: 'Chinos', file: 'jeans', mat: cottonMaterial, long: true }, skirt: { label: 'Skirt', file: 'skirt', mat: cottonMaterial, opt: { skirt: true }, open: true, spread: 2.6 } };
export const FEET = { bare: { label: 'Barefoot' }, socks: { label: 'Socks', sock: 17 }, trainers: { label: 'Trainers', file: 'shoes', mat: shoeMaterial, sole: 2.12 } };
export const UNDER = { briefs: 'Briefs', trunks: 'Trunks' };
// What a person really wears once the pieces are put together. The recipe keeps every choice, so trousers come back when the
// dress comes off. bare: the chest may be uncovered. The editor and the human both go by this.
export function outfit(c, sex, bare) {
  const top = c.top === 'bare' && !bare ? 'sports' : c.top, tI = TOP[top], dress = !!(tI.one && tI.file), bottom = dress && BOTTOM[c.bottom].file ? 'none' : c.bottom, bI = BOTTOM[bottom], under = UNDER[c.under] ? c.under : sex === 'f' ? 'briefs' : 'trunks', swim = top === 'swim', over = !!bI.fit;
  return { top, bottom, feet: c.feet, under, dress, swim, over, cut: over ? bI.fit : swim ? 'swim' : under, pattern: !!tI.file, underSeen: !swim && !over && (!!bI.open || bottom === 'none') };
}
