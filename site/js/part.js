// One skinned render mesh fed by a Morph (positions and normals are updated on the CPU, skinned on the GPU).
import { THREE } from './gfx.js';
export class Part {
  constructor(morph, material, { index = null, attrs = {} } = {}) {
    this.m = morph; const d = morph.d, r = morph.r, g = this.geo = new THREE.BufferGeometry();
    const si = new Uint16Array(r * 4), sw = new Uint16Array(r * 4), uv = new Float32Array(r * 2);
    for (let i = 0; i < r; i++) { const v = d.vmap[i] * 4; for (let k = 0; k < 4; k++) { si[i * 4 + k] = d.si[v + k]; sw[i * 4 + k] = d.sw[v + k]; } uv[i * 2] = d.uv[i * 2] / 65535; uv[i * 2 + 1] = d.uv[i * 2 + 1] / 65535; }
    g.setAttribute('position', this.aP = new THREE.BufferAttribute(morph.outP, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', this.aN = new THREE.BufferAttribute(morph.outN, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('si', new THREE.BufferAttribute(si, 4)); g.setAttribute('sw', new THREE.BufferAttribute(sw, 4, true));
    for (const [n, [a, k]] of Object.entries(attrs)) { const o = new a.constructor(r * k); for (let i = 0; i < r; i++) for (let c = 0; c < k; c++) o[i * k + c] = a[d.vmap[i] * k + c]; g.setAttribute(n, new THREE.BufferAttribute(o, k, !(a instanceof Float32Array))); }
    const f = index || d.rf || d.face; g.setIndex(new THREE.BufferAttribute(r > 65535 ? new Uint32Array(f) : new Uint16Array(f), 1));
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  // show only the skin that clothes leave free
  limit(keep) { const m = this.m; m.limit(keep); this.geo.setIndex(new THREE.BufferAttribute(new Uint16Array(m.face || m.d.rf || m.d.face), 1)); this.mesh.visible = !!m.shown; }
  upload() { this.m.split(); this.aP.needsUpdate = this.aN.needsUpdate = true; }
}
