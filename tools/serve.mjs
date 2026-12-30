import http from 'http';import fs from 'fs';import path from 'path';
import {fileURLToPath} from 'url';const THREE_DIR=fileURLToPath(new URL('../node_modules/three/',import.meta.url));   // three.js of this repository: npm install --no-save three@0.187.0
const root=process.argv[2],port=+process.argv[3]||8123;
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',json:'application/json',webp:'image/webp',png:'image/png',jpg:'image/jpeg',css:'text/css'};
http.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);let f=u.startsWith('/three/')?THREE_DIR+u.slice(7):path.join(root,u.endsWith('/')?u+'index.html':u);
fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end();return}s.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream','cache-control':'no-store'});s.end(d)})}).listen(port);
