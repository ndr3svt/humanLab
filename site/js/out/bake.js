// Much of how the person looks is worked out by shaders while a picture is drawn: skin from melanin and blood, make-up, weaves, prints. Other programs do not
// have these shaders. So every part is drawn once more, flat, the way its texture lies, with the same formulas; what comes out are ordinary pictures.
import { THREE, T } from '../gfx.js';
const { abs } = Math, { vec2, vec3, vec4, float, attribute, dot, normalize, cross } = T;
// what to write down for every spot. All of it is colour, as far as a picture is concerned
const flat = n => vec4(n.max(0).min(1), 1), KINDS = {
  color: m => flat(T.sRGBTransferOETF(m.colorNode.rgb.max(0).min(1))),
  // as glTF wants it: red for shade in corners, green for roughness, blue for metal
  rough: m => flat(vec3(m.aoNode ? float(m.aoNode) : 1, m.roughnessNode ? float(m.roughnessNode) : m.roughness, m.metalnessNode ? float(m.metalnessNode) : m.metalness || 0)),
  // The slope of the surface against the plain mesh. Drawn flat, one step to the right is one step along the texture, so the two directions a normal map is made
  // of can be read off the picture. On mirrored pieces the material takes them the wrong way round
  normal: m => { const P = T.positionView, N = T.normalView, dx = T.dFdx(P), dy = T.dFdy(P), n = m.normalNode || N, side = dot(cross(dx, dy), N).sign(), a = normalize(dx.sub(N.mul(dot(N, dx)))), b = normalize(dy.sub(N.mul(dot(N, dy)))); return flat(normalize(vec3(dot(n, a).mul(side), dot(n, b).mul(side), dot(n, N).max(.05))).mul(.5).add(.5)); },
  linear: m => vec4(m.colorNode.rgb.max(0).min(1), 1),
};
// The colours of each piece run out over its edge by a few pixels, so that nothing of the empty sheet shows along a seam; the rest is filled with their average
function spread(px, n, far = 12) {
  const S = n * n, on = new Uint8Array(S), sum = [0, 0, 0], beside = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1]; let count = 0, front = []; for (let i = 0; i < S; i++) if (px[i * 4 + 3]) { on[i] = 1; count++; for (let c = 0; c < 3; c++) sum[c] += px[i * 4 + c]; }
  const next = i => { const x = i % n; for (let k = 0; k < 4; k++) { if ((k === 0 && !x) || (k === 1 && x === n - 1)) continue; const j = i + beside[k]; if (j >= 0 && j < S && !on[j]) { on[j] = 2; front.push(j); } } }; for (let i = 0; i < S; i++) if (on[i] === 1) next(i);
  for (let s = 0; s < far && front.length; s++) { const now = front; front = []; for (const i of now) { let a = 0, b = 0, c = 0, m = 0; for (const d of beside) { const j = i + d; if (j < 0 || j >= S || on[j] !== 1 || abs(j % n - i % n) > 1) continue; a += px[j * 4]; b += px[j * 4 + 1]; c += px[j * 4 + 2]; m++; } if (m) { px[i * 4] = a / m; px[i * 4 + 1] = b / m; px[i * 4 + 2] = c / m; } } for (const i of now) { on[i] = 1; px[i * 4 + 3] = 255; } for (const i of now) next(i); }
  if (count) for (let i = 0; i < S; i++) if (!px[i * 4 + 3]) for (let c = 0; c < 4; c++) px[i * 4 + c] = c < 3 ? sum[c] / count : 255; return px;
}
export class Baker {
  constructor(stage) { this.stage = stage; this.made = []; }
  // the same formulas, put down flat. at: where in the picture (0..1 from the top left)
  material(src, kind, at) {
    const m = new THREE.NodeMaterial(); m.side = THREE.FrontSide; m.depthTest = m.depthWrite = false; m.blending = THREE.NoBlending; m.lights = false; m.positionNode = src.positionNode; m.vertexNode = vec4(at.mul(vec2(2, -2)).add(vec2(-1, 1)), .5, 1); m.fragmentNode = KINDS[kind](src); this.made.push(m); return m;
  }
  async read(objects, w, h, float32) {
    const r = this.stage.renderer, scene = new THREE.Scene(), rt = new THREE.RenderTarget(w, h, { type: float32 ? THREE.FloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), keep = [r.getRenderTarget(), r.getMRT(), r.autoClear], mask = this.stage.camera.layers.mask; scene.add(...objects); for (const o of objects) o.frustumCulled = false;
    try { this.stage.camera.layers.set(0); r.setMRT(null); r.setRenderTarget(rt); r.autoClear = true; r.render(scene, this.stage.camera); r.setRenderTarget(keep[0]); r.setMRT(keep[1]); r.autoClear = keep[2]; this.stage.camera.layers.mask = mask; let a = await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
      // rows may come with padding, and WebGL counts them from below
      const row = w * 4, wide = a.length / h; if (wide !== row) { const b = new a.constructor(row * h); for (let y = 0; y < h; y++) b.set(a.subarray(y * wide, y * wide + row), y * row); a = b; } if (r.coordinateSystem === THREE.WebGLCoordinateSystem) { const b = new a.constructor(a.length); for (let y = 0; y < h; y++) b.set(a.subarray((h - 1 - y) * row, (h - y) * row), y * row); a = b; } return a;
    } finally { this.stage.camera.layers.mask = mask; rt.dispose(); }
  }
  // parts: [{ geo, mat, index, at }] geo: the geometry as it is drawn, index: its triangles, at: Float32Array with the place of each vertex in the picture
  async picture(parts, kind, size) {
    const objects = parts.map(p => { const g = bundle(p.geo, p.at); g.setIndex(new THREE.BufferAttribute(p.turned ||= turned(p.index, p.at), 1)); const o = new THREE.Mesh(g, this.material(p.mat, kind, attribute('laid', 'vec2'))); o.matrixAutoUpdate = false; if (p.matrix) { o.matrix.copy(p.matrix); o.matrixWorldNeedsUpdate = true; } return o; }); return spread(await this.read(objects, size, size), size);
  }
  // the colour at every vertex, for parts without a texture. Returns linear colour, four numbers each
  async vertices(geo, mat, matrix) {
    const n = geo.attributes.position.count, w = 256, h = Math.ceil(n / w), at = new Float32Array(n * 2); for (let i = 0; i < n; i++) { at[i * 2] = (i % w + .5) / w; at[i * 2 + 1] = (Math.floor(i / w) + .5) / h; }
    const g = bundle(geo, at), o = new THREE.Points(g, this.material(mat, 'linear', attribute('laid', 'vec2'))); o.matrixAutoUpdate = false; if (matrix) { o.matrix.copy(matrix); o.matrixWorldNeedsUpdate = true; } return (await this.read([o], w, h, true)).subarray(0, n * 4);
  }
  dispose() { for (const m of this.made) m.dispose(); this.made = []; }
}
// WebGPU takes eight lists for the vertices at most, and the head already has that many: here all lists of plain numbers become one, together with the place in the picture
function bundle(geo, at) {
  const g = new THREE.BufferGeometry(), n = geo.attributes.position.count, L = [['laid', at, 2]]; for (const k in geo.attributes) { const a = geo.attributes[k]; if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) L.push([k, a.array, a.itemSize]); else g.setAttribute(k, a); }
  const w = L.reduce((s, l) => s + l[2], 0), o = new Float32Array(n * w), b = new THREE.InterleavedBuffer(o, w); let c = 0; for (const [k, s, m] of L) { for (let i = 0; i < n; i++) for (let q = 0; q < m; q++) o[i * w + c + q] = s[i * m + q]; g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, m, c)); c += m; } return g;
}
// every triangle has to face the viewer when it is laid out flat, or it would not be drawn
function turned(index, at) { const o = new Uint32Array(index); for (let t = 0; t < o.length; t += 3) { const a = o[t] * 2, b = o[t + 1] * 2, c = o[t + 2] * 2; if ((at[b] - at[a]) * (at[c + 1] - at[a + 1]) - (at[b + 1] - at[a + 1]) * (at[c] - at[a]) > 0) { const x = o[t + 1]; o[t + 1] = o[t + 2]; o[t + 2] = x; } } return o; }
// --- pictures as files
export async function jpeg(px, size, quality = .92) { const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, size * size * 4), size, size), 0, 0); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', quality)); return new Uint8Array(await b.arrayBuffer()); }
// PNG by hand: a canvas would forget the colour of see-through pixels, and leaves with dark edges are what comes of that
let table = null; export const crc = b => { table ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; }); let c = 0xFFFFFFFF; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };
export async function png(px, w, h) {
  const raw = new Uint8Array((w * 4 + 1) * h); for (let y = 0; y < h; y++) raw.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1); const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (name, d) => { const o = new Uint8Array(d.length + 12), v = new DataView(o.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) o[4 + i] = name.charCodeAt(i); o.set(d, 8); v.setUint32(d.length + 8, crc(o.subarray(4, d.length + 8))); return o; }, head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = 6;
  return new Uint8Array(await new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))]).arrayBuffer());
}
