// More ways in which faces differ. MHR has twenty shapes for the face, and they catch about two thirds of what sets real people apart. The other third is in ways.bin: the thirty-two
// most common ways in which scanned faces of real people (ICT-FaceKit) differ beyond those twenty. Each says how it moves 300 spots of the face, and the skin between them follows softly.
// In a recipe they are shapes 45 to 76, and 1 is a usual difference. pipeline/ways.py makes the file
import { unpack } from './data.js';
export const FIRST = 45, WAYS = 32, SHAPES = FIRST + WAYS; const REACH = 3.6, soft = d => (1 - d) ** 4 * (4 * d + 1);
export class Ways {
  constructor(d) { const { spots, ways, big } = d; this.q = spots.length / 3; this.spots = Float32Array.from(spots, (v, i) => v / 1000 + (i % 3 === 1 ? 160 : 0)); this.ways = Float32Array.from(ways, (v, i) => v * big[Math.floor(i / spots.length)]); }
  // which spots move which places, and how much. places: on the mean head, x y z each
  near(places) {
    const { spots, q } = this, n = places.length / 3, st = new Uint32Array(n + 1), J = [], W = []; for (let i = 0; i < n; i++) { st[i] = J.length; const x = places[i * 3], y = places[i * 3 + 1], z = places[i * 3 + 2]; if (y > 145 && y < 178 && z > -4) for (let j = 0; j < q; j++) { const a = x - spots[j * 3], b = y - spots[j * 3 + 1], c = z - spots[j * 3 + 2], d = a * a + b * b + c * c; if (d < REACH * REACH) { J.push(j); W.push(soft(Math.sqrt(d) / REACH)); } } } st[n] = J.length; return { st, j: Uint16Array.from(J), w: Float32Array.from(W) };
  }
  // adds to the positions B what the shapes c (77 numbers) say
  move(c, near, B) {
    const { q, ways } = this, a = new Float64Array(q * 3); let any = false; for (let k = 0; k < WAYS; k++) { const v = c[FIRST + k]; if (!v) continue; any = true; for (let i = 0, o = k * q * 3; i < q * 3; i++) a[i] += v * ways[o + i]; } if (!any) return B;
    const { st, j, w } = near; for (let i = 0; i < st.length - 1; i++) for (let k = st[i]; k < st[i + 1]; k++) { const o = j[k] * 3; B[i * 3] += w[k] * a[o]; B[i * 3 + 1] += w[k] * a[o + 1]; B[i * 3 + 2] += w[k] * a[o + 2]; } return B;
  }
}
export const read = b => new Ways(unpack(b));
