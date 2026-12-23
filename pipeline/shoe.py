from garment import *
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
y,x,z=b0[:,1],b0[:,0],b0[:,2];FT=(x>0)&(y<14)
f=f0[FT[f0].all(1)]
print('foot z',z[FT&(y<4)].min(),z[FT&(y<4)].max(),'x',x[FT&(y<4)].min(),x[FT&(y<4)].max(),'floor',y[FT].min())
AX=np.array([18.,0,-6.19]);dirz=np.array([.105,0,.9945]);dirx=np.array([.9945,0,-.105])   # foot frame: s forward, t outward
S=(b0-AX)@dirz;T_=(b0-AX)@dirx
from scipy.interpolate import PchipInterpolator as PC
cy=PC([-20,-7,-5.4,-3.4,-.6,2.2,4.6,7,30],[9.3,9.3,9.1,8.0,7.3,8.3,10.6,12.,12.])(S)
T,M=clip(f,[y-cy],len(b0));X0=M@b0;n=len(X0);A=adjm(T,n);W=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
N0=M@n0;N0/=np.linalg.norm(N0,axis=1,keepdims=True);s=M@S;t=M@T_
off=.36+.22*sst(12,19,s)+.10;be=np.unique(bedges(T));isb=np.zeros(n,bool);isb[be]=True;off=np.where(M@(cy-y)<1.2,.55,off)
ids=np.nonzero(FT)[0];tr=cKDTree(b0[ids]);X=X0+N0*off[:,None]
for it in range(140):
    X=X+(W@X-X)*np.where(isb,.0,.62)[:,None];d,k=tr.query(X,k=4);k=ids[k];w=1/(d+.05)**2;w/=w.sum(1,keepdims=True);o=(b0[k]*w[...,None]).sum(1);nn=(n0[k]*w[...,None]).sum(1);nn/=np.linalg.norm(nn,axis=1,keepdims=True);h=((X-o)*nn).sum(1);X=X+nn*np.maximum(off*.95-h,0)[:,None]
for _ in range(6):X=X+(W@X-X)*np.where(isb,.0,.5)[:,None]
s=(X-AX)@dirz;t=(X-AX)@dirx;X[:,1]+=(1.25*sst(7,13.5,s)*sst(20.5,16.5,s)+.5*sst(13,17,s))*sst(.8,2.6,X[:,1])
# outline of the upper in the ground plane -> smooth closed curve
low=X[:,1]<4.2;c0=np.array([(s[low].min()+s[low].max())/2,0.]);c0[1]=t[low].mean();K=96;ang=np.arctan2(t[low]-c0[1],(s[low]-c0[0]));rad=np.hypot(s[low]-c0[0],t[low]-c0[1]);th=(np.arange(K)+.5)/K*2*np.pi-np.pi;rr=np.array([rad[np.abs(np.angle(np.exp(1j*(ang-a))))<.075].max() for a in th])
F_=np.fft.rfft(rr);F_[14:]=0;rr=np.fft.irfft(F_,K);OS=c0[0]+rr*np.cos(th);OT=c0[1]+rr*np.sin(th);L0,L1=OS.min(),OS.max();print('shoe length',L1-L0,'width',OT.max()-OT.min())
nx=np.gradient(np.r_[OT[-2:],OT,OT[:2]])[2:-2];ny=-np.gradient(np.r_[OS[-2:],OS,OS[:2]])[2:-2];q=np.hypot(nx,ny);nx/=q;ny/=q
if (nx*np.cos(th)+ny*np.sin(th)).mean()<0:nx,ny=-nx,-ny
u=(OS-L0)/(L1-L0);spring=1.15*np.clip((u-.74)/.26,0,1)**2;heel=.35*np.clip(1-u/.5,0,1)
prof=[(-2.1,-.22,0),(-2.04,-.04,0),(-1.68,.06,0),(-1.63,.02,1),(-1.1,.09,1),(-.5,.11,1),(.15,.06,1),(.5,-.03,1),(.56,-.16,1),(.2,-.5,1)]   # height, outset, part 0 outsole 1 midsole
V=[];part=[];Fc=[]
def sole(b):
    V=[];P=[]
    for (h,o,p) in prof:
        yy=h+heel*(h>-1)+spring*np.interp(h,[-2.1,.5],[1,.5])+(.35*np.exp(-((u-.985)/.05)**2)*(h>.05))
        V.append(np.stack([OS+nx*o,yy,OT+ny*o],1));P+= [p]*K
    V.append(np.array([[c0[0],-2.1,c0[1]]]));P+=[0];V=np.vstack(V);F=[]
    for r in range(len(prof)-1):
        for i in range(K):
            a=r*K+i;b_=r*K+(i+1)%K;F+=[(a,a+K,b_),(b_,a+K,b_+K)]
    # bottom cap: concentric rings so that it can bend at the ball
    base=len(V)-1;ring=[np.arange(K)];
    ex=[]
    for q in(.75,.5,.25):
        R_=V[:K]*q+V[base]*(1-q);R_[:,1]=np.interp(R_[:,0],np.linspace(L0,L1,40),-2.1+1.15*np.clip((np.linspace(0,1,40)-.74)/.26,0,1)**2);ring.append(np.arange(K)+len(V)+sum(len(e) for e in ex));ex.append(R_);P+=[0]*K
    V=np.vstack([V]+ex)
    for a,b_ in zip(ring[:-1],ring[1:]):
        for i in range(K):j=(i+1)%K;F+=[(a[i],a[j],b_[i]),(a[j],b_[j],b_[i])]
    for i in range(K):F+=[(ring[-1][i],ring[-1][(i+1)%K],base)]
    return V,np.array(F),np.array(P)
Vs,Fs,Ps=sole(0);W3=lambda q:AX+q[:,:1]*dirz+q[:,2:]*dirx+np.c_[np.zeros(len(q)),q[:,1],np.zeros(len(q))]
SV=W3(Vs)
vn=vnormals(SV,Fs)
if ((SV-SV.mean(0))*vn).sum()<0:Fs=Fs[:,::-1]
# --- arch: the foot curves away from the sole on the inner side, a shoe does not. Fill the wall out to the sole edge
def lay(X):
    a=np.arctan2(((X-AX)@dirx)-c0[1],((X-AX)@dirz)-c0[0]);R_=np.interp(a,np.r_[th-2*np.pi,th,th+2*np.pi],np.r_[rr,rr,rr]);return a,R_,np.hypot(((X-AX)@dirz)-c0[0],((X-AX)@dirx)-c0[1])
NX=vnormals(X,T);dn=sst(-.45,-.8,NX[:,1])*sst(2.4,1.4,X[:,1]);y1=X[:,1].copy();X[:,1]=np.where(dn>0,y1*(1-dn)+np.minimum(y1,-.1)*dn,y1);X1=X.copy()
for it in range(30):
    a_,R_,q_=lay(X);w=sst(4.4,1.3,X[:,1])*(1-dn);tg=np.maximum(q_,R_*(.975-.05*sst(1.,3.6,X[:,1])));g=1+(tg/np.maximum(q_,.5)-1)*w*.35;p_=np.stack([c0[0]+(q_*g)*np.cos(a_),c0[1]+(q_*g)*np.sin(a_)],1);X=AX+p_[:,:1]*dirz+p_[:,1:]*dirx+np.c_[np.zeros(n),X[:,1],np.zeros(n)]
    X=X+(W@X-X)*(sst(6.5,4.5,X[:,1])*.4*np.where(isb,0,1))[:,None]
s=(X-AX)@dirz;t=(X-AX)@dirx
# --- throat: tongue area is lower than the eyelet stays; the drop is a crisp step
top=X[:,1]>2.2;mid=np.zeros(n)
sc=np.linspace(4.8,13.2,40);ridge=np.array([t[(np.abs(s-a)<.5)&top][np.argmax(X[(np.abs(s-a)<.5)&top,1])] for a in sc]);ridge=np.polyval(np.polyfit(sc,ridge,2),sc)
dt=t-np.interp(s,sc,ridge);hw=np.interp(s,[2,5,12.4,13.4],[2.5,1.75,1.15,.0]);upn=N0[:,1]
NX=vnormals(X,T);stay=np.where((s>1.5)&(NX[:,1]>.12)&(X[:,1]>3),sst(-.12,.12,np.abs(dt)-hw),1.);raise_=.22*stay*np.exp(-np.maximum(np.abs(dt)-hw,0)/1.6)*(s>1.5)*(s<15)*(X[:,1]>3)*sst(4.2,3.0,np.abs(dt))
X=X+NX*(raise_-.05*(1-stay))[:,None]
# toe rubber bumper / material parts: 2 knit, 3 tongue, 4 overlay
tm=trimesh=__import__('trimesh');mesh=trimesh.Trimesh(X,T,process=False)
def proj(ps,pt,lift):
    o=AX+ps[:,None]*dirz+pt[:,None]*dirx+np.array([0,40.,0]);loc,ri,ti=mesh.ray.intersects_location(o,np.tile([0,-1.,0],(len(o),1)),multiple_hits=False);r=np.zeros((len(o),3));r[ri]=loc+mesh.face_normals[ti]*np.asarray(lift)[ri][:,None];return r,mesh.face_normals[ti]
def tube(C_,Nn,rw,rh,seg=8):
    V=[];F=[];m=len(C_);D=np.gradient(C_,axis=0);D/=np.linalg.norm(D,axis=1,keepdims=True);B=np.cross(D,Nn);B/=np.linalg.norm(B,axis=1,keepdims=True);U=np.cross(B,D)
    for i in range(m):
        for j in range(seg):a=j/seg*2*np.pi;V.append(C_[i]+B[i]*np.cos(a)*rw+U[i]*np.sin(a)*rh)
    for i in range(m-1):
        for j in range(seg):a=i*seg+j;b=i*seg+(j+1)%seg;F+=[(a,b,a+seg),(b,b+seg,a+seg)]
    return np.array(V),np.array(F)
LV,LF=[],[];o=0;rows=np.linspace(7.0,12.4,5);w_=np.interp(rows,[2,5,12.4],[2.5,1.75,1.15])+.42;c_=np.interp(rows,sc,ridge)
def addt(C_,Nn,rw=.23,rh=.085):
    global o
    v,f_=tube(C_,Nn,rw,rh);
    if ((v-np.repeat(C_,8,0))*vnormals(v,f_)).sum()<0:f_=f_[:,::-1]
    LV.append(v);LF.append(f_+o);o+=len(v)
q=np.linspace(-1,1,17)
for i in range(5):
    r,nn=proj(rows[i]+0*q+.10*(1-q*q),c_[i]+q*w_[i],.10+.10*(1-q**4));addt(r,np.tile([0,.9,.45],(17,1)))
    if i<4:
        for sg in(-1,1):
            a=(q+1)/2;r,nn=proj(rows[i]*(1-a)+rows[i+1]*a,(c_[i]-sg*w_[i]*.9)*(1-a)+(c_[i+1]+sg*w_[i+1]*.9)*a,.24+.10*np.sin(a*np.pi)+(.05 if sg>0 else 0));addt(r,np.tile([0,.9,.45],(17,1)))
# the knot itself is hidden under the hem of the jeans
LV=np.vstack(LV);LF=np.vstack(LF)
# --- padded collar: roll the top edge inwards
E_=bedges(T);nxm={a:b for a,b in E_};st=E_[0,0];lp=[st]
while nxm[lp[-1]]!=st:lp.append(nxm[lp[-1]])
lp=np.array(lp);NX=vnormals(X,T);ctr=X[lp].mean(0);cur=X[lp];CV=[];CF=[];prev=lp;o2=n
for (dn,up) in((.10,.22),(-.25,.34),(-.62,.18),(-.80,-.5),(-.78,-1.6),(-.7,-3.4)):
    r=X[lp]+NX[lp]*dn+[0,up,0];CV.append(r);idx=np.arange(len(lp))+o2
    for i in range(len(lp)):j=(i+1)%len(lp);CF+=[(prev[j],prev[i],idx[i]),(prev[j],idx[i],idx[j])]
    prev=idx;o2+=len(lp)
UV_=np.vstack([X]+CV);UF=np.vstack([T,np.array(CF)])
pu=np.where(stay<.5,3,2)*np.ones(n);part=np.r_[pu,np.full(o2-n,5)]
# sock: the lower leg just off the skin
f=f0[((x>0)&(y>5)&(y<24))[f0].all(1)];Ts,Ms=clip(f,[y-14.,6.-y],len(b0));XS=Ms@(b0+n0*(.08-.75*sst(8.5,12,y))[:,None])   # slimmer where the jeans cover it
allV=np.vstack([UV_,SV,LV,XS]);allF=np.vstack([UF,Fs+len(UV_),LF+len(UV_)+len(SV),Ts+len(UV_)+len(SV)+len(LV)]);parts=np.r_[part,Ps,np.full(len(LV),6),np.full(len(XS),7)]
# weights: nearest skin, smoothed; the sole only bends at the ball
WBd=sp.csr_matrix((SW0.ravel().astype(float),(np.repeat(np.arange(len(b0)),8),SI0.ravel())),shape=(len(b0),127))
d,k=tr.query(allV,k=24);w=1/(d+.6)**2;w/=w.sum(1,keepdims=True);G=sp.csr_matrix((w.ravel(),(np.repeat(np.arange(len(allV)),24),ids[k].ravel())),shape=(len(allV),len(b0)));Wt=np.asarray((G@WBd).todense())
sA=(allV-AX)@dirz;ball=J['l_ball'];foot=J['l_subtalar'];bw=sst(11.6,16.2,sA);rig_=(parts<=1)|((parts<7)&(allV[:,1]<9));W2=np.zeros_like(Wt);W2[:,ball]=bw;W2[:,J['l_transversetarsal']]=1-bw;mixk=np.where(parts==7,0,1-sst(6.5,10.5,allV[:,1])*.45)[:,None];Wt=Wt*(1-mixk)+W2*mixk
si=np.argsort(-Wt,1)[:,:4];sw=np.take_along_axis(Wt,si,1);sw/=sw.sum(1,keepdims=True)
loc=np.stack([(allV-AX)@dirz,allV[:,1],(allV-AX)@dirx],1)
rh=np.interp(np.clip(loc[:,0],sc[0],sc[-1]),sc,ridge)
pickle.dump(dict(V=allV,F=allF,parts=parts,si=si,sw=sw,loc=loc,dt=loc[:,2]-rh,k=ids[k],w=w),open(O+'shoe.pkl','wb'));print('shoe',len(allV),len(allF))
cols=np.array([[70,110,160],[235,235,232],[60,62,68],[48,50,55],[90,90,90],[80,82,88],[240,240,240],[225,225,225.]])[parts.astype(int)]
cv2.imwrite(O+'shoe.jpg',np.hstack([view(allV,allF,yw,(19,6,4),26,520,430,col=cols,pitch=p) for yw,p in((60,-12),(-80,-5),(25,-35),(100,45))]))
