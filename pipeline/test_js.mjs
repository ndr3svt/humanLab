import zlib from 'zlib';import fs from 'fs';import {unpack} from '../site/js/data.js';import {Rig} from '../site/js/rig.js';import {Morph} from '../site/js/morph.js';
const rd=f=>{let b=fs.readFileSync(f);if(b[0]===31&&b[1]===139)b=new Uint8Array(zlib.gunzipSync(b));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const rig=new Rig(unpack(rd('../site/data/rig.bin'))),m=new Morph(unpack(rd('test/body.bin'))),r=new Float32Array(rd('test/ref.f32'));
const n=m.n;let o=0;const P=r.subarray(0,o=20*204),I=r.subarray(o,o+=900),E=r.subarray(o,o+=1440),V=r.subarray(o,o+=20*n*3),S=r.subarray(o);
let worst=0,sum=0,tm=0,jw=0;for(let k=0;k<20;k++){m.identity(I.subarray(k*45,k*45+45));
 for(let w=0;w<2;w++){const t0=performance.now();rig.fk(P.subarray(k*204,k*204+204));rig.updateBones();m.update(E.subarray(k*72,k*72+72),rig.activations());m.normals();m.split();if(w)tm+=performance.now()-t0}
 const v=m.cpuSkin(rig.bones);let mx=0;for(let i=0;i<n;i++){const a=(k*n+i)*3,d=Math.hypot(v[i*3]-V[a],v[i*3+1]-V[a+1],v[i*3+2]-V[a+2]);mx=Math.max(mx,d);sum+=d}
 for(let j=0;j<127;j++)jw=Math.max(jw,Math.hypot(...[0,1,2].map(c=>rig.t[j*3+c]-S[(k*127+j)*8+c])));worst=Math.max(worst,mx)}
console.log('max vertex error cm',worst.toFixed(5),'mean',(sum/20/n).toFixed(6),'max joint error',jw.toFixed(6),'cpu ms/frame full body',(tm/20).toFixed(2));
if(worst>.1)process.exit(1);
