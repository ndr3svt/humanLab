// A set of people for a game or a crowd scene: make some, look through them, keep the good ones, change any of them with the other tabs, save all as one file.
import { el } from './el.js';
import { randomPerson, normalise } from '../recipe.js';
import { THREE } from '../gfx.js';
import { save } from './file.js';
const KEY = 'human-lab-people', wait = n => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); });
export function peoplePane(ed) {
  const { lab } = ed; let set = [], cur = -1, many = 8, who = 'any', run = 0, busy = false, word = '', ready = false;
  try { set = (JSON.parse(localStorage.getItem(KEY)) || []).map(x => ({ r: normalise(x.r), keep: !!x.keep, pic: /^data:image\/jpeg;base64,/.test(x.pic) ? x.pic : '' })); } catch { }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { } }, tell = t => { word = t; ed.live(); };
  const one = () => { for (; ;) { const r = randomPerson(); if (who === 'any' || r.sex === who) { r.light = lab.r.light; return { r, keep: false, pic: '' }; } } };
  // the face of whoever stands there, cut out of the picture that has just been drawn
  const picture = () => {
    const st = lab.stage, c = st.renderer.domElement, E = lab.human.headM.elements, at = y => new THREE.Vector3(...lab.human.motion.toWorld([E[4] * y + E[8] * 6 + E[12], E[5] * y + E[9] * 6 + E[13], E[6] * y + E[10] * 6 + E[14]])).project(st.camera), a = at(172), b = at(150);
    st.render(); const H = Math.abs(a.y - b.y) / 2 * c.height * 1.14, x = ((a.x + b.x) / 2 + 1) / 2 * c.width, y = (1 - (a.y + b.y) / 2) / 2 * c.height, k = el('canvas', { width: 160, height: 160 }), g = k.getContext('2d'); g.fillStyle = getComputedStyle(document.body).backgroundColor; g.fillRect(0, 0, 160, 160); g.imageSmoothingQuality = 'high'; g.drawImage(c, x - H / 2, y - H / 2, H, H, 0, 0, 160, 160); return k.toDataURL('image/jpeg', .85);
  };
  const open = async (i, my) => {
    cur = -1; ed.set(set[i].r); ed.undo.length = ed.redo.length = 0; ed.refresh(); cur = i; /* undo stays with this person */ ed.member = true; draw(); ed.shot('portrait');
    await lab.ready; await lab.human.combing; await wait(24); if (cur !== i || my !== run) return; set[i].pic = picture(); set[i].stale = false; store(); draw();
  };
  // everybody without a picture comes in front of the camera once
  const parade = async () => { const my = ++run; busy = true; for (let i = 0; i < set.length && my === run; i++) if (!set[i].pic) { tell(`Person ${i + 1} of ${set.length}`); await open(i, my); } if (my !== run) return; busy = false; tell(''); };
  const make = () => { const kept = set.filter(p => p.keep); set = [...kept, ...Array.from({ length: Math.max(0, many - kept.length) }, one)]; cur = -1; store(); draw(); parade(); };
  const stop = () => { run++; busy = false; tell(''); };
  // back from another tab: whoever was changed there gets a new picture
  ed.tabHooks.push(async t => { const p = set[cur], my = run; if (t !== 'People' || !p?.stale) return; await lab.ready; await lab.human.combing; await wait(24); if (set[cur] === p && my === run && ed.tab === 'People') { p.pic = picture(); p.stale = false; store(); draw(); } });
  // a change made with any other tab belongs to the person who is open; a new person from the button above belongs to nobody
  ed.changed = r => { if (!ed.member) { if (cur >= 0) { cur = -1; draw(); } return; } if (cur < 0) return; if (JSON.stringify(set[cur].r) !== JSON.stringify(r)) { set[cur].r = r; set[cur].stale = true; store(); } };
  const list = el('div', { class: 'people', role: 'group', 'aria-label': 'People in this set' }), draw = () => {
    const f = document.activeElement?.dataset?.p; list.replaceChildren(...set.map((p, i) => { const n = p.r.name && p.r.name !== 'Default' ? p.r.name : 'Person ' + (i + 1); return el('div', { class: i === cur ? 'on' : '' }, el('button', { 'data-p': 'o' + i, 'aria-label': 'Open ' + n, 'aria-pressed': i === cur, onclick: () => { stop(); open(i, run); } }, p.pic ? el('img', { src: p.pic, alt: '', width: 80, height: 80 }) : el('i')), el('button', { 'data-p': 'k' + i, 'aria-label': 'Keep ' + n, 'aria-pressed': p.keep, onclick: () => { p.keep = !p.keep; store(); draw(); } }, p.keep ? 'Kept' : 'Keep')); })); if (f) list.querySelector(`[data-p="${f}"]`)?.focus(); if (ready) ed.live(); };
  const bring = el('input', { type: 'file', accept: '.json,application/json', hidden: true }); bring.onchange = async () => { const f = bring.files[0]; bring.value = ''; if (!f) return; try { const j = JSON.parse(await f.text()), L = Array.isArray(j) ? j : j.people || [j]; if (!L.length) throw 0; stop(); set = L.slice(0, 200).map(r => ({ r: normalise(r), keep: true, pic: '' })); cur = -1; store(); draw(); parade(); } catch { tell('This file holds no people.'); } };
  const out = async () => { const L = set.some(p => p.keep) ? set.filter(p => p.keep) : set; try { const n = await save('human-lab-people.json', new TextEncoder().encode(JSON.stringify({ version: 1, people: L.map(p => p.r) })), 'application/json'); tell(`${L.length} ${L.length === 1 ? 'person' : 'people'} in ${n}, with your downloads.`); } catch { tell('Not saved.'); } };
  const go = el('button', { class: 'wide', onclick: () => busy ? stop() : make() }), sv = el('button', { class: 'wide', onclick: out }), note = ed.note(() => word || (set.length ? 'Open one and change it with the other tabs: the set remembers. The next round replaces everybody who is not kept.' : 'Each person is a small recipe, so a whole set is one small file.')); note.setAttribute('role', 'status');
  ed.sync.push(() => { const k = set.filter(p => p.keep).length; go.textContent = busy ? 'Stop' : k ? 'New people beside the kept' : set.length ? 'New set' : 'Make the set'; go.disabled = !busy && k >= many; sv.hidden = !set.length; sv.textContent = k ? `Save the ${k} kept` : `Save all ${set.length}`; }); draw(); ready = true;
  return [ed.choice('How many', [[4, '4'], [8, '8'], [16, '16'], [32, '32']], () => many, v => { many = v; ed.live(); }), ed.choice('Who', [['any', 'Everybody'], ['f', 'Women'], ['m', 'Men']], () => who, v => { who = v; ed.live(); }), go, note, list, sv, el('button', { class: 'wide', onclick: () => bring.click() }, 'Open a set'), bring];
}
