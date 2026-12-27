// The page's binary container for Node: read and write site/data/*.bin (see site/js/data.js and packer.py for the format)
import fs from 'fs'; import zlib from 'zlib';
export const DATA = new URL('../site/data/', import.meta.url).pathname;
export { unpack } from '../site/js/data.js';
import { unpack } from '../site/js/data.js';
export const raw = f => { let b = fs.readFileSync(f.includes('/') ? f : DATA + f); if (b[0] === 31 && b[1] === 139) b = zlib.gunzipSync(b); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export const read = f => unpack(raw(f));
const KIND = new Map([[Float32Array, 'f32'], [Int16Array, 'i16'], [Uint16Array, 'u16'], [Int32Array, 'i32'], [Uint32Array, 'u32'], [Uint8Array, 'u8'], [Int8Array, 'i8']]);
// arrays: { name: typed array } or { name: [typed array, shape] }
export function write(f, arrays, meta = {}) {
  const h = { meta, arrays: {} }, parts = []; let off = 0; for (const k in arrays) { const [a, shape] = Array.isArray(arrays[k]) ? arrays[k] : [arrays[k], [arrays[k].length]], pad = (4 - off % 4) % 4; if (pad) parts.push(Buffer.alloc(pad)); off += pad; h.arrays[k] = [KIND.get(a.constructor), off, a.length, shape]; const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); parts.push(b); off += b.length; }
  let j = Buffer.from(JSON.stringify(h)); j = Buffer.concat([j, Buffer.alloc((8 - (j.length % 4)) % 4, 32)]); const n = Buffer.alloc(4); n.writeUInt32LE(j.length); const b = zlib.gzipSync(Buffer.concat([n, j, ...parts]), { level: 9 }); b[9] = 255; fs.writeFileSync(f.includes('/') ? f : DATA + f, b); return b.length;
}
// one scale for each column of rows of n numbers, 16 bits each
export function small(rows, n) { const s = new Float32Array(n), m = rows.length / n, q = new Int16Array(rows.length); for (let i = 0; i < rows.length; i++) s[i % n] = Math.max(s[i % n], Math.abs(rows[i])); for (let c = 0; c < n; c++) s[c] = Math.max(s[c], 1e-9) / 32767; for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) q[r * n + c] = Math.round(rows[r * n + c] / s[c]); return [q, s]; }
