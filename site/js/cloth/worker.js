// The physics thread for clothes and hair. Messages in and out are plain typed arrays.
import { ClothEngine } from './engine.js';
let E = null, wait = Promise.resolve();
const does = {
  async init({ wasm, mesh, topo }) { const { instance } = await WebAssembly.instantiate(wasm, {}), two = await WebAssembly.instantiate(mesh, {}); E = new ClothEngine(instance.exports, two.instance.exports); E.body(topo); },
  person({ who }) { E.person(who); },
  cfg({ cfg }) { Object.assign(E.cfg, cfg); },
  wear({ list }) { return E.wear(list); },
  head({ head }) { E.hair.head(head); },
  groom({ cfg, at }) { return E.hair.groom(cfg, at); },
  hair({ cfg }) { Object.assign(E.hair.cfg, cfg); },
  plan({ spec }) { return E.plan(spec); },
  nedo({ file }) { return E.second.open(file); },
  step({ o }) { return E.step(o); },
};
onmessage = e => { const { t, id } = e.data; wait = wait.then(async () => { try { const r = await does[t](e.data), move = []; if (r?.out) for (const g of r.out) move.push(g.v.buffer); if (r?.hair) move.push(r.hair.buffer); if (r?.pos) for (const k of ['pos', 'open', 'ga', 'gb', 'gc']) move.push(r[k].buffer); postMessage({ id, r }, move); } catch (x) { postMessage({ id, error: String(x?.message || x) }); } }); };
