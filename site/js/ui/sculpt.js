// The Sculpt tab: a brush on the skin, and a few points of the face and body that can be taken by hand.
import { el } from './el.js';
import { THREE } from '../gfx.js';
import { Sculpt, TOOLS, MARKS } from '../sculpt.js';
const AREAS = [['face', 'Face', 'portrait'], ['body', 'Body', 'full'], ['hands', 'Hands', 'hands'], ['feet', 'Feet', 'feet']];
export function sculptPane(ed) {
  const { lab, rig } = ed, h = lab.human; let area = 'face', bare = false, points = true, on = false; const sc = ed.sculpt = new Sculpt(lab, rig.el), box = ed.$('#marks'), dots = [];
  const save = s => { lab.r.sculpt = s; if (sc.spots?.some(o => o.v.some(v => v < h.head.n && h.head.d.hr[v * 4] > 12))) h.reroot(); ed.commit(); };
  sc.onDone = save; const ink = () => sc.ink(lab.r.light === 'night');
  const pose = () => { lab.still = on ? (area === 'body' || area === 'feet' ? 'arms' : true) : false; h.strip(on && bare); sc.stale = true; };
  const go = a => { area = a; bare = a === 'body' || a === 'feet'; sc.size = Math.max(...{ face: [1.2, Math.min(sc.size, 4)], body: [5, sc.size], hands: [.9, Math.min(sc.size, 2)], feet: [1.4, Math.min(sc.size, 3)] }[a]); pose(); ed.shot(AREAS.find(x => x[0] === a)[2]); place(); ed.live(); };
  // the handles
  const place = () => { box.replaceChildren(); dots.length = 0; if (!on || !points || !AREAS.some(a => a[0] === area)) return; sc.graph(); for (const [name, where, p, r] of MARKS) { if (where !== area) continue; for (const s of p[0] ? [1, -1] : [1]) { const g = sc.near(p[0] * s, p[1], p[2]), d = el('button', { class: 'dot small', 'aria-label': name + (p[0] ? s > 0 ? ', left' : ', right' : '') + '. Drag to shape' }); let held = null;
    d.onpointerdown = e => { e.preventDefault(); d.setPointerCapture(e.pointerId); ink(); const at = sc.spot(g); held = sc.start(e, { g, p: at.p, n: at.n, r }) ? e.pointerId : null; d.classList.add('held'); }; d.onpointermove = e => { if (held === e.pointerId) sc.drag(e); }; d.onpointerup = d.onpointercancel = () => { if (held === null) return; held = null; d.classList.remove('held'); sc.end(); };
    d.onkeydown = e => { const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!v) return; e.preventDefault(); e.stopPropagation(); const at = sc.spot(g), f = { clientX: 0, clientY: 0 }; if (sc.start(f, { g, p: at.p, n: at.n, r })) { sc.nudge(v[0] * .08, v[1] * .08); sc.end(); } }; dots.push([d, g]); box.append(d); } } };
  const v = new THREE.Vector3(), q = new THREE.Vector3(); const follow = () => { if (!dots.length) return; const c = lab.stage.camera, W = rig.el.clientWidth, H = rig.el.clientHeight; for (const [d, g] of dots) { const s = sc.spot(g); v.copy(s.p); const seen = q.copy(c.position).sub(s.p).normalize().dot(s.n) > .12; v.project(c); d.style.transform = `translate(${(v.x + 1) / 2 * W}px,${(1 - v.y) / 2 * H}px)`; d.classList.toggle('away', !seen); } };
  const tool = { down: e => { ink(); if (!sc.start(e)) return false; sc.hover(e); return true; }, move: e => { sc.drag(e); sc.hover(e); }, up: e => { sc.end(); sc.hover(e); }, cancel: () => sc.end(false), hover: e => { ink(); rig.el.style.cursor = sc.hover(e) ? 'crosshair' : ''; }, leave: () => sc.hide() };
  ed.tabHooks.push((t, was) => { const now = t === 'Sculpt'; if (now === on) return; on = sc.on = now; rig.tool = now ? tool : rig.tool === tool ? null : rig.tool; box.hidden = !now; if (now) { h.actions.stop?.(); h.motion.setMove(null, 0); go(area); } else { sc.hide(); rig.el.style.cursor = ''; pose(); } });
  ed.frameHooks.push(() => { if (!on) return; if (lab.moving) sc.stale = true; follow(); });
  ed.sync.push(() => { if (on) sc.stale = true; });
  const any = () => Object.keys(lab.r.sculpt || {}).length > 0, back = (a, msg) => () => { lab.r.sculpt = sc.clear(a); ed.commit(); ed.say(msg); };
  return [
    ed.choice('Area', AREAS.map(a => a.slice(0, 2)), () => area, go), ed.choice('Brush', TOOLS, () => sc.tool, k => { sc.tool = k; ed.live(); }),
    ed.dial('Size', .6, 14, .1, () => sc.size, x => sc.size = x, x => x.toFixed(1) + ' cm'), ed.dial('Strength', .05, 1, .01, () => sc.power, x => sc.power = x),
    ed.choice('Sides', [[true, 'Both alike'], [false, 'One']], () => sc.mirror, x => { sc.mirror = x; ed.live(); }), ed.when(() => area === 'face' || area === 'body', ed.choice('Handles', [[true, 'Shown'], [false, 'Hidden']], () => points, x => { points = x; place(); ed.live(); })), ed.choice('Clothes', [[false, 'On'], [true, 'Off']], () => bare, x => { bare = x; pose(); ed.live(); }),
    el('p', { class: 'note' }, 'Drag on the skin to shape it, beside the person to turn the view. Alt swaps Add and Take away. Clothes and hair follow.'),
    ed.when(any, el('button', { class: 'wide', onclick: () => back(area, 'This area is back as measured')() }, 'Take back this area'), el('button', { class: 'wide', onclick: back(null, 'All shaping taken back') }, 'Take back everything'))];
}
