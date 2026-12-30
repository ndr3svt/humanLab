// The little studio: floor, a stool, a low step and a mug to pick up. Everything is built from code.
import { THREE, T } from './gfx.js';
const { Fn, vec2, vec3, vec4, float, uniform, texture, smoothstep, positionWorld, exp } = T;
// where step and stool stand. They come along: whoever has walked away and wants to sit down finds them there (bring)
const HOME = { step: [-150, -40], stool: [165, -60] };
export const STEP = { x: -150, z: -40, w: 130, d: 90, h: 15 }, STOOL = { x: 165, z: -60, h: 65.5, r: 17 };
function lathe(P, n = 48) { return new THREE.LatheGeometry(P.map(p => new THREE.Vector2(p[0], p[1])), n); }
function roundedBox(w, h, d, r = 1.2, s = 4) { const sh = new THREE.Shape(), x = w / 2 - r, z = d / 2 - r; sh.moveTo(-x, -d / 2); sh.lineTo(x, -d / 2); sh.absarc(x, -z, r, -Math.PI / 2, 0); sh.lineTo(w / 2, z); sh.absarc(x, z, r, 0, Math.PI / 2); sh.lineTo(-x, d / 2); sh.absarc(-x, z, r, Math.PI / 2, Math.PI); sh.lineTo(-w / 2, -z); sh.absarc(-x, -z, r, Math.PI, Math.PI * 1.5); const g = new THREE.ExtrudeGeometry(sh, { depth: h - r * .8, bevelEnabled: true, bevelThickness: r * .4, bevelSize: r * .4, bevelSegments: s, curveSegments: 6 }); g.rotateX(-Math.PI / 2); g.translate(0, r * .4, 0); return g; }
export class World {
  constructor(stage, X) {
    this.stage = stage; const s = stage.scene, add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (this.root ||= new THREE.Group()).add(o); return o; };
    // there is no floor to see, only what the person and the furniture do to it: cast shadows and soft contact shade
    this.k = { step: 1, stool: 1 }; this.quiet = false; const kS = this.uStep = uniform(1), kT = this.uStool = uniform(1), mid = this.mid = uniform(new THREE.Vector2()), at = this.at = uniform(new THREE.Vector2());
    this.feet = T.uniformArray([0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 1)), 'vec4');
    const box = Fn(([p]) => p.sub(at).sub(vec2(...HOME.step)).abs().sub(vec2(STEP.w / 2, STEP.d / 2)).max(0).length()), stool = Fn(([p]) => p.sub(at).sub(vec2(...HOME.stool)).length());
    const sm = new THREE.ShadowNodeMaterial(); sm.opacityNode = Fn(() => { const p = positionWorld.xz.toVar(); return smoothstep(150, 40, p.sub(mid).length()).max(smoothstep(95, 15, box(p)).mul(kS)).max(smoothstep(110, 30, stool(p)).mul(kT)).mul(stage.shade); })();
    sm.mrtNode = T.mrt({ skin: vec4(0), alb: vec4(0), cover: vec4(0) }); const plane = () => new THREE.CircleGeometry(3000, 48).rotateX(-Math.PI / 2), fl = add(plane(), sm); fl.castShadow = false; this.floor = fl;
    const om = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); om.colorNode = vec3(0, 0, 0); om.mrtNode = T.mrt({ skin: vec4(0), alb: vec4(0), cover: vec4(0) });
    om.opacityNode = Fn(() => { const p = positionWorld.xz.toVar(); let o = float(1); for (let i = 0; i < 4; i++) { const f = this.feet.element(i), d = p.sub(f.xz).length(), h = f.y.max(0); o = o.mul(float(1).sub(exp(d.mul(d).negate().div(h.mul(5).add(34))).mul(exp(h.mul(-.22))).mul(.6))); }
      o = o.mul(float(1).sub(smoothstep(34, 8, stool(p)).mul(.16).mul(kT))).mul(float(1).sub(exp(box(p).mul(-.16)).mul(.26).mul(kS))); return float(1).sub(o).mul(.9); })();
    const ol = this.shade = add(plane(), om, 0, .05); ol.castShadow = ol.receiveShadow = false; ol.renderOrder = 1;
    const G = this.G = { step: new THREE.Group(), stool: new THREE.Group() }; this.root.add(G.step, G.stool); const put = (g, ...a) => { const o = add(...a); g.add(o); return o; };
    // step: pale plaster
    const wood = (c, k = 1, amt = 1) => { const m = new THREE.MeshStandardNodeMaterial(), g = texture(X.noise, vec2(positionWorld.x.add(positionWorld.y.mul(.3)).mul(.012), positionWorld.z.mul(.16)).mul(k)); m.colorNode = vec4(c.mul(g.g.sub(.5).mul(.42 * amt).add(g.b.sub(.5).mul(.16 * amt)).add(1)), 1); m.roughness = .55; return m; };
    put(G.step, roundedBox(STEP.w, STEP.h, STEP.d, 1), wood(vec3(.74, .73, .71), 1, .12), STEP.x, 0, STEP.z);
    // stool: turned seat, four splayed legs, two rings
    const w = wood(vec3(.42, .25, .13), 1.6), metal = new THREE.MeshStandardNodeMaterial({ color: '#2b2d30', roughness: .38, metalness: .85 }); put(G.stool, lathe([[0, 0], [15.6, 0], [16.8, .7], [17.1, 2], [16.6, 3.3], [14.5, 3.7], [8, 3.1], [0, 2.9]]), w, STOOL.x, STOOL.h - 3.4, STOOL.z);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, top = new THREE.Vector3(Math.cos(a) * 11, STOOL.h - 3.2, Math.sin(a) * 11), bot = new THREE.Vector3(Math.cos(a) * 18, 0, Math.sin(a) * 18), d = top.clone().sub(bot), g = new THREE.CylinderGeometry(1.05, 1.05, d.length(), 14); const o = put(G.stool, g, metal, STOOL.x + (top.x + bot.x) / 2, (top.y + bot.y) / 2, STOOL.z + (top.z + bot.z) / 2); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
    for (const [h, r] of [[22, 15.6], [47, 13]]) put(G.stool, new THREE.TorusGeometry(r, .7, 10, 48).rotateX(Math.PI / 2), metal, STOOL.x, h, STOOL.z);
    // mug
    const cm = new THREE.MeshPhysicalNodeMaterial({ color: '#b8563d', roughness: .32, clearcoat: .5, clearcoatRoughness: .2, side: THREE.DoubleSide }), mug = this.mug = new THREE.Group(), body = new THREE.Mesh(lathe([[0, .5], [3.2, .5], [3.45, .1], [3.8, .2], [4.0, .8], [4.05, 5], [4.05, 9.2], [3.95, 9.5], [3.75, 9.4], [3.7, 9], [3.68, 1.2], [3.2, .9], [0, .9]], 56), cm), han = new THREE.Mesh(new THREE.TorusGeometry(2.35, .52, 12, 28, Math.PI * 1.08).rotateZ(-Math.PI * .54), cm), tea = new THREE.Mesh(new THREE.CircleGeometry(3.68, 40).rotateX(-Math.PI / 2), new THREE.MeshPhysicalNodeMaterial({ color: '#3a1c0c', roughness: .08 })); han.position.set(4.0, 5, 0); tea.position.y = 7.6; mug.add(body, han, tea); mug.traverse(o => { o.castShadow = o.receiveShadow = true; }); this.root.add(mug); this.placeMug([STEP.x + 30, STEP.h, STEP.z + 25]); s.add(this.root);
  }
  // dumbbells, cast iron in a rubber coat: head radius and width follow from the weight. They are made when somebody first wants them
  bell(s, kg, p, q, w = 1) {
    const B = this.bells ||= { l: {}, r: {} }; for (const k in B[s]) B[s][k].visible = +k === kg; if (!kg) return; let g = B[s][kg]; if (!g) {
      const [R, W, c] = { 1: [2.9, 3.2, '#8fa39a'], 5: [4.9, 5.2, '#59626b'] }[kg] || [6.2, 6.6, '#2f3135'], L = 6.3, e = .55, at = (pts, m) => { const o = new THREE.Mesh(lathe(pts, 40).rotateZ(-Math.PI / 2), m); o.castShadow = o.receiveShadow = true; return o; }, rubber = new THREE.MeshStandardNodeMaterial({ color: c, roughness: .72 }), steel = new THREE.MeshStandardNodeMaterial({ color: '#b9bcc0', roughness: .34, metalness: .9 });
      const head = d => at([[0, d], [R * .45, d], [R * .5, d + .12], [R - e, d + .12], [R, d + e], [R, d + W - e], [R - e, d + W], [R * .62, d + W], [R * .56, d + W - .25], [0, d + W - .25]], rubber); g = B[s][kg] = new THREE.Group(); g.add(at([[0, -L], [1.25, -L], [1.32, -4.4], [1.52, 0], [1.32, 4.4], [1.25, L], [0, L]], kg === 1 ? rubber : steel), head(L), head(-L - W)); this.root.add(g); }
    g.visible = true; g.position.set(...p); g.quaternion.copy(q); g.scale.setScalar(Math.max(.01, w)); }
  placeMug(p, q) { this.mug.position.set(...p); if (q) this.mug.quaternion.copy(q); else this.mug.rotation.set(0, .6, 0); }
  ground(x, z) { return this.k.step > .99 && Math.abs(x - STEP.x) < STEP.w / 2 + .5 && Math.abs(z - STEP.z) < STEP.d / 2 + .5 ? STEP.h : 0; }
  // Step, stool and mug move to where somebody has walked, while nobody sees them
  bring(x, z) { this.at.value.set(x, z); STEP.x = HOME.step[0] + x; STEP.z = HOME.step[1] + z; STOOL.x = HOME.stool[0] + x; STOOL.z = HOME.stool[1] + z; this.G.step.position.set(x, 0, z); this.G.stool.position.set(x, 0, z); this.placeMug([STEP.x + 30, STEP.h, STEP.z + 25]); }
  // keep the walker out of the stool. The room has no walls: the floor goes along
  bounds(p) { const dx = p.x - STOOL.x, dz = p.z - STOOL.z, d = Math.hypot(dx, dz), m = 34; if (this.k.stool > .5 && !this.free && d < m && d > .01) { p.x = STOOL.x + dx / d * m; p.z = STOOL.z + dz / d * m; } }
  // quiet room: the step, stool and mug rise when they are wanted and leave when nobody uses them any more
  props(want, dt, h, snap) {
    const m = h.motion, p = m.pos, a = h.actions, off = Math.hypot(p.x - this.at.value.x, p.z - this.at.value.y), used = a.sitting || a.holding || a.go; if (want && !used && off > 330) { if (this.k.step + this.k.stool > 0) want = false; else if (m.speed < 30) this.bring(p.x, p.z); else want = false; }
    const far = { step: Math.max(Math.abs(p.x - STEP.x) - STEP.w / 2, Math.abs(p.z - STEP.z) - STEP.d / 2) > 24 && m.groundY < .3, stool: Math.hypot(p.x - STOOL.x, p.z - STOOL.z) > 24 && !a.sitting };
    for (const n of ['step', 'stool']) { const k = this.k[n], up = want && (far[n] || k > 0), down = !want && far[n], go = up ? 1 : down ? 0 : k; this.k[n] = snap ? go : k + Math.sign(go - k) * Math.min(Math.abs(go - k), dt / .55); const e = this.k[n] * this.k[n] * (3 - 2 * this.k[n]); this.G[n].visible = e > .001; this.G[n].scale.y = Math.max(e, .001); this[n === 'step' ? 'uStep' : 'uStool'].value = e; }
    this.mug.visible = a.holding || this.k.step > .98;
  }
  update(h) { const m = h.motion; this.mid.value.set(m.pos.x, m.pos.z); for (const f of [this.floor, this.shade]) { f.position.x = m.pos.x; f.position.z = m.pos.z; } ['l_foot', 'l_ball', 'r_foot', 'r_ball'].forEach((n, i) => { const w = m.toWorld(m.J(n)); this.feet.array[i].set(w[0], Math.max(0, w[1] - (i % 2 ? 4.2 : 9.5) - this.ground(w[0], w[2])) + (this.ground(w[0], w[2]) ? 99 : 0), w[2], 1); }); }
}
