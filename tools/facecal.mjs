// how the tracker reads our own face: every expression, one at a time -> work/facecal.json
import { chromium } from 'playwright-core'; import fs from 'fs';
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox']});
const p=await b.newPage({viewport:{width:300,height:330}});p.on('pageerror',e=>console.log('PAGE',e.message));
const t=await b.newPage();await t.goto('http://localhost:8123/t/x.html');await t.evaluate(async()=>{window.w=new Worker('/js/track/worker.js',{type:'module'});await new Promise((y,n)=>{w.onmessage=({data})=>{if(data.ready)y();if(data.error)n(Error(data.error))};w.postMessage({base:location.origin+'/data/track/',delegate:'CPU'})});window.T=0;window.see=async u=>{const im=await createImageBitmap(await(await fetch(u)).blob());let d;for(let k=0;k<3;k++){const f=await createImageBitmap(im);T+=k?33:3000;d=await new Promise(y=>{w.onmessage=e=>y(e.data);w.postMessage({frame:f,t:T},[f])})}return{shapes:d.shapes,face:d.face&&[...d.face]}}});
await p.goto('http://localhost:8123/dev.html?w=300&h=330&b=gl');await p.waitForFunction(()=>window.hl&&hl.ready,null,{timeout:90000});
const out={};const N=+process.argv[2]||999;
for(const who of ['m','f']){await p.evaluate(async s=>{const h=hl.lab.human;hl.lab.load(s==='m'?hl.RC.DEFAULT:Object.assign(hl.RC.randomPerson(16),{sex:'f'}));hl.lab.edit;await hl.lab.ready;h.face.auto=false;h.motion.fidget=0;h.motion.look=null;hl.run(1);window.SET=async e=>{h.face.user.set(e);hl.run(.1);const q=h.motion.toWorld(h.motion.J('c_head'));hl.cam(0,3,115,q[0],q[1]+7,q[2]);await hl.shot()}},who);
const E=await p.evaluate(async()=>(await import('/js/face.js')).EXPR);out[who]={};
for(let i=-1;i<Math.min(N,72);i++){await p.evaluate(async i=>{const e=new Float32Array(72);if(i>=0)e[i]=1;await SET(e)},i);const j=await p.screenshot({type:'jpeg',quality:92});if(i<2||i===24||i===32)fs.writeFileSync(`/tmp/fc_${who}_${i}.jpg`,j);const r=await t.evaluate(u=>see(u),'data:image/jpeg;base64,'+j.toString('base64'));out[who][i<0?'neutral':E[i]]=r.shapes;console.log(Date.now()%1e7,who,i,!!r.shapes)}}
fs.writeFileSync('/home/claude/work/facecal.json',JSON.stringify(out));
for(const k of Object.keys(out.m)){const f=(o,z)=>o&&Object.entries(o).map(([a,v])=>[a,k==='neutral'?v:v-z[a]]).filter(([,v])=>Math.abs(v)>.12).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,5).map(([a,v])=>a+' '+v.toFixed(2)).join(', ');console.log(k.padEnd(22),'M',f(out.m[k],out.m.neutral),' | F',f(out.f[k],out.f.neutral))}
await b.close();
