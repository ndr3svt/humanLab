import { Stage, THREE, T } from './gfx.js';
import { Human } from './human.js';
import { Face } from './face.js';
const $ = s => document.querySelector(s), q = new URLSearchParams(location.search), canvas = $('#view'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fail = m => { $('#load').hidden = false; $('#msg').textContent = m; $('#bar').hidden = true; };
async function main() {
  const st = new Stage(canvas, { webgl: q.get('b') === 'gl' });
  try { await st.init(); } catch (e) { console.warn(e); return fail('This page needs WebGPU or WebGL 2, and this browser offers neither. Try a current version of Chrome, Edge, Safari or Firefox with hardware acceleration on.'); }
  const h = new Human(st), face = new Face(3); await h.loadAssets(f => { $('#bar i').style.width = Math.round(f * 100) + '%'; $('#msg').textContent = 'Loading the face, ' + Math.round(f * 100) + '%'; });
  Object.entries({ 0: -1.2, 1: -1.1, 2: -.6, 3: -.4, 20: -.3, 24: -1.4, 25: -.9, 21: -.6, 28: .9, 35: .9, 31: .7 }).forEach(([k, v]) => h.coef[k] = v); h.setIdentity(); st.focus(0, 158, 4, 26);
  const cam = { yaw: -.35, pitch: .03, d: 92, ty: 160.5 }; const size = () => { const r = canvas.parentElement.getBoundingClientRect(); st.resize(r.width, r.height, Math.min(devicePixelRatio, 2)); }; size(); new ResizeObserver(size).observe(canvas.parentElement);
  let drag = null; canvas.onpointerdown = e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }; canvas.onpointermove = e => { if (!drag) return; cam.yaw -= (e.clientX - drag[0]) * .006; cam.pitch = Math.min(1, Math.max(-.6, cam.pitch + (e.clientY - drag[1]) * .005)); drag = [e.clientX, e.clientY]; }; canvas.onpointerup = canvas.onpointercancel = () => drag = null;
  canvas.addEventListener('wheel', e => { e.preventDefault(); cam.d = Math.min(200, Math.max(34, cam.d * Math.exp(e.deltaY * .001))); }, { passive: false });
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { face.setEmotion(b.dataset.e); document.querySelectorAll('[data-e]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  document.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { st.light(b.dataset.l); st.focus(0, 158, 4, 26); document.querySelectorAll('[data-l]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  face.auto = !reduce; let last = performance.now(); $('#load').hidden = true;
  const step = dt => { const c = st.camera, k = c.aspect < .8 ? .8 / c.aspect : 1, d = cam.d * k; c.fov = 18; c.position.set(Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, cam.ty + Math.sin(cam.pitch) * d, 5 + Math.cos(cam.yaw) * Math.cos(cam.pitch) * d); c.lookAt(0, cam.ty, 5); c.updateProjectionMatrix(); const yaw = Math.max(-.5, Math.min(.5, cam.yaw)); h.expr.set(face.update(dt, [yaw * .8, cam.pitch * .7])); h.gaze.yaw = face.gaze[0]; h.gaze.pitch = face.gaze[1]; h.gaze.verge = .02; h.u.flush.value = face.flush; h.refresh(); st.render(); };
  st.renderer.setAnimationLoop(() => { const n = performance.now(); step(Math.min(.05, (n - last) / 1000)); last = n; }); window.humanlab = { st, h, face, step };
}
main().catch(e => { console.error(e); fail('Something went wrong while starting: ' + e.message); });
