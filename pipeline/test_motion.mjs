import zlib from 'zlib';// foot-slide, ground contact and jitter test of the movement engine, no graphics
import fs from 'fs';import {unpack} from '../site/js/data.js';import {Rig} from '../site/js/rig.js';import {Motion} from '../site/js/motion.js';
const rd=f=>{let b=fs.readFileSync(f);if(b[0]===31&&b[1]===139)b=new Uint8Array(zlib.gunzipSync(b));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const rig=new Rig(unpack(rd('../site/data/rig.bin'))),m=new Motion(rig,unpack(rd('../site/data/motion.bin')));const p0=new Float32Array(204);rig.fk(p0);
const J=rig.J,t=rig.t,d=(a,b)=>Math.hypot(...[0,1,2].map(i=>t[J[a]*3+i]-t[J[b]*3+i]));m.legLen=d('l_upleg','l_lowleg')+d('l_lowleg','l_foot');console.log('leg',m.legLen.toFixed(2));m.scale=1;m.footLen=Math.hypot(t[J.l_foot*3]-t[J.l_ball*3],t[J.l_foot*3+2]-t[J.l_ball*3+2]);m.hipFix=0;m.restHead=Array.from(rig.q.subarray(J.c_head*4,J.c_head*4+4));
const p=new Float32Array(204);let prev=null;const W=n=>m.toWorld(m.J(n));
const step15=(x,z)=>(z>200&&z<330&&Math.abs(x)<200)?15:0;
const phases=[['idle',3,()=>m.setMove(null,0)],['walk',4,()=>m.setMove([0,1],142)],['turn',3,()=>m.setMove([1,-.4],142)],['run',3,()=>m.setMove([1,0],350)],['stop',2,()=>m.setMove(null,0)],['turn on spot',2,()=>{m.setMove(null,0);m.align={x:m.pos.x,z:m.pos.z,yaw:m.yaw+2.2}}],['slow',3,()=>{m.align=null;m.setMove([0,1],60)}]];
let tm=0,fr=0;for(const g of [()=>0,step15]){m.ground=g;m.align=null;m.teleport(0,0,0);console.log(g===step15?'-- with step':'-- flat');
for(const [nm,T,f] of phases){f();let info='',drift={},worst=0,low=9,sl=9,si='',jit=0,last=null,ll=null,hist=[];for(let i=0;i<T*60;i++){const a=performance.now();m.update(1/60,p,null);tm+=performance.now()-a;fr++;
 for(const s of 'lr')for(const [k,j] of [[0,'_foot'],[1,'_ball']]){const q=m.sole(s).map(v=>m.toWorld(v)),w=k?W(s+j):[0,1,2].map(c=>(q[0][c]+q[1][c])/2),key=s+k,on=m.feet[s].on[k];if(on){if(!drift[key])drift[key]=w;{const e=Math.hypot(w[0]-drift[key][0],w[2]-drift[key][2]);if(e>worst){worst=e;info=`${key} t=${(i/60).toFixed(2)} v=${m.speed.toFixed(0)} ph=${m.phase.toFixed(2)} lockerr=${Math.hypot(w[0]-m.feet[s].lock[k][0],w[2]-m.feet[s].lock[k][1]).toFixed(2)}`}}}else drift[key]=null;low=Math.min(low,W(s+j)[1]-m.thick-(k?2.08:7.39)-m.ground(w[0],w[2]))}
 for(const s of 'lr')for(const v of m.sole(s)){const w=m.toWorld(v),k=w[1]-m.ground(w[0],w[2]);if(k>-12&&k<sl){sl=k;si=`${s} t=${(i/60).toFixed(2)}`}}
 const h=W('c_head');if(last&&ll&&i>3)jit=Math.max(jit,Math.hypot(...h.map((v,q)=>v-2*last[q]+ll[q])));ll=last;last=h;}
 console.log(nm.padEnd(13),'planted drift max',worst.toFixed(2),'cm  lowest sole',low.toFixed(2),'cm shoe',sl.toFixed(2),si,' head accel/frame²',jit.toFixed(2),'pos',m.pos.x.toFixed(0),m.pos.z.toFixed(0),'yaw',m.yaw.toFixed(2),'v',m.speed.toFixed(0),'|',info)}}
console.log('ms per frame',(tm/fr).toFixed(3));
