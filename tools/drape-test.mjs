// No browser, packages, or generated fixtures. Exercise the shipped garment meshes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflate, unpack } from '../site/js/data.js';
import { Drape, tailor } from '../site/js/drape.js';
import { Garment } from '../site/js/garment.js';
import { studio, cut, fabrics, readStudio } from '../site/js/studio.js';

const bones = new Float32Array(128*12);
for (let i=0;i<128;i++) bones.set([1,0,0,0,0,1,0,0,0,0,1,0],12*i);
const person = {yaw:0,pos:{x:0,y:0,z:0}};
const settings = {...studio.physics, wind:.8, direction:30};
const malformed = structuredClone(studio);
readStudio(malformed,{physics:{gravity:-7,cloth:'bogus'},cuts:{dress:{fabric:'constructor'}},
  strokes:[null,['head',-2],['head',0,100,Infinity]]},
  (x,l,h,d)=>Number.isFinite(x)?Math.min(h,Math.max(l,x)):d,(_,d)=>d);
assert.equal(malformed.physics.gravity,0);
assert.equal(malformed.physics.cloth,'live');
assert.equal(malformed.cuts.dress.fabric,'auto');
assert.deepEqual(malformed.strokes,[['head',0,20,0,0,0,false]]);

for (const id of ['tee','tank','sweater','dress','skirt','jeans','shorts']) {
  const bytes = await readFile(new URL('../site/data/'+id+'.bin',import.meta.url));
  const d=unpack(await inflate(Uint8Array.from(bytes).buffer));
  d.rp1=Float32Array.from(d.rp,x=>x*d.meta.rps);
  d.inner=new Uint8Array(d.meta.nv);
  const seen=new Set();
  for(let i=0;i<d.inner.length;i++){
    const k=d.rp.subarray(i*3,i*3+3).join('/');
    if(seen.has(k)) d.inner[i]=1;
    seen.add(k);
  }
  const m=new Garment(d);
  const part={m,id,roughness:{},slot:['skirt','jeans','shorts'].includes(id)?'bottom':'top',
    def:{open:['dress','skirt'].includes(id),long:id==='jeans',sleeve:id==='sweater'?'long':'short'}};
  tailor(part,{...cut,length:.5,flare:.6,pleats:.4});
  assert(m.pos.some((x,i)=>x!==d.pos[i]));
  const sim=new Drape(part);
  assert(sim.structural>0 && sim.edges.length>sim.structural);
  const tick=(hz,fabric,cfg)=>{
    m.update(null);
    sim.step(1/hz,bones,person,fabric,cfg);
  };
  const run=(hz,fabric,cfg=settings)=>{
    sim.fresh=true;
    for(let i=0;i<hz/3;i++) tick(hz,fabric,cfg);
    assert(m.cur.every(Number.isFinite));
    assert(sim.delta.some(v=>Math.abs(v)>.01));
    assert(sim.delta.every((v,i)=>Math.abs(v)<=6.01*sim.free[Math.floor(i/3)]+.001));
    return sim.delta.slice();
  };
  const reference=run(60,fabrics.silk);
  assert.deepEqual(run(120,fabrics.silk),reference);
  assert.deepEqual(run(30,fabrics.silk),reference);
  assert.notDeepEqual(run(60,fabrics.silk,{...settings,wind:0}),reference);
  assert.notDeepEqual(run(60,fabrics.denim),reference);
  for(let i=0;i<24;i++) {
    person.yaw=i*.15;
    person.pos.x=i*3 + (i>=12?200:0);
    tick(30,fabrics.wool,{...settings,cloth:'fine'});
    assert(m.cur.every(Number.isFinite));
  }
  person.yaw=person.pos.x=0;
  console.log(id,m.nc,'particles,',sim.structural/2,'edges');
}
