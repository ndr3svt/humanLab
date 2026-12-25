// The Hair tab: style, colour and shape as sliders, and brushes for everything sliders are too coarse for.
import { el } from './el.js';
import { STYLES } from '../hair/groom.js';
import { HairBrush, BRUSHES } from '../hair/brush.js';
const COLOURS = ['#1c1614', '#3f2f24', '#5b4230', '#8a4526', '#a98a5a'], DYES = ['#c9a368', '#8a4526', '#6d2338', '#2f5f73', '#4a3a6b'];
export function hairPane(ed) {
  const { lab, rig } = ed, st = () => lab.r.hair.style, is = (...k) => () => k.includes(st()), not = (...k) => () => !k.includes(st()), H = (n, k, a, b) => ed.s(n, 'hair', k, a, b), b = ed.hairBrush = new HairBrush(lab, rig.el); let on = false;
  // a circle in the picture shows how much hair the brush takes
  const ring = el('div', { class: 'ring', hidden: true, 'aria-hidden': 'true' }); ed.$('#marks').after(ring);
  const follow = e => { if (!e || !b.tool || !b.hair) { ring.hidden = true; return; } const r = rig.el.getBoundingClientRect(), R = b.size * r.height / (2 * Math.tan(lab.stage.camera.fov * Math.PI / 360) * (b.live ? b.depth : lab.human.near || 90)); ring.hidden = false; ring.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${R * 2}px;height:${R * 2}px;margin:${-R}px 0 0 ${-R}px`; };
  const store = o => { const R = lab.r, old = structuredClone(R), s = st(), all = { ...R.hair.brush }; if (o && Object.keys(o).length) all[s] = { s: R.hair.seed, ...o }; else delete all[s]; R.hair.brush = all; lab.apply(old); ed.commit(); };
  const tool = { down: e => { if (!b.begin(e)) return false; follow(e); return true; }, move: e => { b.move(e); follow(e); }, up: e => { const o = b.end(); follow(e); if (o) store(o); }, cancel: () => b.end(false), hover: follow, leave: () => follow(null) };
  const set = () => { const now = on && !!b.tool && st() !== 'bald'; if (now === (rig.tool === tool)) return; if (now) { lab.human.actions.stop?.(); lab.human.motion.setMove(null, 0); rig.tool = tool; lab.still = true; } else { if (rig.tool === tool) rig.tool = null; lab.still = false; follow(null); } rig.el.style.cursor = now ? 'crosshair' : ''; };
  ed.tabHooks.push(t => { on = t === 'Hair'; if (!on && b.live) b.end(false); if (on || rig.tool === tool) set(); }); ed.sync.push(() => { if (on) set(); });
  const has = () => !!lab.r.hair.brush?.[st()];
  return [
    ed.choice('Style', [...Object.entries(STYLES).map(([k, v]) => [k, v.name]), ['bald', 'Shaved']], st, v => ed.edit(r => r.hair.style = v)), ed.colour('Colour', () => lab.r.hair.color, (r, v) => r.hair.color = v, COLOURS), H('Grey', 'grey', 0, 1), ed.when(not('bald', 'buzz'), H('Dark roots', 'roots', 0, 1)), ed.when(not('bald'), H('Gloss', 'gloss', 0, 2)),
    ed.when(not('bald'), ed.h('Brush'), ed.choice('Brush', BRUSHES, () => b.tool, k => { b.tool = k; ed.live(); }),
      ed.when(() => !!b.tool, ed.dial('Brush size', .8, 9, .1, () => b.size, v => b.size = v, v => v.toFixed(1) + ' cm'), ed.dial('Brush strength', .05, 1, .01, () => b.power, v => b.power = v),
        ed.when(() => b.tool === 'tint', dyes(ed, b)),
        ed.note(() => is('bun')() && !['tint', 'restore'].includes(b.tool) ? 'A bun keeps its shape. It can be tinted.' : is('pony')() && !['tint', 'restore'].includes(b.tool) ? 'The hair on the head is tied and keeps its shape. The brush reaches the tail.' : ({ comb: 'Drag over the hair, beside the head to turn the view.', puff: 'Lifts the hair off the head. With Alt it presses it down.', smooth: 'Brings neighbouring hairs back together.', cut: 'Draw the line to cut along. With Alt the hair grows back.', tint: 'Paints colour on. With Alt it takes it off again.', restore: 'Takes back what the brushes did here.' })[b.tool] || '')),
      ed.when(has, el('button', { class: 'wide', onclick: () => { store(null); ed.say('The hair is back as it was styled'); } }, 'Take back all brushing'))),
    ed.h('Shape'), ed.when(is('pony', 'bun'), H('Tie height', 'tie', 0, 1)), ed.when(not('bun', 'bald'), H('Length', 'length', .3, 1.6)), ed.when(not('bald'), H('Volume', 'volume', .2, 1.8), H('Density', 'density', .3, 1.3)), ed.when(not('bun', 'buzz', 'bald'), H('Curl', 'curl', 0, 1.5)), ed.when(not('buzz', 'bald'), H('Locks', 'clump', 0, 1.5), H('Flyaways', 'frizz', 0, 3)), H('Brows', 'brows', .3, 1.6),
    ed.when(is('bob', 'long', 'waves'), H('Off the face', 'front', 0, 1)), ed.when(is('swept', 'bob', 'long', 'waves'), ed.choice('Parting', [[1, 'Falls to left'], [-1, 'Falls to right']], () => lab.r.hair.side, v => ed.edit(r => r.hair.side = v))),
    ed.when(not('buzz', 'bald', 'bun'), ed.h('Movement'), H('Stiffness', 'stiff', .2, 5), H('Hold', 'hold', .1, 4), el('p', { class: 'note' }, 'Stiffness is the hair itself, hold is what keeps the style in place. Wind is in Clothes.'))];
}
// the colour on the brush is not part of the person until it is painted on
function dyes(ed, b) { const i = el('input', { type: 'color', id: 'hair-dye' }), row = el('div', { class: 'sw' }, ...DYES.map(c => el('button', { style: 'background:' + c, 'aria-label': 'Colour on the brush ' + c, onclick: () => { b.color = c; ed.live(); } })), i); i.oninput = () => { b.color = i.value; ed.live(); }; ed.sync.push(() => { i.value = b.color; row.querySelectorAll('button').forEach((x, k) => x.setAttribute('aria-pressed', DYES[k] === b.color)); }); return el('div', { class: 'row' }, el('label', { for: 'hair-dye' }, 'Colour on the brush'), row); }
