// The assembly line: clothes and hair are worked out by several threads at once, and come out exactly as from one.
// Clothes lie on each other from the skin outwards, and no garment feels the one over it (engine.js). So while the coat of this step is being worked out, the trousers of the next one can be already. Every thread
// has some of the garments, one behind the other, and hands on what lies on the body so far; the last one has the hair, and answers the page. A step takes as long as ever to come through, but the next one is
// right behind it: how many come through in a second depends on the slowest thread alone, not on all of them together.
// All threads know everything that is worn and sew it for themselves; that happens at the same time too. Which garments each of them moves is decided anew whenever somebody dresses.
const ALL = new Set(['person', 'cfg', 'wear']), JOB = new Set(['person', 'wear', 'head', 'groom', 'plan', 'nedo']);
// how many threads: half the processor's, four at most, since nobody wears more than three garments and hair. The page and the graphics card need some too, and a small device has little room for copies
export const threads = (nav = globalThis.navigator || {}) => Math.max(1, Math.min(nav.deviceMemory < 4 ? 2 : 4, Math.floor((nav.hardwareConcurrency || 2) / 2)));
// loads: what each garment costs, from the inside out, and the hair at last. Cuts them into at most `most` runs, so that the heaviest one is as light as possible; every thread has to move the body too (BODY).
// Returns where each run begins and ends. One more thread has to make it a tenth quicker, or it is not worth it
const BODY = 800;
export function shares(loads, most) {
  let best = null; const n = loads.length, go = (from, left, cuts, worst) => { if (from === n) { const k = cuts.length, c = worst * 1.1 ** k; if (!best || c < best[0]) best = [c, cuts]; return; } if (!left) return; let s = BODY; for (let to = from + 1; to <= n; to++) { s += loads[to - 1]; go(to, left - 1, [...cuts, [from, to]], Math.max(worst, s)); } }; go(0, Math.max(1, most), [], 0); return best ? best[1] : [[0, n]];
}
export class Line {
  constructor(W) { this.W = W; this.on = 1; this.n = 0; this.wait = new Map(); W.forEach((w, i) => w.onmessage = e => this.got(e.data, i)); }
  // init: what every thread needs to begin with. If the others do not come, one is enough; if there is none at all, this fails
  static async start(url, most, init) {
    const W = Array.from({ length: most }, () => new Worker(url, { type: 'module' })), up = (w, i) => new Promise((ok, no) => { const t = setTimeout(() => no(Error('no answer')), 8000), end = (f, x) => { clearTimeout(t); f(x); }; w.onerror = e => { e.preventDefault?.(); end(no, Error(e.message || 'worker')); }; w.onmessage = e => e.data.error ? end(no, Error(e.data.error)) : end(ok); w.postMessage({ t: 'init', id: 0, ...init() }); });
    const ok = await Promise.allSettled(W.map(up)), last = ok.at(-1); if (last.status === 'rejected') { W.forEach(w => w.terminate()); throw last.reason; } let keep = W; if (ok.some(r => r.status === 'rejected')) { W.slice(0, -1).forEach(w => w.terminate()); keep = W.slice(-1); }
    for (let i = 0; i + 1 < keep.length; i++) { const c = new MessageChannel(); keep[i].postMessage({ t: 'up', port: c.port1 }, [c.port1]); keep[i + 1].postMessage({ t: 'down', port: c.port2 }, [c.port2]); } for (const w of keep) w.onerror = null; return new Line(keep);
  }
  // What everybody has to know goes to all, a step to those who have something to do in it, the rest to the last one. Its answer is the answer; a job is done when all are done with it
  ask(t, d = {}, move = []) {
    const id = ++this.n, W = ALL.has(t) ? this.W : t === 'step' ? this.W.slice(-this.on) : this.W.slice(-1); return new Promise((ok, no) => { this.wait.set(id, { left: JOB.has(t) ? W.length : 1, ok, no }); W.forEach((w, i) => { const last = i === W.length - 1; w.postMessage({ ...d, t, id, quiet: !last }, last ? move : []); }); });
  }
  got(m) { const w = this.wait.get(m.id); if (!w) return; if (m.error) w.error ||= m.error; else if (!m.done) w.r = m.r; if (--w.left > 0) return; this.wait.delete(m.id); w.error ? w.no(Error(w.error)) : w.ok(w.r); }
  // who moves what. loads: of the garments from the inside out, then of the hair. Returns whether anything changed
  split(loads, alone) {
    const S = alone ? [[0, loads.length]] : shares(loads, this.W.length), key = JSON.stringify(S), n = S.length, same = key === this.key; this.key = key; this.cuts = S; this.on = n; this.W.slice(-n).forEach((w, i) => w.postMessage({ t: 'line', from: S[i][0], to: S[i][1], more: i < n - 1 })); return !same;
  }
  stop() { this.W.forEach(w => w.terminate()); this.wait.clear(); }
}
