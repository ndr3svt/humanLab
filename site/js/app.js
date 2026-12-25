import { HumanLab } from './api.js';
import { CameraRig, Input, PointerGaze } from './controls.js';
import { Editor } from './editor.js';
const $ = s => document.querySelector(s), q = new URLSearchParams(location.search), canvas = $('#view');
let failed = false; // files still arriving must not write over the reason
const fail = m => { failed = true; $('#load').hidden = false; $('#msg').textContent = m; $('#bar').hidden = true; };
async function main(saved) {
  const coarse = matchMedia('(pointer:coarse)').matches; let lab;
  try { lab = await HumanLab.create({ canvas, webgl: q.get('b') === 'gl', hairQuality: coarse ? .55 : 1, onProgress: f => { if (failed) return; $('#bar i').style.width = Math.round(f * 100) + '%'; $('#msg').textContent = 'Loading the character, ' + Math.round(f * 100) + '%'; } }); }
  catch (e) { console.warn(e); return fail(/load/i.test(e.message) ? 'The character data did not arrive. Check the connection and reload the page.' : 'This page needs WebGPU or WebGL 2, and this browser offers neither. Try a current version of Chrome, Edge, Safari or Firefox with hardware acceleration on.'); }
  const h = lab.human, st = lab.stage, rig = new CameraRig(st, h, canvas), pointer = new PointerGaze(rig), input = new Input(rig, h); input.bindStick($('#pad'), $('#knob'));
  let first = saved?.recipe; if (!first) try { first = JSON.parse(localStorage.getItem('human-lab-recipe') || 'null'); } catch { } if (first) try { lab.load(first); } catch { }
  const ed = new Editor(lab, rig, input, document.body); ed.onChange = r => { try { localStorage.setItem('human-lab-recipe', JSON.stringify(r)); } catch { } };
  if (saved?.tab) ed.show(saved.tab); window.claude?.hot?.snapshot?.(() => ({ recipe: lab.recipe(), tab: ed.tab }));
  let scale = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2); let lk = '', tm; const layout = () => { const r = canvas.parentElement.getBoundingClientRect(), p = $('#panel').getBoundingClientRect(), phone = innerWidth <= 760, bare = document.body.classList.contains('folded'); rig.inset.l = phone || bare ? 0 : $('#panes').getBoundingClientRect().right; rig.inset.t = phone ? 62 : bare ? 40 : 88; rig.inset.b = phone ? Math.max(0, r.bottom - p.top) : 84; ed.mark(); const sc = h.tracker?.mode === 'camera' ? Math.min(scale, 1.4) : scale, k = [r.width, r.height, sc].join(); if (k !== lk) { lk = k; st.resize(Math.max(1, r.width), Math.max(1, r.height), sc); } }; ed.onResize = layout; layout(); new ResizeObserver(layout).observe(canvas.parentElement); new ResizeObserver(layout).observe($('#panes')); document.fonts?.ready.then(() => ed.mark(true));
  const jump = () => { const r = lab.play('jump'); if (r !== true) ed.say(r); }; input.onJump = jump; $('#jump').onclick = jump;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { h.face.auto = false; h.motion.fidget = 0; }
  // the page is lit like the room, and the room stays empty until something in it is needed
  ed.sync.push(() => { document.documentElement.dataset.light = lab.r.light; }); ed.live(); const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, using = /^(sit|stand|pickup|putdown|drink|point)$/;
  const furnish = (dt, snap) => { const a = h.actions; lab.world.props(ed.tab === 'Actions' || a.sitting || a.holding || !!a.go || lab.r.gaze === 'mug' || using.test(a.cur?.name || ''), dt, h, snap || calm); };
  const step = dt => { furnish(dt); const steer = input.update(), a = h.actions, tk = h.tracker; if (tk?.mode !== tm) { tm = tk?.mode; layout(); } if (steer && tk?.mode === 'play') tk.stop(); if (tk?.mode && tk.drv.legs > .5) h.motion.setMove(null, 0); else if (steer) { if (a.go) a.go = null; if (a.cur && a.cur.def.mask === 'full' && !a.sitting && a.cur.t > .5 && a.cur.name !== 'jump') a.stop(); if (a.sitting && a.cur?.held) lab.play('stand'); if (!a.cur) h.motion.align = null; if (h.motion.user) { ed.posing = false; ed.poseMode(false); h.motion.user = null; } }
    const m = lab.r.gaze, cursor = m === 'eyes' || m === 'head';
    const target = m === 'free' || h.motion.speed > 60 ? null : cursor ? pointer.target(m === 'eyes') :
      m === 'mug' ? lab.world.mug.position.toArray() : st.camera.position.toArray();
    lab.lookAt(a.lookOverride || target, !a.lookOverride && m === 'eyes');
    lab.step(dt); rig.update(dt); ed.frame(); st.render(); };
  rig.shot('full', true); furnish(1, true); step(1 / 60); $('#load').hidden = true; let last = performance.now(), n = 0, t0 = last, slow = 0;
  st.renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; step(dt); if (++n && now - t0 > 700) { const fps = Math.round(n * 1000 / (now - t0)); ed.frame(fps); n = 0; t0 = now; slow = fps < 40 ? slow + 1 : 0; if (slow > 4 && scale > .8) { scale = Math.max(.8, scale * .82); slow = 0; layout(); } } });
  window.humanlab = { lab, h, rig, ed, step, st, get world() { return lab.world; } };
}
const boot = d => main(d).catch(e => { console.error(e); fail('Something went wrong while starting: ' + e.message); });
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
