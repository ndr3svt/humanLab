// The physics thread for clothes. Messages in and out are plain typed arrays.
import { ClothEngine } from './engine.js';
let E = null, wait = Promise.resolve();
const does = {
  async init({ wasm, topo }) { const { instance } = await WebAssembly.instantiate(wasm, {}); E = new ClothEngine(instance.exports); E.body(topo); },
  person({ who }) { E.person(who); },
  cfg({ cfg }) { Object.assign(E.cfg, cfg); },
  wear({ list }) { return E.wear(list); },
  step({ o }) { return E.step(o); },
};
onmessage = e => { const { t, id } = e.data; wait = wait.then(async () => { try { const r = await does[t](e.data), move = []; if (r?.out) for (const g of r.out) move.push(g.v.buffer); postMessage({ id, r }, move); } catch (x) { postMessage({ id, error: String(x?.message || x) }); } }); };
