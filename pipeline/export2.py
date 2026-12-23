from garment import *
from scipy.sparse.csgraph import dijkstra
import trimesh
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
DR=pickle.load(open(O+'drape.pkl','rb'));SH=pickle.load(open(O+'shoe.pkl','rb'));PO=dict(np.load(O+'poses.npz'));AC={k:activ(p) for k,p in PO.items()};corr1=sparse_corr();sv=sv0[:45].astype(np.float64)
u8=lambda a:np.clip(np.round(np.asarray(a)*255),0,255).astype(np.uint8);i8=lambda a:np.clip(np.round(np.asarray(a)*127),-127,127).astype(np.int8)
rng=np.random.default_rng(2)
def fps(X,step):
    left=np.ones(len(X),bool);o=[];t=cKDTree(X);perm=rng.permutation(len(X))
    for i in perm:
        if left[i]:o.append(i);left[t.query_ball_point(X[i],step)]=False
    return np.array(o)
def loops(T):
    nx={a:b for a,b in bedges(T)};seen=set();r=[]
    for a in nx:
        if a in seen:continue
        l=[];c=a
        while c not in seen:seen.add(c);l.append(c);c=nx[c]
        r.append(np.array(l))
    return r
def ao_scene(V,N,mesh,ns=140,mx=45.):
    d=rng.normal(size=(ns,3));d/=np.linalg.norm(d,axis=1,keepdims=True);o=np.zeros(len(V));w=np.zeros(len(V))
    for k in d:
        D=np.where(((N@k)<0)[:,None],-k,k);c=np.abs(N@k)*(1+.5*D[:,1]);hit=np.zeros(len(V),bool);l,ri,_=mesh.ray.intersects_location(V+N*.25,D,multiple_hits=False);hit[ri]=np.linalg.norm(l-V[ri],axis=1)<mx;o+=c*~hit;w+=c
    return o/w
# scene in the relaxed stance, for baked occlusion
Yb=body_pose(PO['S0']);armv=np.maximum(ARM['l'],ARM['r'])>.5;fb=f0[(armv[f0].all(1))|(b0[f0][...,1]>146).all(1)]
def lbs(X,si,sw,p):return skin(X,si,sw,bonemats(p))[0]
mirV=SH['V']*[-1,1,1];swapj=np.array([J[('r'+n[1:]) if n.startswith('l_') else n] for n in JN])
shL=lbs(SH['V'],SH['si'],SH['sw'],PO['S0']);shR=lbs(mirV,swapj[SH['si']],SH['sw'],PO['S0'])
parts=[(Yb,fb),(DR['tee']['outs']['S0'],DR['tee']['T']),(DR['jeans']['outs']['S0'],DR['jeans']['T']),(shL,SH['F']),(shR,SH['F'][:,::-1])]
fl=np.array([[-200,-2.1+0,-200],[200,-2.1,-200],[200,-2.1,200],[-200,-2.1,200.]]);fl[:,1]=min(shL[:,1].min(),shR[:,1].min());print('floor',fl[0,1])
parts.append((fl,np.array([[0,2,1],[0,3,2]])));o=0;Vs=[];Fs=[]
for V,F in parts:Vs.append(V);Fs.append(F+o);o+=len(V)
SC=trimesh.Trimesh(np.vstack(Vs),np.vstack(Fs),process=False)
pass
def export_part(name,T,base,Mb,si,sw,psd,rest_x,attrs,step=3.4,smooth=None,meta={},bind=False):
    """base: unposed coordinates (default identity, stance S0); Mb: vertex -> lod0 body"""
    n=len(base);cg=fps(rest_x,step);Mc=(smooth@Mb if smooth is not None else Mb).tocsr()[cg]
    N=vnormals(rest_x,T);t=cKDTree(rest_x[cg]);d,k=t.query(rest_x,k=12);w=np.exp(-(d/(step*.75))**2)*np.maximum(.02,.25+.75*(N[cg][k]*N[:,None]).sum(2));o=np.argsort(-w,1)[:,:6];k=np.take_along_axis(k,o,1);w=np.take_along_axis(w,o,1);w/=w.sum(1,keepdims=True);wq=np.round(w*255).astype(int);wq[:,0]+=255-wq.sum(1);U=sp.csr_matrix((wq.ravel()/255.,(np.repeat(np.arange(n),6),k.ravel())),shape=(n,len(cg)))
    cid=np.stack([Mc@s for s in sv]);co=transfer_corr(corr1,(Mc@M10).tocsr(),len(V1))
    if name=='shoes':co=(np.zeros(3000,int),np.zeros(0,int),np.zeros((0,3)))   # leather does not bulge with the muscles
    def ccorr(a):
        c=np.zeros((len(cg),3));np.add.at(c,co[1],co[2]*a[np.repeat(np.arange(3000),co[0])][:,None]);return c
    b=base-U@(ccorr(AC['S0'])*(0 if bind else 1)+np.einsum('k,kcd->cd',DEFC,cid))
    A=dict(pos=b.astype(np.float32),face=T.astype(np.uint16),ui=k.astype(np.uint16),uw=np.clip(wq,0,255).astype(np.uint8));A['cid'],A['cids']=q16(cid,True)
    st=[0];I=[];Dl=[];sc=[];p=np.r_[0,np.cumsum(co[0])]
    for u in range(3000):
        q=slice(p[u],p[u+1]);m=np.abs(co[2][q]).max(1)>.012 if p[u+1]>p[u] else np.zeros(0,bool);D_=co[2][q][m];I.append(co[1][q][m]);qd,s=q16(D_) if len(D_) else (np.zeros((0,3),np.int16),1);Dl.append(qd);sc.append(s);st.append(st[-1]+len(D_))
    A.update(co_st=np.array(st,np.uint32),co_i=np.concatenate(I).astype(np.uint16),co_d=np.concatenate(Dl),co_s=np.array(sc,np.float32))
    if psd:
        D_=np.stack([psd[q]-base-U@(ccorr(AC[q])-ccorr(AC['S0'])) for q in psd]);print(name,'fold size cm',{q:round(float(np.percentile(np.linalg.norm(d_,axis=1),95)),2) for q,d_ in zip(psd,D_)});A['ps'],A['pss']=q16(D_,True)
    A['si'],A['sw']=top4f(si,sw);A['rp'],s=q16(rest_x);A['rn']=i8(N);A.update(attrs)
    by=pack('/home/claude/site/data/'+name+'.bin',A,dict(meta,nv=n,nr=n,nc=len(cg),keys=list(psd or {}),rps=float(s)));print(name,'verts',n,'tris',len(T),'cage',len(cg),'corr',st[-1],'KB',by//1024)
def with_hems(r,inset,up):
    """give every open edge real thickness: roll it over and run it back up inside"""
    T=r['T'];x=r['x'];N=vnormals(x,T);A=adjm(T,len(x));L_=loops(T);src=list(range(len(x)));add=[];F=[T];n=len(x);inner=np.ones(len(x),bool)
    for l in L_:inner[l]=False
    for l in L_:
        ctr=[]
        for i in l:
            nb=A.indices[A.indptr[i]:A.indptr[i+1]];nb=[q for q in nb if inner[q]] or [i];ctr.append(nb[int(np.argmax([np.linalg.norm(x[q]-x[i]) for q in nb]))])
        ctr=np.array(ctr);r1=np.arange(len(l))+n;r2=r1+len(l);src+=list(l)+list(ctr);add+=[(-inset)]*len(l)+[-inset*1.5]*len(l);n+=2*len(l);j=np.roll(np.arange(len(l)),-1)
        for a,b in((l,r1),(r1,r2)):F+=[np.c_[a[j],a,b],np.c_[a[j],b,b[j]]]
    src=np.array(src);off=np.r_[np.zeros(len(x)),add];return src,off,np.vstack(F),L_

import sys as _s,cloudpickle
C2=cloudpickle.load(open(O+'cut2.pkl','rb'));KEYS=dict(sweater='ABDEFGH',tank='ABDEFGH',shorts='DEFG',skirt='DEFG',dress='ABDEFGH')
def garment_out(nm):
    r=pickle.load(open(O+'drape_%s.pkl'%nm,'rb'));kind=C2[nm]['kind'];src,off,F,L_=with_hems(r,.20 if nm=='sweater' else .12 if kind in('skirt','dress') else .15,1);x=r['x'];n0_=len(x);W=r['W'];S=sp.identity(n0_).tocsr();top=kind in('top','dress')
    for _ in range(12):S=(.45*S+.55*(W@S)).tocsr()
    E=np.unique(np.sort(np.r_[r['T'][:,[0,1]],r['T'][:,[1,2]],r['T'][:,[2,0]]],1),axis=0);G=sp.csr_matrix((np.linalg.norm(x[E[:,0]]-x[E[:,1]],axis=1),(E[:,0],E[:,1])),shape=(n0_,n0_))
    ds=[dijkstra(G,directed=False,indices=l,min_only=True) for l in L_];yc=[x[l].mean(0) for l in L_]
    out=r['outs']['S0'];Mx=trimesh.Trimesh(np.vstack([Yb,out,fl]),np.vstack([f0,r['T']+len(Yb),np.array([[0,2,1],[0,3,2]])+len(Yb)+len(out)]),process=False);ao=ao_scene(out,vnormals(out,r['T']),Mx);ao=.5*ao+.5*(W@ao)
    WI=r['WI'];isb=r['isb'];un=dict(r['un']);b0_=un['S0'].copy()
    for _ in range(10):b0_=np.where(isb[:,None],.4*b0_+.6*(WI@b0_),b0_)
    ring=np.asarray(W@isb.astype(float))>0
    for _ in range(4):b0_=np.where((ring&~isb)[:,None],.5*b0_+.5*(W@b0_),b0_)
    for k_ in list(un):
        if k_=='S0':continue
        D0=un[k_]-un['S0']
        for _ in range(5 if top else 3):D0=np.where(isb[:,None],.3*D0+.7*(WI@D0),.5*D0+.5*(W@D0))
        un[k_]=b0_+D0*({'E':.65,'F':.45}.get(k_,1.) if kind=='top' else 1.)
    un['S0']=b0_;ext=lambda X:X[src]+vnormals(X,r['T'])[src]*off[:,None];y=x[:,1];far=ds[0]*0+99
    if top:   # neck, sleeves or armholes, hem
        k=int(np.argmax([c[1] for c in yc]));h=int(np.argmin([c[1] for c in yc]));sl=[i for i in range(len(L_)) if i not in(k,h)];d=[ds[k],np.minimum(ds[sl[0]],ds[sl[1]]),ds[h]]
    elif kind=='skirt':k=int(np.argmax([c[1] for c in yc]));d=[ds[k],ds[1-k],far]
    else:k=int(np.argmax([c[1] for c in yc]));h=[i for i in range(3) if i!=k];d=[ds[k],np.minimum(ds[h[0]],ds[h[1]]),far]
    ys=np.arange(50,142,4);zc=np.interp(y,ys,[(lambda q:(q.min()+q.max())/2 if len(q) else 0)(x[(np.abs(y-a)<2)&(np.abs(x[:,0])<20),2]) for a in ys]);sz=np.clip((x[:,2]-zc)/8,-1,1)
    at=dict(da=u8(np.stack([np.clip(q[src]/8,0,1) for q in d]+[np.where(off<0,.35,1)*ao[src]],1)),sz=i8(sz[src]))
    export_part(nm,F,ext(un['S0']),(S@r['M']).tocsr()[src],r['si'][src],r['sw'][src],{k:ext(un[k]) for k in KEYS[nm]},x[src]+0,at,smooth=None)
def feet_out():
    global fps_step
    Q=pickle.load(open(O+'feet.pkl','rb'));U=pickle.load(open(O+'bodyuv.pkl','rb'));V=Q['V'];bt,bb,_=closest(v0,f0,Q['V0'],k=8);Mb=interp_matrix(f0,bt,bb,len(v0));dV=np.einsum('k,kvd->vd',DEFC,sv0[:45].astype(float));b=V+Mb@dV
    export_part('feet',Q['F'],b,Mb,Q['SI'],Q['SW'],None,V,dict(rf=Q['rF'].astype(np.uint16),vmap=Q['vmap'].astype(np.uint16),uv=np.round(np.clip(U['uQ'],0,1)*65535).astype(np.uint16),ring=Q['ring'].astype(np.uint16)),step=2.2)
def body_out():
    B=pickle.load(open(O+'body.pkl','rb'));U=pickle.load(open(O+'bodyuv.pkl','rb'))
    export('/home/claude/site/data/body.bin',B['V'],B['F'],B['rF'],B['vmap'],U['uB'],B['ident'],None,B['corr'],(B['SI'],B['SW']),extra=dict(headr=B['headr'].astype(np.uint16),armr=B['armr'].astype(np.uint16)),cthr=9e-3)
for a in _s.argv[1:]:
    {'feet':feet_out,'body':body_out}.get(a,lambda:garment_out(a))()
