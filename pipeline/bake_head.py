import pickle
from meshlib import *
from rings import rings
from noise import *
import embreex,trimesh
h=pickle.load(open(O+'head.pkl','rb'));V,F,rF,uvr=h['V'].astype(np.float64),h['F'],h['rF'],h['uvr'];n=len(V)
S=2048;sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
N=vnormals(V,F)
# --- ambient occlusion on the neutral head (whole body blocks light from below)
v1,f1=L('v1'),L('f1')
tm=trimesh.Trimesh(V,F,process=False);rng=np.random.default_rng(1)
def ao(P,N,mesh,ns=192,mx=12.):
    d=rng.normal(size=(ns,3));d/=np.linalg.norm(d,axis=1,keepdims=True);o=np.zeros(len(P));w=np.zeros(len(P))
    for k in d:
        D=np.where(((N@k)<0)[:,None],-k,k);c=np.abs(N@k);hit=np.zeros(len(P),bool)
        loc,ri,_=mesh.ray.intersects_location(P+N*.02,D,multiple_hits=False)
        dist=np.linalg.norm(loc-P[ri],axis=1);hit[ri]=dist<mx;o+=c*~hit;w+=c
    return o/w
A=ao(V,N,tm)
# thickness through ears/nostrils for transmitted light
loc,ri,_=tm.ray.intersects_location(V-N*.03,-N,multiple_hits=False);th=np.full(n,5.);th[ri]=np.linalg.norm(loc-V[ri],axis=1)
rm=np.minimum(rings(h['rims']['M'],60),60).astype(float);reR=rings(h['rims']['R'],50);reL=rings(h['rims']['L'],50);re=np.minimum(np.minimum(reR,reL),50).astype(float)
adj=sp.coo_matrix((np.ones(len(F)*6),(np.r_[F[:,0],F[:,1],F[:,2],F[:,1],F[:,2],F[:,0]],np.r_[F[:,1],F[:,2],F[:,0],F[:,0],F[:,1],F[:,2]])),shape=(n,n)).tocsr();adj.data[:]=1
W=sp.diags(1/np.asarray(adj.sum(1)).ravel())@adj

for _ in range(3):A=.5*A+.5*(W@A)
th=np.minimum(th,5)
# --- per-vertex anatomical fields (template space, so they follow every identity)
G=lambda c,r:np.exp(-(((V-np.array(c))/np.array(r))**2).sum(1))
G2=lambda x,y,z,r:G((x,y,z),r)+G((-x,y,z),r)
x,y,z=V.T;ax=np.abs(x)
lipT=np.where(np.ones(n,bool),9.5+5.5*np.sqrt(np.clip(1-(ax/2.95)**2,0,1)),0)
lip=sst(1.2,-1.2,rm-lipT)*(ax<3.1)*(z>9)
from scipy.spatial import Delaunay
th0=th.copy()
_e=(ax>6.9)&(th0<2.4)&(y>154)&(y<166)&(z<6);print('ear pts',_e.sum(),V[_e].min(0),V[_e].max(0))
_d=Delaunay(V[_e][:,1:]);ear=((_d.find_simplex(V[:,1:])>=0)&(ax>6.2)).astype(float)
for _ in range(5):ear=W@ear
front=sst(2,6,z)
# scalp: above a hairline curve that dips at the temples and passes in front of/behind the ear
ang=np.arctan2(ax,z-2.)                       # 0 front .. pi back
hl=np.interp(ang,[0,.35,.62,.80,.95,1.12,1.30,1.45,1.62,1.85,2.1,2.5,3.15],[169.3,169.1,168.9,168.0,166.6,165.6,161.0,160.2,163.2,160.5,156.0,152.5,151.5])
sc=(y-hl);sc=sc+.25*fbm(V,1.3,3,5)*2
_ed=ear.copy()
for _ in range(4):_ed=np.maximum(_ed,.9*(W@_ed))
scalp=sst(-.35,.7,sc)*(1-sst(.04,.25,_ed))
# beard: jaw, chin, moustache, cheeks below a line, upper neck
beard=np.clip(sst(157.6,155.6,y-.35*np.clip(ax-2.2,0,9)*1.0)*sst(147.5,150.5,y)*sst(1.0,3.0,z+.8*np.clip(151-y,0,3)),0,1)*(1-ear)*(1-lip)
beard*=1-.75*G2(1.6,153.4,13.3,(1.0,.7,3));beard*=sst(158.3,157.2,y);beard*=1-.6*G2(4.9,156.2,10,(1.6,1.3,4))
beard=np.maximum(beard,sst(6.2,7.0,ax)*sst(4.5,3.6,z)*sst(.8,2.2,z)*sst(161.5,160,y)*sst(153,155,y)*(1-ear))
# eyebrows: an arch following the brow bone
bx=np.clip((ax-1.35)/4.2,0,1);by=164.05+.85*np.sin(bx*2.25)-.55*bx**3;bw=.46*(1-.62*bx**1.6)*sst(-.04,.12,(ax-1.35)/4.2)
brow=sst(1.35,.55,np.abs(y-by)/np.maximum(bw,.05))*(ax>1.15)*(ax<5.75)*(z>7)
blood=.40+.34*G((0,159.7,15),(1.5,1.3,2.2))+.22*G2(1.7,159,13.4,(.8,.9,1.6))+.26*G2(5.0,158.4,11,(2.0,1.8,3))+.42*ear+.16*G((0,152.6,13.5),(1.5,1.1,2))+.07*sst(14,3,re)*(re<40)-.10*G((0,167,12.8),(4,2,3))+.14*G2(1.95,157.6,13.2,(.6,1.2,2))-.12*sst(150,146,y)
blood+=.35*G2(2.0,162.2,11.8,(.35,.35,.7))
mel=.46+.05*sst(165,168,y)*front+.16*G2(2.9,161.2,11.5,(1.5,.55,2))+.10*sst(22,8,re)*(y>162.2)*(re<40)+.09*G((0,157,14),(2.2,.8,2))-.10*sst(150,146,y)-.05*ear+.05*G2(5.5,159,10,(2,2,3))+.10*G2(1.75,158.5,13.2,(.35,.6,1))
rough=.50-.09*G((0,160.5,15),(1.6,2.6,3))-.06*G((0,166.5,13),(3.5,2,3))-.04*G((0,152.5,13.5),(1.6,1,3))+.05*G2(5.5,157.5,9.5,(2.4,2.6,4))-.16*lip-.08*sst(7,2,re)-.03*ear+.13*G2(2.7,160.8,12.2,(1.7,.9,2.2))+.06*G((0,166.5,13),(3.5,2,3))
# expression wrinkle regions
wf=sst(164.6,165.6,y)*sst(170.5,169,y)*sst(5.8,4.6,ax)*front
wg=G((0,164,13.4),(1.5,1.3,2.5))+.8*G((0,162.4,13.2),(1.4,.8,2))
wc=np.clip(G2(5.6,162.0,9.4,(1.15,1.7,2.4))*1.25+.8*G2(3.6,160.9,11.8,(1.9,.55,2)),0,1)
wn=np.clip(G2(3.1,156.8,12.6,(1.3,2.2,2.5))+.8*G((0,152.7,13.6),(1.6,1.0,2)),0,1)
for _ in range(3):th=W@th
th=np.where(re<34,np.maximum(th,3.2),th)
Vf=np.stack([A,th,rm,re,lip,ear,scalp,beard,brow,blood,mel,rough,wf,wg,wc,wn],1)
np.savez(O+'headfields.npz',A=A,th=th,lip=lip,ear=ear,scalp=scalp,beard=beard,brow=brow,re=re,rm=rm,wr=np.stack([wf,wg,wc,wn],1),sc=sc,N=N)
# --- raster to UV
vm=h['vmap'];UV=uvr*[2,2]*S
t,b,_=raster(np.c_[UV,np.zeros(len(UV))],rF,S,S);m=t>=0
T=vm[rF[t[m]]];B=b[m].astype(np.float64);I=lambda a:np.einsum('nk...,nk->n...',a[T],B)
P=I(V);Q=I(Vf);NN=I(N);fA,fth,frm,fre,flip,fear,fsc,fbe,fbr,fbl,fme,fro,fwf,fwg,fwc,fwn=Q.T
del b
nz=lambda f,o=4,s=0:fbm(P,f,o,s)
clip=lambda a:np.clip(a,0,1)
# colour maps
fsc=clip(fsc+.55*nz(3.0,3,81)*4*fsc*(1-fsc)*1.6+.5*nz(9,2,82)*4*fsc*(1-fsc));mott=nz(1.1,3,1);mid=nz(3.5,3,2);fine=nz(14,3,3);vf=nz(45,2,4)
Bm=fbl+.16*mott+.13*mid+.11*fine+.05*vf
Mm=fme+.07*nz(.8,3,11)+.09*nz(2.6,3,12)+.07*nz(9,3,13)+.05*nz(30,2,14)
cap=np.abs(nz(6,3,21));Bm+=clip(1-cap*14)*.12*clip((fbl-.55)*4)         # thread capillaries on nose and cheeks
Bm=np.where(flip>0,Bm*(1-flip)+flip*(.62+.10*mid+.10*fine),Bm)
# freckles and moles
w=worley(P,3.2,31);w2=worley(P,6.5,32)
fz=clip(.25+np.exp(-((P-np.array([0,159,13]))/np.array([6.5,3.0,5]))**2@np.ones(3))*1.0+.25*nz(.9,2,8))
fre_=clip(1-(w[:,0]/(.12+.22*w[:,2])))**.7*(w[:,2]>.35)*fz+.7*clip(1-(w2[:,0]/(.12+.18*w2[:,2])))**.7*(w2[:,2]>.5)*fz
fre_*=(1-flip)*(1-clip(fre*-1+6)/6)
mole=np.zeros(len(P))
for c,r,k in(((3.9,156.2,11.9),.10,1),((-5.6,160.4,9.4),.075,.8),((-2.2,151.7,12.9),.06,.7),((4.6,166.4,11.),.055,.6),((-4.5,147.5,4.5),.10,.9),((6.6,150.2,2.2),.07,.7)):
    c=np.array(c);j=np.argmin(((P-c)**2).sum(1));mole=np.maximum(mole,k*sst(1.15,.6,np.linalg.norm(P-P[j],axis=1)/r))
Mm=Mm+.45*mole
# height field in cm (relief)
nose=np.exp(-((P-np.array([0,159.3,14.6]))/np.array([2.0,1.9,2.6]))**2@np.ones(3));chk=np.exp(-((np.abs(P)-np.array([3.4,158.6,12.3]))/np.array([2.2,2.2,3]))**2@np.ones(3))
fh=np.exp(-((P-np.array([0,166.3,12.8]))/np.array([4.5,2.5,4]))**2@np.ones(3))
w=worley(P,13,41);pore=np.clip(1-w[:,0]/(.26+.18*w[:,2]),0,1)**1.3
w3=worley(P,21,42);pore2=np.clip(1-w3[:,0]/(.30+.15*w3[:,2]),0,1)**1.3
pa=clip(1.0*nose+.75*chk+.4*fh+.12)
c1=worley(P,17,43);c2=worley(P*[1,1.7,1],24,44)
cell=(c1[:,1]-c1[:,0]);cel2=(c2[:,1]-c2[:,0])
H=-.0125*pore*pa*(w[:,2]>.2)-.0070*pore2*clip(pa+.25)+.0050*np.minimum(cell,.35)/.35+.0034*np.minimum(cel2,.3)/.3+.0012*nz(60,2,45)+.010*nz(2.2,3,46)*.35
# lips: vertical furrows
s_=P[:,0]*1.0;arc=np.stack([s_*5.2,P[:,1]*.75,P[:,2]*.75],1)
lh=fbm(arc,1.5,3,50);lh2=fbm(arc,3.8,3,51)
H=H*(1-.75*flip)+flip*(-.020*clip(1-np.abs(lh)*7)-.010*clip(1-np.abs(lh2)*6)+.004*nz(18,2,52))
H-=.012*np.exp(-((frm-(9.5+5.5*np.sqrt(np.clip(1-(np.abs(P[:,0])/2.95)**2,0,1)))-1.2)/1.3)**2)*(np.abs(P[:,0])<3)*-.6   # vermilion ridge
H+=.02*mole*np.clip(mole,0,1)
# faint permanent lines: under-eye, neck rings, eyelid crease skin
yy=P[:,1]+.10*nz(.8,2,60)*3
def lines(c,sp,wd):  # soft grooves at multiples of sp
    q=np.abs(((c/sp)+.5)%1-.5)*sp;return np.exp(-(q/wd)**2)
neck=sst(151,149,P[:,1])*sst(143,146,P[:,1])
H-=.014*neck*lines(P[:,1]+.35*np.abs(P[:,0])*.35+.25*nz(.5,2,61),2.6,.05)*clip(.6+nz(.7,2,62))
ue=np.exp(-((np.abs(P)-np.array([3.4,160.9,11.7]))/np.array([1.7,.7,2]))**2@np.ones(3))
H-=.006*ue*lines(P[:,1]-.12*np.abs(np.abs(P[:,0])-3.2)**1.5+.05*nz(3,2,63),.23,.028)
# --- expression wrinkles (separate map, faded in by region)
HW=np.zeros(len(P))
wob=.18*nz(.55,2,70)+.05*nz(2.2,2,71)
fy=P[:,1]-.10*np.cos(P[:,0]*.9)+wob*1.6
HW-=.075*fwf*lines(fy-.25,1.05,.085)*clip(.75+.7*nz(.45,2,72))+.03*fwf*lines(fy-.8,1.05,.05)*clip(.4+nz(.6,2,73))
gx=np.abs(np.abs(P[:,0]+.06)-.52-.06*(P[:,1]-164)+.04*nz(1.5,2,74));HW-=.085*np.exp(-(gx/.085)**2)*np.exp(-((P[:,1]-164.2)/1.0)**2)*(P[:,2]>8)
HW-=.04*np.exp(-((P[:,1]-162.75-.12*np.abs(P[:,0]))/.06)**2)*np.exp(-(P[:,0]/1.1)**2)*(P[:,2]>8)+.03*np.exp(-((P[:,1]-162.3-.2*np.abs(P[:,0]))/.05)**2)*np.exp(-(P[:,0]/1.0)**2)*(P[:,2]>8)
a_=np.arctan2(P[:,1]-162.15,np.abs(P[:,0])-4.3);rr=np.hypot(P[:,1]-162.15,np.abs(P[:,0])-4.3)
HW-=.055*fwc*lines(a_+.10*nz(1.3,2,75),.42,.05/np.maximum(rr,.4)*.9)*sst(.45,.9,rr)*sst(2.9,1.4,rr)
HW-=.022*fwc*lines(P[:,1]-.10*np.abs(np.abs(P[:,0])-3.2)**1.5+.05*nz(2,2,76),.30,.035)*(np.abs(P[:,0])<4.6)*(P[:,1]<161.6)
nl=np.abs(P[:,0])-(1.95+.60*np.clip(158.9-P[:,1],0,9)**.85);HW-=.10*np.exp(-(nl/.14)**2)*sst(159.4,158.2,P[:,1])*sst(153.8,155.4,P[:,1])*(P[:,2]>7)*(1-flip)
cn=worley(P,2.0,77);HW-=.03*np.exp(-((P-np.array([0,152.7,13.6]))/np.array([1.5,.95,2]))**2@np.ones(3))*cn[:,0]
Mm=Mm+.10*pore*pa*(w[:,2]>.2)+.05*pore2;Bm=Bm+.10*pore*pa
def tograd(Hv):
    g=np.zeros((S,S),np.float32);g[m]=Hv
    k=(~m).astype(np.uint8);d,lab=cv2.distanceTransformWithLabels(k,cv2.DIST_L2,3,labelType=cv2.DIST_LABEL_PIXEL)
    fill=np.zeros(lab.max()+1,np.float32);fill[lab[m]]=g[m];g=fill[lab]
    return g
Pim=np.stack([tograd(P[:,k]) for k in range(3)],2)
du=np.linalg.norm((np.roll(Pim,-1,1)-np.roll(Pim,1,1))/2,axis=2);dv=np.linalg.norm((np.roll(Pim,-1,0)-np.roll(Pim,1,0))/2,axis=2)
du=cv2.blur(np.clip(du,.003,.05),(9,9));dv=cv2.blur(np.clip(dv,.003,.05),(9,9))
def nmap(Hv):
    g=tograd(Hv);gx=(np.roll(g,-1,1)-np.roll(g,1,1))/2/du;gy=(np.roll(g,-1,0)-np.roll(g,1,0))/2/dv
    # seam between UV edges: fade gradients near the border
    d=cv2.distanceTransform(m.astype(np.uint8),cv2.DIST_L2,3);e=np.clip((d-1)/2,0,1)
    k=1/np.sqrt(1+gx*gx+gy*gy);return -gx*k*e,-gy*k*e
def img(chs,name,q):
    im=np.stack([np.clip(np.round(c*255),0,255).astype(np.uint8) for c in chs],2);cv2.imwrite('/home/claude/site/data/'+name,im[...,::-1],[cv2.IMWRITE_JPEG_QUALITY,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]);print(name,os.path.getsize('/home/claude/site/data/'+name)//1024,'KB')
nx,ny=nmap(H);wx,wy=nmap(HW)
rgh=fro+.05*mid*.8+.07*fine*.6+.10*pore*pa
img([tograd(clip(Mm)),tograd(clip(Bm)),tograd(clip(rgh))],'head_a.jpg',90)
img([nx*.5+.5,ny*.5+.5,tograd(clip(fA))],'head_n.jpg',91)
# stubble strokes: short dark hairs whose random value is their growth rank
st=np.zeros((S,S),np.float32);BE=tograd(fbe);BR=tograd(fbr);SCp=tograd(fsc);rng=np.random.default_rng(3)
yy_,xx_=np.nonzero((np.maximum(BE,0)>.04)&m);k=rng.choice(len(xx_),34000)
for a,bq in zip(yy_[k],xx_[k]):
    if rng.random()>BE[a,bq]**.8:continue
    L_=rng.uniform(1.2,3.6);an=np.pi/2+rng.normal(0,.35)+(bq-S/2)/S*1.6;val=float(rng.uniform(.45,1));p0=(bq*16,a*16);p1=(int((bq+np.cos(an)*L_)*16),int((a-np.sin(an)*L_)*16))
    cv2.line(st,p0,p1,val,1,cv2.LINE_AA,4)
st=np.maximum(st,.22*BE)
hb=np.maximum(cv2.GaussianBlur(BR,(0,0),5)*.8,SCp)
img([st,tograd(clip(fre_)),hb],'head_c.jpg',90)
img([wx*.5+.5,wy*.5+.5,cv2.GaussianBlur(tograd(flip),(0,0),1.6)],'head_w.jpg',90)
np.savez(O+'headP.npz',P=Pim.astype(np.float32),m=m)
