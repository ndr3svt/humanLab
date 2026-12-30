import { Brush } from './sculpt.js';
import { cut, fabrics } from './studio.js';
// The live editor: tabs, measured sliders, pose handles, undo, recipes, views.
import { TOP, BOTTOM, FEET, UNDER, outfit } from './wardrobe.js';
import { setSex } from './recipe.js';
import { THREE } from './gfx.js';
import { STYLES } from './hair.js';
import { EXPR, EMOTIONS, expand } from './face.js';
import { HANDS } from './hands.js';
import { BODY_M, FACE_M, randomPerson, normalise, DEFAULT } from './recipe.js';
import { SHOTS } from './controls.js';
import { animatePane } from './animate.js';
const el = (t, a = {}, ...c) => { const e = document.createElement(t); for (const k in a) { if (k === 'class') e.className = a[k]; else if (k.startsWith('on')) e[k] = a[k]; else if (a[k] !== undefined && (a[k] !== false || k.startsWith('aria'))) e.setAttribute(k, a[k] === true && !k.startsWith('aria') ? '' : a[k]); } e.append(...c.filter(x => x != null)); return e; };
const TABS = ['Body', 'Face', 'Sculpt', 'Skin', 'Eyes', 'Makeup', 'Hair', 'Light', 'Clothes', 'Tailor', 'Physics', 'Pose', 'Expression', 'Actions', 'Animate'];
const EXP = [['Brows', { 'Inner brows up': 'innerBrowRaiser', 'Outer brows up': 'outerBrowRaiser', 'Brows together': 'browLowerer' }], ['Eyes and nose', { 'Eyes closed': 'eyesClosed', 'Eyes wide': 'upperLidRaiser', 'Squint': 'lidTightener', 'Cheeks up': 'cheekRaiser', 'Nose wrinkle': 'noseWrinkler', 'Nostrils flared': 'nostrilDilator' }], ['Mouth', { 'Smile': 'lipCornerPuller', 'Corners down': 'lipCornerDepressor', 'Dimples': 'dimpler', 'Upper lip up': 'upperLipRaiser', 'Lower lip down': 'lowerLipDepressor', 'Lips stretched': 'lipStretcher', 'Pucker': 'lipPucker', 'Funnel': 'lipFunneler', 'Lips pressed': 'lipPressor', 'Lips rolled in': 'lipSuck', 'Smile lines': 'nasolabialFurrow' }], ['Jaw and cheeks', { 'Jaw open': 'jawDrop', 'Jaw forward': 'jawThrust', 'Jaw left': 'jawSidewaysLeft', 'Jaw right': 'jawSidewaysRight', 'Chin up': 'chinRaiser', 'Cheeks puffed': 'cheekPuff', 'Cheeks sucked in': 'cheekSuck' }]];
export class Editor {
  constructor(lab, rig, input, root) {
    this.lab = lab; this.rig = rig; this.input = input; this.root = root; this.undo = []; this.redo = []; this.last = JSON.stringify(lab.recipe()); this.sync = []; this.tab = 'Body'; this.brush = new Brush(this); this.build(); lab.human.motion.onNote = t => this.say(t);
  }
  $(s) { return this.root.querySelector(s); }
  build() {
    const tabs = this.$('#tabs'), body = this.$('#panes'); TABS.forEach((t, i) => { const id = t.toLowerCase(); tabs.append(el('button', { role: 'tab', id: 'tab-' + id, 'aria-controls': 'pane-' + id, 'aria-selected': i === 0, tabindex: i ? -1 : 0, onclick: () => this.show(t) }, t)); body.append(el('div', { role: 'tabpanel', id: 'pane-' + id, 'aria-labelledby': 'tab-' + id, hidden: i > 0 }, ...this['p' + t]())); });
    tabs.onkeydown = e => { const i = TABS.indexOf(this.tab), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = TABS[(i + d + TABS.length) % TABS.length]; this.show(n); this.$('#tab-' + n.toLowerCase()).focus(); } };
    const shots = this.$('#shots'); for (const [k, n] of [['full', 'Full body'], ['portrait', 'Portrait'], ['hands', 'Hands'], ['feet','Feet'], ['eyes', 'Eyes']]) shots.append(el('button', { 'data-shot': k, 'aria-pressed': k === 'full', onclick: () => this.shot(k) }, n));
    this.$('#undo').onclick = () => this.step(this.undo, this.redo); this.$('#redo').onclick = () => this.step(this.redo, this.undo); this.$('#random').onclick = () => this.set(randomPerson(), 'New person'); this.$('#reset').onclick = () => this.set(DEFAULT, 'Back to the default person');
    addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/TEXTAREA/.test(e.target.tagName) && !(e.target.tagName === 'INPUT' && e.target.type !== 'range')) { e.preventDefault(); e.shiftKey ? this.step(this.redo, this.undo) : this.step(this.undo, this.redo); } });
    this.$('#fold').onclick = () => { const c = this.root.classList.toggle('folded'); this.$('#fold').setAttribute('aria-expanded', !c); this.$('#fold').textContent = c ? 'Edit' : 'Hide'; this.onResize?.(); this.mark(true); }; this.handles(); this.refresh();
  }
  shot(k) { this.rig.shot(k); this.root.querySelectorAll('[data-shot]').forEach(b => b.setAttribute('aria-pressed', b.dataset.shot === (k === 'room' ? 'full' : k))); }
  show(t) {
    this.brush.ring.hidden=true; this.tab = t; for (const x of TABS) { const on = x === t, id = x.toLowerCase(), b = this.$('#tab-' + id); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; this.$('#pane-' + id).hidden = !on; } this.mark(true); this.$('#panes').scrollTop = 0; this.root.dataset.tab = t;
    if (this.root.classList.contains('folded')) this.$('#fold').click(); const want = { Sculpt: this.brushShot(), Body: 'full', Clothes: 'full', Tailor: 'full', Physics: 'full', Pose: 'full', Actions: 'full', Face: 'portrait', Skin: 'portrait', Makeup: 'portrait', Hair: 'portrait', Expression: 'portrait', Eyes: 'eyes' }[t]; if (want) this.shot(t === 'Actions' && innerWidth > 760 ? 'room' : want); this.poseMode(t === 'Pose' && this.posing);
  }
  // the menu is a slider too: its dot rests under the open section
  mark(move) { const b = this.$('#tab-' + this.tab.toLowerCase()), n = this.$('#nav'), x = b.offsetLeft + b.offsetWidth / 2; this.$('#tabs').style.setProperty('--x', x + 'px'); if (move) n.scrollLeft = x - n.clientWidth / 2; }
  say(t) { const s = this.$('#say'); s.textContent = t; clearTimeout(this.st); this.st = setTimeout(() => s.textContent = '', 4500); }
  // --- state
  edit(fn, live) { const o = structuredClone(this.lab.r); fn(this.lab.r); if (live) this.lab.dragging = true; this.lab.apply(o); if (!live) this.commit(); else this.live(); }
  commit() { if (this.lab.dragging) this.lab.finishDrag(); const n = JSON.stringify(this.lab.recipe()); if (n !== this.last) { this.undo.push(this.last); if (this.undo.length > 100) this.undo.shift(); this.redo.length = 0; this.last = n; } this.refresh(); this.onChange?.(this.lab.recipe()); }
  set(r, msg) { this.lab.load(r); this.commit(); if (msg) this.say(msg); }
  step(a, b) { if (!a.length) return; b.push(this.last); this.last = a.pop(); this.lab.load(this.last); this.refresh(); this.onChange?.(this.lab.recipe()); }
  live() { for (const f of this.sync) f(); }
  refresh() { this.live(); this.$('#undo').disabled = !this.undo.length; this.$('#redo').disabled = !this.redo.length; const t = this.$('#json'); if (t && document.activeElement !== t) t.value = JSON.stringify(this.lab.recipe(), null, 1); }
  // --- controls
  slider(label, min, max, stepv, get, set, fmt = v => Math.round(v * 100) + '%') { const id = 's-' + label.toLowerCase().replace(/[^a-z]+/g, '-') + '-' + this.sync.length, out = el('output', { for: id }), i = el('input', { type: 'range', id, min, max, step: stepv }); const up = () => { const v = get(); if (document.activeElement !== i || !this.moving) i.value = v; out.textContent = fmt(v); i.style.setProperty('--p', (i.value - min) / (max - min) * 100 + '%'); i.setAttribute('aria-valuetext', out.textContent); }; i.oninput = () => { this.moving = true; this.edit(r => set(r, +i.value), true); }; i.onchange = () => { this.moving = false; this.commit(); }; this.sync.push(up); return el('div', { class: 'row' }, el('label', { for: id }, label), out, i); }
  measure([n, label, unit, k]) { const M = this.lab.measures, { m } = M.d[n], sd = M.sd(n) * k, dec = unit === 'kg' || m > 40 ? 0 : 1; const shown = v => n === 'chinOut' || n === 'lipOut' || n === 'foreheadHeight' || n === 'eyeTilt' ? (v - m >= 0 ? '+' : '−') + Math.abs((v - m) * 10).toFixed(1) + ' mm' : dec && n !== 'arms' ? (v * 10).toFixed(0) + ' mm' : (n === 'weight' ? v * this.lab.r.scale.height / 172.6 : v).toFixed(dec) + ' ' + unit; return this.slider(label, m - sd, m + sd, sd / 100, () => M.get(n, this.lab.r.coef), (r, v) => { r.coef = M.set(n, v, JSON.parse(this.last).coef); for (const q in r.coef) { r.coef[q] = Math.round(r.coef[q] * 1e4) / 1e4; if (!r.coef[q]) delete r.coef[q]; } }, shown); }
  colour(label, get, set, sw = []) { const id = 'c-' + this.sync.length, i = el('input', { type: 'color', id }); i.oninput = () => this.edit(r => set(r, i.value), true); i.onchange = () => this.commit(); const row = el('div', { class: 'sw' }, ...sw.map(c => el('button', { style: 'background:' + c, 'aria-label': label + ' ' + c, onclick: () => this.edit(r => set(r, c)) })), i); this.sync.push(() => { i.value = get(); row.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', sw[k] === get())); }); return el('div', { class: 'row' }, el('label', { for: id }, label), row); }
  // can(v): false greys an option out that would do nothing right now
  choice(label, opts, get, set, can) { const b = opts.map(([v, n]) => el('button', { onclick: () => set(v) }, n)); this.sync.push(() => b.forEach((x, i) => { x.setAttribute('aria-pressed', String(opts[i][0]) === String(get())); if (can) x.disabled = !can(opts[i][0]); })); return el('div', { class: 'opt' }, el('span', { class: 'lab', 'aria-hidden': 'true' }, label), el('div', { class: 'pick', role: 'group', 'aria-label': label }, ...b)); }
  h(t) { return el('h2', {}, t); }
  // controls that are only there while they have an effect
  when(test, ...c) { const d = el('div', {}, ...c); this.sync.push(() => d.hidden = !test()); return d; }
  note(text) { const p = el('p', { class: 'note' }); this.sync.push(() => { p.textContent = text(); p.hidden = !p.textContent; }); return p; }
  s(label, g, k, a, b, fmt) { return this.slider(label, a, b, (b - a) / 200, () => this.lab.r[g][k], (r, v) => r[g][k] = Math.round(v * 1000) / 1000, fmt); }
  // --- tabs
  pBody() { const pm = v => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(0) + '%', m = this.lab; const legs = v => { const h = m.human.motion.legLen || 84; return (h + 7.4).toFixed(0) + ' cm'; }; return [this.choice('Body type', [['m', 'Male'], ['f', 'Female']], () => m.r.sex, v => { if (m.r.sex === v) return; this.edit(r => setSex(r, v)); if (v === 'f' && m.r.clothes.top === 'bare') this.say('The sports top stays on'); }), this.slider('Height', 150, 202, 1, () => m.r.scale.height, (r, v) => r.scale.height = v, v => v.toFixed(0) + ' cm'), this.s('Leg length', 'scale', 'legs', -1, 1, legs), this.s('Arm length', 'scale', 'arms', -1, 1, pm), ...BODY_M.map(x => this.measure(x)), this.s('Neck', 'scale', 'neck', -1, 1, v => (m.measures.get('neck', m.r.coef) * (1 + .15 * v)).toFixed(0) + ' cm'), this.s('Frame width', 'scale', 'shoulders', -1, 1, pm), this.s('Hand size', 'scale', 'hands', -1, 1, pm), el('p', { class: 'note' }, 'Weight changes the whole body. The other sliders move one measurement and hold the rest as still as they can.')]; }
  pFace() { return [...FACE_M.map(x => this.measure(x)), this.slider('Asymmetry', 0, 2, .01, () => this.lab.r.asym, (r, v) => r.asym = v)]; }
  pSkin() { const T = [['Very light', .5], ['Light', .95], ['Medium', 1.6], ['Tan', 2.4], ['Brown', 3.5], ['Deep', 5]]; return [this.choice('Skin tone', T.map(([n, v]) => [v, n]), () => this.lab.r.skin.tone, v => this.edit(r => r.skin.tone = v)), this.slider('Melanin', .3, 5.6, .01, () => this.lab.r.skin.tone, (r, v) => r.skin.tone = v, v => v.toFixed(2)), this.s('Redness', 'skin', 'redness', .3, 1.8), this.s('Freckles', 'skin', 'freckles', 0, 1.5), this.s('Stubble', 'skin', 'stubble', 0, 1.6), this.s('Lip colour', 'skin', 'lips', 0, 1.2), this.s('Oiliness', 'skin', 'oil', 0, 2), this.s('Pores and lines', 'skin', 'relief', 0, 3), this.s('Veins', 'skin', 'veins', 0, 1.5), this.s('Sun', 'skin', 'sun', 0, 1)]; }
  brushShot() {
    return { head:'portrait', arms:this.rightHand?'rightHand':'hands', feet:'feet' }[this.brush.region] || 'full';
  }
  pSculpt() {
    const b=this.brush, spec=[['head','Face',2],['body','Body',9],['arms','Hands & arms',2],['feet','Feet',3],['top','Top',7],['bottom','Bottom',7]];
    const local = (label,key,min,max,step,format) => {
      const row=this.slider(label,min,max,step,()=>b[key],()=>{},format);
      const input=row.querySelector('input');
      input.oninput=()=>{ b[key]=+input.value; this.live(); };
      input.onchange=null;
      return row;
    };
    return [this.h('Surface'),this.choice('Surface',spec,()=>b.region,v=>{
        b.region=v; b.radius=spec.find(s=>s[0]===v)[2]; this.shot(this.brushShot()); this.live();
      }),
      this.when(()=>b.region==='arms',this.choice('Hand view',[[false,'Left hand'],[true,'Right hand']],()=>!!this.rightHand,v=>{this.rightHand=v;this.shot(this.brushShot());this.live();})),
      this.when(()=>b.region==='feet' && this.lab.r.clothes.feet!=='bare',
        el('button',{class:'wide',onclick:()=>this.edit(r=>r.clothes.feet='bare')},'Remove footwear')),
      this.when(()=>['body','arms'].includes(b.region),el('button',{class:'wide',onclick:()=>this.edit(r=>Object.assign(r.clothes,{top:'sports',bottom:'cycling'}))},'Switch to fitted clothing')),
      this.note(()=>['top','bottom'].includes(b.region) && !b.part() ? 'Choose a mesh garment in Clothes first.' : ''),
      this.h('Brush'),this.choice('Brush',[['move','Move'],['normal','Inflate'],['orbit','Orbit']],()=>b.mode,v=>{b.mode=v;this.live();}),
      this.note(()=>b.mode==='move'?'Drag the surface to reshape it. Drag empty space or hold Alt to orbit.':b.mode==='normal'?'Drag up to raise the surface or down to press it in.':'Drag to rotate the view. Scroll to zoom.'),
      local('Radius','radius',.25,20,.25,v=>v+' cm'),local('Strength','strength',.05,1,.05,v=>Math.round(v*100)+'%'),
      this.choice('Symmetry',[[false,'One side'],[true,'Mirror']],()=>b.mirror,v=>{b.mirror=v;this.live();}),
      this.note(()=>this.lab.r.strokes.filter(s=>s[0]===b.id()).length+' edits on this surface'),
      el('button',{class:'wide',onclick:()=>this.edit(r=>r.strokes=r.strokes.filter(s=>s[0]!==b.id()))},'Clear surface edits')];
  }
  pMakeup() {
    const pigment = (label, k, palette) => this.colour(label, () => this.lab.r.makeup[k], (r,v) => r.makeup[k] = v, palette);
    const amount = (label,k) => this.s(label,'makeup',k,0,1);
    const looks = {
      Clear: DEFAULT.makeup,
      Rose: { lips:.68, blush:.46, shadow:.36, liner:.57, gloss:.5, highlight:.32 },
      Bronze: { lips:.49, blush:.31, shadow:.67, liner:.73, gloss:.32, highlight:.67, lipColor:'#984939', lidColor:'#884524', cheekColor:'#c26e38' },
      Plum: { lips:.93, blush:.29, shadow:.72, liner:1, gloss:.7, highlight:.45, lipColor:'#700f39', lidColor:'#452950' }
    };
    return [el('div',{class:'pick'},...Object.keys(looks).map(k=>el('button',{onclick:()=>this.edit(r=>r.makeup={...DEFAULT.makeup,...looks[k]})},k))),
      this.h('Lips'), pigment('Lipstick','lipColor',['#b76461','#a32f43','#ba241c','#700f39','#6f3525']),
      amount('Coverage','lips'), amount('Gloss','gloss'),
      this.h('Eyes'), pigment('Eyeshadow','lidColor',['#633c54','#884524','#404e67','#34302a']),
      amount('Shadow','shadow'), pigment('Eyeliner','lineColor',['#24191a','#443326','#152648']), amount('Liner','liner'),
      this.h('Cheeks'), pigment('Blush colour','cheekColor',['#d65553','#c26e38','#b03e55']),
      amount('Blush','blush'), amount('Highlighter','highlight')];
  }
  gazeControls() {
    return [this.h('Look at'), this.choice('Look at', [['cam','Camera'],['mug','Mug'],['free','Nothing'],['eyes','Cursor · eyes'],['head','Cursor · head']],
      () => this.lab.r.gaze, v => this.edit(r => r.gaze = v))];
  }
  pEyes() { const c = [['#5f7f93', '#8a7a55'], ['#50605b', '#6f5a3c'], ['#5d7355', '#80663a'], ['#6b4a26', '#7a5229'], ['#38220f', '#4a2c14'], ['#6c7276', '#7c7360']]; return [...this.gazeControls(),this.colour('Iris', () => this.lab.r.eyes.color, (r, v) => { r.eyes.color = v; const q = c.find(x => x[0] === v); if (q) r.eyes.inner = q[1]; }, c.map(x => x[0])), this.colour('Inner ring', () => this.lab.r.eyes.inner, (r, v) => r.eyes.inner = v), this.s('Pupil', 'eyes', 'pupil', .18, .65), this.s('Dark rim', 'eyes', 'ring', 0, 1), this.s('Redness of the white', 'eyes', 'red', 0, 1), this.s('Lashes', 'hair', 'lashes', .4, 1.7)]; }
  pHair() {
    const st = () => this.lab.r.hair.style, is = (...k) => () => k.includes(st()), not = (...k) => () => !k.includes(st()), H = (n, k, a, b) => this.s(n, 'hair', k, a, b);
    return [this.choice('Style', [...Object.entries(STYLES).map(([k, v]) => [k, v.name]), ['bald', 'Shaved']], st, v => this.edit(r => r.hair.style = v)), this.colour('Colour', () => this.lab.r.hair.color, (r, v) => r.hair.color = v, ['#1c1614', '#3f2f24', '#5b4230', '#8a4526', '#a98a5a']), H('Grey', 'grey', 0, 1),
      this.when(not('bald'), H('Shine','shine',0,1)),
      this.when(is('swept','crop','curly','bob','long'), H('Clumping','clump',0,1.6)),
      this.when(not('bald','buzz'), H('Flyaways','flyaways',0,3)),
      this.when(is('pony', 'bun'), H('Tie height', 'tie', 0, 1)), this.when(not('bun', 'bald'), H('Length', 'length', .3, 1.6)), this.when(not('bald'), H('Volume', 'volume', .2, 1.8), H('Density', 'density', .3, 1.3)), this.when(not('bun', 'buzz', 'bald'), H('Curl', 'curl', 0, 1.5)), H('Brows', 'brows', .3, 1.6),
      this.when(is('swept', 'bob', 'long'), this.h('Parting'), this.choice('Parting', [[1, 'Falls to left'], [-1, 'Falls to right']], () => this.lab.r.hair.side, v => this.edit(r => r.hair.side = v)))];
  }
  pClothes() {
    const c = () => this.lab.r.clothes, o = () => outfit(c(), this.lab.r.sex, this.lab.bare), C = (n, k, w) => this.colour(n, () => c()[k], (r, v) => r.clothes[k] = v, w), wear = (label, k, set, can) => this.choice(label, Object.entries(set).map(([id, i]) => [id, i.label || i]), () => o()[k], v => this.edit(r => r.clothes[k] = v), can);
    const dyes = ['#e4e2dc', '#2f3136', '#8b9a8e', '#a94c3a', '#3d5573', '#c9b48c'];
    return [this.h('Top'), wear('Top', 'top', TOP, v => v !== 'bare' || this.lab.bare), this.note(() => this.lab.bare ? '' : 'The sports top is the least this body wears.'), this.when(() => o().top !== 'bare', C('Top colour', 'tee', dyes)),
      this.when(() => o().pattern, this.h('Pattern'), this.choice('Pattern', [['plain', 'Plain'], ['stripes', 'Fine stripes'], ['wide', 'Wide stripes'], ['block', 'Two-tone']], () => c().pattern, v => this.edit(r => r.clothes.pattern = v)), this.when(() => c().pattern !== 'plain', C('Second colour', 'tee2', dyes))),
      this.h('Bottom'), wear('Bottom', 'bottom', BOTTOM, v => !o().dress || !BOTTOM[v].file), this.note(() => o().dress ? 'Under a dress: nothing, cycling shorts or leggings. Trousers come back when it comes off.' : o().swim && o().bottom === 'none' ? 'The swimsuit is one piece. Anything chosen here goes over it.' : ''),
      this.when(() => o().bottom !== 'none', C('Bottom colour', 'jeans', ['#334b6b', '#22303f', '#b39b74', '#5d6048', '#6e4436', '#2a2c31'])), this.when(() => ['jeans', 'denim'].includes(o().bottom), this.s('Denim wear', 'clothes', 'wash', 0, 1)),
      this.when(() => o().underSeen, this.h('Underwear'), wear('Underwear', 'under', UNDER), C('Underwear colour', 'base', ['#2f3136', '#e4e2dc', '#8c8378', '#3d5573', '#7a2f28'])),
      this.h('Feet'), wear('Feet', 'feet', FEET), this.when(() => o().feet === 'trainers', C('Trainers', 'shoe', ['#eeece7', '#3a3d42', '#b9b4a8', '#7a2f28']), C('Trainer panel', 'accent', ['#4b5a62', '#a94c3a', '#2f3136', '#d9d4c7']))];
  }
  pTailor() {
    const item = slot => {
      const r = this.lab.r;
      const id = outfit(r.clothes,r.sex,this.lab.bare)[slot];
      return (slot==='top'?TOP:BOTTOM)[id].file ? id : null;
    };
    const piece = slot => {
      const id = () => item(slot);
      const value = key => (this.lab.r.cuts[id()] || cut)[key];
      const assign = (r,k,v) => (r.cuts[id()] ||= {...cut})[k]=v;
      const slider = (label,k,unit,lo=-1) => this.slider(label,lo,1,.01,()=>value(k),(r,v)=>assign(r,k,v),
        v=>unit ? (v*unit()).toFixed(1)+' cm' : Math.round(v*100)+'%');
      return this.when(()=>!!id(), this.h(slot==='top'?'Top':'Bottom'),
        this.note(()=> (slot==='top'?TOP:BOTTOM)[id()]?.label),
        this.choice('Fabric '+slot,[['auto','Original'],...Object.keys(fabrics).map(k=>[k,k[0].toUpperCase()+k.slice(1)])],
          ()=>value('fabric'),v=>this.edit(r=>assign(r,'fabric',v))),
        slider('Ease','ease'),slider('Hem length','length',()=>['dress','skirt'].includes(id())?11:['jeans','chinos'].includes(id())?2:3),
        slider('Flare','flare'),slider('Pleats','pleats',null,0),
        this.when(()=>['tee','sweater'].includes(id()),slider('Sleeve length','sleeve',()=>2.8)),
        el('button',{class:'wide',onclick:()=>this.edit(r=>delete r.cuts[id()])},'Reset cut and fabric'));
    };
    return [this.note(()=>item('top') || item('bottom') ? 'Each garment keeps its own cut and fabric.' : 'Choose a loose garment in Clothes to edit its cut.'),
      el('button',{class:'wide',onclick:()=>this.show('Clothes')},'Change outfit'),piece('top'),piece('bottom')];
  }
  pPhysics() {
    const s = (label,k,a=0,b=1,fmt) => this.s(label,'physics',k,a,b,fmt);
    return [this.h('Cloth simulation'),
      this.choice('Cloth simulation',[['off','Baked'],['live','Live'],['fine','Fine']],()=>this.lab.r.physics.cloth,v=>this.edit(r=>r.physics.cloth=v)),
      this.note(()=>this.lab.r.physics.cloth==='off'?'Only pose folds and sway are active.':'Live uses two constraint passes. Fine uses five. Choose a fabric in Tailor.'),
      this.when(()=>this.lab.r.physics.cloth!=='off',s('Cloth stiffness','stiffness',.25,2)),
      this.h('Environment'),s('Wind','wind'),s('Wind direction','direction',-180,180,v=>Math.round(v)+'°'),
      s('Gravity','gravity',0,2,v=>v.toFixed(2)+' g'),s('Damping','damping',.3,2),
      this.h('Hair'),s('Bend resistance','bend'),s('Contact friction','friction'),
      el('button',{class:'wide',onclick:()=>this.edit(r=>r.physics={...DEFAULT.physics})},'Reset physics')];
  }
  pExpression() { const one = (label, key) => this.slider(label, 0, 1, .01, () => this.lab.r.expr[key] || 0, (r, v) => { r.expr = { ...r.expr }; if (v < .005) delete r.expr[key]; else r.expr[key] = Math.round(v * 100) / 100; }); const all = el('details', {}, el('summary', {}, 'All 72 single controls')); all.ontoggle = () => { if (all.open && !all.dataset.f) { all.dataset.f = 1; EXPR.forEach(n => all.append(one(n.replace(/([a-z])([A-Z])/g, '$1 $2').replace('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase()).replace(/ l$/, ' (left)').replace(/ r$/, ' (right)'), n))); this.live(); } }; return [this.h('Mood'), this.choice('Mood', Object.keys(EMOTIONS).map(k => [k, k[0].toUpperCase() + k.slice(1)]), () => this.lab.r.mood, v => this.edit(r => r.mood = v)), el('p', { class: 'note' }, 'The mood also changes posture and gait.'), el('button', { class: 'wide', onclick: () => this.edit(r => r.expr = {}) }, 'Clear expression'), ...EXP.flatMap(([t, o]) => [this.h(t), ...Object.entries(o).map(([l, k]) => one(l, k))]), all]; }
  pPose() { const names = [['relaxed', 'Relaxed'], ['flat', 'Flat'], ['open', 'Spread'], ['fist', 'Fist'], ['point', 'Point'], ['grip', 'Grip'], ['pinch', 'Pinch']], hand = (s, t) => [this.h(t), this.choice(t, names, () => this.lab.r.hands[s], v => this.edit(r => r.hands[s] = v))]; const b = el('button', { class: 'wide', onclick: () => { this.posing = !this.posing; this.poseMode(this.posing); } }, 'Pose by dragging'); this.poseBtn = b; return [b, el('p', { class: 'note' }, 'Drag the round handles: hands, feet, hips and head. The limbs follow and respect their joint limits.'), el('button', { class: 'wide', onclick: () => { this.clearPose(); this.say('Pose cleared'); } }, 'Clear pose'), ...hand('r', 'Right hand'), ...hand('l', 'Left hand')]; }
  pActions() { const A = this.lab.actionList(), g = el('div', { class: 'grid' }, ...A.map(a => el('button', { onclick: () => { const r = this.lab.play(a.id); if (r !== true) this.say(r); else if (matchMedia('(max-width:760px)').matches) this.shot('full'); } }, a.label))); return [g, el('h2', { class: 'keys' }, 'Move'), el('p', { class: 'note keys' }, 'WASD or arrow keys walk, Shift runs, Space jumps. On touch, use the thumb stick: push it to the edge to run.'), ...this.gazeControls()]; }
  pAnimate() { return animatePane(this); }
  pLight() {
    const st = this.lab.stage, h = this.lab.human, views = [['final', 'Final'], ['clay', 'Clay'], ['wire', 'Wireframe'], ['bones', 'Skeleton']]; this.view = 'final';
    const cp = el('div', { class: 'pick' }, el('button', { onclick: async () => { try { await navigator.clipboard.writeText(this.$('#json').value); this.say('Recipe copied'); } catch { this.$('#json').select(); this.say('Select all and copy the text above'); } } }, 'Copy'), el('button', { onclick: () => { try { this.set(normalise(this.$('#json').value), 'Recipe loaded'); } catch (e) { this.say(e instanceof SyntaxError ? 'That text is not valid JSON.' : e.message); } } }, 'Load')), dl = el('button', { hidden: true }, 'Download'); cp.append(dl);
    (async () => { const d = await window.claude?.use?.('downloads'); if (!d) return; dl.hidden = false; dl.onclick = async () => { try { await d.save({ filename: 'human-lab-' + (this.lab.r.name || 'person').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json', data: JSON.stringify(this.lab.recipe(), null, 1) }); } catch { this.say('Download was not allowed. Copy the recipe instead.'); } }; })();
    return [this.h('Light'), this.choice('Light', [['studio', 'Studio'], ['daylight', 'Daylight'], ['night', 'Night']], () => this.lab.r.light, v => this.edit(r => r.light = v)), this.h('View'), this.choice('View', views, () => this.view, v => this.setView(v)), this.choice('Muscle correctives', [[true, 'On'], [false, 'Off']], () => h.useCorrectives, v => { h.useCorrectives = v; this.live(); }), el('p', { class: 'note', id: 'stats' }, ''), this.h('Recipe'), el('textarea', { id: 'json', spellcheck: 'false', 'aria-label': 'Character recipe as JSON', rows: 8 }), cp, this.h('About'), el('p', { class: 'note' }, 'Departed from ', el('a', { href: 'https://github.com/facebookresearch/MHR', target: '_blank', rel: 'noopener' }, 'github.com/facebookresearch/MHR'), '. Built after concept from Andres Villa Torres for Human Lab towards a parametric character creation for low weight world building for the web. Built with Claude Opus 5.6. December 23rd 2026')];
  }
  setView(v) { this.view = v; const L = this.lab, h = L.human; L.stage.clay.value = v === 'clay' || v === 'wire' ? 1 : 0; const w = v === 'wire'; if (h.showAll !== w) { h.showAll = w; h.cover(); h.link(); }
    for (const p of [h.headPart, h.armPart, h.bodyPart, h.feetPart, ...Object.values(h.closet)]) if (p.mesh.material.wireframe !== w) { p.mesh.material.wireframe = w; p.mesh.material.needsUpdate = true; } if (h.hair) h.hair.mesh.visible = !w; if (v === 'bones') { if (!this.bones) { const g = new THREE.BufferGeometry(); this.bp = new Float32Array(127 * 6); g.setAttribute('position', new THREE.BufferAttribute(this.bp, 3).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.LineBasicNodeMaterial({ color: '#e2502f', depthTest: false, transparent: true }); this.bones = new THREE.LineSegments(g, m); this.bones.frustumCulled = false; this.bones.renderOrder = 99; h.group.add(this.bones); } } if (this.bones) this.bones.visible = v === 'bones'; this.live(); }
  // --- pose handles
  handles() { this.dots = {}; const box = this.$('#dots'); for (const [k, n] of [['head', 'Head'], ['hips', 'Hips'], ['handR', 'Right hand'], ['handL', 'Left hand'], ['footR', 'Right foot'], ['footL', 'Left foot']]) { const d = el('button', { class: 'dot', 'aria-label': n + ' handle' }); d.onpointerdown = e => { d.setPointerCapture(e.pointerId); d.drag = this.grabPoint(k); e.preventDefault(); }; d.onpointermove = e => { if (d.drag) this.dragTo(k, d.drag, e); }; d.onpointerup = d.onpointercancel = () => d.drag = null; d.onkeydown = e => { const v = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, 2], ArrowDown: [0, -2] }[e.key]; if (v) { e.preventDefault(); e.stopPropagation(); this.nudge(k, v); } }; this.dots[k] = d; box.append(d); } }
  poseMode(on) { this.$('#dots').hidden = !on; this.poseBtn.setAttribute('aria-pressed', !!on); this.poseBtn.textContent = on ? 'Stop posing' : 'Pose by dragging'; const m = this.lab.human.motion; if (on && !m.user) { if (this.lab.human.actions.cur) this.lab.human.actions.stop(); m.setMove(null, 0); m.user = { hips: [0, 0, 0], feet: { l: [0, 0, 0], r: [0, 0, 0] }, head: null }; } }
  clearPose() { const m = this.lab.human.motion; m.user = this.posing ? { hips: [0, 0, 0], feet: { l: [0, 0, 0], r: [0, 0, 0] }, head: null } : null; m.reach = { l: null, r: null }; }
  world(k) { const m = this.lab.human.motion; if (k === 'head') { if (m.user?.head) return m.user.head; const e = new THREE.Vector3(0, 163, 45).applyMatrix4(this.lab.human.headM); return m.toWorld([e.x, e.y, e.z]); } return m.toWorld(m.J({ hips: 'c_spine0', handR: 'r_wrist', handL: 'l_wrist', footR: 'r_foot', footL: 'l_foot' }[k])); }
  grabPoint(k) { const p = new THREE.Vector3(...this.world(k)), c = this.lab.stage.camera, n = c.getWorldDirection(new THREE.Vector3()); return { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, p), at: p, base: JSON.parse(JSON.stringify(this.lab.human.motion.user || {})) }; }
  dragTo(k, g, e) { const r = this.rig.el.getBoundingClientRect(), ray = new THREE.Raycaster(), hit = new THREE.Vector3(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.lab.stage.camera); if (ray.ray.intersectPlane(g.plane, hit)) this.place(k, g, hit); }
  nudge(k, v) { const g = this.grabPoint(k), c = this.lab.stage.camera, x = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), y = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1); this.place(k, g, g.at.clone().addScaledVector(x, v[0]).addScaledVector(y, v[1])); }
  place(k, g, hit) { const m = this.lab.human.motion, d = hit.clone().sub(g.at), c = Math.cos(m.yaw), s = Math.sin(m.yaw), L = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], cl = (v, a) => Math.max(-a, Math.min(a, v)); if (!m.user) return; if (k === 'head') m.user.head = hit.toArray(); else if (k === 'hips') m.user.hips = g.base.hips.map((v, i) => cl(v + L[i], i === 1 ? 55 : 30)); else if (k.startsWith('foot')) { const q = k === 'footL' ? 'l' : 'r'; m.user.feet[q] = g.base.feet[q].map((v, i) => i === 1 ? Math.max(0, Math.min(90, v + L[i])) : cl(v + L[i], 70)); } else m.reach[k === 'handL' ? 'l' : 'r'] = { pos: hit.toArray(), w: 1, rate: 30, hand: this.lab.r.hands[k === 'handL' ? 'l' : 'r'] }; }
  frame(fps) { this.onFrame?.();
    if (this.tab==='Sculpt' && this.selectedPart!==this.brush.part()) { this.selectedPart=this.brush.part(); this.live(); }
    if (!this.$('#dots').hidden) { const c = this.lab.stage.camera, W = this.rig.el.clientWidth, H = this.rig.el.clientHeight; for (const k in this.dots) { const p = new THREE.Vector3(...this.world(k)).project(c), d = this.dots[k]; d.style.transform = `translate(${(p.x + 1) / 2 * W}px,${(1 - p.y) / 2 * H}px)`; } }
    if (this.bones?.visible) { const r = this.lab.human.rig, t = r.t, P = this.bp; for (let j = 0; j < 127; j++) { const q = r.par[j]; for (let c = 0; c < 3; c++) { P[j * 6 + c] = t[j * 3 + c]; P[j * 6 + 3 + c] = q > 0 ? t[q * 3 + c] : t[j * 3 + c]; } } this.bones.geometry.attributes.position.needsUpdate = true; }
    if (fps) { const s = this.lab.stage.backend; this.$('#fps').textContent = `${fps} fps, ${s}`; const st = this.$('#stats'); if (st) st.textContent = `${fps} frames per second, ${s}, ${this.rig.el.width} × ${this.rig.el.height} pixels.`; }
  }
}
