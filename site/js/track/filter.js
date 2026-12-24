// One Euro filter (Casiez et al. 2012): steady when still, quick when moving. Works on a whole array at once.
export class Euro {
  constructor(n, { cut = 1.4, beta = 4, dcut = 1.5 } = {}) { this.x = new Float32Array(n); this.d = new Float32Array(n); this.cut = cut; this.beta = beta; this.dcut = dcut; this.on = false; }
  reset() { this.on = false; }
  run(v, dt) {
    const { x, d } = this, n = x.length; if (!this.on || dt > .4) { x.set(v); d.fill(0); this.on = true; return x; } dt = Math.max(dt, .004); const a = c => 1 / (1 + 1 / (6.283 * c * dt)), ad = a(this.dcut);
    for (let i = 0; i < n; i++) { d[i] += ((v[i] - x[i]) / dt - d[i]) * ad; x[i] += (v[i] - x[i]) * a(this.cut + this.beta * Math.abs(d[i])); } return x;
  }
}
// Smooths a finished recording forwards and backwards at once, so nothing lags. rows: arrays or null where nothing was seen.
export function smoothRows(rows, sigma, gap = 8) {
  const N = rows.length, w = [], R = Math.ceil(sigma * 2.5); for (let k = -R; k <= R; k++) w.push(Math.exp(-k * k / (2 * sigma * sigma)));
  const f = rows.slice(); let last = -1; for (let i = 0; i < N; i++) if (rows[i]) { if (last >= 0 && i - last > 1 && i - last <= gap) for (let j = last + 1; j < i; j++) { const t = (j - last) / (i - last); f[j] = rows[last].map((v, q) => v + (rows[i][q] - v) * t); } last = i; }
  return f.map((r, i) => { if (!r) return null; const o = new Float32Array(r.length); let s = 0; for (let k = -R; k <= R; k++) { const q = f[i + k]; if (!q) continue; const g = w[k + R]; s += g; for (let j = 0; j < o.length; j++) o[j] += q[j] * g; } for (let j = 0; j < o.length; j++) o[j] /= s; return o; });
}
