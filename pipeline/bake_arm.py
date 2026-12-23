from garment import *
from noise import *
from scipy.spatial.transform import Rotation as Ro
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));clip=lambda a:np.clip(a,0,1)
uv1,uf1,sv1,SI1,SW1=L('uv1'),L('uf1'),L('sv1'),L('si1'),L('sw1');AO0=np.load(O+'aobare.npy')
aw=np.zeros(len(V1));ids=[J[n] for n in JN if any(k in n for k in('uparm','lowarm','wrist','pinky','ring','middle','index','thumb'))];aw=(SW1*np.isin(SI1,ids)).sum(1)
tpar=np.full(len(V1),-9.)
for s,sg in(('l',1),('r',-1)):
    a,e=rest[s+'_uparm'],rest[s+'_lowarm'];d=e-a;t=(V1-a)@d/(d@d);w=(aw>.5)&(V1[:,0]*sg>0);tpar[w]=t[w]
kf=(tpar[F1]>.41).all(1);F=F1[kf];UF=uf1[kf];u,m=compact(F,len(V1));F=m[F];rF,vmap,uvr=uvsplit(F,UF,uv1);V=V1[u];n=len(V);print('arm uv',uvr.min(0),uvr.max(0))
bt,bb,_=closest(v0,f0,V,k=8);ao=(AO0[f0[bt]]*bb).sum(1)
sr=sub_corr(sparse_corr(),m)
N=vnormals(V,F)
ibq=Ro.from_quat(R['inverse_bind_pose'][:,3:7]).inv().as_matrix()  # joint axes in bind space
S=2048;st_=uvr[:,1]>.868;print('strip',uvr[st_].min(0),uvr[st_].max(0),'hand',uvr[~st_].min(0),uvr[~st_].max(0))
HH=3072;uvn=np.where(st_[:,None],np.c_[uvr[:,0]*2,(2048+(uvr[:,1]-.868)/.132*1024)/HH],np.c_[(uvr[:,0]-.5)*2,uvr[:,1]*2*2048/HH]);tor_=(uvr[:,0]<.5)&(uvr[:,1]<.868);uvn[tor_]=np.c_[.45+uvr[tor_,0]*.1,(2150+uvr[tor_,1]*300)/HH];uvr=uvn;UV=uvr*[S,HH];t,b,_=raster(np.c_[UV,np.zeros(len(UV))],rF,S,HH);M=t>=0;T=vmap[rF[t[M]]];B=b[M].astype(np.float64);I=lambda a:np.einsum('nk...,nk->n...',a[T],B);P=I(V);NN=I(N);NN/=np.linalg.norm(NN,axis=1,keepdims=True);fao=I(ao)
Np=len(P);nz=lambda f,o=4,s=0:fbm(P,f,o,s);z=np.zeros(Np)
nail=z.copy();nailH=z.copy();lun=z.copy();crease=z.copy();dors=z.copy();palm=z.copy();kn=z.copy();fold=z.copy();tipm=z.copy();vein=z.copy();lines=z.copy();handm=z.copy();cut=z.copy();innerarm=z.copy()
for s,sg in(('l',1),('r',-1)):
    sd=P[:,0]*sg>0;W=rest[s+'_wrist'];mi=rest[s+'_middle1'];ix,pk=rest[s+'_index1'],rest[s+'_pinky1'];hx=(mi-W)/np.linalg.norm(mi-W);acr=pk-ix;acr-=hx*(acr@hx);acr/=np.linalg.norm(acr);pn=np.cross(hx,acr)*(1 if s=='l' else -1)
    # palm normal: fingers curl towards it
    tipc=np.mean([rest[s+'_'+q+'_null']-rest[s+'_'+q+('1')] for q in('index','middle','ring')],0);
    if pn[1]>0:pn=-pn
    lx=(P-W)@hx;ly=(P-W)@acr;hm=sd*sst(-1.5,1.,lx);handm+=hm;dp=NN@pn;palm+=hm*sst(.05,.5,dp);dors+=hm*sst(.1,-.4,dp)
    pl=lx/np.linalg.norm(mi-W)   # 0 wrist, 1 knuckles
    pw=np.linalg.norm(pk-ix);py=(P-ix)@acr/pw      # 0 index .. 1 pinky
    wob=.03*nz(1.2,2,90)
    c1=pl-(.62+.42*clip(1-py)**1.6*.45)+wob;c2=pl-(.60-.30*py)*1.0+wob-.10*(py<0)*(-py);c3=py-(-.02+.55*(1-clip(pl/.78))**1.6)+wob*1.5
    pin=hm*sst(.2,.6,dp)
    for c,k,w in((c1,1.,.012),(c2,.8,.012),(c3,1.,.016)):lines+=pin*k*np.exp(-(c/w)**2)*sst(1.15,1.0,py)*sst(-.35,-.1,py)*sst(1.0,.85,pl)*sst(.02,.12,pl)
    for wr in(-.35,.25):lines+=sd*.8*np.exp(-((lx-wr+.12*nz(1.,2,91))/.045)**2)*sst(.0,.5,dp)
    for q in('index','middle','ring','pinky','thumb'):
        j=[rest[f'{s}_{q}{i}'] for i in(1,2,3)]+[rest[f'{s}_{q}_null']];tip=j[3];ax_=(tip-j[2]);ln=np.linalg.norm(ax_);ax_/=ln
        R_=ibq[J[f'{s}_{q}3']];cand=[R_[:,1],-R_[:,1]];
        if q=='thumb':do=max(cand,key=lambda c:c@(-pn)*.4+c@(-acr))
        else:do=max(cand,key=lambda c:c@-pn)
        do=do-ax_*(do@ax_);do/=np.linalg.norm(do);la=np.cross(ax_,do);rel=P-tip;a=rel@ax_;b_=rel@la;o=rel@do;near=sd*(np.linalg.norm(rel+ax_*ln*.5,axis=1)<ln*.95+.4);loc_=near>0
        wid={'thumb':.78,'index':.58,'middle':.60,'ring':.57,'pinky':.47}[q];tipa=a[loc_].max() if loc_.any() else 0;L_=wid*1.95;c0=tipa-.16-L_
        x_=(a-c0)/L_;y_=b_/wid;up=NN@do
        sh=np.maximum(np.abs(y_)-1,0);e1=sst(1.0,.90,np.abs(y_)+.10*sst(.25,0,x_)*np.abs(y_));e2=sst(-.03+.16*0,.05,x_-.22*np.abs(y_)**2.5*.6);e3=sst(1.02,.97,x_+.12*np.abs(y_)**3);nm=near*e1*e2*e3*sst(.05,.3,up);nail=np.maximum(nail,nm)
        rim=near*sst(.05,.3,up)*(np.exp(-((np.abs(y_)-1.03)/.10)**2)*sst(-.1,.1,x_)*sst(1.0,.8,x_)+np.exp(-((x_-.22*np.abs(y_)**2.5*.6+.05)/.07)**2)*sst(1.1,.9,np.abs(y_)));cut=np.maximum(cut,rim);lun=np.maximum(lun,nm*sst(1,.6,np.hypot((x_-.02)/.24,y_/.55))*(1 if q in('thumb','index','middle') else .4));nailH=np.maximum(nailH,nm*sst(.88,.93,x_))
        tipm=np.maximum(tipm,sd*sst(1.7,.4,np.linalg.norm(rel,axis=1)))
        for i,jj in enumerate(j[:3]):
            dv=(j[min(i+1,3)]-j[max(i-1,0)]);dv/=np.linalg.norm(dv);rj=P-jj;al=rj@dv;rad=np.linalg.norm(rj-al[:,None]*dv,axis=1);nr=sd*sst(1.5,1.1,rad)*(np.abs(al)<1.5);db=sst(.0,.5,NN@(do if i else (do if q=='thumb' else -pn)));pb=sst(.0,.5,-(NN@(do if i else (do if q=='thumb' else -pn))))
            if i>0 or q=='thumb':
                for c in(-.42,-.2,0,.2,.42):crease+=nr*db*.75*np.exp(-((al-c+.05*nz(3,2,92+i)-.09*np.sign(c))/.035)**2)*clip(.65+nz(2.5,2,95))
                kn+=nr*db*np.exp(-(al/.55)**2);crease+=nr*pb*1.1*np.exp(-((al+.05+.05*nz(2,2,96))/.04)**2)
            else:kn+=nr*db*np.exp(-(al/.7)**2)*.9
    E_=rest[s+'_lowarm'];fd=(W-E_)/np.linalg.norm(W-E_);fl_=(P-E_)@fd;fore=sd*sst(-2,3,fl_);bk=ibq[J[s+'_lowarm']][:,1]
    ud=E_-rest[s+'_uparm'];ud/=np.linalg.norm(ud);ex=(ud-fd);ex/=np.linalg.norm(ex) if np.linalg.norm(ex)>1e-6 else 1
    el=sd*np.exp(-(np.linalg.norm(P-E_-ex*3.2,axis=1)/2.6)**2)*sst(-.1,.4,NN@ex);kn+=.8*el;crease+=.5*el*np.exp(-((((P-E_)@fd)*1.0/.55+.3*nz(1.5,2,97)+.5)%1-.5)**2/.012)
    pit=sd*np.exp(-(np.linalg.norm(P-E_+ex*3.4,axis=1)/2.4)**2);lines+=.35*pit*np.exp(-((fl_+.10*nz(1.2,2,98))/.05)**2)
    # veins: ridged noise stretched along the limb
    al=np.where(lx>-1,lx,fl_-np.linalg.norm(W-E_));Q=np.stack([al*.16,(P-W)@acr*.62+.25*nz(.35,2,99),(P-W)@pn*.62],1);r1=np.abs(fbm(Q,.62,2,100));vv=np.exp(-(r1/.030)**2);r2=np.abs(fbm(Q,1.1,2,101));vv=np.maximum(vv,.6*np.exp(-(r2/.026)**2));inn=sst(-.1,.5,NN@pn)
    vein+=sd*vv*(hm*sst(.0,-.5,dp)*sst(8.8,7.2,lx)*1.0+(1-hm)*sst(2,8,fl_)*(.75*inn+.25));innerarm+=sd*(1-hm)*inn
vein=clip(vein);lines=clip(lines);crease=clip(crease);kn=clip(kn);palm=clip(palm);dors=clip(dors)
mid=nz(2.4,3,2);fine=nz(10,3,3);mott=nz(.7,3,1)
bl=.36+.13*mott+.12*mid+.09*fine+.20*kn*(1-.3*palm)+.24*palm+.16*tipm+.12*lines-.05*vein-.06*innerarm
bl=np.where(nail>0,bl*(1-nail)+nail*(.54-.26*lun-.50*nailH+.03*mid),bl)
me=.50+.06*mott+.08*mid+.06*fine+.05*nz(26,2,14)+.10*dors+.09*kn*(1-palm)-.24*palm-.13*innerarm-.10*tipm*palm+.10*crease
wf=worley(P,2.6,31);fr=clip(1-wf[:,0]/(.10+.2*wf[:,2]))**.7*(wf[:,2]>.55)*(1-palm)*(1-handm*.6);me+=.16*fr
me=me*(1-nail)+nail*(.20-.08*nailH);ro=.56+.05*fine-.05*palm+.05*kn-.02*mid;ro=ro*(1-nail)+nail*.30
c1=worley(P*[1.,1.,1.],11,43);c2=worley(P,19,44);cell=c1[:,1]-c1[:,0];ce2=c2[:,1]-c2[:,0]
H=(.0075*np.minimum(cell,.35)/.35+.0045*np.minimum(ce2,.3)/.3)*(1-.55*palm)*(1+.9*kn)-.034*crease-.036*lines+.030*vein+.004*nz(1.6,3,46)
# fingerprint-like ridges on tips and palm, cross-hatched skin on the wrist and forearm
H+=.0022*palm*np.sin(2*np.pi*(P@np.array([9,14,11.])+2.2*nz(.9,2,60)))
H=H*(1-nail)+nail*(.028+.0012*np.sin(uvr[0,0]+P@np.array([13.,21,17]))) -.030*cut*(1-nail)
def grad(g_):
    g=np.zeros((HH,S),np.float32);g[M]=g_;k=(~M).astype(np.uint8);d,lab=cv2.distanceTransformWithLabels(k,cv2.DIST_L2,3,labelType=cv2.DIST_LABEL_PIXEL);f=np.zeros(lab.max()+1,np.float32);f[lab[M]]=g[M];return f[lab]
Pi=np.stack([grad(P[:,k]) for k in range(3)],2);du=np.linalg.norm((np.roll(Pi,-1,1)-np.roll(Pi,1,1))/2,axis=2);dv=np.linalg.norm((np.roll(Pi,-1,0)-np.roll(Pi,1,0))/2,axis=2);du=cv2.blur(np.clip(du,.006,.09),(9,9));dv=cv2.blur(np.clip(dv,.006,.09),(9,9));print('texel cm',np.median(du),np.median(dv))
g=grad(H);gx=(np.roll(g,-1,1)-np.roll(g,1,1))/2/du;gy=(np.roll(g,-1,0)-np.roll(g,1,0))/2/dv;e=np.clip((cv2.distanceTransform(M.astype(np.uint8),cv2.DIST_L2,3)-1)/2,0,1);k=1/np.sqrt(1+gx*gx+gy*gy)
def img(ch,name,q):
    im=np.stack([np.clip(np.round(c*255),0,255).astype(np.uint8) for c in ch],2);p='/home/claude/site/data/'+name;cv2.imwrite(p,im[...,::-1],[1,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]);print(name,os.path.getsize(p)//1024,'KB')
hs=np.zeros((HH,S),np.float32);HM=grad(clip((1-handm)*(1-.75*innerarm)+.22*dors*sst(.0,1,1-tipm)));rg=np.random.default_rng(5);yy,xx=np.nonzero((HM>.08)&M)
for i in rg.choice(len(xx),60000):
    a,b_=yy[i],xx[i]
    if rg.random()>HM[a,b_]:continue
    stp=a>=2048;L_=rg.uniform(10,26)*(1.3 if stp else 1);an=(0. if stp else np.pi/2)+rg.normal(0,.3)+.4;pts=np.array([[b_+np.cos(an+q*.35)*L_*q,a+np.sin(an+q*.35)*L_*q] for q in np.linspace(0,1,5)]);cv2.polylines(hs,[np.int32(pts*16)],False,float(rg.uniform(.35,.9)),1,cv2.LINE_AA,4)
cav=fao*(1-.35*cut)*(1-.25*lines)*(1-.2*crease)
img([grad(clip(me)),grad(clip(bl)),grad(clip(ro))],'arm_a.jpg',88);img([-gx*k*e*.5+.5,-gy*k*e*.5+.5,grad(clip(cav))],'arm_n.jpg',85);img([hs,cv2.GaussianBlur(grad(vein),(0,0),1.5),grad(nail)],'arm_c.jpg',78)
export('/home/claude/site/data/arms.bin',V,F,rF,vmap,uvr,sv1[:45][:,u],None,sr,(SI1[u],SW1[u]),extra=dict(fld=np.clip(np.stack([np.full(n,1.),ao,ao*0,ao*0],1)*255,0,255).astype(np.uint8)),cthr=2e-3)
cv2.imwrite(O+'t.jpg',np.hstack([cv2.resize(cv2.imread('/home/claude/site/data/arm_%s.jpg'%c),(700,700),interpolation=cv2.INTER_AREA) for c in 'anc']))
