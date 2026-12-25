// Optional v1 recipe fields. Keep physics settings independent of mesh and wardrobe cache keys.
export const fabrics = {
  silk:   { stretch: .73, bend: .07, drag: .045, weight: .52, rough: .43 },
  cotton: { stretch: .84, bend: .24, drag: .09, weight: 1, rough: .86 },
  wool:   { stretch: .6, bend: .42, drag: .15, weight: 1.3, rough: .96 },
  denim:  { stretch: .96, bend: .62, drag: .14, weight: 1.65, rough: .79 }
};
export const cut = { ease: 0, length: 0, flare: 0, pleats: 0, sleeve: 0, fabric: 'auto' };
export const studio = {
  gaze: 'cam', strokes: [], cuts: {},
  physics: { cloth: 'live', wind: 0, direction: 0, gravity: 1, stiffness: 1, damping: 1, friction: .28, bend: .25 },
  makeup: { lips: 0, gloss: 0, shadow: 0, liner: 0, blush: 0, highlight: 0,
    lipColor: '#a32f43', cheekColor: '#d65553', lidColor: '#633c54', lineColor: '#24191a' }
};
export const regions = ['head', 'body', 'arms', 'feet', 'tee', 'sweater', 'tank', 'dress', 'jeans', 'chinos', 'shorts', 'denim', 'skirt'];
export const MAX_STROKES = 128;
export function readStudio(o, r, num, hex) {
  if (['cam','eyes','head','mug','free'].includes(r.gaze)) o.gaze = r.gaze;
  for (const [key, value] of Object.entries(studio.makeup)) {
    const v = r.makeup?.[key];
    o.makeup[key] = typeof value === 'string' ? hex(v, value) : num(v, 0, 1, value);
  }
  const limits = { wind:[0,1], direction:[-180,180], gravity:[0,2], stiffness:[.25,2], damping:[.3,2], friction:[0,1], bend:[0,1] };
  for (const k in limits) o.physics[k] = num(r.physics?.[k], ...limits[k], studio.physics[k]);
  if (['off','live','fine'].includes(r.physics?.cloth)) o.physics.cloth = r.physics.cloth;
  for (const id of regions.slice(4)) {
    const x = r.cuts?.[id];
    if (!x || typeof x !== 'object') continue;
    const v = o.cuts[id] = { ...cut };
    if (Object.hasOwn(fabrics, x.fabric) && typeof x.fabric === 'string') v.fabric = x.fabric;
    for (const k of ['ease','length','flare','sleeve','pleats']) v[k] = num(x[k], k==='pleats'?0:-1, 1, 0);
  }
  // [part, anchor vertex, radius cm, dx, dy, dz, mirror]. No arbitrary vertices or buffers on import.
  if (Array.isArray(r.strokes)) for (const s of r.strokes.slice(0, MAX_STROKES)) {
    if (!Array.isArray(s) || !regions.includes(s[0]) || !Number.isInteger(s[1]) || s[1]<0 || s[1]>=65536) continue;
    const radius = num(s[2], .25, 20, 2);
    o.strokes.push([s[0], s[1], radius, ...[3,4,5].map(i => num(s[i], -radius*.6, radius*.6, 0)), !!s[6]]);
  }
}
export function breeze(p, t) {
  const angle = p.direction * Math.PI / 180;
  const force = p.wind * (1 + .26 * Math.sin(t*3.2) + .12 * Math.sin(t*7.3));
  return [Math.cos(angle)*force, Math.sin(angle)*force];
}
