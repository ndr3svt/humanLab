// Camera rig (orbit, follow, presets) and movement input (keys, touch stick).
import { THREE } from './gfx.js';
import { STOOL, STEP } from './world.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const SHOTS = { feet: {d:96,y:'feet',yaw:.48,pitch:.42,fov:24}, rightHand: {d:78,y:'rightHand',yaw:.75,pitch:.30,fov:22}, room: { d: 640, y: .52, yaw: -.30, pitch: .09, fov: 24 }, full: { d: 470, y: .52, yaw: -.42, pitch: .06, fov: 24 }, portrait: { d: 92, y: 'head', yaw: -.38, pitch: .03, fov: 22 }, hands: { d: 78, y: 'hand', yaw: -.75, pitch: .30, fov: 22 }, eyes: { d: 33, y: 'eyes', yaw: -.16, pitch: .02, fov: 20 } };
export class CameraRig {
  constructor(stage, h, el) {
    this.st = stage; this.h = h; this.el = el; this.mode = 'full'; this.yaw = -.42; this.pitch = .06; this.d = 470; this.fov = 24; this.t = new THREE.Vector3(0, 90, 0); this.cur = null; this.inset = { l: 0, r: 0, b: 0, t: 0 }; this.go = null; this.enabled = true; this.touches = new Map();
    el.addEventListener('pointerdown', e => { if (!this.enabled) return; this.touches.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); this.go = null; });
    el.addEventListener('pointermove', e => { const p = this.touches.get(e.pointerId); if (!p || !this.enabled) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (this.touches.size === 1) { this.yaw -= dx * .0062; this.pitch = clamp(this.pitch + dy * .005, -.45, 1.35); } else { const o = [...this.touches.entries()].find(([k]) => k !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); this.zoom(a / Math.max(b, 1)); } this.touches.set(e.pointerId, [e.clientX, e.clientY]); });
    const up = e => this.touches.delete(e.pointerId); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); this.go = null; this.zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });
  }
  zoom(k) { this.d = clamp(this.d * k, 28, 900); }
  shot(n, snap) { const s = SHOTS[n]; if (!s) return; this.mode = n === 'room' ? 'full' : n; this.go = { d: s.d, yaw: s.yaw + this.h.motion.yaw, pitch: s.pitch, fov: s.fov }; if (snap) { Object.assign(this, { d: s.d, yaw: this.go.yaw, pitch: s.pitch, fov: s.fov }); this.go = null; this.cur = null; } }
  target() { const m = this.h.motion, w = n => new THREE.Vector3(...m.toWorld(m.J(n))), k = this.mode; if (k === 'portrait' || k === 'eyes') { const e = this.h.headM ? new THREE.Vector3(0, k === 'eyes' ? 162.5 : 160.2, k === 'eyes' ? 8 : 4).applyMatrix4(this.h.headM) : new THREE.Vector3(0, 160, 0); return new THREE.Vector3(...m.toWorld([e.x, e.y, e.z])); } if (k === 'feet') return w('l_ball').lerp(w('r_ball'),.5);
    if (k === 'rightHand') return w('r_middle1').lerp(w('r_wrist'),.4);
    if (k === 'hands') return w('l_middle1').lerp(w('l_wrist'), .4); const H = 172.6 * m.scale; return new THREE.Vector3(m.pos.x, m.pos.y * .8 + H * .5, m.pos.z); }
  update(dt) {
    const g = this.go; if (g) { const e = 1 - Math.exp(-dt * 6); let left = 0; for (const k in g) { const v = k === 'yaw' ? Math.atan2(Math.sin(g[k] - this[k]), Math.cos(g[k] - this[k])) : g[k] - this[k]; this[k] += v * e; left += Math.abs(v) / (k === 'd' ? 100 : 1); } if (left < .004) this.go = null; }
    const T = this.target(); if (!this.cur) this.cur = T.clone(); else this.cur.lerp(T, 1 - Math.exp(-dt * (this.mode === 'full' ? 7 : 16)));
    const c = this.st.camera, a = c.aspect, W = this.el.clientWidth || 1, Hh = this.el.clientHeight || 1, usableA = (W - this.inset.r - this.inset.l) / Math.max(1, Hh - this.inset.b - this.inset.t), fit = this.mode === 'full' ? Math.max(1, .50 / usableA) : Math.max(1, .74 / usableA), d = this.d * fit * (Hh / Math.max(120, Hh - this.inset.b - this.inset.t));
    c.fov = this.fov; c.position.set(this.cur.x + Math.sin(this.yaw) * Math.cos(this.pitch) * d, Math.max(4, this.cur.y + Math.sin(this.pitch) * d), this.cur.z + Math.cos(this.yaw) * Math.cos(this.pitch) * d); c.lookAt(this.cur); c.setViewOffset(W, Hh, (this.inset.r - this.inset.l) / 2, (this.inset.b - this.inset.t) / 2, W, Hh); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const f = this.d < 200 ? 46 : 112; const p = this.d < 200 ? this.cur : { x: this.h.motion.pos.x, y: 88, z: this.h.motion.pos.z }; this.st.focus(Math.round(p.x), Math.round(p.y), Math.round(p.z), f);
  }
}
export class Input {
  constructor(rig, h, el) {
    this.rig = rig; this.h = h; this.k = new Set(); this.stick = null; this.run = false; const map = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
    const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.ctrlKey || e.metaKey || e.altKey;
    addEventListener('keydown', e => { if (typing(e) || (e.target?.getAttribute?.('role') === 'tab')) return; if (map[e.code]) { this.k.add(map[e.code]); e.preventDefault(); } if (e.code === 'Space' && e.target?.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) this.onJump?.(); } if (e.key === 'Shift') this.run = true; });
    addEventListener('keyup', e => { if (map[e.code]) this.k.delete(map[e.code]); if (e.key === 'Shift') this.run = false; }); addEventListener('blur', () => { this.k.clear(); this.run = false; });
  }
  bindStick(pad, knob) { const mv = e => { const r = pad.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick = [x, y]; knob.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; }; pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); mv(e); }; pad.onpointermove = e => { if (this.stick) mv(e); }; pad.onpointerup = pad.onpointercancel = () => { this.stick = null; knob.style.transform = ''; }; }
  // walking direction relative to the camera; returns true while the user is steering
  update() { const k = this.k; let x = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), z = (k.has('u') ? 1 : 0) - (k.has('d') ? 1 : 0), s = this.run ? 350 : 142; if (this.stick) { const l = Math.hypot(...this.stick); if (l > .12) { x = this.stick[0]; z = -this.stick[1]; s = l < .85 ? 50 + 110 * l : 350; } } if (!x && !z) { if (this.was) { this.h.motion.setMove(null, 0); this.was = false; } return false; } const a = this.rig.yaw + Math.PI, c = Math.cos(a), q = Math.sin(a), l = Math.hypot(x, z); const X = (-x * c + z * q) / l, Z = (x * q + z * c) / l; this.h.motion.setMove([X, Z], s); this.was = true; return true; }
}
// Place a virtual target in front of the face, using only the visible viewport.
export class PointerGaze {
  constructor(rig) {
    this.rig = rig;
    this.point = new THREE.Vector3();
    rig.el.addEventListener('pointermove', e => {
      if (!e.buttons && e.isPrimary) this.cursor = [e.clientX, e.clientY];
    });
    rig.el.addEventListener('pointerleave', () => this.cursor = null);
  }
  target(eyes) {
    const { el, inset, st, h } = this.rig, camera = st.camera;
    const r = el.getBoundingClientRect(), w = r.width - inset.l - inset.r, height = r.height - inset.t - inset.b;
    const x = this.cursor ? clamp(2*(this.cursor[0]-r.left-inset.l)/w-1,-1,1) : 0;
    const y = this.cursor ? clamp(1-2*(this.cursor[1]-r.top-inset.t)/height,-1,1) : 0;
    const origin = h.motion.toWorld(h.motion.J('c_head'));
    // Avoid feeding simulated head rotation back into the cursor target.
    return this.point.set(x*(eyes?68:126), y*(eyes?46:81), 100)
      .applyQuaternion(camera.quaternion).add(new THREE.Vector3(...origin)).add(new THREE.Vector3(0,9,7)).toArray();
  }
}
