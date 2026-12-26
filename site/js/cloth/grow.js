// The easy way to begin a new pattern piece: it grows from an edge. From a free edge hangs a strip as long as the edge, from an armhole half a sleeve; into a
// seam goes a gore, or a strip between the two pieces. What has grown from neighbouring edges is joined at the sides as well, so that a skirt is two taps: the
// hem in front and the hem behind. sheet: { panels, seams } as the engine tells them; key: 'piece.edge'. Returns acts, see free.js, or null where an edge
// is too short
import { lengthAlong } from './free.js';
const { hypot, max, min, abs, sqrt } = Math, r2 = v => Math.round(v * 100) / 100, cut = k => k.split('.');
export function grow(sheet, key, id) {
  const at = p => sheet.panels.find(q => q.id === p), [pid, eid] = cut(key), A = at(pid), n = A.edges.length, i = A.edges.findIndex(e => e.id === eid), X = A.edges[i], L = lengthAlong(X), dx = X.to[0] - X.from[0], dy = X.to[1] - X.from[1], seams = k => sheet.seams.filter(s => s.a === k || s.b === k);
  const s = seams(key)[0], mate = s && (s.a === key ? s.b : s.a), B = mate && at(cut(mate)[0]), half = !!B && B !== A && cut(mate)[1] === eid && (B.twin === A.id || A.twin === B.id), name = k => id + '.e' + k, piece = P => ({ do: 'new', id, at: P.map(q => q.map(r2)) }), sew = (a, b) => ({ do: 'sew', a, b });
  if (L < 4) return null;
  // into a seam that stands upright: a gore, pointed at the top. Not at an armhole, where it would leave a hole under the arm
  const round = /^(arm|cap)/.test(eid) || (mate && /^(arm|cap)/.test(cut(mate)[1])); if (s && abs(dy) >= abs(dx) && !round) { const b = min(half ? 12 : 22, L * .8), up = dy > 0, x = half ? (up ? [0, b, b] : [-b, 0, -b]) : [-b / 2, b / 2, 0], h = sqrt(max(4, L * L - (half ? 0 : b * b / 4))); return [piece([[x[0], 0], [x[1], 0], [x[2], h]]), sew(name(up ? 2 : 1), key), half ? sew(name(up ? 1 : 2), name(up ? 1 : 2)) : sew(name(up ? 1 : 2), mate)]; }
  let acts, side;       // side: which edge of the new piece begins at either end of the old one
  if (!s && /^arm[LR]/.test(eid) && !A.own) { const w = L * .76, h = L * .65, l = 26, q = w * .82; acts = dy > 0 ? [piece([[-q, -l], [0, -l], [0, h], [-w, 0]]), sew(name(2), key)] : [piece([[0, -l], [q, -l], [w, 0], [0, h]]), sew(name(2), key)]; side = { from: 3, to: 1 }; }
  else { const c = hypot(dx, dy) || 1, u = [dx / c, dy / c], v = [u[1], -u[0]], m = [(X.from[0] + X.to[0]) / 2, (X.from[1] + X.to[1]) / 2], d = round ? 4 : s ? max(4, min(10, L * .35)) : X.high ? 8 : max(8, min(25, L * .6)), q = (a, b) => [m[0] + u[0] * a * L / 2 + v[0] * b, m[1] + u[1] * a * L / 2 + v[1] * b]; acts = [piece([q(1, 0), q(-1, 0), q(-1, d), q(1, d)]), sew(name(0), key)]; if (s) acts.push(half ? sew(name(2), name(2)) : sew(name(2), mate)); side = { from: 1, to: 3 }; }
  // Around the corner: the next edge of the same piece, if it goes on in the same direction, or, where that one is a side that is sewn to another piece, the
  // edge that follows there
  const X0 = A.edges.flatMap(e => [e.from[0], e.to[0]]), mid = min(...X0) + max(...X0), near = (p, q) => hypot(mid - p[0] - q[0], p[1] - q[1]) < .8, turn = end => end === 'to' ? 'from' : 'to', across = (k, end) => { const o = seams(k).find(o => !o.over); return o && { k: o.a === k ? o.b : o.a, end: o.flip ? end : turn(end), free: o.free }; }, beside = (k, end) => { const [p, e] = cut(k), P = at(p), j = P.edges.findIndex(x => x.id === e), m = P.edges.length; return { k: p + '.' + P.edges[(j + (end === 'to' ? 1 : m - 1)) % m].id, end: turn(end) }; };
  const grown = (k, end) => { const o = across(k, end), P = o && at(cut(o.k)[0]); if (!o?.free || !P?.own) return null; const b = beside(o.k, o.end); return seams(b.k).length ? null : b.k; };
  const way = (e, end) => { const q = end === 'from' ? [e.from, e.c?.[0] || e.to] : [e.c?.[1] || e.from, e.to], v = [q[1][0] - q[0][0], q[1][1] - q[0][1]], l = hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
  for (const end of ['from', 'to']) { const mine = name(side[end]), V = beside(key, end), Ve = A.edges[(i + (end === 'to' ? 1 : n - 1)) % n], a = way(X, end), b = way(Ve, V.end); let to = a[0] * b[0] + a[1] * b[1] > .5 ? grown(V.k, V.end) : null; if (!to) { const W = across(V.k, V.end); if (W) { const Z = beside(W.k, W.end), R = at(cut(Z.k)[0]); if (Z.k === key) to = name(side[turn(end)]); else if (cut(Z.k)[1] === eid && (R.twin === A.id || A.twin === R.id)) to = mine; else to = grown(Z.k, Z.end); } else if (near(Ve.from, X.to) && near(Ve.to, X.from)) to = mine; }
    if (to && !acts.some(o => o.do === 'sew' && o.a === to && o.b === mine)) acts.push(sew(mine, to)); }
  return acts;
}
