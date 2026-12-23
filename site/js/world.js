// The little studio: floor, a stool, a low step and a mug to pick up. Everything is built from code.
import { THREE, T } from './gfx.js';
const { Fn, vec2, vec3, vec4, float, uniform, texture, mix, smoothstep, positionWorld, exp } = T;
export const STEP = { x: -150, z: -40, w: 130, d: 90, h: 15 }, STOOL = { x: 165, z: -60, h: 65.5, r: 17 };
function lathe(P, n = 48) { return new THREE.LatheGeometry(P.map(p => new THREE.Vector2(p[0], p[1])), n); }
function roundedBox(w, h, d, r = 1.2, s = 4) { const sh = new THREE.Shape(), x = w / 2 - r, z = d / 2 - r; sh.moveTo(-x, -d / 2); sh.lineTo(x, -d / 2); sh.absarc(x, -z, r, -Math.PI / 2, 0); sh.lineTo(w / 2, z); sh.absarc(x, z, r, 0, Math.PI / 2); sh.lineTo(-x, d / 2); sh.absarc(-x, z, r, Math.PI / 2, Math.PI); sh.lineTo(-w / 2, -z); sh.absarc(-x, -z, r, Math.PI, Math.PI * 1.5); const g = new THREE.ExtrudeGeometry(sh, { depth: h - r * .8, bevelEnabled: true, bevelThickness: r * .4, bevelSize: r * .4, bevelSegments: s, curveSegments: 6 }); g.rotateX(-Math.PI / 2); g.translate(0, r * .4, 0); return g; }
export class World {
  constructor(stage, X) {
    this.stage = stage; const s = stage.scene, add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (this.root ||= new THREE.Group()).add(o); return o; };
    // floor: fades into the backdrop; soft contact occlusion under the feet, stool and step
    this.feet = T.uniformArray([0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 1)), 'vec4'); const fm = new THREE.MeshStandardNodeMaterial({ transparent: true });
    const occ = Fn(() => { const p = positionWorld.toVar(); let o = float(1); for (let i = 0; i < 4; i++) { const f = this.feet.element(i), d = p.xz.sub(f.xz).length(), h = f.y.max(0); o = o.mul(float(1).sub(exp(d.mul(d).negate().div(h.mul(5).add(34))).mul(exp(h.mul(-.22))).mul(.72))); } const st = p.xz.sub(vec2(STOOL.x, STOOL.z)).length(); o = o.mul(float(1).sub(smoothstep(34, 8, st).mul(.28))); const q = p.xz.sub(vec2(STEP.x, STEP.z)).abs().sub(vec2(STEP.w / 2, STEP.d / 2)), sd = q.max(0).length(); return o.mul(float(1).sub(exp(sd.mul(-.16)).mul(.42))); });
    const nz = texture(X.noise, positionWorld.xz.mul(.0042)), nf = texture(X.noise, positionWorld.xz.mul(.021)); fm.colorNode = vec4(stage.floorC.mul(nz.r.sub(.5).mul(.12).add(nf.g.sub(.5).mul(.07)).add(1)).mul(occ()), 1); fm.roughnessNode = nf.r.mul(.25).add(.48); fm.opacityNode = smoothstep(620, 190, positionWorld.xz.length()); fm.envMapIntensity = .6;
    const fl = add(new THREE.CircleGeometry(700, 72).rotateX(-Math.PI / 2), fm); fl.castShadow = false; this.floor = fl;
    // step: painted plywood
    const wood = (c, k = 1) => { const m = new THREE.MeshStandardNodeMaterial(), g = texture(X.noise, vec2(positionWorld.x.add(positionWorld.y.mul(.3)).mul(.012), positionWorld.z.mul(.16)).mul(k)); m.colorNode = vec4(c.mul(g.g.sub(.5).mul(.42).add(g.b.sub(.5).mul(.16)).add(1)), 1); m.roughness = .55; return m; };
    add(roundedBox(STEP.w, STEP.h, STEP.d, 1), wood(vec3(.56, .43, .30)), STEP.x, 0, STEP.z);
    // stool: turned seat, four splayed legs, two rings
    const w = wood(vec3(.42, .25, .13), 1.6), metal = new THREE.MeshStandardNodeMaterial({ color: '#2b2d30', roughness: .38, metalness: .85 }); add(lathe([[0, 0], [15.6, 0], [16.8, .7], [17.1, 2], [16.6, 3.3], [14.5, 3.7], [8, 3.1], [0, 2.9]]), w, STOOL.x, STOOL.h - 3.4, STOOL.z);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, top = new THREE.Vector3(Math.cos(a) * 11, STOOL.h - 3.2, Math.sin(a) * 11), bot = new THREE.Vector3(Math.cos(a) * 18, 0, Math.sin(a) * 18), d = top.clone().sub(bot), g = new THREE.CylinderGeometry(1.05, 1.05, d.length(), 14); const o = add(g, metal, STOOL.x + (top.x + bot.x) / 2, (top.y + bot.y) / 2, STOOL.z + (top.z + bot.z) / 2); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
    for (const [h, r] of [[22, 15.6], [47, 13]]) add(new THREE.TorusGeometry(r, .7, 10, 48).rotateX(Math.PI / 2), metal, STOOL.x, h, STOOL.z);
    // mug
    const cm = new THREE.MeshPhysicalNodeMaterial({ color: '#b8563d', roughness: .32, clearcoat: .5, clearcoatRoughness: .2, side: THREE.DoubleSide }), mug = this.mug = new THREE.Group(), body = new THREE.Mesh(lathe([[0, .5], [3.2, .5], [3.45, .1], [3.8, .2], [4.0, .8], [4.05, 5], [4.05, 9.2], [3.95, 9.5], [3.75, 9.4], [3.7, 9], [3.68, 1.2], [3.2, .9], [0, .9]], 56), cm), han = new THREE.Mesh(new THREE.TorusGeometry(2.35, .52, 12, 28, Math.PI * 1.08).rotateZ(-Math.PI * .54), cm), tea = new THREE.Mesh(new THREE.CircleGeometry(3.68, 40).rotateX(-Math.PI / 2), new THREE.MeshPhysicalNodeMaterial({ color: '#3a1c0c', roughness: .08 })); han.position.set(4.0, 5, 0); tea.position.y = 7.6; mug.add(body, han, tea); mug.traverse(o => { o.castShadow = o.receiveShadow = true; }); this.root.add(mug); this.placeMug([STEP.x + 30, STEP.h, STEP.z + 25]); s.add(this.root);
  }
  placeMug(p, q) { this.mug.position.set(...p); if (q) this.mug.quaternion.copy(q); else this.mug.rotation.set(0, .6, 0); }
  ground(x, z) { return Math.abs(x - STEP.x) < STEP.w / 2 + .5 && Math.abs(z - STEP.z) < STEP.d / 2 + .5 ? STEP.h : 0; }
  // keep the walker out of the stool and inside the room
  bounds(p) { const dx = p.x - STOOL.x, dz = p.z - STOOL.z, d = Math.hypot(dx, dz), m = 34; if (!this.free && d < m && d > .01) { p.x = STOOL.x + dx / d * m; p.z = STOOL.z + dz / d * m; } const r = Math.hypot(p.x, p.z); if (r > 430) { p.x *= 430 / r; p.z *= 430 / r; } }
  update(h) { const m = h.motion; ['l_foot', 'l_ball', 'r_foot', 'r_ball'].forEach((n, i) => { const w = m.toWorld(m.J(n)); this.feet.array[i].set(w[0], Math.max(0, w[1] - (i % 2 ? 4.2 : 9.5) - this.ground(w[0], w[2])) + (this.ground(w[0], w[2]) ? 99 : 0), w[2], 1); }); }
}
