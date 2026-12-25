// A hand on the cloth: take hold of it anywhere and pull, or pin it where you leave it.
import { THREE } from '../gfx.js';
export class ClothHand {
  constructor(lab, el) { this.lab = lab; this.C = lab.human.clothes; this.el = el; this.mode = 'pull'; this.pins = []; this.C.toolsNow = () => this.tools(); }
  ray(e) { const r = this.el.getBoundingClientRect(), R = new THREE.Raycaster(); R.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.lab.stage.camera); return R.ray; }
  get frame() { return this.lab.human.group.matrixWorld; }
  pick(e) {
    const ray = this.ray(e).applyMatrix4(this.frame.clone().invert()), { x: ox, y: oy, z: oz } = ray.origin, { x: dx, y: dy, z: dz } = ray.direction; let best = 1e9, hit = null;
    for (const slot in this.C.parts) { const p = this.C.parts[slot], A = p.ib.array, W = p.ib.stride, t = p.info.tri; if (!p.mesh.visible) continue; for (let i = 0; i < t.length; i += 3) { const a = t[i] * W, b = t[i + 1] * W, c = t[i + 2] * W, ax = A[a], ay = A[a + 1], az = A[a + 2], ex = A[b] - ax, ey = A[b + 1] - ay, ez = A[b + 2] - az, fx = A[c] - ax, fy = A[c + 1] - ay, fz = A[c + 2] - az, px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-9) continue; const q = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * q; if (u < 0 || u > 1) continue; const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dx * qx + dy * qy + dz * qz) * q; if (v < 0 || u + v > 1) continue; const d = (fx * qx + fy * qy + fz * qz) * q; if (d > 1 && d < best) { best = d; hit = { slot, part: p, at: [ox + dx * d, oy + dy * d, oz + dz * d] }; } } }
    return hit;
  }
  down(e) {
    const h = this.pick(e); if (!h) return false; const A = h.part.ib.array, W = h.part.ib.stride, pt = h.part.info.pt, R = 3.2, seen = new Set(), items = []; for (let i = 0; i < pt.length; i++) { const k = pt[i]; if (k < 0 || seen.has(k)) continue; const x = A[i * W] - h.at[0], y = A[i * W + 1] - h.at[1], z = A[i * W + 2] - h.at[2], d = Math.hypot(x, y, z); if (d < R) { seen.add(k); items.push({ i: k, off: [x, y, z], s: .55 * (1 - d / R) + .08 }); } } if (!items.length) return false;
    const p = new THREE.Vector3(...h.at).applyMatrix4(this.frame); this.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.lab.stage.camera.getWorldDirection(new THREE.Vector3()), p); this.held = { slot: h.slot, key: h.part.key, items, at: h.at }; return true;
  }
  move(e) { if (!this.held) return; const p = this.ray(e).intersectPlane(this.plane, new THREE.Vector3()); if (p) this.held.at = p.applyMatrix4(this.frame.clone().invert()).toArray(); }
  up() { if (this.held && this.mode === 'pin') { this.pins.push(this.held); this.onPins?.(); } this.held = null; }
  cancel() { this.held = null; } leave() { } hover(e) { const h = this.pick(e); this.el.style.cursor = h ? 'grab' : ''; }
  clear() { this.pins = []; this.onPins?.(); }
  // for the solver: where each held point should be, in the world
  tools() { const o = {}, M = this.frame, v = new THREE.Vector3(); this.pins = this.pins.filter(p => this.C.parts[p.slot]?.key === p.key); for (const h of this.held ? [...this.pins, this.held] : this.pins) { const g = (o[h.slot] ||= { grab: [] }).grab; for (const k of h.items) g.push({ i: k.i, s: k.s, to: v.set(h.at[0] + k.off[0], h.at[1] + k.off[1], h.at[2] + k.off[2]).applyMatrix4(M).toArray() }); } return o; }
}
