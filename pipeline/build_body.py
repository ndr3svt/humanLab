# the rest of the body (torso, legs, feet) from lod1, stitched without a gap to the head (lod0) and the arms (lod1)
from stitch import *
h=pickle.load(open(O+'head.pkl','rb'));uv1,uf1,sv1,SI1,SW1=L('uv1'),L('uf1'),L('sv1')[:45],L('si1'),L('sw1')
aw=(SW1*np.isin(SI1,[J[n] for n in JN if any(k in n for k in('uparm','lowarm','wrist','pinky','ring','middle','index','thumb'))])).sum(1);tp=np.full(len(V1),-9.)
for s,sg in(('l',1),('r',-1)):
    a,e=rest[s+'_uparm'],rest[s+'_lowarm'];d=e-a;t=(V1-a)@d/(d@d);w=(aw>.5)&(V1[:,0]*sg>0);tp[w]=t[w]
armt=(tp[F1]>.41).all(1)
HV,HF=h['V'].astype(float),h['F'];hl=[l for l in loops_of(HF) if len(l)>60 and HV[l][:,1].max()<152];print('head loops',[(len(l),HV[l].min(0).round(1),HV[l].max(0).round(1)) for l in hl]);ring=max(hl,key=len)
# lod1 triangles clear of the head patch
tr=cKDTree(HV[ring]);y,ax=V1[:,1],np.abs(V1[:,0]);inside=(y>140)&(ax<12.5);d,_=tr.query(V1);out=(~inside)&(d>.55)
CUT=10.6;keep=out[F1].all(1)&~armt&(V1[F1][:,:,1]>CUT).all(1)
# largest component only
A=sp.coo_matrix((np.ones(3*keep.sum()),(F1[keep].ravel(),np.roll(F1[keep],1,1).ravel())),shape=(len(V1),)*2);nc,lab=sp.csgraph.connected_components(A,directed=False);big=np.bincount(lab[F1[keep][:,0]]).argmax();keep&=lab[F1[:,0]]==big
Fb,Ub=F1[keep],uf1[keep];ls=loops_of(Fb);print('body loops',[(len(l),V1[l].min(0).round(1),V1[l].max(0).round(1)) for l in ls])
top=max(ls,key=lambda l:V1[l][:,1].mean());assert V1[top][:,1].max()>140
# strip between the two rings
S,qi=strip(V1,top,HV,ring,vnormals(V1,F1));m=len(qi);N1=len(V1);VV=np.r_[V1,HV[qi]]
hu={};[hu.setdefault(int(a),set()).add(int(b)) for a,b in zip(h['F'].ravel(),h['UF'].ravel())]
cd=uvcand(Fb,Ub)
for b in range(m):cd[N1+b]={len(uv1)+t for t in hu[int(qi[b])]}
UU=np.r_[uv1,uv0];US=strip_uv(S,cd,UU);print('strip',len(S))
F=np.r_[Fb,S];UF=np.r_[Ub,US];u,mp=compact(F,N1+m);F=mp[F];rF,vmap,uvr=uvsplit(F,UF,UU)
V=VV[u];ident=np.concatenate([sv1,L('sv0')[:45][:,h['u'][qi]]],1)[:,u]
z=np.load(O+'headcorr.npz');r1=sub_corr(sparse_corr(),np.r_[mp[:N1]]);hm=np.full(len(HV),-1);hm[qi]=mp[N1:];r2=sub_corr((z['rows'],z['vi'],z['dv']),hm)
rows=r1[0]+r2[0];p1,p2=np.r_[0,np.cumsum(r1[0])],np.r_[0,np.cumsum(r2[0])];vi=np.concatenate([np.r_[r1[1][p1[q]:p1[q+1]],r2[1][p2[q]:p2[q+1]]] for q in range(3000)]).astype(int);dv=np.concatenate([np.r_[r1[2][p1[q]:p1[q+1]],r2[2][p2[q]:p2[q+1]]] for q in range(3000)])
def pad(a,k):return a if a.shape[1]==k else np.c_[a,np.zeros((len(a),k-a.shape[1]),a.dtype)]
K=max(SI1.shape[1],SI0.shape[1]);SI=np.r_[pad(SI1,K),pad(SI0,K)[h['u'][qi]]][u];SW=np.r_[pad(SW1,K),pad(SW0,K)[h['u'][qi]]][u]
# rings shared with the head and the arms: pairs of vertex numbers for joint normals
kf=armt;ua,ma=compact(F1[kf],N1);share=np.intersect1d(ua,u[u<N1]);armr=np.c_[ma[share],mp[share]];headr=np.c_[qi,mp[N1:]];ank=[mp[l] for l in loops_of(Fb) if V1[l][:,1].max()<16];print('ankles',[len(a) for a in ank]);print('shared with arms',len(armr),'head',len(headr))
print('body verts',len(V),'render',len(vmap),'tris',len(F),'open loops',[(len(l),V[l].mean(0).round(1)) for l in loops_of(F)],'uv',uvr.min(0),uvr.max(0),'bad normals',((np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])*vnormals(V,F)[F[:,0]]).sum(1)<0).sum())
pickle.dump(dict(V=V,F=F,rF=rF,vmap=vmap,uvr=uvr,ident=ident,corr=(rows,vi,dv),SI=SI,SW=SW,armr=armr,headr=headr,u=u,N1=N1,ank=ank,src=np.where(u<N1,u,-1)),open(O+'body.pkl','wb'))
