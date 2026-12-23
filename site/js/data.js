// Binary container: u32 header length, JSON header, then typed arrays (little endian).
const T = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, u8: Uint8Array, i8: Int8Array };
// files may be gzip-compressed; the first two bytes tell
export async function inflate(buf) { const b = new Uint8Array(buf, 0, 2); return b[0] === 0x1f && b[1] === 0x8b ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf; }
export function unpack(buf) {
  const n = new DataView(buf).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const o = { meta: h.meta, shape: {} };
  for (const [k, [t, off, size, shape]] of Object.entries(h.arrays)) { o[k] = new T[t](buf, 4 + n + off, size); o.shape[k] = shape; }
  return o;
}
