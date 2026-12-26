// From a photo to a person: reads it (read.js), fits the head to it (fit.js) and writes shape and colours into the recipe. The picture stays in this tab and is not
// kept: a recipe only gets the numbers of the face, three colours and a note that they come from a photo, because such a person always stays dressed.
//   const p = new Photo(lab); await p.open(say); await p.add(file); p.into(recipe, 1)
import { points, colours } from './read.js';
import { angles, average, marks, FACE, MID } from './fit.js';
import { Places } from './head.js';
import { tone, irises, hair } from './tint.js';
import { EXPR } from '../face.js';
const { min, max, abs, round } = Math, clamp = (x, a, b) => min(b, max(a, x));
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
    const v = { pic: c, ...p }; const one = this.solve([v]), yaw = angles(one.views[0].R)[0]; if (!second && abs(yaw) > 40) throw Error('The face is turned away too far. Take one that looks towards the camera first.'); if (abs(yaw) > 65) throw Error('The face is turned away too far. Half to the side is enough.');
    v.colours = colours(c, c.width, c.height, p.at, this.scalp(v.pose, one.coef)); if (second) this.views[1] = v; else this.views = [v]; this.found = this.solve(this.views); return this.found.error;
  }
  // where the scalp above the forehead lies in the picture, as far as it faces the camera, half a centimetre out: on the head that belongs to the face shapes c
  scalp({ R, x, y, s, far }, c) {
    const h = this.lab.human, m = h.head, { hr, pos, id, ids } = m.d, F = m.nrm, n = m.n * 3, o = [], more = Array.from({ length: 20 }, (_, k) => ((c?.[20 + k] ?? h.coef[20 + k]) - h.coef[20 + k]) * ids[20 + k]);
    for (let i = 0; i < m.n; i++) { if (hr[i * 4] < 200 || pos[i * 3 + 1] < 166.5) continue; const a = i * 3; if (R[6] * F[a] + R[7] * F[a + 1] + R[8] * F[a + 2] < .3) continue; const p = [0, 1, 2].map(q => { let v = m.base[a + q] + F[a + q] * .5 - MID[q]; for (let k = 0; k < 20; k++) v += more[k] * id[(20 + k) * n + a + q]; return v; }), e = s / (1 - far * (R[6] * p[0] + R[7] * p[1] + R[8] * p[2])); o.push([x + e * (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]), y - e * (R[3] * p[0] + R[4] * p[1] + R[5] * p[2])]); } const step = max(1, Math.floor(o.length / 600)); return o.filter((_, i) => i % step === 0);
  }
  solve(views) { const h = this.lab.human; this.places ||= new Places(h.head.d, h.ways, this.marks); return this.places.solve(views, this.lab.r.sex, P => h.asymWarp(P)); }
  // writes the face into a recipe. from: the face before; k: 0 that one, 1 the photo, beyond that a little more of what sets it apart from the average
  into(r, k, from) { const a = this.found.coef, m = average(r.sex); r.coef = { ...r.coef }; for (const i of FACE) { const v = k <= 1 ? (from[i] || 0) + ((a[i] || 0) - (from[i] || 0)) * k : a[i] + (a[i] - m[i]) * (k - 1), o = round(clamp(v, -3.2, 3.2) * 1e3) / 1e3; if (o) r.coef[i] = o; else delete r.coef[i]; } r.sculpt = { ...r.sculpt }; delete r.sculpt.head; r.photo = true; }
  get lively() { return this.views.some(v => ['jawDrop', 'lipCornerPuller_L', 'lipPucker_L', 'eyesClosed_L'].some((n, i) => v.look.expr[EXPR.indexOf(n)] > [.12, .5, .5, .4][i])); }
  // skin, eyes and hair, as far as they could be read. Returns which
  colours(r) { const c = this.views[0].colours; if (c.skin) r.skin = { ...r.skin, tone: tone(c) }; if (c.iris) { const [a, b] = irises(c); r.eyes = { ...r.eyes, color: a, inner: b }; } const h = hair(c); if (h) r.hair = { ...r.hair, color: h, grey: 0 }; return [c.skin && 'skin', c.iris && 'eyes', h && 'hair'].filter(Boolean); }
}
