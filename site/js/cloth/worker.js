// A thread for clothes and hair: the only one, or one of several that work one behind the other (line.js). Messages in and out are plain typed arrays.
import { ClothEngine } from './engine.js';
let E = null, wait = Promise.resolve(), up = null; const came = new Map(), asked = new Map();
// what the thread below has worked out for a step: it may be here already, or still on its way
const below = id => { const m = came.get(id); if (m) { came.delete(id); return m; } return new Promise(ok => asked.set(id, ok)); };
const does = {
  async init({ wasm, mesh, topo }) { const { instance } = await WebAssembly.instantiate(wasm, {}), two = await WebAssembly.instantiate(mesh, {}); E = new ClothEngine(instance.exports, two.instance.exports); E.body(topo); },
  up({ port }) { up = port; },
  down({ port }) { port.onmessage = e => { const f = asked.get(e.data.id); if (f) { asked.delete(e.data.id); f(e.data); } else came.set(e.data.id, e.data); }; },
  line({ from, to, more }) { E.line({ from, to, more }); },
  person({ who }) { E.person(who); },
  cfg({ cfg }) { Object.assign(E.cfg, cfg); },
  wear({ list }) { return E.wear(list); },
  head({ head }) { E.hair.head(head); },
  groom({ cfg, at }) { return E.hair.groom(cfg, at); },
  hair({ cfg }) { Object.assign(E.hair.cfg, cfg); },
  plan({ spec }) { return E.plan(spec); },
  nedo({ file }) { return E.second.open(file); },
  async step({ id, o }) {
    const [from = 0, , more = false] = E.span || [], b = from ? await below(id) : null, on = m => { const move = []; if (m.packs) for (const p of m.packs) for (const k of ['P', 'Q', 'N', 'label', 'low']) move.push(p[k].buffer); if (m.out) for (const g of m.out) move.push(g.v.buffer); up.postMessage({ id, ...m }, move); };
    try { if (b?.error) throw Error(b.error); E.below = b ? b.packs : null; E.drawn = b?.out; E.above = more ? [] : null; const r = await E.step(o), all = r.ms + (b?.all || 0); r.ms = Math.max(r.ms, b?.ms || 0); r.all = all; if (!more) return r; on({ packs: E.above, out: r.out, ms: r.ms, all }); } catch (e) { if (!more) throw e; on({ error: String(e?.message || e) }); } finally { E.below = E.above = E.drawn = null; }
  },
};
// quiet: somebody further on answers. That a job is done is said all the same
onmessage = e => { const { t, id, quiet } = e.data; wait = wait.then(async () => { try { const r = await does[t](e.data), move = []; if (id === undefined) return; if (quiet) { if (t !== 'step') postMessage({ id, done: true }); return; } if (r?.out) for (const g of r.out) move.push(g.v.buffer); if (r?.hair) move.push(r.hair.buffer); if (r?.pos) for (const k of ['pos', 'open', 'ga', 'gb', 'gc']) move.push(r[k].buffer); postMessage({ id, r }, move); } catch (x) { if (id !== undefined) postMessage({ id, error: String(x?.message || x) }); } }); };
