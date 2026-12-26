// From a photo to a person: reads it (read.js), fits the head to it (fit.js) and writes shape and colours into the recipe. The picture stays in this tab and is not
// kept: a recipe only gets the twenty numbers of the face, three colours and a note that they come from a photo, because such a person always stays dressed.
//   const p = new Photo(lab); await p.open(say); await p.add(file); p.into(recipe, 1)
import { points, colours } from './read.js';
import { fit, angles, average, marks, FACE, MID, POINTS as N } from './fit.js';
import { tone, irises, hair } from './tint.js';
import { SHAPES, faceFrom } from '../track/face.js';
import { EXPR } from '../face.js';
import { THREE } from '../gfx.js';
const { min, max, abs, round } = Math, clamp = (x, a, b) => min(b, max(a, x)), MOUTH = [[.5, ['jawDrop']], [.3, ['lipCornerPuller_L', 'lipCornerPuller_R']], [.3, ['upperLipRaiser_L', 'upperLipRaiser_R']], [.3, ['lowerLipDepressor_L', 'lowerLipDepressor_R']]], CLEAR = /^(lipCornerPuller|cheekRaiser|jawDrop|lipPucker|lipFunneler|eyesClosed|innerBrowRaiser|outerBrowRaiser|upperLidRaiser|upperLipRaiser)/;
export class Photo {
  constructor(lab) { this.lab = lab; this.views = []; this.found = null; }
  // the face tracker (7.6 MB, once) and the list that says where its points sit on our head
  async open(say = () => {}) {
    const t = this.track = await this.lab.animate(); if (t.mode) t.stop(); await t.load((f, all) => say(all ? `Fetching the face finder, ${round(f * 100)} % of ${(all / 1e6).toFixed(1)} MB` : 'Starting the face finder'), ['face']);
    if (!this.marks) { const f = await fetch(this.lab.base + 'marks.bin'); if (!f.ok) throw Error('A file for reading photos did not arrive. Check the connection.'); this.marks = marks(await f.arrayBuffer()); }
  }
  // file: a picture as chosen by the person. Returns how the face stands in it, or throws a sentence that can be shown
  async add(file, second) {
    let pic; try { pic = await createImageBitmap(file); } catch { throw Error('This picture could not be opened. JPEG, PNG and WebP work.'); } const k = min(1, 1600 / max(pic.width, pic.height)), c = Object.assign(document.createElement('canvas'), { width: round(pic.width * k), height: round(pic.height * k) }); c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height); pic.close?.();
    const p = await points(this.track, c); if (!p) throw Error('No face was found in this picture. It works best from the front, in even light, with the whole face in view.'); const wide = Math.hypot(p.at[468] - p.at[908], p.at[469] - p.at[909]) / k; if (wide < 60) throw Error('The face is too small in this picture. Come closer, or crop it.');
    const v = { pic: c, ...p }; v.look = this.expression(v.shapes); const one = this.solve([v]), yaw = angles(one.views[0].R)[0]; if (!second && abs(yaw) > 40) throw Error('The face is turned away too far. Take one that looks towards the camera first.'); if (abs(yaw) > 65) throw Error('The face is turned away too far. Half to the side is enough.');
    v.colours = colours(c, c.width, c.height, p.at, this.scalp(v.pose, one.coef)); if (second) this.views[1] = v; else this.views = [v]; for (const q of this.views) q.off = null; this.found = this.solve(this.views); return this.found.error;
  }
  // where the scalp above the forehead lies in the picture, as far as it faces the camera, half a centimetre out: on the head that belongs to the face shapes c
  scalp({ R, x, y, s, far }, c) {
    const h = this.lab.human, m = h.head, { hr, pos, id, ids } = m.d, F = m.nrm, n = m.n * 3, o = [], more = Array.from({ length: 20 }, (_, k) => ((c?.[20 + k] ?? h.coef[20 + k]) - h.coef[20 + k]) * ids[20 + k]);
    for (let i = 0; i < m.n; i++) { if (hr[i * 4] < 200 || pos[i * 3 + 1] < 166.5) continue; const a = i * 3; if (R[6] * F[a] + R[7] * F[a + 1] + R[8] * F[a + 2] < .3) continue; const p = [0, 1, 2].map(q => { let v = m.base[a + q] + F[a + q] * .5 - MID[q]; for (let k = 0; k < 20; k++) v += more[k] * id[(20 + k) * n + a + q]; return v; }), e = s / (1 - far * (R[6] * p[0] + R[7] * p[1] + R[8] * p[2])); o.push([x + e * (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]), y - e * (R[3] * p[0] + R[4] * p[1] + R[5] * p[2])]); } const step = max(1, Math.floor(o.length / 600)); return o.filter((_, i) => i % step === 0);
  }
  solve(views) { const o = fit(views.map(v => ({ at: v.at, rest: this.rest(v), moves: this.moves(v), ...(v.off ? { off: v.off, more: .7 } : {}) })), this.slope(), this.marks, { sex: this.lab.r.sex }); o.views.forEach((q, i) => { const v = views[i]; v.pose = q; MOUTH.forEach(([, L], k) => { for (const n of L) v.look.expr[EXPR.indexOf(n)] = clamp(v.look.expr[EXPR.indexOf(n)] + q.moved[k], 0, 1.1); }); }); return o; }
  // The tracker draws unusual faces towards the usual and has its habits with every turn of the head. So it is asked about our own head as well, seen from the same
  // side and with the same expression: where it is wrong there, by an amount that is known, it is wrong in the photo too. Repeated, this ends with the face in which
  // the tracker sees the same as in the photo. show(coef): puts a face on the person, without sewing anything
  async compare(show, say = () => {}, rounds = 2) {
    const { lab } = this, h = lab.human, st = lab.stage, cam = st.camera, was = { expr: h.expr.slice(), gaze: { ...h.gaze }, live: h.live, pos: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, view: cam.view && { ...cam.view }, clay: st.clay.value, light: st.lightName }, M = this.marks; lab.frozen = true; st.clay.value = 0; if (was.light !== 'studio') st.light('studio'); h.face.bt = -1;
    try {
      for (let it = 0; it < rounds; it++) {
        say(`Comparing with our own head, ${it + 1} of ${rounds}`); const c0 = this.found.coef, mu = average(lab.r.sex); show(c0);
        for (const v of this.views) {
          // the head stays where it is, the camera goes to where it was for the photo
          h.expr.set(v.look.expr); h.gaze.yaw = v.look.gaze[0]; h.gaze.pitch = v.look.gaze[1]; h.live = false; h.once = false; h.dt = 0; h.refresh(); h.group.updateMatrixWorld(); const G = new THREE.Matrix4().multiplyMatrices(h.group.matrixWorld, h.headM), { R, far } = v.pose, d = 1 / far, W = st.renderer.domElement.width, H = st.renderer.domElement.height, to = p => new THREE.Vector3(...p).applyMatrix4(G), mid = to(MID); cam.position.copy(to([0, 1, 2].map(i => MID[i] + R[6 + i] * d))); cam.up.copy(to([0, 1, 2].map(i => MID[i] + R[3 + i])).sub(mid).normalize()); cam.fov = 2 * Math.atan(13.5 / d * max(1, H / W)) * 57.2958; cam.clearViewOffset(); cam.lookAt(mid); cam.up.set(0, 1, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); h.refresh(); st.focus(...mid.toArray(), 46);
          st.render(); await new Promise(r => requestAnimationFrame(r)); st.render(); const pic = v.mirror ||= document.createElement('canvas'), n = min(W, H); pic.width = pic.height = min(640, n); const x = pic.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#c4c8ca'; x.fillRect(0, 0, pic.width, pic.width); x.drawImage(st.renderer.domElement, (W - n) / 2, (H - n) / 2, n, n, 0, 0, pic.width, pic.width);
          const p = await points(this.track, pic); if (!p) continue; const P = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(G), z = pic.width / n, s = H / 2 * cam.projectionMatrix.elements[5] / d * z, off = new Float32Array(N * 2), q = new THREE.Vector3(), cur = h.head.cur; for (let i = 0; i < N; i++) { q.fromArray(cur, M.at[i] * 3).applyMatrix4(P); const X = ((q.x + 1) / 2 * W - (W - n) / 2) * z, Y = ((1 - q.y) / 2 * H - (H - n) / 2) * z; off[i * 2] = (p.at[i * 2] - X) / s; off[i * 2 + 1] = (Y - p.at[i * 2 + 1]) / s; for (let k = 0; k < 20; k++) for (const e of [0, 1]) off[i * 2 + e] -= (c0[20 + k] - (mu[20 + k] || 0)) * M.more[(i * 2 + e) * 20 + k]; } v.off = off;
        }
        this.found = this.solve(this.views);
      }
      show(this.found.coef); return this.found.error;
    } finally { h.expr.set(was.expr); Object.assign(h.gaze, was.gaze); h.live = was.live; st.clay.value = was.clay; if (was.light !== 'studio') st.light(was.light); cam.position.copy(was.pos); cam.quaternion.copy(was.q); cam.fov = was.fov; if (was.view?.enabled) cam.setViewOffset(was.view.fullWidth, was.view.fullHeight, was.view.offsetX, was.view.offsetY, was.view.width, was.view.height); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); h.once = false; h.dt = 0; h.refresh(); lab.frozen = false; }
  }
  // how the places on the head move with the face shapes
  slope() { if (this.J) return this.J; const { id, ids } = this.lab.human.head.d, n = this.lab.human.head.n * 3, { at } = this.marks, J = this.J = new Float64Array(N * 60); for (let i = 0; i < N; i++) for (let k = 0; k < 20; k++) for (let c = 0; c < 3; c++) J[i * 60 + k * 3 + c] = id[(20 + k) * n + at[i] * 3 + c] * ids[20 + k]; return J; }
  // Only what is unmistakable counts as expression: a smile, an open or pointed mouth, closed eyes, raised brows. Off calm faces the tracker reads raised chins and pressed
  // lips, and those are the face itself
  expression(shapes) { const S = Float32Array.from(SHAPES, k => shapes?.[k] || 0), o = faceFrom(S, this.marks.zero, 1); for (let k = 0; k < 72; k++) o.expr[k] = CLEAR.test(EXPR[k]) ? max(0, o.expr[k] - .2) / .8 : 0; return o; }
  // An open mouth the tracker hardly reports, but the gap between the lips shows it. With closed lips nothing is up for discussion: then it is the face
  moves(v) { const { d, n } = this.lab.human.head, { at } = this.marks, D = (a, b) => Math.hypot(v.at[a * 2] - v.at[b * 2], v.at[a * 2 + 1] - v.at[b * 2 + 1]), open = clamp((D(13, 14) / D(10, 152) - .012) / .03, 0, 1); this.fields ||= MOUTH.map(([, L]) => { const by = new Float64Array(N * 3), where = new Map(); at.forEach((x, i) => where.has(x) ? where.get(x).push(i) : where.set(x, [i])); for (const m of L) { const k = EXPR.indexOf(m); for (let j = d.ex_st[k]; j < d.ex_st[k + 1]; j++) for (const i of where.get(d.ex_i[j]) || []) for (let q = 0; q < 3; q++) by[i * 3 + q] += d.ex_s[k] * d.ex_d[j * 3 + q]; } return by; }); return MOUTH.map(([sd, L], k) => ({ by: this.fields[k], sd: .02 + sd * open, min: -v.look.expr[EXPR.indexOf(L[0])] })); }
  // the places on this person's head, all face shapes at zero, with the expression of the photo
  rest(v) {
    const h = this.lab.human.head, { d } = h, { at } = this.marks, J = this.slope(), c = this.lab.human.coef, rest = new Float64Array(N * 3), where = new Map(); at.forEach((x, i) => where.has(x) ? where.get(x).push(i) : where.set(x, [i])); for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) { let s = h.base[at[i] * 3 + q] - (this.lab.human.sculpt.head?.[at[i] * 3 + q] || 0); for (let k = 0; k < 20; k++) s -= c[20 + k] * J[i * 60 + k * 3 + q]; rest[i * 3 + q] = s; }
    v.look.expr.forEach((e, k) => { const w = e * d.ex_s[k]; if (w) for (let j = d.ex_st[k]; j < d.ex_st[k + 1]; j++) { const L = where.get(d.ex_i[j]); if (L) for (const i of L) for (let q = 0; q < 3; q++) rest[i * 3 + q] += w * d.ex_d[j * 3 + q]; } }); return rest;
  }
  // writes the face into a recipe. from: the face before; k: 0 that one, 1 the photo, beyond that a little more of what sets it apart from the average
  into(r, k, from) { const a = this.found.coef, m = average(r.sex); r.coef = { ...r.coef }; for (const i of FACE) { const v = k <= 1 ? (from[i] || 0) + ((a[i] || 0) - (from[i] || 0)) * k : a[i] + (a[i] - m[i]) * (k - 1), o = round(clamp(v, -3.2, 3.2) * 1e3) / 1e3; if (o) r.coef[i] = o; else delete r.coef[i]; } r.sculpt = { ...r.sculpt }; delete r.sculpt.head; r.photo = true; }
  get lively() { return this.views.some(v => ['jawDrop', 'lipCornerPuller_L', 'lipPucker_L', 'eyesClosed_L'].some((n, i) => v.look.expr[EXPR.indexOf(n)] > [.12, .5, .5, .4][i])); }
  // skin, eyes and hair, as far as they could be read. Returns which
  colours(r) { const c = this.views[0].colours; if (c.skin) r.skin = { ...r.skin, tone: tone(c) }; if (c.iris) { const [a, b] = irises(c); r.eyes = { ...r.eyes, color: a, inner: b }; } const h = hair(c); if (h) r.hair = { ...r.hair, color: h, grey: 0 }; return [c.skin && 'skin', c.iris && 'eyes', h && 'hair'].filter(Boolean); }
}
