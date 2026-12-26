// Writes a binary glTF 2.0 file (.glb): one block of JSON that describes the scene and one block of numbers and pictures. Nothing here knows about people
// or about three.js; it takes typed arrays and plain objects. Units in the file are metres, as the format asks for.
const TYPE = { 1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4' }, KIND = new Map([[Int8Array, 5120], [Uint8Array, 5121], [Int16Array, 5122], [Uint16Array, 5123], [Uint32Array, 5125], [Float32Array, 5126]]), pad = n => (4 - n % 4) % 4;
export class GLB {
  constructor(about) { this.json = { asset: { version: '2.0', generator: about }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] }; this.bits = []; this.size = 0; this.used = new Set(); }
  list(k, v) { const L = this.json[k] ||= []; L.push(v); return L.length - 1; }
  // a: typed array with n numbers per entry. o: { norm: whole numbers that stand for 0..1, target: 'vertex' | 'index', range: write the smallest and largest value }
  numbers(a, n, { norm, target, range } = {}) {
    // every entry has to begin at a multiple of four bytes: three small numbers get a fourth
    const by = a.BYTES_PER_ELEMENT * n, wide = target === 'vertex' && by % 4 ? by + pad(by) : 0, bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let data = bytes; if (wide) { const m = a.length / n; data = new Uint8Array(m * wide); for (let i = 0; i < m; i++) data.set(bytes.subarray(i * by, i * by + by), i * wide); }
    const view = this.bytes(data, { ...(target ? { target: target === 'index' ? 34963 : 34962 } : {}), ...(wide ? { byteStride: wide } : {}) }), o = { bufferView: view, componentType: KIND.get(a.constructor), count: a.length / n, type: TYPE[n] }; if (norm) o.normalized = true;
    if (range) { const lo = new Array(n).fill(Infinity), hi = new Array(n).fill(-Infinity); for (let i = 0; i < a.length; i++) { const c = i % n; if (a[i] < lo[c]) lo[c] = a[i]; if (a[i] > hi[c]) hi[c] = a[i]; } o.min = lo; o.max = hi; } return this.list('accessors', o);
  }
  bytes(data, more = {}) { const at = this.size; this.bits.push(data); this.size += data.byteLength; const p = pad(this.size); if (p) { this.bits.push(new Uint8Array(p)); this.size += p; } return this.list('bufferViews', { buffer: 0, byteOffset: at, byteLength: data.byteLength, ...more }); }
  picture(data, mimeType, name, once = false) { const s = this.json.samplers ||= [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }, { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }]; return this.list('textures', { sampler: once ? 1 : 0, source: this.list('images', { name, mimeType, bufferView: this.bytes(data) }) }); }
  // an extension that is used somewhere has to be named once at the top
  ext(name, v) { this.used.add(name); return { [name]: v }; }
  material(m) { return this.list('materials', m); }
  // parts: [{ pos, nor, uv, col, joints, weights, index, material }] with typed arrays
  mesh(name, parts) {
    return this.list('meshes', { name, primitives: parts.map(p => { const a = { POSITION: this.numbers(p.pos, 3, { target: 'vertex', range: true }), NORMAL: this.numbers(p.nor, 3, { target: 'vertex' }) }; if (p.uv) a.TEXCOORD_0 = this.numbers(p.uv, 2, { target: 'vertex', norm: !(p.uv instanceof Float32Array) }); if (p.col) a.COLOR_0 = this.numbers(p.col, p.col.length / (p.pos.length / 3), { target: 'vertex', norm: true }); if (p.joints) { a.JOINTS_0 = this.numbers(p.joints, 4, { target: 'vertex' }); a.WEIGHTS_0 = this.numbers(p.weights, 4, { target: 'vertex', norm: true }); }
      const n = p.pos.length / 3, ix = n > 65534 ? Uint32Array.from(p.index) : Uint16Array.from(p.index); return { attributes: a, indices: this.numbers(ix, 1, { target: 'index' }), material: p.material }; }) });
  }
  node(o, parent) { const i = this.list('nodes', o); if (parent === undefined) this.json.scenes[0].nodes.push(i); else (this.json.nodes[parent].children ||= []).push(i); return i; }
  // tracks: [{ node, path: 'rotation' | 'translation', times, values }]
  animation(name, tracks) { const when = new Map(), samplers = [], channels = []; for (const t of tracks) { if (!when.has(t.times)) when.set(t.times, this.numbers(t.times, 1, { range: true })); samplers.push({ input: when.get(t.times), output: this.numbers(t.values, t.path === 'rotation' ? 4 : 3), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: t.node, path: t.path } }); } return this.list('animations', { name, samplers, channels }); }
  finish() {
    const J = this.json; J.buffers = [{ byteLength: this.size }]; if (this.used.size) J.extensionsUsed = [...this.used]; for (const k of ['meshes', 'materials', 'accessors', 'bufferViews', 'nodes']) if (!J[k].length) delete J[k];
    let text = new TextEncoder().encode(JSON.stringify(J)); if (pad(text.length)) { const t = new Uint8Array(text.length + pad(text.length)).fill(32); t.set(text); text = t; }
    const out = new Uint8Array(12 + 8 + text.length + 8 + this.size), v = new DataView(out.buffer); [0x46546C67, 2, out.length, text.length, 0x4E4F534A].forEach((x, i) => v.setUint32(i * 4, x, true)); out.set(text, 20); let at = 20 + text.length; v.setUint32(at, this.size, true); v.setUint32(at + 4, 0x004E4942, true); at += 8; for (const b of this.bits) { out.set(b, at); at += b.byteLength; } return out;
  }
}
