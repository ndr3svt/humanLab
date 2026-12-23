from prig import *
import pickle
_c=ctypes.CDLL('/home/claude/work/libcloth.so')
v0,f0,uv0,uf0,sv0=L('v0').astype(np.float64),L('f0'),L('uv0'),L('uf0'),L('sv0');SI0,SW0=L('si0'),L('sw0');V1=L('v1').astype(np.float64);F1=L('f1')
b0=v0+np.einsum('k,kvd->vd',DEFC,sv0[:45].astype(np.float64));n0=vnormals(b0,f0)
g=lambda n:SW0[:,None]*0
def jw(names): 
    ids=[J[n] for n in names];return (SW0*np.isin(SI0,ids)).sum(1)
ARM={s:jw([n for n in JN if n.startswith(s+'_') and any(k in n for k in('uparm','lowarm','wrist','pinky','ring','middle','index','thumb'))]) for s in 'lr'}
rest={n:(__import__('scipy.spatial.transform',fromlist=['Rotation']).Rotation.from_quat(R['inverse_bind_pose'][i,3:7]).inv().apply(-R['inverse_bind_pose'][i,:3])) for i,n in enumerate(JN)}
def clip(F,fields,n):
    """cut triangles so that every field<=0 is kept; returns faces over new vertices and an interpolation matrix rows"""
    rows=[{i:1.} for i in range(n)];vals=[f.astype(float).copy() for f in fields];tris=[tuple(t) for t in F]
    for fi in range(len(fields)):
        val=list(vals[fi]);cache={};out=[]
        # snap near-zero values so that no slivers appear
        def cut(a,b):
            k=(min(a,b),max(a,b))
            if k in cache:return cache[k]
            t=val[a]/(val[a]-val[b]);r={}
            for q,w in((a,1-t),(b,t)):
                for i,z in rows[q].items():r[i]=r.get(i,0)+w*z
            rows.append(r);val.append(0.);
            for o in range(len(fields)):
                if o!=fi:extra[o].append(extra_get(o,a)*(1-t)+extra_get(o,b)*t)
            cache[k]=len(rows)-1;return cache[k]
        base=len(rows);extra={o:[] for o in range(len(fields)) if o!=fi}
        def extra_get(o,i):return vals[o][i] if i<base else extra[o][i-base]
        for t in tris:
            s=[val[i]<=0 for i in t]
            if all(s):out.append(t);continue
            if not any(s):continue
            poly=[]
            for k in range(3):
                a,b=t[k],t[(k+1)%3]
                if s[k]:poly.append(a)
                if s[k]!=s[(k+1)%3]:poly.append(cut(a,b))
            for k in range(1,len(poly)-1):out.append((poly[0],poly[k],poly[k+1]))
        tris=out
        for o in range(len(fields)):vals[o]=np.r_[vals[o],extra[o]] if o!=fi else np.array(val)
    T=np.array(tris);u=np.unique(T);m=np.full(len(rows),-1);m[u]=np.arange(len(u));T=m[T]
    r=[];c=[];w=[]
    for k,i in enumerate(u):
        for a,z in rows[i].items():r.append(k);c.append(a);w.append(z)
    return T,sp.csr_matrix((w,(r,c)),shape=(len(u),n))
def subdiv(T,M):
    E=np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1);U,inv=np.unique(E,axis=0,return_inverse=True);n=M.shape[0];k=len(T);a,b,c=inv[:k]+n,inv[k:2*k]+n,inv[2*k:]+n
    H=sp.csr_matrix((np.full(2*len(U),.5),(np.repeat(np.arange(len(U)),2),U.ravel())),shape=(len(U),n))
    return np.r_[np.c_[T[:,0],a,c],np.c_[a,T[:,1],b],np.c_[c,b,T[:,2]],np.c_[a,b,c]],sp.vstack([M,H@M]).tocsr()
def adjm(T,n):
    A=sp.coo_matrix((np.ones(len(T)*6),(np.r_[T[:,0],T[:,1],T[:,2],T[:,1],T[:,2],T[:,0]],np.r_[T[:,1],T[:,2],T[:,0],T[:,0],T[:,1],T[:,2]])),shape=(n,n)).tocsr();A.data[:]=1;return A
def bedges(T):
    E=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]];S=np.sort(E,1);u,i,c=np.unique(S,axis=0,return_index=True,return_counts=True);return E[i[c==1]]
def springs(T,x,e_=1.):
    E=np.unique(np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1),axis=0)
    d={}
    B=[]
    for t in T:
        for k in range(3):
            a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];q=(min(a,b),max(a,b))
            if q in d:B.append((c,d[q]))
            else:d[q]=c
    B=np.array(B);return E,np.linalg.norm(x[E[:,0]]-x[E[:,1]],axis=1)*e_,B,np.linalg.norm(x[B[:,0]]-x[B[:,1]],axis=1)
def body_pose(p,V=None,corr=True):
    x=(b0 if V is None else V)
    if corr:x=x+CORR0(activ(p))
    y,_=skin(x,SI0,SW0,bonemats(p));return y
_bt,_bb,_=closest(V1,F1,v0,k=8);M10=interp_matrix(F1,_bt,_bb,len(V1));_rows,_vi,_dv=sparse_corr();_u=np.repeat(np.arange(3000),_rows)
def CORR0(a):
    c=np.zeros_like(V1);np.add.at(c,_vi,_dv*a[_u][:,None]);return M10@c
def run(x,T,l0,E,Bq,bl,cols,cand,cs,thick,pin,Q,kb=.12,grav=500.,sub=4,hold=45,fric=.35):
    """cols: list of collider (V,N) per step"""
    x=np.ascontiguousarray(x,np.float32).copy();B=np.ascontiguousarray(np.stack([c[0] for c in cols]),np.float32);N=np.ascontiguousarray(np.stack([c[1] for c in cols]),np.float32);Q=np.ascontiguousarray(Q,np.float32)
    f=lambda a,t:np.ascontiguousarray(a,t);E=f(E,np.int32);Bq=f(Bq,np.int32);l0=f(l0,np.float32);bl=f(bl,np.float32);cand=f(cand,np.int32);cs=f(cs,np.int32);thick=f(thick,np.float32);pin=f(pin,np.float32)
    F=ctypes.c_float;_c.sim(len(x),P_(x),B.shape[1],len(B),P_(B),P_(N),P_(cs),P_(cand),P_(thick),P_(pin),P_(Q),len(E),P_(E),P_(l0),len(Bq),P_(Bq),P_(bl),F(kb),F(grav),sub,hold,F(fric));return x.astype(np.float64)
P_=lambda a:a.ctypes.data_as(ctypes.c_void_p)
def candidates(rest_g,rest_b,mask_ids,r,nmax=400):
    t=cKDTree(rest_b[mask_ids]);q=t.query_ball_point(rest_g,r);q=[mask_ids[np.array(k,int)] if len(k) else mask_ids[t.query(x)[1]][None] for k,x in zip(q,rest_g)];return np.concatenate(q),np.r_[0,np.cumsum([len(k) for k in q])]
