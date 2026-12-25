// Live cloth on the garment's existing deformation cage, in centimetres.
// The animated fit supplies moving attachment points and a pose-dependent rest metric.
// A separate displacement field retains inertia without re-simulating baked fine folds.
import { fabrics, cut, breeze } from './studio.js';

const smooth = v => { v = Math.min(1, Math.max(0,v)); return v*v*(3-2*v); };
export function tailor(part, settings = cut) {
  settings = { ...cut, ...settings };
  const { m, def, slot } = part, { ease, length, flare, sleeve, pleats } = settings;
  const { rp1, rn, da } = m.d, top = slot === 'top';
  const name = settings.fabric === 'auto' ? (part.id === 'sweater' ? 'wool' : ['jeans','denim'].includes(part.id) ? 'denim' : 'cotton') : settings.fabric;
  part.fabric = fabrics[name];
  part.roughness.value = part.fabric.rough;
  if (part.sim) part.sim.fresh = true;
  if (!(ease || length || flare || sleeve || pleats)) return;
  let low = Infinity;
  for (let a=1; a<rp1.length; a+=3) low = Math.min(low,rp1[a]);
  for (let i=0; i<m.n; i++) {
    const a=i*3, x=rp1[a], y=rp1[a+1], z=rp1[a+2];
    const edge = smooth(1-(y-low)/(def.open?36:22));
    const free = smooth(da[4*i]/220) * (top ? smooth((148-y)/15) : smooth((98-y)/12));
    const sleeveZone = def.sleeve === 'long' || def.sleeve === 'short'
      ? smooth((Math.abs(x)-18)/7)*smooth(1-da[4*i+1]/255) : 0;
    const theta = Math.atan2(x,z+1);
    const ripple = pleats * edge * Math.sin(theta*18) * (def.open ? 1.45 : .48);
    const lift = ease*(ease<0?.55:2.3)*free;
    const out = edge*flare*(def.open?5:1.75) + ripple;
    // Reference normals on the folded underside point inwards. The hem pass copies
    // changes on the outside back onto that underside after contact resolution.
    m.pos[a] += rn[a]/127*lift + (def.open?Math.sin(theta):rn[a]/127)*out;
    m.pos[a+1] -= length*edge*(def.open?11:def.long?2:3);
    m.pos[a+2] += rn[a+2]/127*lift + (def.open?Math.cos(theta):rn[a+2]/127)*out;
    if (sleeveZone) {
      const d = sleeveZone*sleeve*2.8;
      m.pos[a] += Math.sign(x)*d*.68;
      m.pos[a+1] -= d*(def.sleeve==='long'?.38:.72);
      m.pos[a+2] += d*(def.sleeve==='long'?.62:.08);
    }
  }
}

export class Drape {
  constructor(part) {
    const {m,def,slot} = part, {ui,inner,rp1,da} = m.d, n=m.nc;
    this.m = m;
    this.fresh = true;
    this.time = 0;
    this.open = !!def.open;
    this.rep = new Int32Array(n);
    this.free = new Float32Array(n);
    const best = new Float32Array(n), owner = new Int32Array(m.n);
    // Sample skinning at the strongest vertex of each cage weight. Collapse
    // the surface triangulation onto these samples to preserve seam topology.
    for (let i=0; i<m.n; i++) {
      if (inner[i]) continue;
      let max=-1;
      for (let k=i*6; k<i*6+6; k++) {
        const j=ui[k], w=m.uw[k];
        if (w>max) { max=w; owner[i]=j; }
        if (w>best[j]) { best[j]=w; this.rep[j]=i; }
      }
    }
    const near = Array.from({length:n},()=>new Set());
    for (let t=0; t<m.tri.length; t+=3) for (let k=0; k<3; k++) {
      const a=m.tri[t+k], b=m.tri[t+(k+1)%3];
      if (inner[a] || inner[b] || owner[a]===owner[b]) continue;
      near[owner[a]].add(owner[b]); near[owner[b]].add(owner[a]);
    }
    const edges=[], bend=[];
    for (let j=0;j<n;j++) {
      const i=this.rep[j], y=rp1[3*i+1];
      const anchor = slot==='top' ? smooth((146-y)/20) : smooth((97-y)/14);
      const hem = 1-da[4*i+(slot==='top'?2:1)]/255;
      this.free[j] = best[j] ? anchor*(def.open ? .23+.77*smooth((97-y)/32) : .32+.6*hem) : 0;
      const across = new Set();
      for (const k of near[j]) {
        if (k>j) edges.push(j,k);
        for (const l of near[k]) if (l>j && !near[j].has(l)) across.add(l);
      }
      for (const l of across) bend.push(j,l);
    }
    this.edges=Uint16Array.from(edges.concat(bend));
    this.structural=edges.length;
    this.dist=new Float32Array(this.edges.length/2);
    for (const k of ['goal','last','p','q','delta','target']) this[k]=new Float32Array(n*3);
    this.rot=new Float32Array(n*9);
  }
  sample(bones, motion) {
    const {m,rep,goal,rot} = this, {si,sw}=m.d, C=Math.cos(motion.yaw), S=Math.sin(motion.yaw);
    for (let j=0;j<rep.length;j++) {
      const i=rep[j], a=i*3, t=j*3, o=j*9;
      const x=m.cur[a], y=m.cur[a+1], z=m.cur[a+2];
      let X=0,Y=0,Z=0;
      rot.fill(0,o,o+9);
      for (let k=i*4;k<i*4+4;k++) {
        const w=sw[k]/65535, b=si[k]*12;
        if (!w) continue;
        X+=bones[b+3]*w; Y+=bones[b+7]*w; Z+=bones[b+11]*w;
        for (let r=0;r<3;r++) for(let l=0;l<3;l++) rot[o+r*3+l]+=bones[b+r*4+l]*w;
      }
      X+=rot[o]*x+rot[o+1]*y+rot[o+2]*z;
      Y+=rot[o+3]*x+rot[o+4]*y+rot[o+5]*z;
      Z+=rot[o+6]*x+rot[o+7]*y+rot[o+8]*z;
      goal[t]=C*X+S*Z+motion.pos.x;
      goal[t+1]=Y+motion.pos.y;
      goal[t+2]=C*Z-S*X+motion.pos.z;
    }
  }
  solve(fabric, cfg, wind, fine) {
    const {p,q,free,target,edges,dist}=this;
    const drag = Math.max(.45,1-fabric.drag*cfg.damping), gravity = .2724*cfg.gravity;
    for(let i=0;i<free.length;i++) {
      const w=free[i], a=i*3;
      const force=(.36+.13*Math.sin(target[a+1]*.23+this.time*5))/fabric.weight;
      const keep=w*(1.64-.72*w);
      for(let l=0;l<3;l++) {
        const k=a+l, v=(p[k]-q[k])*drag, f=l===1?-gravity:wind[l/2]*force;
        q[k]=p[k];
        p[k]=target[k]+(p[k]+v+f-target[k])*keep;
      }
    }
    for(let e=0;e<edges.length;e+=2) {
      const a=edges[e]*3,b=edges[e+1]*3;
      const x=target[a]-target[b], y=target[a+1]-target[b+1], z=target[a+2]-target[b+2];
      dist[e/2]=Math.sqrt(x*x+y*y+z*z);
    }
    for(let pass=0;pass<(fine?5:2);pass++) {
      for(let e=0;e<edges.length;e+=2) {
        const i=edges[e], j=edges[e+1], a=i*3, b=j*3, w=free[i]+free[j];
        if(!w) continue;
        const x=p[a]-p[b], y=p[a+1]-p[b+1], z=p[a+2]-p[b+2];
        const L=Math.sqrt(x*x+y*y+z*z);
        if(L<.0001) continue;
        const k=e<this.structural?fabric.stretch:fabric.bend*.42;
        const f=(1-dist[e/2]/L)*Math.min(1,k*cfg.stiffness)/w, u=f*free[i], v=f*free[j];
        p[a]-=x*u; p[a+1]-=y*u; p[a+2]-=z*u;
        p[b]+=x*v; p[b+1]+=y*v; p[b+2]+=z*v;
      }
    }
    // Bound travel close to fitted areas. Resolve actual skin and layer contact
    // afterwards on the dense mesh using Human.layers.
    for(let i=0;i<free.length;i++) {
      const a=i*3, x=p[a]-target[a], y=p[a+1]-target[a+1], z=p[a+2]-target[a+2];
      const cap=free[i]*(this.open?6:2.3), d=Math.sqrt(x*x+y*y+z*z);
      if(d>cap) for(let l=a;l<a+3;l++) p[l]=target[l]+(p[l]-target[l])*cap/d;
      if(p[a+1]<.4) p[a+1]=.4;
    }
  }
  step(dt,bones,motion,fabric,cfg) {
    const {p,q,last,goal,target,delta,rot,m}=this;
    this.sample(bones,motion);
    if(this.fresh || Math.abs(goal[0]-last[0])+Math.abs(goal[2]-last[2])>45) {
      last.set(goal); p.set(goal); q.set(goal); this.fresh=false; this.acc=0; this.time=0;
    }
    this.acc=Math.min(3,this.acc+Math.max(0,dt)*60);
    const n=Math.floor(this.acc+1e-7);
    this.acc-=n;
    for(let step=1;step<=n;step++) {
      for(let i=0;i<p.length;i++) target[i]=last[i]+(goal[i]-last[i])*step/n;
      this.time+=1/60;
      this.solve(fabric,cfg,breeze(cfg,this.time),cfg.cloth==='fine');
    }
    if(n) last.set(goal);
    const C=Math.cos(motion.yaw), S=Math.sin(motion.yaw);
    for(let i=0;i<m.nc;i++) {
      const a=i*3,o=i*9, dx=p[a]-last[a], y=p[a+1]-last[a+1], dz=p[a+2]-last[a+2];
      const x=C*dx-S*dz,z=S*dx+C*dz;
      // Pull the world offset back into the garment's local tangent frame.
      for(let l=0;l<3;l++) delta[a+l]=rot[o+l]*x+rot[o+3+l]*y+rot[o+6+l]*z;
    }
    const {ui}=m.d;
    for(let i=0;i<m.n;i++) {
      let x=0,y=0,z=0;
      for(let k=i*6;k<i*6+6;k++) {
        const j=ui[k]*3, w=m.uw[k];
        x+=delta[j]*w; y+=delta[j+1]*w; z+=delta[j+2]*w;
      }
      m.cur[i*3]+=x; m.cur[i*3+1]+=y; m.cur[i*3+2]+=z;
    }
  }
}
