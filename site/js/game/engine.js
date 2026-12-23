/* Human Lab, a small game engine for several people in one room. Distances in centimetres, angles in radians, seconds.

   const game = await Game.create({ canvas, base: './data/', onProgress })
   const mara = await game.add(recipe, { at: [x, z], yaw })     recipe: JSON from the editor, object or string; none gives a random person
   mara.do('tree')            true, or a sentence that says why not; ids: Object.keys(ACTIONS)
   mara.walkTo(x, z)          finds a way around furniture and people; mara.stop(); mara.auto = false to stop deciding alone
   game.remove(mara)          game.save() -> scene JSON with every recipe; await game.load(scene)
   game.room.add('desk', x, z, yaw)                             more furniture; types: mat, desk, typewriter, easel, workbench, bench
   game.update(dt)            advance everybody and draw */
import { Stage, THREE } from '../gfx.js';
import { Measures, randomPerson, normalise, DEFAULT } from '../recipe.js';
import { CameraRig } from '../controls.js';
import { Room } from './room.js';
import { GameHuman, Person } from './person.js';
import { ACTIONS } from './acts.js';
export { ACTIONS, randomPerson, normalise, DEFAULT };
export const MAX = 8, SCENE = 1;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), tick = () => new Promise(r => setTimeout(r));
export class Game {
  static async create(o) {
    const g = new Game(); g.base = o.base || './data/'; g.hairQ = o.hairQuality || .4; g.people = []; g.selected = null; g.time = 0; g.turns = 1; g.cost = 0; g.say = o.say || (t => console.info(t)); g.stage = new Stage(o.canvas, { webgl: o.webgl }); await g.stage.init();
    g.measures = new Measures(await (await fetch(g.base + 'measures.json')).json()); const first = g.first = new GameHuman(g.stage, g.base); first.group.visible = false; await first.loadAssets(o.onProgress); g.room = new Room(g.stage, first.X).furnish(); return g;
  }
  // --- people
  async add(recipe, o = {}) {
    if (this.people.length + (this.adding || 0) >= MAX) throw new Error(`The room holds ${MAX} people.`); const r = normalise(recipe || randomPerson()); this.adding = (this.adding || 0) + 1;
    try { await tick(); let h = this.first; this.first = null; if (!h) { h = new GameHuman(this.stage, this.base); await h.loadAssets(); await tick(); } const p = new Person(this, h); p.load(r); h.group.visible = true; const at = o.at || this.opening(); p.place(at[0], at[1], o.yaw ?? Math.random() * 6 - 3); if (o.auto === false) p.auto = false; h.update(1 / 60); this.people.push(p); if (!this.selected) this.selected = p; this.onChange?.(); return p; } finally { this.adding--; }
  }
  remove(p) { const i = this.people.indexOf(p); if (i < 0) return; if (p.a.holding) p.a.release([p.pos.x + 25, 0, p.pos.z]); p.a.cur?.def.finish?.(p.a.cur, p.a); p.a._phone?.show(false); for (const s of this.room.stations) if (s.by === p) { s.by = null; if (s.stool) s.stool.position.z = s.stoolZ; } this.people.splice(i, 1); for (const q of this.people) if (q.social?.who === p) q.social = null; p.h.dispose(); if (this.selected === p) this.selected = this.people[0] || null; this.onChange?.(); }
  opening() { let best = null; for (let i = 0; i < 60; i++) { const x = (Math.random() - .5) * 440, z = (Math.random() - .5) * 300 + 40; const d = Math.min(...this.room.solids().map(([a, b, r]) => Math.hypot(a - x, b - z) - r), ...this.people.map(p => Math.hypot(p.pos.x - x, p.pos.z - z) - 30), Math.hypot(95 - x, -20 - z) - 30); if (!best || d > best[2]) best = [x, z, d]; if (d > 60) break; } return best; }
  nearest(p, max = 1e9) { let b = null, d = max; for (const q of this.people) if (q !== p) { const e = Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (e < d) { d = e; b = q; } } return b; }
  free(type, me) { const S = this.room.stations.filter(s => s.type === type && (!s.by || s.by === me)); const c = me.a.cur?.st; if (c && S.includes(c)) return c; return S.sort((a, b) => Math.hypot(a.x - me.pos.x, a.z - me.pos.z) - Math.hypot(b.x - me.pos.x, b.z - me.pos.z))[0] || null; }
  mugFor(me) { return (this.room.mugs || []).filter(m => !this.people.some(p => p !== me && p.mug === m)).sort((a, b) => Math.hypot(a.position.x - me.pos.x, a.position.z - me.pos.z) - Math.hypot(b.position.x - me.pos.x, b.position.z - me.pos.z))[0] || null; }
  // --- getting around: a grid of 18 cm cells, A*, then straightened
  blocked(x, z, skip, pad = 17) { if (Math.abs(x) > this.room.half[0] || Math.abs(z) > this.room.half[1]) return true; const c = this.room.crate; if (c && Math.abs(x - c.x) < c.w / 2 + 14 && Math.abs(z - c.z) < c.d / 2 + 14) return true; for (const [a, b, r] of this.obstacles) if ((x - a) ** 2 + (z - b) ** 2 < (r + pad) ** 2) return true; return false; }
  path(from, to, skip) {
    this.obstacles = [...this.room.solids(), ...this.people.filter(p => p.a.cur?.posed && Math.hypot(p.pos.x - from[0], p.pos.z - from[1]) > 1).map(p => [p.pos.x, p.pos.z, 26])]; const C = 18, [hx, hz] = this.room.half, W = Math.ceil(hx * 2 / C) + 1, H = Math.ceil(hz * 2 / C) + 1, X = i => (i % W) * C - hx, Z = i => Math.floor(i / W) * C - hz, id = (x, z) => clamp(Math.round((x + hx) / C), 0, W - 1) + clamp(Math.round((z + hz) / C), 0, H - 1) * W;
    const s = id(...from), e = id(...to), open = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) open[i] = !this.blocked(X(i), Z(i)) ? 1 : Math.hypot(X(i) - to[0], Z(i) - to[1]) < 46 || Math.hypot(X(i) - from[0], Z(i) - from[1]) < 46 ? 2 : 0;      // 2: tight, only to get out of or into a spot
    const G = new Float32Array(W * H).fill(1e9), F = new Float32Array(W * H).fill(1e9), P = new Int32Array(W * H).fill(-1), Q = new Set([s]), h = i => Math.hypot(X(i) - X(e), Z(i) - Z(e)); G[s] = 0; F[s] = h(s);
    while (Q.size) { let c = -1; for (const i of Q) if (c < 0 || F[i] < F[c]) c = i; if (c === e) break; Q.delete(c); const cx = c % W, cz = Math.floor(c / W); for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) { if (!dx && !dz) continue; const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= W || z >= H) continue; const n = z * W + x; if (!open[n]) continue; const g = G[c] + Math.hypot(dx, dz) * C * (open[n] > 1 ? 7 : 1); if (g < G[n]) { G[n] = g; F[n] = g + h(n); P[n] = c; Q.add(n); } } }
    if (P[e] < 0) return [to]; const cells = []; for (let i = e; i >= 0; i = P[i]) cells.unshift([X(i), Z(i)]); cells[0] = from; cells[cells.length - 1] = to; const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9); for (let i = 1; i < n; i++) if (1 !== open[id(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)]) return false; return true; };
    const out = []; let i = 0; while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !clear(cells[i], cells[j])) j--; out.push(cells[j]); i = j; } return out;
  }
  // step aside for whoever is in the way
  avoid(me, dx, dz, except) { let x = dx, z = dz; for (const p of this.people) { if (p === me || p === except || p.a.cur?.posed) continue; const ox = p.pos.x - me.pos.x, oz = p.pos.z - me.pos.z, ahead = ox * dx + oz * dz, side = ox * dz - oz * dx, d = Math.hypot(ox, oz); if (ahead > 0 && d < 130 && Math.abs(side) < 52) { const k = (1 - d / 130) * 1.5, s = Math.abs(side) < 4 ? 1 : -Math.sign(side); x += dz * s * k; z -= dx * s * k; } } const l = Math.hypot(x, z) || 1; return [x / l, z / l]; }
  bounds(p, me) {
    if (me.a.cur?.posed) return; if (!me.world.free) { for (const [a, b, r] of this.solids ||= this.room.solids()) { const dx = p.x - a, dz = p.z - b, d = Math.hypot(dx, dz), m = r + 13; if (d < m && d > .01) { p.x = a + dx / d * m; p.z = b + dz / d * m; } } }
    if (!me.world.free) for (const q of this.people) if (q !== me) { const dx = p.x - q.pos.x, dz = p.z - q.pos.z, d = Math.hypot(dx, dz), m = 46; if (d < m && d > .01) { const k = q.a.cur?.posed || q.m.speed < 5 ? .3 : .15; p.x += dx / d * (m - d) * k; p.z += dz / d * (m - d) * k; } } p.x = clamp(p.x, -this.room.half[0], this.room.half[0]); p.z = clamp(p.z, -this.room.half[1], this.room.half[1]);
  }
  // --- time
  step(dt) {
    this.time += dt; const cam = this.stage.camera, C = [cam.position.x, cam.position.y, cam.position.z], t0 = performance.now(), P = this.people;
    // whose folds and muscles are refreshed this frame: everybody in turn, those near the camera more often
    for (const p of P) { p.debt += 1 / (1 + Math.hypot(p.pos.x - C[0], p.pos.z - C[2]) / 500) + (p === this.selected ? .25 : 0); } const order = [...P].sort((a, b) => b.debt - a.debt); order.forEach((p, i) => { p.h.cheap = i >= this.turns; if (!p.h.cheap) p.debt = 0; });
    for (const p of P) { p.update(dt); p.a.target = this.nearest(p)?.eyes() || null; p.lab.lookAt(p.lookTarget(C)); p.h.update(dt); }
    const S = this.room.spots.array; let i = 0; for (const p of P) { const m = p.m; for (const s of 'lr') { const a = m.toWorld(m.J(s + '_foot')), b = m.toWorld(m.J(s + '_ball')), up = this.room.ground((a[0] + b[0]) / 2, (a[2] + b[2]) / 2) ? 99 : 0; S[i++].set((a[0] + b[0]) / 2, Math.max(0, Math.min(a[1] - 9.5, b[1] - 4.2)) + up, (a[2] + b[2]) / 2, 110); } const h = m.toWorld(m.J('root')); S[i++].set(h[0], Math.max(0, h[1] - 14) * .55, h[2], 520); } while (i < 24) S[i++].set(0, -999, 0, 1).setY(999);
    this.cost += (performance.now() - t0 - this.cost) * .05; if (!this.pinned) { this.hold = (this.hold || 0) + 1; if (this.hold > 40) { const per = this.cost / Math.max(1, this.turns); if (this.cost > 15 && this.turns > 1) { this.turns--; this.hold = 0; } else if (this.cost + per < 9 && this.turns < P.length) { this.turns++; this.hold = 0; } } }
  }
  render() { this.stage.render(); }
  update(dt) { this.step(dt); this.render(); }
  light(name) { this.stage.light(name); for (const p of this.people) p.lab.r.light = name; }
  // --- scenes
  save() { return { v: SCENE, kind: 'human-lab-scene', light: this.stage.lightName, people: this.people.map(p => ({ at: [Math.round(p.pos.x), Math.round(p.pos.z)], yaw: +p.m.yaw.toFixed(2), auto: p.auto, doing: p.task?.id || p.a.cur?.posed && p.a.cur.name || null, recipe: p.recipe() })) }; }
  async load(s, progress) { if (typeof s === 'string') s = JSON.parse(s); if (!s || !Array.isArray(s.people)) throw new Error('That is not a scene. It needs a list called people.'); const list = s.people.slice(0, MAX).map(q => ({ ...q, recipe: normalise(q.recipe || q) })); for (const p of [...this.people]) this.remove(p); if (['studio', 'daylight', 'night'].includes(s.light)) this.light(s.light); const num = v => Number.isFinite(+v) ? +v : 0; for (const [i, q] of list.entries()) { progress?.(i, list.length, q.recipe.name); const p = await this.add(q.recipe, { at: Array.isArray(q.at) ? [clamp(num(q.at[0]), -430, 430), clamp(num(q.at[1]), -320, 320)] : null, yaw: q.yaw === undefined ? undefined : num(q.yaw), auto: q.auto !== false }); if (q.doing && ACTIONS[q.doing]?.posed) p.do(q.doing); } }
  // --- pointing at things: a ray in the world -> { person } | { station } | { floor: [x, z] }
  pick(ray) {
    let best = null; for (const p of this.people) { const m = p.m, a = new THREE.Vector3(...m.toWorld(m.J('root'))), b = new THREE.Vector3(...p.eyes()), f = new THREE.Vector3(m.pos.x, 5, m.pos.z); for (const [u, v, r] of [[a, b, 24], [a, f, 20]]) { const on = new THREE.Vector3(), d = Math.sqrt(ray.distanceSqToSegment(u, v, on)), t = on.distanceTo(ray.origin); if (d < r && (!best || t < best.t)) best = { t, person: p }; } }
    if (best) return best; const hit = new THREE.Vector3(); for (const s of this.room.stations) if (ray.intersectBox(s.box, hit)) { const t = hit.distanceTo(ray.origin); if (!best || t < best.t) best = { t, station: s }; } const fl = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) && [hit.x, hit.z]; if (best && !(best.station.type === 'mat' && fl && this.blockedMat(best.station, fl))) return best; return fl ? { floor: fl } : null;
  }
  blockedMat(s, [x, z]) { return x < s.box.min.x || x > s.box.max.x || z < s.box.min.z || z > s.box.max.z; }
}
// The camera of the editor, with a view of the whole room added and able to change its subject.
const ROOM = { d: 1050, yaw: -.16, pitch: .30, fov: 30 };
export class GameCamera extends CameraRig {
  constructor(game, canvas) { super(game.stage, null, canvas); this.game = game; this.shot('room', true); }
  zoom(k) { this.d = clamp(this.d * k, 28, 1700); }
  shot(n, snap) {
    const p = this.game.selected; if (n !== 'room' && !p) return; this.h = p?.h;
    if (n === 'portrait') return super.shot(n, snap); this.mode = n; this.go = n === 'room' ? { ...ROOM } : { d: 480, yaw: this.yaw, pitch: .16, fov: 24 }; if (snap) { Object.assign(this, this.go); this.go = null; this.cur = null; }
  }
  target() {
    const p = this.game.selected; if (this.mode === 'room' || !p) return new THREE.Vector3(-5, 58, 10); this.h = p.h; if (this.mode === 'portrait') return super.target();
    const m = p.m, a = m.toWorld(m.J('root')), b = m.toWorld(m.J('c_head')); return new THREE.Vector3((a[0] + b[0]) / 2, a[1] * .45 + b[1] * .5, (a[2] + b[2]) / 2);
  }
  update(dt) {
    const g = this.go, room = this.mode === 'room' || !this.game.selected; if (g) { const e = 1 - Math.exp(-dt * 5); let left = 0; for (const k in g) { const v = k === 'yaw' ? Math.atan2(Math.sin(g[k] - this[k]), Math.cos(g[k] - this[k])) : g[k] - this[k]; this[k] += v * e; left += Math.abs(v) / (k === 'd' ? 100 : 1); } if (left < .004) this.go = null; }
    const T = this.target(); if (!this.cur) this.cur = T.clone(); else this.cur.lerp(T, 1 - Math.exp(-dt * 6));
    // the free part of the window, next to the panel, decides how far back the camera has to stand
    const c = this.st.camera, W = this.el.clientWidth || 1, H = this.el.clientHeight || 1, { r, t, b } = this.inset, free = Math.max(120, H - b - t), a = (W - r) / free, fit = Math.max(1, room ? (1.4 / a) ** .8 : .6 / a), d = this.d * fit * H / free;
    c.fov = this.fov; c.position.set(this.cur.x + Math.sin(this.yaw) * Math.cos(this.pitch) * d, Math.max(6, this.cur.y + Math.sin(this.pitch) * d), this.cur.z + Math.cos(this.yaw) * Math.cos(this.pitch) * d); c.lookAt(this.cur); c.setViewOffset(W, H, r / 2, (b - t) / 2, W, H); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const half = room ? 420 : this.d < 200 ? 60 : 180, f = room ? { x: 0, y: 40, z: 20 } : { x: this.cur.x, y: this.d < 200 ? this.cur.y : 60, z: this.cur.z }; this.st.focus(Math.round(f.x), Math.round(f.y), Math.round(f.z), half); for (const l of [this.st.key, this.st.rim]) l.shadow.normalBias = half * .0016;
  }
}
