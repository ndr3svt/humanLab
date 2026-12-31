// The skin in every frame, in WebAssembly (pipeline/mesh/mesh.c): adding up changes of shape, normals of the surface as it is bent, the points of the finer mesh.
// A mesh that is taken in keeps its arrays (cur, nrm, outP ...), only that they now lie in the memory of the module, so everything else reads and writes them as before.
const FIELDS = ['n', 'r', 'nt', 'ne', 'nl', 'base', 'cur', 'nrm', 'P', 'M', 'N', 'si', 'sw', 'tri', 'vm', 'op', 'on', 'tuck', 'cst', 'ci', 'cd', 'cs', 'est', 'ei', 'ed', 'es', 'ea', 'eb', 'rim', 'relief', 'live', 'uw', 'ui', 'cage', 'area', 'tight'], AT = Object.fromEntries(FIELDS.map((k, i) => [k, i]));
export class Posed {
  static async load(buf) { const mod = await WebAssembly.compile(buf), take = async (...meshes) => new Posed((await WebAssembly.instantiate(mod, {})).exports, meshes); take.bare = async () => (await WebAssembly.instantiate(mod, {})).exports; return take; }
  constructor(x, meshes) {
    this.x = x; const all = [], jobs = meshes.map((m, k) => { const want = {}, d = m.d, T = m.T, w = (key, K, n, from) => { const o = { K, n, from }; want[key] = o; all.push(o); }, n = m.n, r = m.r, tri = m.triAll || m.tri; w('cur', Float32Array, n * 3, m.cur); w('nrm', Float32Array, n * 3, m.nrm); w('P', Float32Array, n * 4); w('M', Float32Array, n * 12); w('N', Float32Array, n * 4); if (m.feels) { w('area', Float32Array, n); w('tight', Float32Array, n, new Float32Array(n).fill(1)); } w('si', Uint8Array, n * 4, d.si); w('sw', Float32Array, n * 4, Float32Array.from(d.sw, v => v / 65535)); w('tri', Uint32Array, tri.length, tri);
      if (m.outP !== m.cur) { w('vm', Uint32Array, r, d.vmap); w('op', Float32Array, r * 3); w('on', Float32Array, r * 3); w('tuck', Float32Array, n * 3); }
      if (T) { w('ea', Uint32Array, T.ea.length, T.ea); w('eb', Uint32Array, T.eb.length, T.eb); w('rim', Uint8Array, T.rim.length, T.rim); w('relief', Float32Array, n); w('live', Uint32Array, T.ea.length, Uint32Array.from({ length: T.ea.length }, (_, i) => i)); }
      else if (d.ui) { w('base', Float32Array, n * 3, m.pos); w('uw', Float32Array, n * 6, m.uw); w('ui', Uint16Array, n * 6, d.ui); w('cage', Float32Array, m.nc * 3); }
      else { w('base', Float32Array, n * 3, m.base); if (d.co_st) { w('cst', Uint32Array, 3001, d.co_st); w('ci', Uint16Array, d.co_i.length, d.co_i); w('cd', Int16Array, d.co_d.length, d.co_d); w('cs', Float32Array, 3000, d.co_s); } if (d.ex_st) { w('est', Uint32Array, 73, d.ex_st); w('ei', Uint16Array, d.ex_i.length, d.ex_i); w('ed', Int16Array, d.ex_d.length, d.ex_d); w('es', Float32Array, 72, d.ex_s); } }
      return { m, k, want }; });
    let p = x.heap() + 15 & ~15; for (const o of all) { o.p = p; p += o.n * o.K.BYTES_PER_ELEMENT + 31 & ~15; } const more = p - x.memory.buffer.byteLength; if (more > 0) x.memory.grow(Math.ceil(more / 65536)); const B = x.memory.buffer; for (const o of all) { o.v = new o.K(B, o.p, o.n); if (o.from) o.v.set(o.from); }
    this.bones = new Float32Array(B, x.shared(0), 1536); for (let j = 0; j < 128; j++) this.bones[j * 12] = this.bones[j * 12 + 5] = this.bones[j * 12 + 10] = 1; this.act = new Float32Array(B, x.shared(1), 3000); this.face = new Float32Array(B, x.shared(2), 72);
    for (const { m, k, want } of jobs) {
      const S = new Int32Array(B, x.mesh(k), FIELDS.length); for (const f in want) S[AT[f]] = want[f].p; S[AT.n] = m.n; S[AT.r] = m.r; S[AT.nt] = (m.triAll || m.tri).length / 3; if (m.T) S[AT.ne] = S[AT.nl] = m.T.ea.length; const v = Object.fromEntries(Object.entries(want).map(([f, o]) => [f, o.v])), one = m.outP === m.cur;
      m.cur = v.cur; m.nrm = v.nrm; if (one) { m.outP = v.cur; m.outN = v.nrm; } else { m.outP = v.op; m.outN = v.on; } if (v.base) { if (v.cage) { m.pos = v.base; m.cage = v.cage; } else m.base = v.base; } if (v.relief) m.relief = v.relief; m.posed = { of: this, x, k, S, v, tri: m.tri === (m.triAll || m.tri) ? m.tri : null, tuck: null }; this.sync(m);
    }
  }
  // joints of this pose, how strongly each corrective is at work, the face
  set(bones, act) { this.bones.set(bones.length > 1536 ? bones.subarray(0, 1536) : bones); this.on = !!act; if (act) this.act.set(act); }
  // from now on the skin is measured against the shape it has in this moment
  keep(m) { this.x.mesh_keep(m.posed.k); }
  // after clothes were put on or taken off: which triangles are left, which correctives still matter
  sync(m) {
    const q = m.posed, { v, S } = q; if (q.tri !== m.tri) { q.tri = m.tri; v.tri.set(m.tri); S[AT.nt] = m.tri.length / 3; } if (v.live) { const L = m.live; if (L) v.live.set(L); else v.live.forEach((_, i) => v.live[i] = i); S[AT.nl] = L ? L.length : m.T.ea.length; }
    if (v.cst && q.co !== m.co) { q.co = m.co; const c = m.co, d = m.d; v.cst.set(c ? c.st : d.co_st); v.ci.set(c ? c.i : d.co_i); v.cd.set(c ? c.d : d.co_d); }
    this.stale = true;
  }
  morph(m, expr, act) { if (expr) this.face.set(expr); this.x.mesh_morph(m.posed.k, expr ? 1 : 0, act ? 1 : 0); return m.cur; }
  drape(m) { this.x.mesh_cage(m.posed.k); }
  light(m, posed) { if (!posed) this.x.mesh_pose(m.posed.k); this.x.mesh_light(m.posed.k); return m.nrm; }
  curve(coarse, fine) { this.x.mesh_curve(coarse.posed.k, fine.posed.k); }
  split(m) { const q = m.posed, t = m.tuck || null; if (q.tuck !== t) { q.tuck = t; if (t) q.v.tuck.set(t.length > q.v.tuck.length ? t.subarray(0, q.v.tuck.length) : t); } this.x.mesh_split(q.k, t ? 1 : 0); }
}
