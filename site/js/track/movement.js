// A movement: what was tracked or recorded, stored apart from the person, so any movement plays on any body.
// JSON, version 1: 30 frames per second; joint angles, travel, floor contact and 72 face values, packed as base64.
import { TRACKED, GROUPS } from './retarget.js';
export const FPS = 30, WG = Object.keys(GROUPS), NQ = TRACKED.length;
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
export const frame = () => ({ q: new Float32Array(NQ), w: new Float32Array(WG.length), trip: [0, 0], air: 0, con: [1, 1, 1, 1], face: new Float32Array(72), gaze: [0, 0], fw: 0 });
export function pack(name, F) {
  const n = F.length, q = new Int16Array(n * NQ), w = new Uint8Array(n * (WG.length + 1)), m = new Int16Array(n * 5), c = new Uint8Array(n), f = new Uint8Array(n * 72), G = WG.length, R = x => Math.max(-32767, Math.min(32767, Math.round(x)));
  F.forEach((a, i) => { for (let k = 0; k < NQ; k++) q[i * NQ + k] = R(a.q[k] * 5000); for (let k = 0; k < G; k++) w[i * (G + 1) + k] = Math.round(a.w[k] * 255); w[i * (G + 1) + G] = Math.round(a.fw * 255); m.set([R(a.trip[0] * 10), R(a.trip[1] * 10), R(a.air * 10), R(a.gaze[0] * 5000), R(a.gaze[1] * 5000)], i * 5); c[i] = a.con.reduce((s, v, k) => s | (v ? 1 << k : 0), 0); for (let k = 0; k < 72; k++) f[i * 72 + k] = Math.round(Math.max(0, Math.min(1.2, a.face[k])) * 212); });
  return { format: 'human-lab-movement', v: 1, name, fps: FPS, frames: n, joints: TRACKED, parts: WG, angles: b64(q), weights: b64(w), travel: b64(m), contact: b64(c), face: b64(f) };
}
export function check(o) { if (typeof o === 'string') { try { o = JSON.parse(o); } catch { throw Error('That file is not valid JSON.'); } } if (o?.format !== 'human-lab-movement') throw Error('That file is not a Human Lab movement.'); if (o.v !== 1) throw Error('This movement was made with a newer version of Human Lab.'); const n = o.frames; if (!(n > 0 && n <= 30 * 600) || !Array.isArray(o.joints)) throw Error('That movement file is damaged.'); return o; }
export class Movement {
  constructor(json) {
    const o = check(json); this.name = String(o.name || 'Movement').slice(0, 60); this.n = o.frames; this.fps = o.fps || 30; const J = o.joints.length, G = o.parts.length; let a; try { a = { q: un(o.angles, Int16Array), w: un(o.weights, Uint8Array), m: un(o.travel, Int16Array), c: un(o.contact, Uint8Array), f: un(o.face, Uint8Array) }; } catch { throw Error('That movement file is damaged.'); }
    if (a.q.length !== this.n * J || a.w.length !== this.n * (G + 1) || a.m.length !== this.n * 5 || a.c.length !== this.n || a.f.length !== this.n * 72) throw Error('That movement file is damaged.');
    Object.assign(this, { a, J, G, jx: TRACKED.map(n => o.joints.indexOf(n)), gx: WG.map(n => o.parts.indexOf(n)), out: frame() });
  }
  get length() { return this.n / this.fps; }
  at(t) {
    const { a, J, G, jx, gx, out: o, n } = this, x = Math.max(0, Math.min(n - 1, t * this.fps)), i = Math.floor(x), k = Math.min(n - 1, i + 1), u = x - i, L = (A, s, c, g) => (A[i * s + c] * (1 - u) + A[k * s + c] * u) / g;
    for (let q = 0; q < NQ; q++) o.q[q] = jx[q] < 0 ? 0 : L(a.q, J, jx[q], 5000); for (let q = 0; q < WG.length; q++) o.w[q] = gx[q] < 0 ? 0 : L(a.w, G + 1, gx[q], 255); o.fw = L(a.w, G + 1, G, 255); o.trip = [L(a.m, 5, 0, 10), L(a.m, 5, 1, 10)]; o.air = L(a.m, 5, 2, 10); o.gaze = [L(a.m, 5, 3, 5000), L(a.m, 5, 4, 5000)]; const c = a.c[u < .5 ? i : k]; for (let q = 0; q < 4; q++) o.con[q] = c >> q & 1; for (let q = 0; q < 72; q++) o.face[q] = L(a.f, 72, q, 212); return o;
  }
}
