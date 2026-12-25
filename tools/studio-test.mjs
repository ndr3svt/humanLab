// Runs in a temporary Playwright page with the editor open at 1120 × 780.
import assert from 'node:assert/strict';
export async function checkStudio(p) {
const result=await p.evaluate(async()=>{
 const {ed,h,lab,st,rig,step}=humanlab, c=rig.el, results=[];
 const wait=()=>{lab.step(1/60);rig.update(1/60);lab.step(1/60);rig.update(1/60)};
 ed.show('Sculpt');
 // Synthetic pointer events have no native pointer IDs. Keep the production
 // capture logic for ordinary input and restore it after the test.
 const orig=c.setPointerCapture;c.setPointerCapture=()=>{};
 const render=st.render; st.render=()=>{};
 for(const region of ['head','arms','top','bottom','feet','body']){
   const b=ed.brush;b.region=region;b.radius=region==='body'?9:3;b.mirror=true;
   if(region==='feet')ed.edit(r=>r.clothes.feet='bare');
   if(region==='body')ed.edit(r=>Object.assign(r.clothes,{top:'sports',bottom:'cycling'}));
   await lab.ready;rig.shot(ed.brushShot(),true);wait();
   const m=b.part().m, pos=m.base||m.pos;
   const x=(innerWidth+rig.inset.l)/2,y=(region==='top'?310:region==='bottom'?518:390);
   const fire=(kind,x,y)=>c.dispatchEvent(new PointerEvent('pointer'+kind,{pointerId:1,isPrimary:true,button:0,clientX:x,clientY:y}));
   let a,before=pos.slice(), count=lab.r.strokes.length;
   for(const dx of [0,30,-30,70,-70,115,-115]){
     fire('down',x+dx,y);
     if(b.drag){a=x+dx;break}
     fire('up',x+dx,y);
   }
   if(a===undefined){results.push([region,'miss']);continue}
   fire('move',a+14,y-15);fire('up',a+14,y-15);
   const changed=pos.some((v,i)=>v!==before[i]), after=pos.slice();
   const recorded=lab.r.strokes.length===count+1;
   ed.step(ed.undo,ed.redo); const undo=pos.every((v,i)=>Math.abs(v-before[i])<1e-5);
   ed.step(ed.redo,ed.undo); const redo=pos.every((v,i)=>Math.abs(v-after[i])<1e-5);
   results.push([region,changed,recorded,undo,redo]);
 }
 c.setPointerCapture=orig;
 const r=lab.recipe();lab.load(JSON.stringify(r));const same=JSON.stringify(r)===JSON.stringify(lab.recipe());
 ed.show('Eyes');rig.shot('eyes',true);wait();
 const check=mode=>{
  ed.edit(r=>r.gaze=mode); const vals=[];
  for(const x of [rig.inset.l+35,innerWidth-35]){c.dispatchEvent(new PointerEvent('pointermove',{isPrimary:true,clientX:x,clientY:390}));for(let i=0;i<52;i++)step(1/60);vals.push([h.gaze.yaw,h.motion.headAim[0]])}
  return vals
 }
 const eyes=check('eyes'), head=check('head');
 st.render=render;
 const before=h.hair;
 ed.edit(r=>{r.clothes.top='dress';r.cuts.dress={ease:.3,pleats:.4,fabric:'silk'};r.physics.wind=.7;});
 await lab.ready;
 const reused=before===h.hair;
 const checks=[];
 for(const style of ['swept','pony','long']){
   ed.edit(r=>{r.hair.style=style;r.physics.cloth='fine'});
   lab.setMove([0,1],142);
   for(let i=0;i<18;i++) lab.step(i%2 ? 1/30 : 1/120);
   const sim=h.hair.sim, cloth=h.garments.top.sim;
   checks.push([style,sim.data.every(Number.isFinite),sim.data.some(x=>Math.abs(x)>.001),
     cloth.delta.every(Number.isFinite),cloth.delta.some(x=>Math.abs(x)>.001)]);
 }
 return {results,same,eyes,head,reused,checks,size:JSON.stringify(lab.recipe()).length};
});
console.log(JSON.stringify(result));
assert(result.same && result.reused)
for(let row of result.checks)assert.deepEqual(row.slice(1),[true,true,true,true])
for(let a of result.results)assert.deepEqual(a.slice(1),[true,true,true,true])
assert(result.eyes[1][0]-result.eyes[0][0]>.35)
assert(Math.abs(result.eyes[1][1])<.02)
assert(result.head[1][1]-result.head[0][1]>.3)
await p.setViewportSize({width:390,height:800});
const overflow=await p.evaluate(()=>Array.from(document.querySelectorAll('#tabs button')).filter(b=>{
 b.click();
 const x=document.querySelector('#panes');
 return x.scrollWidth>x.clientWidth;
}).map(b=>b.textContent));
assert.deepEqual(overflow,[]);
}

if (import.meta.main) {
  const {chromium} = await import('playwright-core');
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1120,height:780}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(process.argv[2] || 'http://localhost:8123/?b=gl');
    await page.waitForFunction(()=>window.humanlab,null,{timeout:180000});
    await page.evaluate(()=>humanlab.st.renderer.setAnimationLoop(null));
    await checkStudio(page);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
}
