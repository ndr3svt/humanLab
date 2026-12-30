import { breeze, studio } from './studio.js';
// Moving hair. A couple of hundred guide strands are simulated (gravity, inertia, fixed length) and pushed off the
// real skin and clothes; the visible hairs follow them on the GPU through a small texture of displacements.
import { THREE } from './gfx.js';
export class HairSim {
  // guides: [{ pts: [[x,y,z] x K] in the head's rest space, goal: [K] how firmly each point keeps its groomed place }]
  constructor(guides, K, { head, skull = null, damp = .93, hold = 0 }) {
    const N = this.N = guides.length, M = N * K; this.K = K; this.head = head; this.skull = skull; this.damp = damp; this.hold = hold;
    this.rest = new Float32Array(M * 3); this.goal = new Float32Array(M); this.len = new Float32Array(M); this.p = new Float32Array(M * 3); this.q = new Float32Array(M * 3); this.g = new Float32Array(M * 3);
    guides.forEach((g, i) => { for (let k = 0; k < K; k++) { const o = i * K + k; this.rest.set(g.pts[k], o * 3); this.goal[o] = g.goal[k]; if (k) this.len[o] = Math.hypot(g.pts[k][0] - g.pts[k - 1][0], g.pts[k][1] - g.pts[k - 1][1], g.pts[k][2] - g.pts[k - 1][2]); } });
    this.data = new Float32Array(M * 4); this.tex = new THREE.DataTexture(this.data, K, N, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true; this.fresh = true;
    // each guide leans on its neighbours a little, so that a mane moves as one
    this.nb = guides.map((g, i) => guides.map((h, j) => [Math.hypot(...g.pts[0].map((v, c) => v - h.pts[0][c])) + (g.side === h.side ? 0 : 50), j]).filter(a => a[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, 4).map(a => a[1]));
  }
  // bones: posed matrices in the body frame; place: { x, y, z, yaw } of the body in the world; body: Collider
  step(dt, bones, place, body, cfg = studio.physics) {
    // Advance in seconds, even on a 120/144 Hz display. Cap catch-up after a suspended tab.
    this.acc = Math.min(3, (this.acc || 0) + Math.max(0,dt)*60);
    let n = Math.floor(this.acc+1e-7);
    this.acc -= n;
    if (!this.fresh && !n) return;
    const drag = Math.pow(this.damp,cfg.damping);
    body.friction = cfg.friction;
    const { N, K, rest, goal, len, p, q, g } = this, M = N * K, o = this.head * 12, m = bones.subarray(o, o + 12), c = Math.cos(place.yaw), s = Math.sin(place.yaw), X = place.x, Y = place.y, Z = place.z;
    for (let i = 0; i < M; i++) { const a = i * 3, x = rest[a], y = rest[a + 1], z = rest[a + 2], u = m[0] * x + m[1] * y + m[2] * z + m[3], v = m[4] * x + m[5] * y + m[6] * z + m[7], w = m[8] * x + m[9] * y + m[10] * z + m[11]; g[a] = c * u + s * w + X; g[a + 1] = v + Y; g[a + 2] = c * w - s * u + Z; }
    if (!this.short) body.place(bones, c, s, X, Y, Z);
    if (this.fresh || Math.hypot(p[0] - g[0], p[1] - g[1], p[2] - g[2]) > 40) { p.set(g); q.set(g); n = this.short ? 5 : 24; this.fresh = false; this.at = null; this.time = 0; }
    // most of the air travels with the body, or running would blow the hair out flat
    if (this.at) { const dx = (X - this.at[0]) * .72, dz = (Z - this.at[1]) * .72; if (Math.hypot(dx, dz) < 40) for (let i = 0; i < M; i++) if (goal[i] < 1) { const a = i * 3; p[a] += dx; q[a] += dx; p[a + 2] += dz; q[a + 2] += dz; } } this.at = [X, Z];
    const sc = Math.hypot(m[0], m[4], m[8]), G = -980 / 3600 * .8 * cfg.gravity;
    for (let it = 0; it < n; it++) {
      const wind = breeze(cfg,this.time);
      this.time+=1/60;
      for (let i = 0; i < M; i++) { const a = i * 3, k = goal[i]; if (k >= 1) { q[a] = p[a]; q[a + 1] = p[a + 1]; q[a + 2] = p[a + 2]; p[a] = g[a]; p[a + 1] = g[a + 1]; p[a + 2] = g[a + 2]; continue; }
        let x = (p[a] - q[a]) * drag, y = (p[a + 1] - q[a + 1]) * drag, z = (p[a + 2] - q[a + 2]) * drag; const l = Math.hypot(x, y, z); if (l > 5) { const f = 5 / l; x *= f; y *= f; z *= f; } q[a] = p[a]; q[a + 1] = p[a + 1]; q[a + 2] = p[a + 2];
        const air = .35 + .1*Math.sin(g[a+1]*.4+this.time*6);
        p[a] += x + air*wind[0]; p[a + 1] += y + G; p[a + 2] += z + air*wind[1]; p[a] += (g[a] - p[a]) * k; p[a + 1] += (g[a + 1] - p[a + 1]) * k; p[a + 2] += (g[a + 2] - p[a + 2]) * k; }
      // a tied tail keeps together: every guide leans towards the mean swing of the bundle
      if (this.hold) for (let k = 2; k < K; k++) { let x = 0, y = 0, z = 0; for (let i = 0; i < N; i++) { const a = (i * K + k) * 3; x += p[a] - g[a]; y += p[a + 1] - g[a + 1]; z += p[a + 2] - g[a + 2]; } x /= N; y /= N; z /= N; const h = this.hold; for (let i = 0; i < N; i++) { const a = (i * K + k) * 3; for (const [c, m] of [[0, x], [1, y], [2, z]]) { const e = (g[a + c] + m - p[a + c]) * h; p[a + c] += e; q[a + c] += e * .8; } } }
      this.flex(cfg.bend);
      this.taut(sc);
      if (!this.short) body.push(p, q, goal, M); if (this.skull) this.offHead(m, c, s, X, Y, Z); this.taut(sc);
    }
    // back to the body frame, as a displacement from the groomed shape
    const D = this.data, T = this.tmp ||= new Float32Array(M * 3); for (let i = 0; i < M; i++) { const a = i * 3; T[a] = p[a] - g[a]; T[a + 1] = p[a + 1] - g[a + 1]; T[a + 2] = p[a + 2] - g[a + 2]; }
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const b = i * K + k, a = b * 3; let x = T[a], y = T[a + 1], z = T[a + 2]; const h = .16; let u = 0, v = 0, w = 0; for (const j of this.nb[i]) { const e = (j * K + k) * 3; u += T[e]; v += T[e + 1]; w += T[e + 2]; } const f = this.nb[i].length || 1; if (this.nb[i].length) { x += (u / f - x) * h; y += (v / f - y) * h; z += (w / f - z) * h; } D[b * 4] = c * x - s * z; D[b * 4 + 1] = y; D[b * 4 + 2] = s * x + c * z; }
    this.tex.needsUpdate = true;
  }
  // Resist changes of curvature, not curvature itself. A compressed curl
  // returns to its original shape. Couple nearby guide velocities at contact.
  flex(resistance) {
    const {p,q,g,K,N,goal,nb}=this;
    for (let i=0;i<N;i++) for(let k=1;k<K-1;k++) {
      const j=i*K+k, a=j*3;
      if(goal[j]>=1) continue;
      for(let c=a;c<a+3;c++) {
        const bend=(p[c-3]-g[c-3]+p[c+3]-g[c+3])*.5-(p[c]-g[c]);
        p[c]+=bend*resistance*.62;
      }
      if(this.short || this.hold) continue;
      for(const other of nb[i]) {
        if(other<=i) continue;
        const b=(other*K+k)*3;
        const dx=p[a]-p[b],dy=p[a+1]-p[b+1],dz=p[a+2]-p[b+2];
        const d2=dx*dx+dy*dy+dz*dz;
        if(d2>=1.44 || d2<1e-6) continue;
        const d=Math.sqrt(d2), f=(1.2-d)*.16/d;
        for(let c=0;c<3;c++) {
          const move=(p[a+c]-p[b+c])*f;
          const slip=((p[a+c]-q[a+c])-(p[b+c]-q[b+c]))*.08;
          p[a+c]+=move; p[b+c]-=move;
          q[a+c]+=move+slip; q[b+c]-=move+slip;
        }
      }
    }
  }
  // fixed length from root to tip. Moving only the lower point would feed energy into the strand and whip it about, so each
  // correction is taken out of the velocity of the point above (Mueller et al., dynamic follow-the-leader)
  taut(sc) { const { N, K, p, q, len, goal } = this; for (let i = 0; i < N; i++) for (let k = 1; k < K; k++) { const b = i * K + k; if (goal[b] >= 1) continue; const a = b * 3, x = p[a] - p[a - 3], y = p[a + 1] - p[a - 2], z = p[a + 2] - p[a - 1], l = Math.hypot(x, y, z) || 1e-4, f = len[b] * sc / l - 1; p[a] += x * f; p[a + 1] += y * f; p[a + 2] += z * f; if (goal[b - 1] < 1) { q[a - 3] += x * f * .9; q[a - 2] += y * f * .9; q[a - 1] += z * f * .9; } } }
  offHead(m, c, s, X, Y, Z) { // the skull is known by direction, in the head's own frame
    const { p, goal } = this, k2 = 1 / (m[0] * m[0] + m[4] * m[4] + m[8] * m[8]);
    for (let i = 0; i < goal.length; i++) { if (goal[i] >= 1) continue; const a = i * 3, wx = p[a] - X, wy = p[a + 1] - Y - m[7], wz = p[a + 2] - Z, u = c * wx - s * wz - m[3], w = s * wx + c * wz - m[11], lx = (m[0] * u + m[4] * wy + m[8] * w) * k2, ly = (m[1] * u + m[5] * wy + m[9] * w) * k2, lz = (m[2] * u + m[6] * wy + m[10] * w) * k2; if (ly < 157) continue;
      const S = this.skull, d = [lx - S.c[0], ly - S.c[1], lz - S.c[2]], l = Math.hypot(...d), r = S.r(d, l) + .35; if (l >= r || l < .01) continue; const f = r / l - 1, e = [d[0] * f, d[1] * f, d[2] * f], gx = m[0] * e[0] + m[1] * e[1] + m[2] * e[2], gy = m[4] * e[0] + m[5] * e[1] + m[6] * e[2], gz = m[8] * e[0] + m[9] * e[1] + m[10] * e[2]; p[a] += c * gx + s * gz; p[a + 1] += gy; p[a + 2] += c * gz - s * gx; }
  }
}
// The posed skin of neck, torso and upper arms as points with normals in a grid; hair is kept outside it.
export class Collider {
  // sets: [{ m: Morph, use(x, y, z, i) }]
  constructor(sets) {
    const I = []; for (const s of sets) { const P = s.m.d.pos; for (let i = 0; i < s.m.n; i++) if (s.use(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i)) I.push([s.m, i]); }
    this.I = I; const n = this.n = I.length; this.r = new Float32Array(n * 6); this.w = new Float32Array(n * 6); this.next = new Int32Array(n); this.gap = 1; this.y0 = 0;
  }
  // after the body changed shape: rest points and normals
  shape() { const seen = new Map(); for (const [m] of this.I) if (!seen.has(m)) { const cur = m.cur, nrm = m.nrm, tri = m.tri; m.cur = m.base; m.nrm = new Float32Array(m.n * 3); m.tri = m.triAll || tri; m.normals(); seen.set(m, m.nrm); m.cur = cur; m.nrm = nrm; m.tri = tri; } this.I.forEach(([m, i], k) => { const N = seen.get(m); for (let c = 0; c < 3; c++) { this.r[k * 6 + c] = m.base[i * 3 + c]; this.r[k * 6 + 3 + c] = N[i * 3 + c]; } }); }
  place(b, c, s, X, Y, Z) {
    const { I, r, w, n } = this; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let k = 0; k < n; k++) { const m = I[k][0].d, i = I[k][1] * 4, a = k * 6, x = r[a], y = r[a + 1], z = r[a + 2], u = r[a + 3], v = r[a + 4], t = r[a + 5]; let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
      for (let q = 0; q < 4; q++) { const f = m.sw[i + q] * 1.5259e-5; if (!f) continue; const o = m.si[i + q] * 12; px += f * (b[o] * x + b[o + 1] * y + b[o + 2] * z + b[o + 3]); py += f * (b[o + 4] * x + b[o + 5] * y + b[o + 6] * z + b[o + 7]); pz += f * (b[o + 8] * x + b[o + 9] * y + b[o + 10] * z + b[o + 11]); nx += f * (b[o] * u + b[o + 1] * v + b[o + 2] * t); ny += f * (b[o + 4] * u + b[o + 5] * v + b[o + 6] * t); nz += f * (b[o + 8] * u + b[o + 9] * v + b[o + 10] * t); }
      const l = 1 / (Math.hypot(nx, ny, nz) || 1), wx = c * px + s * pz + X, wy = py + Y, wz = c * pz - s * px + Z; w[a] = wx; w[a + 1] = wy; w[a + 2] = wz; w[a + 3] = (c * nx + s * nz) * l; w[a + 4] = ny * l; w[a + 5] = (c * nz - s * nx) * l;
      if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wy < y0) y0 = wy; if (wy > y1) y1 = wy; if (wz < z0) z0 = wz; if (wz > z1) z1 = wz; }
    const C = this.C = 1 / 3.6, nx = this.nx = Math.floor((x1 - x0) * C) + 1, ny = this.ny = Math.floor((y1 - y0) * C) + 1, nz = this.nz = Math.floor((z1 - z0) * C) + 1, L = nx * ny * nz; this.o = [x0, y0, z0]; if (!this.cells || this.cells.length < L) this.cells = new Int32Array(L * 2); this.cells.fill(-1, 0, L);
    for (let k = 0, a = 0; k < n; k++, a += 6) { const i = (Math.floor((w[a] - x0) * C) * ny + Math.floor((w[a + 1] - y0) * C)) * nz + Math.floor((w[a + 2] - z0) * C); this.next[k] = this.cells[i]; this.cells[i] = k; }
  }
  push(p, q, goal, M) {
    const { w, next, cells, C, nx, ny, nz, gap } = this, [x0, y0, z0] = this.o;
    for (let i = 0; i < M; i++) { if (goal[i] >= 1) continue; const a = i * 3, x = p[a], y = p[a + 1], z = p[a + 2], gx = Math.floor((x - x0) * C), gy = Math.floor((y - y0) * C), gz = Math.floor((z - z0) * C); if (gx < -1 || gy < -1 || gz < -1 || gx > nx || gy > ny || gz > nz) continue; let bd = 1e9, bi = -1;
      for (let u = Math.max(0, gx - 1), ue = Math.min(nx - 1, gx + 1); u <= ue; u++) for (let v = Math.max(0, gy - 1), ve = Math.min(ny - 1, gy + 1); v <= ve; v++) for (let t = Math.max(0, gz - 1), te = Math.min(nz - 1, gz + 1), r = (u * ny + v) * nz; t <= te; t++) for (let k = cells[r + t]; k >= 0; k = next[k]) { const o = k * 6, dx = w[o] - x, dy = w[o + 1] - y, dz = w[o + 2] - z, e = dx * dx + dy * dy + dz * dz; if (e < bd) { bd = e; bi = o; } }
      if (bi < 0) continue; const d = (x - w[bi]) * w[bi + 3] + (y - w[bi + 1]) * w[bi + 4] + (z - w[bi + 2]) * w[bi + 5]; if (d >= gap) continue; const f = Math.min(2.5, gap - d); p[a] += w[bi + 3] * f; p[a + 1] += w[bi + 4] * f; p[a + 2] += w[bi + 5] * f;
      // friction: hair lying on a shoulder stays there instead of sliding like water
      const k = this.friction ?? .28; q[a] += (p[a] - q[a]) * k; q[a + 1] += (p[a + 1] - q[a + 1]) * k; q[a + 2] += (p[a + 2] - q[a + 2]) * k; }
  }
}
