import { Stage, THREE, T } from './gfx.js';
import { Human } from './human.js';
import { World } from './world.js';
import { Actions } from './actions.js';
import { CameraRig, Input } from './controls.js';
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s), q = new URLSearchParams(location.search), canvas = $('#view');
const fail = m => { $('#load').hidden = false; $('#msg').textContent = m; $('#bar').hidden = true; };
async function main() {
  const st = new Stage(canvas, { webgl: q.get('b') === 'gl' }); try { await st.init(); } catch (e) { console.warn(e); return fail('This page needs WebGPU or WebGL 2, and this browser offers neither. Try a current version of Chrome, Edge, Safari or Firefox with hardware acceleration on.'); }
  const h = new Human(st); await h.loadAssets(f => { $('#bar i').style.width = Math.round(f * 100) + '%'; $('#msg').textContent = 'Loading the character, ' + Math.round(f * 100) + '%'; });
  Object.entries({ 0: -1.2, 1: -1.1, 2: -.6, 3: -.4, 20: -.3, 24: -1.4, 25: -.9, 21: -.6, 28: .9, 35: .9, 31: .7 }).forEach(([k, v]) => h.coef[k] = v); h.setIdentity();
  const world = new World(st, h.X), rig = new CameraRig(st, h, canvas), input = new Input(rig, h, canvas); h.actions = new Actions(h, world); h.motion.ground = (x, z) => world.ground(x, z); h.motion.bounds = p => world.bounds(p); input.bindStick($('#pad'), $('#knob'));
  const size = () => { const r = canvas.parentElement.getBoundingClientRect(); st.resize(r.width, r.height, Math.min(devicePixelRatio, 2)); }; size(); new ResizeObserver(size).observe(canvas.parentElement);
  const press = (set, b) => $$(set).forEach(x => x.setAttribute('aria-pressed', x === b)); input.onJump = () => h.actions.play('jump'); $('#jump').onclick = input.onJump;
  $$('[data-e]').forEach(b => b.onclick = () => { h.face.setEmotion(b.dataset.e); press('[data-e]', b); }); $$('[data-l]').forEach(b => b.onclick = () => { st.light(b.dataset.l); press('[data-l]', b); }); $$('[data-c]').forEach(b => b.onclick = () => { rig.shot(b.dataset.c); press('[data-c]', b); });
  for (const a of h.actions.list()) { const b = document.createElement('button'); b.textContent = a.label; b.onclick = () => { const r = h.actions.play(a.id); $('#hint').textContent = r === true ? 'Move with WASD or arrows, Shift to run, Space to jump. Drag to look around.' : r; }; $('#acts').append(b); }
  h.face.auto = !matchMedia('(prefers-reduced-motion: reduce)').matches; if (!h.face.auto) h.motion.fidget = 0; rig.inset.b = innerWidth > 700 ? -130 : -40; rig.shot('full', true); let last = performance.now();
  const step = dt => { input.update(); const c = st.camera.position; h.motion.look = h.motion.speed > 60 ? null : [c.x, c.y, c.z]; h.update(dt); world.update(h); rig.update(dt); st.render(); }; step(1 / 60); $('#load').hidden = true;
  st.renderer.setAnimationLoop(() => { const n = performance.now(); step(Math.min(.05, (n - last) / 1000)); last = n; }); window.humanlab = { st, h, rig, world, input, step };
}
main().catch(e => { console.error(e); fail('Something went wrong while starting: ' + e.message); });
