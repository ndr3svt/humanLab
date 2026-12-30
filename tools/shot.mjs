// node shot.mjs url out.jpg|dir 'setup js' [name:js ...]   -> one image per js snippet, tiled
import {chromium} from 'playwright-core';import fs from 'fs';
const [,,url,out,...steps]=process.argv;const gpu=url.includes('b=gpu');
const exe=process.env.CHROME||'/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const b=await chromium.launch(gpu?{executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',args:['--no-sandbox','--enable-unsafe-webgpu','--headless=new','--enable-features=Vulkan','--use-vulkan=swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader'],env:{...process.env,CHROMIUM_WEBGL_RENDERER:'swiftshader'}}:{executablePath:exe,args:['--no-sandbox']});
const u=new URL(url);const p=await b.newPage({viewport:{width:+u.searchParams.get('w')||700,height:+u.searchParams.get('h')||900}});
const logs=new Set();p.on('console',m=>{const t=m.type()+': '+m.text();if(!/GPU stall|\[vite\]/.test(t)&&logs.size<25)logs.add(t.slice(0,900))});p.on('pageerror',e=>logs.add('PAGEERROR '+(e.stack||e.message).slice(0,900)));
await p.goto(url);
try{await p.waitForFunction(()=>window.hl&&hl.ready,null,{timeout:90000})}catch(e){console.log('not ready')}
const imgs=[];let t0=Date.now();
for(const s of steps){try{const r=await p.evaluate(async c=>{const f=new Function('return (async()=>{'+c+'})()');const r=await f();await hl.shot();return r===undefined?null:JSON.stringify(r)},s);if(r)console.log(r.slice(0,3000));imgs.push(await p.screenshot({type:'jpeg',quality:93}))}catch(e){console.log('ERR',e.message.slice(0,1500))}}
console.log('ms',Date.now()-t0);for(const l of logs)console.log(l);
imgs.forEach((d,i)=>fs.writeFileSync(`/tmp/s_${process.pid}_${i}.jpg`,d));await b.close();
if(imgs.length){const {execSync}=await import('child_process');execSync(`python3 -c "
import cv2,sys,numpy as np
a=[cv2.imread(f'/tmp/s_${process.pid}_{i}.jpg') for i in range(${imgs.length})]
c=int('${process.env.COLS||0}') or len(a)
while len(a)%c:a.append(np.zeros_like(a[0]))
cv2.imwrite('${out}',np.vstack([np.hstack(a[i:i+c]) for i in range(0,len(a),c)]),[1,90])"`)}
