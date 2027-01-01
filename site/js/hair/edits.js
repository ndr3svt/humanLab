// What the hair brushes have changed, per guide hair: how far each of its points was moved (d, cm, in the head's space), how much of its length is left
// (l, 1 = all) and what colour its points were given (c, red green blue amount). In a recipe that is three short texts. No DOM: the worker reads them too.
const B64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.slice(i, i + 8192)); return btoa(s); };
// n items of `ch` numbers: runs of untouched items, then differences from the item before, seven bits at a time. Untouched means equal to `idle`
export function pack(a, ch, scale, idle = 0) {
  const b = [], n = a.length / ch, p = new Int32Array(ch), q = new Int32Array(ch), put = v => { v >>>= 0; while (v > 127) { b.push(v & 127 | 128); v >>>= 7; } b.push(v); }; let run = 0, any = false;
  for (let i = 0; i < n; i++) { let same = true; for (let c = 0; c < ch; c++) { q[c] = Math.round((a[i * ch + c] - idle) * scale); if (q[c]) same = false; } if (same) { run++; continue; } any = true; put(run); run = 0; for (let c = 0; c < ch; c++) { const d = q[c] - p[c]; put(d << 1 ^ d >> 31); p[c] = q[c]; } } return any ? B64(b) : '';
}
export function unpack(s, out, ch, scale, idle = 0, lo = -60, hi = 60) {
  out.fill(idle); if (!s) return out; const t = atob(s), n = out.length / ch, p = new Int32Array(ch); let k = 0, i = 0; const get = () => { let v = 0, m = 0, c; do { c = t.charCodeAt(k++); v |= (c & 127) << m; m += 7; } while (c & 128 && k < t.length); return v; };
  while (k < t.length && i < n) { i += get(); if (i >= n) break; for (let c = 0; c < ch; c++) { const v = get(); p[c] += v >>> 1 ^ -(v & 1); out[i * ch + c] = Math.min(hi, Math.max(lo, p[c] / scale + idle)); } i++; } return out;
}
export class Edits {
  constructor(n, K) { this.n = n; this.K = K; this.d = new Float32Array(n * K * 3); this.l = new Float32Array(n).fill(1); this.c = new Uint8Array(n * K * 4); }
  static read(o, n, K) { const e = new Edits(n, K); if (o) { unpack(o.d, e.d, 3, 200); unpack(o.l, e.l, 1, 250, 1, .02, 1); unpack(o.c, e.c, 4, 1, 0, 0, 255); } return e; }
  write() { const o = {}, d = pack(this.d, 3, 200), l = pack(this.l, 1, 250, 1), c = pack(this.c, 4, 1); if (d) o.d = d; if (l) o.l = l; if (c) o.c = c; return o; }
}
const TEXT = /^[A-Za-z0-9+/]*=*$/;
// only what is well formed gets into a recipe
export const clean = o => { const r = {}; if (o && typeof o === 'object') for (const k of ['d', 'l', 'c']) if (typeof o[k] === 'string' && o[k] && o[k].length < 6e5 && TEXT.test(o[k])) r[k] = o[k]; if (Number.isInteger(o?.s)) r.s = o.s; if (Number.isInteger(o?.v)) r.v = o.v; return r.d || r.l || r.c ? r : null; };
