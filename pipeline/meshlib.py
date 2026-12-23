import sys;sys.path.insert(0,'/home/claude/work')
from common import *;from packer import *
import scipy.sparse as sp
from scipy.spatial import cKDTree
L=lambda n:np.load(O+n+'.npy')
def sparse_corr():
    z=np.load(O+'corr1.npz');return z['rows'],z['vi'],z['dv']
def top4(idx,w):
    o=np.argsort(-w,axis=1)[:,:4];i=np.take_along_axis(idx,o,1);w=np.take_along_axis(w,o,1).astype(np.float64);w/=w.sum(1,keepdims=True)
    q=np.floor(w*255+1e-6).astype(int);q[:,0]+=255-q.sum(1);i=np.where(q>0,i,0);return i.astype(np.uint8),q.astype(np.uint8)
def top4f(idx,w):  # 16 bit weights
    o=np.argsort(-w,axis=1)[:,:4];i=np.take_along_axis(idx,o,1);w=np.take_along_axis(w,o,1).astype(np.float64);w/=w.sum(1,keepdims=True)
    q=np.floor(w*65535+1e-6).astype(int);q[:,0]+=65535-q.sum(1);i=np.where(q>0,i,0);return i.astype(np.uint8),q.astype(np.uint16)
def closest(vsrc,fsrc,pts,k=12):
    """closest point on triangle mesh -> (tri, bary)"""
    c=vsrc[fsrc].mean(1);t=cKDTree(c);_,cand=t.query(pts,k=k)
    best=np.full(len(pts),1e9);bt=np.zeros(len(pts),int);bb=np.zeros((len(pts),3))
    for j in range(k):
        T=fsrc[cand[:,j]];a,b,cc=vsrc[T[:,0]],vsrc[T[:,1]],vsrc[T[:,2]]
        q,B=ptri(pts,a,b,cc);d=((q-pts)**2).sum(1);m=d<best;best[m]=d[m];bt[m]=cand[m,j];bb[m]=B[m]
    return bt,bb,np.sqrt(best)
def ptri(p,a,b,c):
    ab=b-a;ac=c-a;ap=p-a;d1=(ab*ap).sum(1);d2=(ac*ap).sum(1);aa=(ab*ab).sum(1);bb=(ac*ac).sum(1);cc=(ab*ac).sum(1)
    D=np.maximum(aa*bb-cc*cc,1e-20);v=(bb*d1-cc*d2)/D;w=(aa*d2-cc*d1)/D;u=1-v-w
    B=np.stack([u,v,w],1);ins=(B>=0).all(1)
    best=np.where(ins,0,np.inf);R=B.copy()
    P=[a,b,c]
    d0=np.full(len(p),np.inf)
    for i,j in((0,1),(1,2),(2,0)):
        e=P[j]-P[i];t=np.clip(((p-P[i])*e).sum(1)/np.maximum((e*e).sum(1),1e-20),0,1);q=P[i]+t[:,None]*e;d=((q-p)**2).sum(1)
        m=(~ins)&(d<d0);d0[m]=d[m];r=np.zeros((len(p),3));r[:,i]=1-t;r[:,j]=t;R[m]=r[m]
    return a*R[:,:1]+b*R[:,1:2]+c*R[:,2:],R
def interp_matrix(fsrc,bt,bb,nsrc):
    n=len(bt);return sp.csr_matrix((bb.ravel(),(np.repeat(np.arange(n),3),fsrc[bt].ravel())),shape=(n,nsrc))
def uvsplit(f,uf,uv):
    """render verts = unique (vertex, uv) pairs -> faces, vmap, uv"""
    key=f.astype(np.int64).ravel()*(1<<20)+uf.ravel();u,inv=np.unique(key,return_inverse=True)
    return inv.reshape(f.shape),(u>>20).astype(int),uv[(u&((1<<20)-1))]
def export(path,V,F,rF,vmap,uvr,ident,expr=None,corr=None,skin=None,extra={},meta={},ethr=2e-3,cthr=1e-3):
    n=len(V);A=dict(pos=V.astype(np.float32),face=rF.astype(np.uint16),vmap=vmap.astype(np.uint16),uv=np.round(np.clip(uvr,0,1)*65535).astype(np.uint16))
    A['id'],A['ids']=q16(ident,True)
    if expr is not None:
        st=[0];I=[];Dl=[];sc=[]
        for e in expr:
            k=np.nonzero(np.abs(e).max(1)>ethr)[0];q,s=q16(e[k]) if len(k) else (np.zeros((0,3),np.int16),1);I.append(k);Dl.append(q);sc.append(s);st.append(st[-1]+len(k))
        A.update(ex_st=np.array(st,np.uint32),ex_i=np.concatenate(I).astype(np.uint16),ex_d=np.concatenate(Dl),ex_s=np.array(sc,np.float32))
    if corr is not None:
        rows,vi,dv=corr;p=np.r_[0,np.cumsum(rows)];st=[0];I=[];Dl=[];sc=[]
        for u in range(3000):
            k=vi[p[u]:p[u+1]];d=dv[p[u]:p[u+1]];m=np.abs(d).max(1)>cthr if len(k) else np.zeros(0,bool);k=k[m];d=d[m]
            q,s=q16(d) if len(k) else (np.zeros((0,3),np.int16),1);I.append(k);Dl.append(q);sc.append(s);st.append(st[-1]+len(k))
        A.update(co_st=np.array(st,np.uint32),co_i=np.concatenate(I).astype(np.uint16),co_d=np.concatenate(Dl),co_s=np.array(sc,np.float32))
        meta=dict(meta,corr=int(st[-1]))
    A['si'],A['sw']=top4f(*skin);A.update(extra)
    b=pack(path,A,dict(meta,nv=n,nr=len(vmap)));print(os.path.basename(path),'verts',n,'render',len(vmap),'tris',len(rF),'bytes',b,meta)
def sub_corr(corr,remap):
    rows,vi,dv=corr;k=remap[vi];m=k>=0;u=np.repeat(np.arange(3000),rows)[m];return np.bincount(u,minlength=3000),k[m],dv[m]
def transfer_corr(corr,M,nsrc,smooth=None):
    """apply sparse interpolation matrix M (ndst x nsrc) to correctives"""
    rows,vi,dv=corr;p=np.r_[0,np.cumsum(rows)];Mc=M.tocsc();r=[];I=[];Dl=[]
    for u in range(3000):
        if rows[u]==0: r.append(0);continue
        X=sp.csc_matrix((dv[p[u]:p[u+1]].ravel(),(np.repeat(vi[p[u]:p[u+1]],3),np.tile(np.arange(3),rows[u]))),shape=(nsrc,3))
        Y=(Mc@X)
        if smooth is not None:Y=smooth@Y
        Y=Y.toarray();k=np.nonzero(np.abs(Y).max(1)>1e-4)[0];r.append(len(k));I.append(k);Dl.append(Y[k])
    return np.array(r),np.concatenate(I),np.concatenate(Dl)
def compact(faces,n):
    u=np.unique(faces);m=np.full(n,-1);m[u]=np.arange(len(u));return u,m
