from meshlib import *
import pickle
v,f,uv,uf,sv=L('v0'),L('f0'),L('uv0'),L('uf0'),L('sv0')
# --- membranes: flood from the UV centre of each opening, then close over rim vertices
def membrane(cx,cy):
    U=uv[uf];c=np.array([cx,1-cy]);d=np.abs(U.mean(1)-c)
    P=U-c;X=lambda a,b:a[:,0]*b[:,1]-a[:,1]*b[:,0];s=X(P[:,0],P[:,1]),X(P[:,1],P[:,2]),X(P[:,2],P[:,0]);S=np.stack(s,1)
    seed=np.nonzero((S>0).all(1)|(S<0).all(1))[0][0]
    edge={}
    near=np.nonzero(d.max(1)<.05)[0]
    for t in near:
        for k in range(3):edge.setdefault(tuple(sorted((f[t,k],f[t,(k+1)%3]))),[]).append(t)
    el=lambda t,k:np.linalg.norm(uv[uf[t,k]]-uv[uf[t,(k+1)%3]])
    got={seed};st=[seed]
    while st:
        t=st.pop()
        for k in range(3):
            if el(t,k)<.006:continue
            for q in edge[tuple(sorted((f[t,k],f[t,(k+1)%3])))]:
                if q not in got:got.add(q);st.append(q)
    rim=set(f[list(got)].ravel().tolist())
    for _ in range(3):
        for t in near:
            if t not in got and all(int(x) in rim for x in f[t]):got.add(t)
        rim=set(f[list(got)].ravel().tolist())
    return np.array(sorted(got))
def loop(tris):
    cnt={}
    for t in tris:
        for k in range(3):
            a,b=int(f[t,k]),int(f[t,(k+1)%3]);cnt[(a,b)]=1
    nx={a:b for (a,b) in cnt if (b,a) not in cnt};s=next(iter(nx));o=[s]
    while nx[o[-1]]!=s:o.append(nx[o[-1]])
    assert len(o)==len(nx),(len(o),len(nx));return np.array(o)
mR=membrane(.193,.823);mL=membrane(.307,.823);mM=membrane(.25,.69)
lR,lL,lM=loop(mR),loop(mL),loop(mM)
print('membranes',len(mR),len(mL),len(mM),'rims',len(lR),len(lL),len(lM),v[lR].mean(0),v[lL].mean(0),v[lM].min(0),v[lM].max(0))
keep=np.ones(len(f),bool);keep[np.r_[mR,mL,mM]]=False
c=v[f];keep&=(c[...,1]>140).all(1)&(np.abs(c[...,0])<12.5).all(1)
F=f[keep];UF=uf[keep];u,m=compact(F,len(v));F=m[F]
rF,vmap,uvr=uvsplit(F,UF,uv)
V=v[u]
# neck correctives from lod1 (lod0's own are never loaded)
v1,f1=L('v1'),L('f1');bt,bb,d=closest(v1,f1,V.astype(np.float64));M=interp_matrix(f1,bt,bb,len(v1));print('lod1 distance max',d.max())
corr=transfer_corr(sparse_corr(),M,len(v1))
pickle.dump(dict(u=u,F=F,UF=UF,rF=rF,vmap=vmap,uvr=uvr,V=V,rims=dict(R=m[lR],L=m[lL],M=m[lM])),open(O+'head.pkl','wb'))
np.savez(O+'headcorr.npz',rows=corr[0],vi=corr[1],dv=corr[2])
export('/home/claude/work/test/head.bin',V,F,rF,vmap,uvr,sv[:45][:,u],sv[45:][:,u],corr,(L('si0')[u],L('sw0')[u]),
  extra=dict(rimR=m[lR].astype(np.uint16),rimL=m[lL].astype(np.uint16),rimM=m[lM].astype(np.uint16)))
