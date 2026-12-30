// run the real page (index.html) with three served locally; report console output, take a screenshot
import {chromium} from 'playwright-core';import fs from 'fs';
import {fileURLToPath} from 'url';const THREE_DIR=fileURLToPath(new URL('../node_modules/three/',import.meta.url));   // three.js of this repository: npm install --no-save three@0.187.0
const [,,out,w,h,js,qs='?b=gl']=process.argv;const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox']});
const p=await b.newPage({viewport:{width:+w,height:+h}});const L=new Set();p.on('console',m=>{if(/error|warn/.test(m.type())&&!/GPU stall/.test(m.text()))L.add(m.type()+': '+m.text().slice(0,500))});p.on('pageerror',e=>L.add('PAGEERROR '+(e.stack||'').slice(0,600)));p.on('requestfailed',r=>L.add('FAILED '+r.url()));p.on('response',r=>{if(r.status()>399&&!/favicon/.test(r.url()))L.add(r.status()+' '+r.url())});
await p.route('https://cdn.jsdelivr.net/npm/three@0.187.0/**',r=>r.fulfill({path:THREE_DIR+r.request().url().split('three@0.187.0/')[1],contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}}));
await p.goto('http://localhost:8123/index.html'+qs);await p.waitForFunction(()=>window.humanlab,null,{timeout:120000});
if(js){const r=await p.evaluate(js);if(r!==undefined)console.log(JSON.stringify(r).slice(0,4000))}
await p.waitForTimeout(3000);fs.writeFileSync(out,await p.screenshot({type:'jpeg',quality:88,timeout:120000}));console.log([...L].join('\n')||'console clean');await b.close();
