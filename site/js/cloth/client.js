// The page's side of clothes and hair physics: sends the moving body to the physics thread, receives cloth and hair guides, and draws the cloth.
// The page draws a pose only when its clothes are back (`flying`): body and cloth of the same moment. Where that would take too long, on a slow or busy computer, the clothes of the
// frame before are carried on by the skeleton on the graphics card. That is nearly right for trousers, and wrong for a skirt between two running legs.
import { THREE, BoneTexture } from '../gfx.js';
import { Collider, bodySets } from './collider.js';
import { PIECES } from './tailor.js';
import { back } from './engine.js';
import { STEP } from '../clock.js';
import { fabricMaterial, fabricUniforms, detailTexture, LOOKS } from './material.js';
import { Solids } from './solid.js';
export class Clothes {
  constructor(human, stage, { base, mode = 'auto', quality = 1 }) { this.h = human; this.stage = stage; this.base = base; this.mode = mode; this.parts = {}; this.leaving = []; this.claims = 0; this.wait = new Map(); this.n = 0; this.busy = false; this.dt = 0; this.bones = new BoneTexture(128); this.live = true; this.cfg = { gravity: 1, wind: [0, 0, 0], damping: 1, steps: 10, quality, on: true, self: true }; this.tools = {}; this.ms = 0; this.keep = null; }
  async init() {
    const h = this.h; this.col = new Collider(bodySets(h, h.rig.joints)); this.col.gather('base'); const wasm = await (await fetch(this.base + 'physics.bin')).arrayBuffer(), topo = { n: this.col.n, tri: this.col.tri, label: this.col.label, si: this.col.si, sw: this.col.sw, legs: Uint8Array.from(h.rig.joints, n => /_(upleg|lowleg|foot|talocrural|subtalar|transversetarsal|ball)/.test(n) ? 1 : 0), root: h.rig.J.root };
    if (this.mode !== 'sync') try { this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); await new Promise((ok, no) => { const t = setTimeout(() => no(Error('no answer')), 8000); this.w.onerror = e => { e.preventDefault?.(); no(Error(e.message || 'worker')); }; this.w.onmessage = e => { const d = e.data, f = this.wait.get(d.id); this.wait.delete(d.id); f?.(d); }; this.ask('init', { wasm: wasm.slice(0), topo }).then(() => { clearTimeout(t); ok(); }, no); });  } catch (e) { console.warn('Cloth runs on the page: ' + e.message); this.w?.terminate(); this.w = null; this.wait.clear(); }
    if (!this.w) { const { ClothEngine } = await import('./engine.js'), { instance } = await WebAssembly.instantiate(wasm, {}); this.E = new ClothEngine(instance.exports); this.E.body(topo); }
  }
  ask(t, d = {}, move = []) { if (this.w) return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, m => m.error ? no(Error(m.error)) : ok(m.r)); this.w.postMessage({ t, id, ...d }, move); }); const E = this.E; if (this.line) return this.line = this.line.catch(() => {}).then(() => this.here(t, d)); return this.here(t, d); }
  // the same without a thread, on the page itself. As soon as the second solver is in play, one thing waits for the other here too
  here(t, d) { const E = this.E; try { return Promise.resolve(t === 'person' ? E.person(d.who) : t === 'cfg' ? Object.assign(E.cfg, d.cfg) : t === 'wear' ? E.wear(d.list) : t === 'head' ? E.hair.head(d.head) : t === 'groom' ? E.hair.groom(d.cfg, d.at) : t === 'hair' ? Object.assign(E.hair.cfg, d.cfg) : t === 'step' ? E.step(d.o) : t === 'nedo' ? E.second.open(d.file) : t === 'plan' ? E.plan(d.spec) : null); } catch (e) { return Promise.reject(e); } }
  set(cfg) { Object.assign(this.cfg, cfg); return this.ask('cfg', { cfg: { ...this.cfg } }); }
  // which solver moves the cloth: 'own', 'rest' (the neural one while the person stands still) or 'nedo' (always). Resolves to null, or to the reason why it cannot be
  async solver(kind) {
    if (kind !== 'own' && !this.second?.ok) { this.line ||= this.w ? null : Promise.resolve(); let r; try { const f = await fetch(this.base + 'nedo.bin'); if (!f.ok) throw Error('the network could not be loaded'); const file = await f.arrayBuffer(); r = await this.ask('nedo', { file }, this.w ? [file] : []); } catch (e) { r = { why: e.message }; } this.second = r; if (!r.ok) return r.why; }
    this.cfg.solver = kind; await this.set({}); return null;
  }
  // the body in the neutral pose at its full size: what the tailor measures
  person() {
    const h = this.h, r = h.rig, p = new Float32Array(204); for (let i = 136; i < 204; i++) p[i] = h.p[i]; const keep = r.param.slice(); r.fk(p); const bones = r.updateBones().slice(), joints = {}, mesh = {}; r.joints.forEach((n, j) => joints[n] = Array.from(r.t.slice(j * 3, j * 3 + 3))); r.fk(keep); r.updateBones();
    for (const k of ['body', 'arms', 'head']) { const m = h[k]; mesh[k] = { base: m.cpuSkin(bones, undefined, m.base), tri: m.triAll || m.tri }; } return this.ask('person', { who: { mesh, joints, bones, rest: this.col.gather('base', new Float32Array(this.col.n * 4)) } });
  }
  // the head as hair sees it: its shape, and once the maps that say where hair grows
  head() { const m = this.h.head, d = m.d, first = !this.knows; this.knows = true; return this.ask('head', { head: { base: m.base.slice(), ...(first ? { tri: m.triAll || m.tri, pos: d.pos, face: d.face, vmap: d.vmap, hr: d.hr, fld: d.fld, si: d.si, sw: d.sw, joint: this.h.rig.J.c_head } : {}) } }); }
  groom(cfg) { this.fresh(); const m = this.h.motion; return this.ask('groom', { cfg, at: { ramp: this.ramp(), x: m.pos.x, y: m.pos.y, z: m.pos.z, yaw: m.yaw } }); }
  // list: [{ slot, id, cut, moves, fabric, look }] from the skin outwards
  async wear(list, fit) {
    const turn = this.turn = (this.turn || 0) + 1, specs = this.specs = list.map(({ slot, id, cut, moves, acts, fabric, parts, covered }) => ({ slot, id, cut, moves, acts, fabric, parts, covered })), r = await this.ask('wear', { list: specs }); if (turn !== this.turn) return false; const old = this.parts, now = {}; this.made = r.ms; this.bad = r.pieces.filter(g => g.bad).map(g => g.slot); if (this.bad.some(s => list.find(q => q.slot === s)?.snug)) return this.bad;       // never put on: see human.js wear()
    r.pieces.forEach((g, i) => { const o = old[g.slot]; now[g.slot] = o?.key === g.key ? o : this.part(g); now[g.slot].look = list[i].look; now[g.slot].info = g; now[g.slot].veil = g.gone; });
    // The old clothes stay on until the new ones hang on the body as it stands now. In between nobody is asked for a new frame, and one that is still
    // on its way would show the new clothes before they are put on properly: the skeleton alone carries the old ones for that moment
    for (const k in old) if (old[k] !== now[k]) this.leaving.push(old[k]); this.parts = now; this.settled = false; fit?.(); const f = r.pieces.length || this.strands ? await this.now() : null; if (turn !== this.turn) return false;
    if (f) this.take(...f, true); for (const p of this.leaving) this.drop(p); this.leaving = []; this.keep = r.cover; for (const k in now) this.limit(now[k]); this.onParts?.(); this.onSewn?.(); return true;
  }
  // the body may just have changed without having been drawn: bring its pose up to date, without moving on in time
  fresh() { const h = this.h; if (h.held) h.refresh(); else h.update(0); }
  // one frame of physics, asked for outside the usual rhythm
  async now() { this.claims++; while (this.busy) await new Promise(r => setTimeout(r, 4)); this.claims--; this.busy = true; this.fresh(); const o = this.pose(1 / 60), bones = o.bones; try { return [await this.ask('step', { o }, this.w ? [o.rest.buffer] : []), bones]; } finally { this.busy = false; } }
  drop(p) { p.mesh.parent?.remove(p.mesh); p.mesh.geometry.dispose(); for (const m of p.mats) m.dispose(); p.map?.dispose(); p.hard?.dispose(); }
  part(g) {
    const n = g.nr, geo = new THREE.BufferGeometry(), v = new Float32Array(n * 8), sw = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { v.set(g.at.subarray(i * 3, i * 3 + 3), i * 8); v.set(g.nor.subarray(i * 3, i * 3 + 3), i * 8 + 3); v[i * 8 + 7] = 8390656; } for (let i = 0; i < sw.length; i++) sw[i] = Math.round(g.sw[i] * 65535);
    const ib = new THREE.InterleavedBuffer(v, 8).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3)); if (g.groups.some(q => LOOKS[q.fabric]?.satin)) geo.setAttribute('weft', new THREE.InterleavedBufferAttribute(ib, 1, 6)); geo.setAttribute('fold', new THREE.InterleavedBufferAttribute(ib, 1, 7)); geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2)); geo.setAttribute('si', new THREE.BufferAttribute(Uint16Array.from(g.si), 4)); geo.setAttribute('sw', new THREE.BufferAttribute(sw, 4, true)); geo.setAttribute('da', new THREE.BufferAttribute(g.da, 4)); if (g.au) geo.setAttribute('au', new THREE.BufferAttribute(g.au, 2)); geo.setIndex(new THREE.BufferAttribute(g.tri, 1));
    const u = fabricUniforms(), map = g.map && detailTexture(g.map), mats = g.groups.map(q => fabricMaterial(this.stage, this.bones, this.h.X, u, { ...g, fabric: q.fabric }, map)), mesh = new THREE.Mesh(geo, mats.length > 1 ? mats : mats[0]); if (mats.length > 1) g.groups.forEach((q, i) => geo.addGroup(q.start, q.count, i)); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; this.h.group.add(mesh);
    const hard = g.solid ? new Solids(this.stage, this.bones, g, u) : null; if (hard) { hard.mesh.visible = false; this.h.group.add(hard.mesh); } return { key: g.key, slot: g.slot, id: g.id, mesh, mats, map, hard, ib, u, n, open: g.open };
  }
  // cloth deep inside the next layer is not drawn
  limit(p) { const v = p.veil, t = p.info.tri, was = p.hid || null, geo = p.mesh.geometry; if (!v && !was) return; const k = []; geo.clearGroups(); p.info.groups.forEach((q, j) => { const from = k.length; for (let i = q.start; i < q.start + q.count; i += 3) if (!v || !(v[t[i]] && v[t[i + 1]] && v[t[i + 2]])) k.push(t[i], t[i + 1], t[i + 2]); if (p.mats.length > 1 && k.length > from) geo.addGroup(from, k.length - from, j); }); p.hid = v; geo.setIndex(new THREE.BufferAttribute(new t.constructor(k), 1)); }
  get any() { for (const _ in this.parts) return true; return false; }
  // everything the physics needs to know about the body right now
  pose(dt, act) { const h = this.h, m = h.motion, o = { dt: Math.min(dt, .1), bones: h.rig.bones.slice(), rest: this.col.gather('cur', new Float32Array(this.col.n * 4), act && h.actShown && act.map((v, u) => v - h.actShown[u])), ramp: null, path: null, x: m.pos.x, y: m.pos.y, z: m.pos.z, yaw: m.yaw, floor: m.groundY ?? 0, tools: this.toolsNow ? this.toolsNow() : this.tools }; const d = this.settled && this.sent ? this.leap(this.sent.t) : 1e9; if (d > 36) o.ramp = this.ramp(); else if (d > 11) o.path = this.ramp(this.sent.p); this.settled = true; this.sent = { p: h.p.slice(), t: h.rig.t.slice() }; return o; }
  // how far the joint that moved most has come since it was at t
  leap(t) { const T = this.h.rig.t; let d = 0; for (let i = 0; i < 381; i += 3) d = Math.max(d, (t[i] - T[i]) ** 2 + (t[i + 1] - T[i + 1]) ** 2 + (t[i + 2] - T[i + 2]) ** 2); return Math.sqrt(d); }
  // called every frame with the pose that is about to be drawn
  step(dt) { this.send(dt); this.follow(); }
  // off to the physics with the pose the rig is in. act: how much every corrective shape will count in it, when it is a pose the body has not been built for yet
  send(dt, act, when = -1) {
    const m = this.h.motion, L = this.at; this.dt += dt; if (L && Math.hypot(m.pos.x - L[0], m.pos.z - L[1]) > 45) this.settled = false; this.at = [m.pos.x, m.pos.z]; if (!this.any && !this.strands) { this.dt = 0; return; }
    if (this.busy || this.claims || !(this.dt > 0)) return; const o = this.pose(this.dt, act), bones = o.bones; this.dt = 0;
    if (this.w) { this.busy = true; this.flying = performance.now(); this.ask('step', { o }, [o.rest.buffer]).then(r => { this.busy = false; this.flying = 0; this.got = when; this.take(r, bones); this.follow(); }, e => { this.busy = false; this.flying = 0; console.warn('cloth: ' + e.message); }); } else if (this.line) { this.busy = true; this.ask('step', { o }).then(r => { this.busy = false; this.take(r, bones); }, e => { this.busy = false; console.warn('cloth: ' + e.message); }); } else this.take(this.E.step(o), bones);
  }
  // The poses between two moments, about three centimetres apart, so that arms and legs move the cloth aside instead of appearing inside it: from the pose
  // the clothes were fitted in, after dressing and whenever a limb has leapt too far to be followed (a recording is scrubbed); or from the
  // pose of the last frame, when it moved farther than a hand's breadth (a slow page)
  ramp(from) { const r = this.h.rig, b = this.h.p.slice(), a = from || new Float32Array(204); if (!from) for (let i = 136; i < 204; i++) a[i] = b[i]; r.fk(a); const t = r.t.slice(); r.fk(b); const n = Math.min(40, Math.max(from ? 3 : 16, Math.ceil(this.leap(t) / 3))), out = new Float32Array(n * 1536);
    for (let k = 0; k < n; k++) { const t = (k + 1) / n, e = from ? t : t * t * (3 - 2 * t); r.fk(b.map((v, i) => a[i] + (v - a[i]) * e)); out.set(r.updateBones(), k * 1536); } r.fk(b); r.updateBones(); return out; }
  // on: these are the first frames of clothes that have just been put on
  take(r, bones, on) {
    if (r.second) { this.neural = r.second; if (r.second.why && !this.told) { this.told = true; this.second = null; this.cfg.solver = 'own'; console.warn('NeDO: ' + r.second.why); this.onSolver?.(r.second.why); } }
    // While a slider is moved, the hairdresser is often one style ahead of the picture. Guides of another style would pull these strands all over the place
    if (r.hair && this.strands?.g.made === r.made) this.strands.take(r.hair); if (!r.long && !r.second) { this.ms += (r.ms / Math.max(1, (r.dt || STEP) / STEP) - this.ms) * .1; if (this.w && (this.eased ? this.ms < 8 : this.ms > 15)) { this.eased = !this.eased; this.set({ steps: this.eased ? 7 : 10 }); } } // a slow or busy processor gets fewer, longer steps
    if (!on && (this.leaving.length || (this.any && !r.out.some(g => this.parts[g.slot]?.key === g.key)))) return; this.then = bones; for (const g of r.out) { const p = this.parts[g.slot]; if (!p || p.key !== g.key || (!p.worn && !on)) continue; p.worn = true; p.ib.array.set(g.v); p.ib.needsUpdate = true; p.mesh.visible = this.live; if (p.hard) { p.hard.update(g.v, 8, p.veil); p.hard.mesh.visible = this.live; } }
  }
  // joint motion since the frame the cloth was computed for
  follow() { const T = this.then, B = this.h.rig.bones, D = this.bones.data; if (!T) return; for (let j = 0; j < 127; j++) { const o = j * 12, t = T.subarray(o, o + 12), b = B.subarray(o, o + 12); const e = back(t, 0, 0, 0), x = back(t, 1, 0, 0), y = back(t, 0, 1, 0), z = back(t, 0, 0, 1); for (let r = 0; r < 3; r++) { const q = r * 4, f = v => b[q] * v[0] + b[q + 1] * v[1] + b[q + 2] * v[2]; const c = f(e); D[o + q] = f(x) - c; D[o + q + 1] = f(y) - c; D[o + q + 2] = f(z) - c; D[o + q + 3] = c + b[q + 3]; } } this.bones.tex.needsUpdate = true; }
  show(on) { this.live = on; for (const p of [...this.leaving, ...Object.values(this.parts)]) if (p.worn) { p.mesh.visible = on; if (p.hard) p.hard.mesh.visible = on; } }
}
export { PIECES };
