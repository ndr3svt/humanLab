// The page's side of clothes and hair physics: sends the moving body to the physics thread, receives cloth and hair guides, and draws the cloth.
// The graphics card keeps the last two states of clothes and hair, each with the pose it belongs to. What is drawn lies between them, at the moment the body is drawn for: each is carried there by
// the skeleton, and they are mixed by how far that moment lies between theirs. So a result that comes late or covers two steps never shows as a jerk. The picture lies just as far back in time as
// that needs (`late`, see human.js lead): a frame on a quick computer, a few on a slow one. Where that is not enough, time passes slower for everybody (clock.js), and no step is ever left out or joined with the next.
import { THREE, BoneTexture, T } from '../gfx.js';
import { Collider, bodySets } from './collider.js';
import { PIECES } from './tailor.js';
import { back } from './engine.js';
import { STEP } from '../clock.js';
import { Line, threads } from './line.js';
import { bytes } from '../data.js';
import { fabricMaterial, fabricUniforms, detailTexture, LOOKS } from './material.js';
import { Solids } from './solid.js';
// how many steps may be on their way at once, and what keeps the thread from making any
const LINE = 6, JOBS = /^(person|wear|head|groom|plan|nedo)$/;
// How much work goes into a step of the cloth, on a quick computer and on a slow one: rounds of the solver at least, how far cloth may be taken (cm) before it is looked up anew what it touches, rounds in between.
// A step stays a sixtieth of a second in both. Less than this does not do: with a slice of 4 cm arms come out of their sleeves (tools/inside.mjs)
const EFFORT = [{ steps: 10, slice: 2.5, per: 5 }, { steps: 7, slice: 3.2, per: 5 }];
export class Clothes {
  constructor(human, stage, { base, mode = 'auto', quality = 1 }) { this.h = human; this.stage = stage; this.base = base; this.mode = mode; this.parts = {}; this.leaving = []; this.claims = 0; this.busy = false; this.dt = 0; this.two = { bones: [new BoneTexture(128), new BoneTexture(128)], w: T.uniform(0) }; this.top = 0; this.zero = { x: 0, z: 0 }; this.laid = [null, null]; this.states = []; this.flight = []; this.jobs = 0; this.live = true; this.cfg = { gravity: 1, wind: [0, 0, 0], damping: 1, ...EFFORT[0], quality, on: true, self: true }; this.tools = {}; this.ms = 0; this.keep = null; }
  // the newest state: what everybody works with who does not draw
  get bones() { return this.two.bones[this.top]; }
  async init() {
    const h = this.h; this.col = new Collider(bodySets(h, h.rig.joints)); this.col.gather('base'); const [wasm, mesh] = await Promise.all(['physics.bin', 'mesh.bin'].map(f => bytes(this.base + f))), topo = { n: this.col.n, tri: this.col.tri, label: this.col.label, si: this.col.si, sw: this.col.sw, legs: Uint8Array.from(h.rig.joints, n => /_(upleg|lowleg|foot|talocrural|subtalar|transversetarsal|ball)/.test(n) ? 1 : 0), beyond: Uint8Array.from(h.rig.joints, n => /_(lowleg|foot|talocrural|subtalar|transversetarsal|ball|lowarm|wrist|thumb|index|middle|ring|pinky)/.test(n) ? 1 : 0), root: h.rig.J.root }; this.topo = topo;
    // mode: sync, on the page itself; auto, in as many threads as the computer has to spare; or a number of threads
    if (this.mode !== 'sync') try { this.w = this.belt = await Line.start(new URL('./worker.js', import.meta.url), +this.mode || threads(), () => ({ wasm: wasm.slice(0), mesh: mesh.slice(0), topo })); } catch (e) { console.warn('Cloth runs on the page: ' + e.message); this.w = this.belt = null; }
    if (!this.w) { const { ClothEngine } = await import('./engine.js'), { instance } = await WebAssembly.instantiate(wasm, {}), two = await WebAssembly.instantiate(mesh, {}); this.E = new ClothEngine(instance.exports, two.instance.exports); this.E.body(topo); }
  }
  ask(t, d = {}, move = []) { if (this.belt) { const job = JOBS.test(t) ? 1 : 0; this.jobs += job; return this.belt.ask(t, d, move).finally(() => { this.jobs -= job; }); } const E = this.E; if (this.line) return this.line = this.line.catch(() => {}).then(() => this.here(t, d)); return this.here(t, d); }
  // the same without a thread, on the page itself. As soon as the second solver is in play, one thing waits for the other here too
  here(t, d) { const E = this.E; try { return Promise.resolve(t === 'person' ? E.person(d.who) : t === 'cfg' ? Object.assign(E.cfg, d.cfg) : t === 'wear' ? E.wear(d.list) : t === 'head' ? E.hair.head(d.head) : t === 'groom' ? E.hair.groom(d.cfg, d.at) : t === 'hair' ? Object.assign(E.hair.cfg, d.cfg) : t === 'step' ? E.step(d.o) : t === 'nedo' ? E.second.open(d.file) : t === 'plan' ? E.plan(d.spec) : null); } catch (e) { return Promise.reject(e); } }
  set(cfg) { Object.assign(this.cfg, cfg); return this.ask('cfg', { cfg: { ...this.cfg } }); }
  // which solver moves the cloth: 'own', 'rest' (the neural one while the person stands still) or 'nedo' (always). Resolves to null, or to the reason why it cannot be
  async solver(kind) {
    if (kind !== 'own' && !this.second?.ok) { this.line ||= this.w ? null : Promise.resolve(); let r; try { const file = await bytes(this.base + 'nedo.bin'); r = await this.ask('nedo', { file }, this.w ? [file] : []); } catch (e) { r = { why: e.message }; } this.second = r; if (!r.ok) return r.why; }
    this.cfg.solver = kind; await this.set({}); if (this.share()) this.settled = false; return null;
  }
  // Who works out what (line.js). A garment costs by its points, hair by those of its guides. The second solver cannot share
  share() { const P = this.pieces || [], g = this.strands?.g; return !!this.belt?.split([...P.map(p => p.points), g ? g.guides * g.GK * .32 : 1200], (this.cfg.solver || 'own') !== 'own'); }
  // the body in the neutral pose at its full size: what the tailor measures
  person() {
    const h = this.h, r = h.rig, p = new Float32Array(204); for (let i = 136; i < 204; i++) p[i] = h.p[i]; const keep = r.param.slice(); r.fk(p); const bones = r.updateBones().slice(), joints = {}, mesh = {}; r.joints.forEach((n, j) => joints[n] = Array.from(r.t.slice(j * 3, j * 3 + 3))); r.fk(keep); r.updateBones();
    for (const k of ['body', 'arms', 'head']) { const m = h[k]; mesh[k] = { base: m.cpuSkin(bones, undefined, m.base), tri: m.triAll || m.tri }; } return this.ask('person', { who: { mesh, joints, bones, rest: this.col.gather('base', new Float32Array(this.col.n * 4)) } });
  }
  // the head as hair sees it: its shape, and once the maps that say where hair grows
  head() { const m = this.h.head, d = m.d, first = !this.knows, line = this.h.line.key, hr = first || line !== this.lineSent ? { hr: d.hr.slice() } : {}; this.knows = true; this.lineSent = line; return this.ask('head', { head: { base: m.base.slice(), ...hr, ...(first ? { tri: m.triAll || m.tri, pos: d.pos, face: d.face, vmap: d.vmap, fld: d.fld, si: d.si, sw: d.sw, joint: this.h.rig.J.c_head } : {}) } }); }
  groom(cfg) { this.fresh(); const m = this.h.motion, O = this.zero; return this.ask('groom', { cfg, at: { ramp: this.ramp(), x: m.pos.x - O.x, y: m.pos.y, z: m.pos.z - O.z, yaw: m.yaw } }); }
  // list: [{ slot, id, cut, moves, fabric, look }] from the skin outwards
  async wear(list, fit) {
    const turn = this.turn = (this.turn || 0) + 1, specs = this.specs = list.map(({ slot, id, cut, moves, acts, fabric, parts, covered }) => ({ slot, id, cut, moves, acts, fabric, parts, covered })), r = await this.ask('wear', { list: specs }); if (turn !== this.turn) return false; this.pieces = r.pieces; this.share(); const old = this.parts, now = {}; this.made = r.ms; this.bad = r.pieces.filter(g => g.bad).map(g => g.slot); if (this.bad.some(s => list.find(q => q.slot === s)?.snug)) return this.bad;       // never put on: see human.js wear()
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
    // Not marked as DynamicDrawUsage: three.js sends such a buffer again for every pass, changed or not. That was 14 MB for every picture, and the graphics card had it already. needsUpdate says when there is something new
    const satin = g.groups.some(q => LOOKS[q.fabric]?.satin), ibs = ['', 'B'].map(k => { const ib = new THREE.InterleavedBuffer(k ? v.slice() : v, 8), put = (name, n, o) => geo.setAttribute(name + k, new THREE.InterleavedBufferAttribute(ib, n, o)); put('position', 3, 0); put('normal', 3, 3); if (satin) put('weft', 1, 6); put('fold', 1, 7); return ib; }); geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2)); geo.setAttribute('si', new THREE.BufferAttribute(Uint16Array.from(g.si), 4)); geo.setAttribute('sw', new THREE.BufferAttribute(sw, 4, true)); geo.setAttribute('da', new THREE.BufferAttribute(g.da, 4)); if (g.au) geo.setAttribute('au', new THREE.BufferAttribute(g.au, 2)); geo.setIndex(new THREE.BufferAttribute(g.tri, 1));
    const u = fabricUniforms(), map = g.map && detailTexture(g.map), mats = g.groups.map(q => fabricMaterial(this.stage, this.two, this.h.X, u, { ...g, fabric: q.fabric }, map)), mesh = new THREE.Mesh(geo, mats.length > 1 ? mats : mats[0]); if (mats.length > 1) g.groups.forEach((q, i) => geo.addGroup(q.start, q.count, i)); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; this.h.group.add(mesh);
    const hard = g.solid ? new Solids(this.stage, this.two, g, u) : null; if (hard) { hard.mesh.visible = false; this.h.group.add(hard.mesh); } const C = this; return { key: g.key, slot: g.slot, id: g.id, mesh, mats, map, hard, ibs, get ib() { return ibs[C.top]; }, u, n, open: g.open };
  }
  // cloth deep inside the next layer is not drawn
  limit(p) { const v = p.veil, t = p.info.tri, was = p.hid || null, geo = p.mesh.geometry; if (!v && !was) return; const k = []; geo.clearGroups(); p.info.groups.forEach((q, j) => { const from = k.length; for (let i = q.start; i < q.start + q.count; i += 3) if (!v || !(v[t[i]] && v[t[i + 1]] && v[t[i + 2]])) k.push(t[i], t[i + 1], t[i + 2]); if (p.mats.length > 1 && k.length > from) geo.addGroup(from, k.length - from, j); }); p.hid = v; geo.setIndex(new THREE.BufferAttribute(new t.constructor(k), 1)); }
  get any() { for (const _ in this.parts) return true; return false; }
  // Everything the physics needs to know about the body right now. The physics counts in short numbers (32 bits): some kilometres from the middle of the world they would be too coarse for cloth. So it
  // has a middle of its own (zero), which comes along every two hundred metres
  pose(dt, act, early) { const h = this.h, m = h.motion, O = this.zero, X = m.pos.x - O.x, Z = m.pos.z - O.z, shift = X * X + Z * Z > 4e8 ? [-X, -Z] : null; if (shift) { O.x = m.pos.x; O.z = m.pos.z; } const near = t => { const q = {}; for (const k in t) q[k] = { ...t[k], ...Object.fromEntries(['grab', 'pins'].filter(n => t[k]?.[n]).map(n => [n, t[k][n].map(g => ({ ...g, to: [g.to[0] - O.x, g.to[1], g.to[2] - O.z] }))])) }; return q; }, o = { dt: Math.min(dt, .1), bones: h.rig.bones.slice(), rest: this.col.gather('cur', new Float32Array(this.col.n * 4), act && h.actShown && act.map((v, u) => v - h.actShown[u])), ramp: null, path: null, shift, x: m.pos.x - O.x, y: m.pos.y, z: m.pos.z - O.z, yaw: m.yaw, floor: m.groundY ?? 0, tools: near(this.toolsNow ? this.toolsNow() : this.tools) }; if (early) h.flesh.ahead(this.col, o.rest); const d = this.settled && this.sent ? this.leap(this.sent.t) : 1e9; if (d > 36) o.ramp = this.ramp(); else if (d > 11) o.path = this.ramp(this.sent.p); this.settled = true; this.sent = { p: h.p.slice(), t: h.rig.t.slice() }; return o; }
  // how far the joint that moved most has come since it was at t
  leap(t) { const T = this.h.rig.t; let d = 0; for (let i = 0; i < 381; i += 3) d = Math.max(d, (t[i] - T[i]) ** 2 + (t[i + 1] - T[i + 1]) ** 2 + (t[i + 2] - T[i + 2]) ** 2); return Math.sqrt(d); }
  // called every frame with the pose that is about to be drawn
  step(dt) { this.send(dt); this.follow(); }
  // Off to the physics with the pose the rig is in. act: how much every corrective shape will count in it, when it is a pose the body has not been built for yet. when: the moment it belongs to, on the
  // clock of the page (human.js lead). Then every step of the clock is a step of the clothes, however many of them fall into one picture: two at once come out differently from two one after the other,
  // and that would show. While the thread is busy they wait in a line, and when that is full the clock waits (room). Only while it sews or combs nobody waits: the skeleton carries the clothes for that long
  send(dt, act, when = -1) {
    const m = this.h.motion, L = this.at; this.dt += dt; if (L && Math.hypot(m.pos.x - L[0], m.pos.z - L[1]) > 45) this.settled = false; this.at = [m.pos.x, m.pos.z]; if (!this.any && !this.strands) { this.dt = 0; return; }
    if (this.claims || !(this.dt > 0) || (when < 0 ? this.busy : this.flight.length >= (this.jobs ? 1 : LINE))) return; const o = this.pose(when < 0 ? this.dt : dt, act, when >= 0), bones = o.bones; this.dt = 0;
    if (when >= 0) { const f = { when }, landed = () => { this.flight.splice(this.flight.indexOf(f), 1); this.busy = this.flight.length > 0; this.flying = this.busy ? performance.now() : 0; }; this.flight.push(f); this.busy = true; this.flying ||= performance.now(); this.ask('step', { o }, [o.rest.buffer]).then(r => { landed(); if (f.when !== null) this.take(r, bones, false, f.when); }, e => { landed(); const s = this.states.at(-1); if (s && f.when !== null) s.t = Math.max(s.t, f.when); console.warn('cloth: ' + e.message); }); return; }
    if (this.w) { this.busy = true; this.flying = performance.now(); this.ask('step', { o }, [o.rest.buffer]).then(r => { this.busy = false; this.flying = 0; this.take(r, bones); this.follow(); }, e => { this.busy = false; this.flying = 0; console.warn('cloth: ' + e.message); }); } else if (this.line) { this.busy = true; this.ask('step', { o }).then(r => { this.busy = false; this.take(r, bones); }, e => { this.busy = false; console.warn('cloth: ' + e.message); }); } else this.take(this.E.step(o), bones);
  }
  // How many more steps find a place in the line, and the newest moment clothes and hair are there for. Nobody waits for a thread that sews, or that has not answered for a second: it may be gone
  get away() { return this.jobs > 0 || (this.flying > 0 && performance.now() - this.flying > 1000); }
  get room() { return this.away ? Infinity : LINE - this.flight.length; }
  get known() { const s = this.states.at(-1); return this.away || !s || s.t < 0 ? Infinity : s.t; }
  // The poses between two moments, about three centimetres apart, so that arms and legs move the cloth aside instead of appearing inside it: from the pose
  // the clothes were fitted in, after dressing and whenever a limb has leapt too far to be followed (a recording is scrubbed); or from the
  // pose of the last frame, when it moved farther than a hand's breadth (a slow page)
  ramp(from) { const r = this.h.rig, b = this.h.p.slice(), a = from || new Float32Array(204); if (!from) for (let i = 136; i < 204; i++) a[i] = b[i]; r.fk(a); const t = r.t.slice(); r.fk(b); const n = Math.min(40, Math.max(from ? 6 : 16, Math.ceil(this.leap(t) / 3))), out = new Float32Array(n * 1536);
    for (let k = 0; k < n; k++) { const t = (k + 1) / n, e = from ? t : t * t * (3 - 2 * t); r.fk(b.map((v, i) => a[i] + (v - a[i]) * e)); out.set(r.updateBones(), k * 1536); } r.fk(b); r.updateBones(); return out; }
  // A new state has arrived. on: these are the first frames of clothes that have just been put on. when: the moment it belongs to; -1: nobody keeps a clock, and only this one counts
  take(r, bones, on, when = -1) {
    if (r.second) { this.neural = r.second; if (r.second.why && !this.told) { this.told = true; this.second = null; this.cfg.solver = 'own'; console.warn('NeDO: ' + r.second.why); this.onSolver?.(r.second.why); } }
    if (!r.long && !r.second) { this.ms += (r.ms / Math.max(1, (r.dt || STEP) / STEP) - this.ms) * .1; this.held = (this.held || 0) + 1; const e = this.effort || 0, to = this.ms > 13.5 ? 1 : this.ms < 8 ? 0 : e; if (this.w && to !== e && this.held > 60) { this.held = 0; this.effort = to; this.set(EFFORT[to]); } }      // a slow or busy processor gets less to do in every step
    const news = r.out.some(g => this.parts[g.slot]?.key === g.key); if (!on && (this.leaving.length || (this.any && !news))) { if (!(r.hair && when < 0)) return; r = { ...r, out: [] }; }
    for (const g of r.out) { const p = this.parts[g.slot]; if (p?.key === g.key && on) p.worn = true; if (p?.key === g.key && p.worn) { p.mesh.visible = this.live; if (p.hard) p.hard.mesh.visible = this.live; } }
    const s = { t: when, bones, out: r.out, hair: r.hair, made: r.made }; if (when < 0) { this.states = [s]; this.lay(s, 0); if (on) this.follow(); } else { if (this.states[0]?.t < 0) this.states = []; this.states.push(s); if (this.states.length > 9) this.states.shift(); }
  }
  // a state goes to the graphics card, into the first or the second place
  lay(s, at) {
    this.laid[at] = s; this.top = at; for (const p of [...Object.values(this.parts), ...this.leaving]) { if (!p.worn) continue; const g = s.out.find(g => g.slot === p.slot && g.key === p.key), ib = p.ibs[at]; ib.array.set(g ? g.v : p.ibs[1 - at].array); ib.needsUpdate = true; if (p.hard) p.hard.update(ib.array, 8, p.veil, at); }
    // While a slider is moved, the hairdresser is often one style ahead of the picture. Guides of another style would pull these strands all over the place
    if (this.strands) { if (s.hair && this.strands.g.made === s.made) this.strands.take(s.hair, at); else this.strands.same(at); }
  }
  // Only the newest state is left, in the first place: for whoever reads the clothes off instead of drawing them
  still() { const s = this.states.at(-1); if (!s) return; s.t = -1; this.states = [s]; this.lay(s, 0); for (const f of this.flight) f.when = null; this.follow(-1); }
  // the clock begins anew, or an hour is over: the newest state belongs to its first moment, or all of them to an hour earlier
  rebase(by) { if (by) { for (const s of this.states) s.t -= by; for (const f of this.flight) if (f.when !== null) f.when -= by; return; } for (const f of this.flight) f.when = null; this.states = this.states.slice(-1); if (this.states[0]) this.states[0].t = 0; }
  // Which two states the picture lies between, how far, and how the joints have moved since. shown: the moment of the picture
  follow(shown = -1) {
    const S = this.states, L = this.laid; if (!S.length) return; while (S.length > 1 && S[1].t <= shown) S.shift(); const b = shown < 0 ? S.at(-1) : S[1] || S[0], a = shown < 0 ? b : S[0];
    if (b !== a && L[0] !== a && L[1] !== a) this.lay(a, L[0] === b ? 1 : 0); if (L[0] !== b && L[1] !== b) this.lay(b, L[0] === a ? 1 : 0); const k = b === a ? 1 : Math.min(1, Math.max(0, (shown - a.t) / (b.t - a.t))); this.top = L[1] === b ? 1 : 0; this.late = a.t >= 0 && shown >= 0 ? shown - S.at(-1).t : 0;
    this.two.w.value = this.top ? k : 1 - k; this.strands?.mix(this.two.w.value); for (const i of [0, 1]) this.carry(L[i]?.bones, this.two.bones[i]);
  }
  carry(T, tex) { const B = this.h.rig.bones, D = tex.data; if (!T) return; for (let j = 0; j < 127; j++) { const o = j * 12, t = T.subarray(o, o + 12), b = B.subarray(o, o + 12); const e = back(t, 0, 0, 0), x = back(t, 1, 0, 0), y = back(t, 0, 1, 0), z = back(t, 0, 0, 1); for (let r = 0; r < 3; r++) { const q = r * 4, f = v => b[q] * v[0] + b[q + 1] * v[1] + b[q + 2] * v[2]; const c = f(e); D[o + q] = f(x) - c; D[o + q + 1] = f(y) - c; D[o + q + 2] = f(z) - c; D[o + q + 3] = c + b[q + 3]; } } tex.tex.needsUpdate = true; }
  show(on) { this.live = on; for (const p of [...this.leaving, ...Object.values(this.parts)]) if (p.worn) { p.mesh.visible = on; if (p.hard) p.hard.mesh.visible = on; } }
}
export { PIECES };
