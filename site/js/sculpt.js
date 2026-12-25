import { THREE } from './gfx.js';
import { MAX_STROKES } from './studio.js';

// Cache surface distances per brush footprint. Walking the mesh, rather than
// a sphere query, keeps adjacent fingers and opposite lips independent.
const cache = new WeakMap();
function footprint(m, anchor, radius) {
  let data = cache.get(m);
  const pos=m.d.pos;
  if (!data) {
    const adj=Array.from({length:m.n},()=>new Set()), tri=m.triAll || m.tri;
    for(let i=0;i<tri.length;i+=3) for(let k=0;k<3;k++) {
      const a=tri[i+k], b=tri[i+(k+1)%3];
      adj[a].add(b); adj[b].add(a);
    }
    data={adj, footprints:new Map()};
    cache.set(m,data);
  }
  const key=anchor+'-'+radius;
  if (data.footprints.has(key)) return data.footprints.get(key);
  const dist=new Float32Array(m.n).fill(Infinity), queue=[anchor];
  dist[anchor]=0;
  for(let k=0;k<queue.length;k++) {
    const i=queue[k], a=i*3;
    for(const j of data.adj[i]) {
      const b=j*3;
      const d=dist[i]+Math.hypot(pos[a]-pos[b],pos[a+1]-pos[b+1],pos[a+2]-pos[b+2]);
      if(d<radius && d<dist[j]-1e-5) { dist[j]=d; queue.push(j); }
    }
  }
  const points=[];
  for(let i=0;i<m.n;i++) if(dist[i]<radius) {
    const t=1-dist[i]/radius;
    points.push(i*3,t*t*(3-2*t));
  }
  if(data.footprints.size>=256) data.footprints.delete(data.footprints.keys().next().value);
  data.footprints.set(key,points);
  return points;
}

export function sculpt(m, id, strokes, out) {
  for(const [part,index,radius,x,y,z,mirror] of strokes) {
    if(part!==id || index>=m.n) continue;
    const pos=m.d.pos, a=index*3;
    let other=index;
    if(mirror && Math.abs(pos[a])>.001) {
      let best=Infinity;
      for(let i=0;i<pos.length;i+=3) {
        const d=(pos[i]+pos[a])**2+(pos[i+1]-pos[a+1])**2+(pos[i+2]-pos[a+2])**2;
        if(d<best) { best=d; other=i/3; }
      }
    }
    for(const sign of mirror && other!==index ? [1,-1] : [1]) {
      const pts=footprint(m,sign===1?index:other,radius);
      for(let j=0;j<pts.length;j+=2) {
        const i=pts[j];
        // Blend overlapping mirrored brushes across the midline.
        const w=pts[j+1]*(mirror && other!==index ? Math.max(0, Math.min(1,.5+sign*pos[i]/(2*pos[a]))) : 1);
        out[i]+=w*x*sign; out[i+1]+=w*y; out[i+2]+=w*z;
      }
    }
  }
}

function matrix(h,m,i,out) {
  const {si,sw}=m.d, bones=h.rig.bones;
  out.fill(0);
  for(let k=i*4;k<i*4+4;k++) {
    if(!sw[k]) continue;
    const b=si[k]*12, w=sw[k]/65535;
    for(let j=0;j<12;j++) out[j]+=bones[b+j]*w;
  }
  return out;
}

// Native raycasting sees the unposed attributes. Skin only the selected part
// and only on pointer-down. Deltas travel back through the blended joint frame.
function pick(h,m,ray) {
  const {cur,tri}=m, M=new Float64Array(12), posed=new Float32Array(cur.length);
  for(let i=0;i<cur.length;i+=3) {
    matrix(h,m,i/3,M);
    for(let k=0;k<3;k++) posed[i+k]=M[k*4]*cur[i]+M[k*4+1]*cur[i+1]+M[k*4+2]*cur[i+2]+M[k*4+3];
  }
  const local=ray.clone().applyMatrix4(h.group.matrixWorld.clone().invert());
  const a=new THREE.Vector3(), b=a.clone(), c=a.clone(), pt=a.clone();
  let best=Infinity,index;
  for(let i=0;i<tri.length;i+=3) {
    a.fromArray(posed,tri[i]*3); b.fromArray(posed,tri[i+1]*3); c.fromArray(posed,tri[i+2]*3);
    if(!local.intersectTriangle(a,b,c,false,pt)) continue;
    const d=local.origin.distanceToSquared(pt);
    if(d>=best) continue;
    best=d;
    const A=a.distanceToSquared(pt), B=b.distanceToSquared(pt), C=c.distanceToSquared(pt);
    index=tri[i+(A<B && A<C ? 0 : B<C ? 1 : 2)];
  }
  if(index===undefined) return;
  matrix(h,m,index,M);
  const transform=new THREE.Matrix3().set(M[0],M[1],M[2],M[4],M[5],M[6],M[8],M[9],M[10]);
  transform.premultiply(new THREE.Matrix3().setFromMatrix4(h.group.matrixWorld));
  const origin=a.fromArray(posed,index*3).applyMatrix4(h.group.matrixWorld);
  return { index, inverse:transform.invert(), origin, normal:b.fromArray(m.nrm,index*3).normalize() };
}

export class Brush {
  constructor(ed) {
    this.ed=ed;
    this.region='head'; this.mode='move'; this.radius=2; this.strength=.7; this.mirror=false;
    const canvas=ed.rig.el;
    this.ring=document.createElement('div'); this.ring.id='brush'; this.ring.hidden=true;
    canvas.parentElement.append(this.ring);
    canvas.addEventListener('pointerdown',e=>this.start(e),true);
    canvas.addEventListener('pointermove',e=>this.move(e));
    canvas.addEventListener('pointerup',e=>this.end(e,false));
    canvas.addEventListener('pointercancel',e=>this.end(e,true));
    canvas.addEventListener('lostpointercapture',e=>this.end(e,true));
    canvas.addEventListener('pointerleave',()=>this.ring.hidden=true);
  }
  part() {
    const h=this.ed.lab.human;
    return {head:h.headPart,body:h.bodyPart,arms:h.armPart,feet:h.feetPart}[this.region] || h.garments[this.region];
  }
  id() { return this.part()?.id || this.region; }
  start(e) {
    const {ed}=this;
    if(ed.tab!=='Sculpt' || this.mode==='orbit' || e.button!==0 || e.altKey || !e.isPrimary) return;
    const part=this.part();
    if(!part?.mesh.visible) return;
    if(ed.lab.r.strokes.length>=MAX_STROKES) return ed.say('Stroke limit reached. Clear a region to continue.');
    const {rig,lab}=ed, rect=rig.el.getBoundingClientRect(), c=lab.stage.camera;
    const ray=new THREE.Raycaster();
    ray.setFromCamera({x:(e.clientX-rect.left)/rect.width*2-1,y:1-(e.clientY-rect.top)/rect.height*2},c);
    const hit=pick(lab.human,part.m,ray.ray);
    if(!hit) return;
    e.preventDefault(); e.stopImmediatePropagation(); rig.el.setPointerCapture(e.pointerId);
    const scale=2*Math.tan(c.fov*Math.PI/360)*hit.origin.distanceTo(c.position)/rect.height;
    this.drag={...hit,part,id:this.id(),pointer:e.pointerId,x:e.clientX,y:e.clientY,scale};
    rig.go=null;
  }
  move(e) {
    const {ed,drag:d}=this, c=ed.lab.stage.camera;
    this.ring.hidden=ed.tab!=='Sculpt' || this.mode==='orbit' || e.altKey;
    if(this.ring.hidden) return;
    const scale=d?.scale || 2*Math.tan(c.fov*Math.PI/360)*ed.rig.d/ed.rig.el.clientHeight;
    const diameter=Math.max(8,this.radius*2/scale)+'px';
    Object.assign(this.ring.style,{left:e.clientX+'px',top:e.clientY+'px',width:diameter,height:diameter});
    if(!d || d.pointer!==e.pointerId) return;
    const x=e.clientX-d.x,y=d.y-e.clientY;
    const v=this.mode==='move' ? new THREE.Vector3(x,y,0).applyQuaternion(c.quaternion).applyMatrix3(d.inverse) : d.normal.clone().multiplyScalar(y);
    v.multiplyScalar(d.scale*this.strength).clampLength(0,this.radius*.55);
    d.stroke=[d.id,d.index,this.radius,...v.toArray().map(n=>+n.toFixed(4)),this.mirror];
    const m=d.part.m;
    // Preview from the same starting shape for every event. One drag = one undo.
    const base=m.base || m.pos;
    d.before ||= base.slice();
    base.set(d.before); sculpt(m,d.id,[d.stroke],base);
    ed.lab.human.once=false;
  }
  end(e,cancel) {
    const d=this.drag;
    if(!d || d.pointer!==e.pointerId) return;
    this.drag=null;
    if(!d.before) return;
    const m=d.part.m;
    (m.base || m.pos).set(d.before);
    if(!cancel && d.stroke.slice(3,6).some(Boolean)) this.ed.edit(r=>r.strokes.push(d.stroke));
  }
}
