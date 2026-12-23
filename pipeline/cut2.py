# patterns: sweater, tank, shorts cut from the body surface; skirt and dress built as a tube
from stitch import *
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
y,x,z=b0[:,1],b0[:,0],b0[:,2];AR=np.maximum(ARM['l'],ARM['r']);X0=b0;out={}
def sleeve(L):   # cm along the arm from the shoulder joint; elbow then forearm
    s=np.full(len(b0),-9.);
    for q,sg in(('l',1),('r',-1)):
        a,e,w=rest[q+'_uparm'],rest[q+'_lowarm'],rest[q+'_wrist'];d=e-a;ln=np.linalg.norm(d);d/=ln;f=w-e;lf=np.linalg.norm(f);f/=lf;m=ARM[q]>.35;t=(b0-a)@d;t2=ln+(b0-e)@f;bl=sst(ln-3,ln+3,t);s[m]=(t*(1-bl)+t2*bl)[m]
    return s
SA=sleeve(0);print('arm length to wrist',np.linalg.norm(rest['l_lowarm']-rest['l_uparm'])+np.linalg.norm(rest['l_wrist']-rest['l_lowarm']))
def comp(F,lo,hi,arm):
    k=(y[F].max(1)>lo)&(y[F].min(1)<hi)&(SA[F].max(1)<arm);return F[k]
def dec(T,M,X,tgt):return T,M
neckc=lambda dy,dz=0.:(lambda P:148.6+dy-(.36+dz)*(P[:,2]-.4)+1.5*np.clip((np.abs(P[:,0])-2.5)/4.5,0,1)**1.5-P[:,1])
F0=f0
# sweater: long sleeves, hem over the hips
nf=neckc(.5);F=comp(F0,78,153,56);T,M=clip(F,[-nf(b0),SA-50.5,88.0+.02*z-y],len(b0));out['sweater']=dict(T=T,M=M,kind='top',x0=M@b0,neckf=nf,arm_s=M@SA)
# tank: scooped neck, open armholes
def neck_t(P):
    a=np.abs(P[:,0]);fr=sst(-3,3,P[:,2]);yy=(143.0-4.2*fr)+13*sst(4.2,8.6,a);return yy-P[:,1]
def armf(P):
    a=np.abs(P[:,0]);return 14.6+6.0*sst(139.5,129.5,P[:,1])-a
F=comp(F0,78,156,30);T,M=clip(F,[-neck_t(b0),-armf(b0),89.5+.02*z-y],len(b0));out['tank']=dict(T=T,M=M,kind='top',x0=M@b0,neckf=neck_t,armf=armf)
# shorts
F=F0[(y[F0].max(1)<104)&(AR[F0].max(1)<.3)&(y[F0].max(1)>50)];T,M=clip(F,[y-(99.2+.04*z),58.0-y],len(b0));out['shorts']=dict(T=T,M=M,kind='pants',x0=M@b0)
# skirt tube: rings around the convex outline of both legs, flaring to the hem
from scipy.spatial import ConvexHull
def ringat(h,n,flare):
    m=(np.abs(y-h)<1.0)&(AR<.3);q=b0[m][:,[0,2]];H=q[ConvexHull(q).vertices];c=np.array([0,(H[:,1].min()+H[:,1].max())/2]);a=np.linspace(0,2*np.pi,n,endpoint=False);D=np.c_[np.sin(a),np.cos(a)]
    s=((H-c)@D.T).max(0)                                          # support distance, smooth and convex
    da=a[1];ds=(np.roll(s,-1)-np.roll(s,1))/(2*da);t=np.c_[np.cos(a),-np.sin(a)];P=c+D*s[:,None]+t*ds[:,None];return P*1.,D,s
def tube(ytop,ybot,n,tf,flare):
    rows=[];hs=np.arange(ytop,ybot-1e-6,-1.45);ref=None
    for i,h in enumerate(hs):
        P,D,s=ringat(max(h,72),n,0);f=flare*max(0,(90-h))/40.;P=P+D*(.5+f)
        if ref is not None and h<88:P=np.where((((P-[0,-1])*D).sum(1)<((ref-[0,-1])*D).sum(1)+.0)[:,None],ref+D*.02,P)
        ref=P
        Q=np.r_[P,P[:1]];L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))];u_=np.linspace(0,L_[-1],n,endpoint=False);P=np.c_[np.interp(u_,L_,Q[:,0]),np.interp(u_,L_,Q[:,1])]
        rows.append(np.c_[P[:,0],np.full(n,h)+(tf(P) if i==0 else 0),P[:,1]])
    V=np.vstack(rows);k=len(rows);I=np.arange(n);T=[]
    for r in range(k-1):
        a=r*n+I;b=r*n+(I+1)%n;c=a+n;d=b+n
        ev=(I+r)%2==0;T+=list(np.c_[a,c,b][ev])+list(np.c_[b,c,d][ev])+list(np.c_[a,c,d][~ev])+list(np.c_[a,d,b][~ev])
    return V,np.array(T),n,k
def nearM(V,k=48,spread=5.):
    ids=np.nonzero((AR<.3)&(y>5))[0];t=cKDTree(b0[ids]);d,i=t.query(V,k=k);w=np.exp(-(d-d[:,:1])/spread)+1e-9;w/=w.sum(1,keepdims=True);return sp.csr_matrix((w.ravel(),(np.repeat(np.arange(len(V)),k),ids[i].ravel())),shape=(len(V),len(b0)))
V,T,n,k=tube(99.0,54.0,96,lambda P:.04*P[:,1],5.5);nn=vnormals(V,T);print('skirt outward',((V[:,[0,2]]*nn[:,[0,2]]).sum(1)>0).mean());out['skirt']=dict(T=T,M=nearM(V),kind='skirt',x0=V,N=nn,band=99.)
# dress: tank bodice joined to a longer, wider skirt
F=comp(F0,90,156,30);T1,M1=clip(F,[-(neck_t(b0)+.0),-armf(b0),97.6-y],len(b0));B1=M1@b0;ls=loops_of(T1);lw=min(ls,key=lambda l:B1[l][:,1].mean())
V2,T2,n,k=tube(96.0,50.0,96,lambda P:0*P[:,1],7.5);S,qi=strip(B1,lw,V2,np.arange(n),vnormals(B1,T1));m=len(B1);S=np.where(S>=m,m+qi[np.maximum(S-m,0)],S);T=np.r_[T1,S,T2+m];X=np.r_[B1,V2];nn=vnormals(X,T);print('dress open loops',[(len(l),X[l].mean(0).round(1)) for l in loops_of(T)])
out['dress']=dict(T=T,M=sp.vstack([M1,nearM(V2)]).tocsr(),kind='dress',x0=X,N=nn,neckf=neck_t,armf=armf)
import cloudpickle
for nm,d in out.items():
    E=np.linalg.norm(d['x0'][d['T'][:,0]]-d['x0'][d['T'][:,1]],axis=1);print(nm,'verts',len(d['x0']),'tris',len(d['T']),'edge',E.mean().round(2),'loops',[(len(l),d['x0'][l].mean(0).round(0)) for l in loops_of(d['T'])])
cloudpickle.dump(out,open(O+'cut2.pkl','wb'))
im=[view(d['x0'],d['T'],yw,(0,(110 if nm in('sweater','tank') else 80),0),110,330,420,wire=True) for nm,d in out.items() for yw in(20,)];cv2.imwrite(O+'cut2.jpg',np.hstack(im))
