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

// Fetches a binary file. Some places (Claude artifacts) hand a page only file types from a short list, and .bin is not on it: there the same bytes lie beside the page as text, in base64
// (tools/artifact.mjs writes it). Whatever is expected here is tried first, then the other. hear(n): so many bytes have come
export async function bytes(url, hear) {
  let why = ''; for (const text of globalThis.window?.claude ? [true, false] : [false, true]) {
    try {
      const r = await fetch(text ? url + '.txt' : url); if (!r.ok) { why ||= r.status; continue; } const P = []; let n = 0; if (hear && r.body) for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; P.push(value); n += value.length; hear(text ? n * .75 : n); }
      const b = hear && r.body ? await new Blob(P).arrayBuffer() : await r.arrayBuffer(); if (!text) return b; const t = new TextDecoder().decode(b); if (/^\s*</.test(t)) { why ||= 'a page came instead'; continue; } if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t).buffer; const s = atob(t), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o.buffer;
    } catch (e) { why ||= e.message; }
  } throw new Error(`Could not load ${url.split('/').pop()} (${why})`);
}
