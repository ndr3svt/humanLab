// Fabrics as they are measured in a lab: weight (g/cm²), stretch along the length, across and on the bias (dyn/cm), stiffness
// against bending (dyn·cm), friction, thickness (cm) and how far the long threads give. The same table drives the simulation and the look (material.js).
export const FABRICS = {
  stretch: { name: 'Stretch jersey', rho: .021, warp: 1.5e4, weft: 1.1e4, bias: 8e3, bend: 9, mu: .9, thick: .07, damp: 2.6, give: [1.8, 1.9], tight: true },
  jersey: { name: 'Jersey', rho: .018, warp: 2.2e5, weft: 9e4, bias: 6e4, bend: 34, mu: .5, thick: .14, damp: 1.6, give: [1.04, 1.08], rib: true },
  cotton: { name: 'Poplin', rho: .013, warp: 1.2e6, weft: 1e6, bias: 6e4, bend: 90, mu: .45, thick: .10, damp: 1.2 },
  linen: { name: 'Linen', rho: .017, warp: 1.6e6, weft: 1.4e6, bias: 8e4, bend: 210, mu: .45, thick: .13, damp: 1.4 },
  twill: { name: 'Twill', rho: .025, warp: 2.2e6, weft: 1.8e6, bias: 1.6e5, bend: 330, mu: .5, thick: .17, damp: 1.6 },
  denim: { name: 'Denim', rho: .040, warp: 3.5e6, weft: 2.6e6, bias: 3.2e5, bend: 950, mu: .55, thick: .22, damp: 2 },
  wool: { name: 'Wool flannel', rho: .029, warp: 9e5, weft: 8e5, bias: 9e4, bend: 230, mu: .6, thick: .2, damp: 2 },
  fleece: { name: 'Sweatshirt', rho: .032, warp: 2.6e5, weft: 1.3e5, bias: 9e4, bend: 420, mu: .6, thick: .3, damp: 2.4, give: [1.04, 1.07], rib: true },
  knit: { name: 'Chunky knit', rho: .044, warp: 9e4, weft: 5e4, bias: 4e4, bend: 260, mu: .7, thick: .42, damp: 3, give: [1.08, 1.14], rib: true },
  cable: { name: 'Cable knit', rho: .052, warp: 1.1e5, weft: 6e4, bias: 5e4, bend: 420, mu: .7, thick: .5, damp: 3, give: [1.07, 1.12], rib: true },
  coating: { name: 'Wool coating', rho: .046, warp: 1.6e6, weft: 1.5e6, bias: 3e5, bend: 1700, mu: .6, thick: .34, damp: 2.4 },
  silk: { name: 'Silk satin', rho: .0085, warp: 1.1e6, weft: 9e5, bias: 2.2e4, bend: 14, mu: .22, thick: .06, damp: .9, satin: true },
  crepe: { name: 'Crêpe', rho: .014, warp: 6e5, weft: 5e5, bias: 2.4e4, bend: 30, mu: .35, thick: .09, damp: 1.1 },
  leather: { name: 'Leather', rho: .075, warp: 4e6, weft: 4e6, bias: 1.4e6, bend: 2600, mu: .5, thick: .2, damp: 3 },
};
export const FABRIC_IDS = Object.keys(FABRICS);
