# skin maps for torso, legs and feet in one 3072x2048 atlas, matched to the head and arm maps along the joins
from garment import *
from noise import *
import trimesh,embreex
from meshlib import *
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));clip=lambda a:np.clip(a,0,1)
B=pickle.load(open(O+'body.pkl','rb'));Q=pickle.load(open(O+'feet.pkl','rb'));W_,H_=3072,2048;SP=1400/2048
def remap(uv,rF):
    m=(uv[:,1]>.9325)&(uv[:,0]>.5);foot=np.zeros(len(uv),bool);t=m[rF].all(1);foot[rF[t].ravel()]=True
    a=np.c_[uv[:,0],(uv[:,1]-.46)/.48*SP];b=np.c_[(uv[:,0]-.5)*2,SP+.004+(uv[:,1]-.9325)/.0655*(1-SP-.008)];return np.where(foot[:,None],b,a),foot
h=pickle.load(open(O+'head.pkl','rb'));_k=(h['uvr'][h['rF']][:,:,1]>.486).any(1)&(h['uvr'][h['rF']][:,:,1]>.462).all(1);hF,hrF=h['F'][_k],h['rF'][_k];print('head tris on this atlas',_k.sum())
uB,_=remap(B['uvr'],B['rF']);uQ,ft=remap(Q['uvr'],Q['rF']);print('foot chart',uQ[ft].min(0),uQ[ft].max(0),'rest',uQ[~ft].min(0),uQ[~ft].max(0),'body',uB.min(0),uB.max(0))
nb=len(B['V']);V=np.r_[B['V'],Q['V']];F=np.r_[B['F'],Q['F']+nb];nrb=len(B['vmap']);rF=np.r_[B['rF'],Q['rF']+nrb];vm=np.r_[B['vmap'],Q['vmap']+nb];uv=np.r_[uB,uQ];nn_=len(V);V=np.r_[V,h['V']];rF=np.r_[rF,hrF+len(vm)];vm=np.r_[vm,h['vmap']+nn_];uv=np.r_[uv,np.c_[h['uvr'][:,0],(h['uvr'][:,1]-.46)/.48*SP]];Nh=vnormals(v0,f0)[h['u']]
NB=vnormals(B['V'],B['F']);NQ=vnormals(Q['V'],Q['F']);r=Q['ring'];s=NB[r[:,0]]+NQ[r[:,1]];s/=np.linalg.norm(s,axis=1,keepdims=True);NB[r[:,0]]=s;NQ[r[:,1]]=s;N=np.r_[NB,NQ,Nh]
# occlusion: body from the full figure, feet from their own shape
AO0=np.load(O+'aobare.npy');bt,bb,_=closest(v0,f0,B['V'],k=8);aoB=(AO0[f0[bt]]*bb).sum(1);tm=trimesh.Trimesh(Q['V'],Q['F'],process=False);rng=np.random.default_rng(3);d=rng.normal(size=(160,3));d/=np.linalg.norm(d,axis=1,keepdims=True);o=np.zeros(len(NQ));w=np.zeros(len(NQ))
for k in d:
    D=np.where(((NQ@k)<0)[:,None],-k,k);c=np.abs(NQ@k);hit=np.zeros(len(NQ),bool);l,ri,_=tm.ray.intersects_location(Q['V']+NQ*.03,D,multiple_hits=False);hit[ri]=np.linalg.norm(l-Q['V'][ri],axis=1)<6;o+=c*~hit;w+=c
aoQ=o/w;A=adjm(Q['F'],len(NQ));Wq=sp.diags(1/np.asarray(A.sum(1)).ravel())@A;aoQ=.5*aoQ+.5*(Wq@aoQ);aoQ=aoQ*sst(0,1,1)+0;ao=np.r_[aoB,aoQ]
yy=Q['V'][:,1];k=sst(6,10.5,yy);bt,bb,_=closest(v0,f0,Q['V0'],k=8);aoQ=aoQ*(1-k)+k*(AO0[f0[bt]]*bb).sum(1);ao=np.r_[aoB,aoQ,AO0[h['u']]]
UV=uv*[W_,H_];t,b,_=raster(np.c_[UV,np.zeros(len(UV))],rF,W_,H_);M=t>=0;T=vm[rF[t[M]]];Bc=b[M].astype(np.float64);I=lambda a:np.einsum('nk...,nk->n...',a[T],Bc);P=I(V);NN=I(N);NN/=np.linalg.norm(NN,axis=1,keepdims=True);fao=I(ao);Np=len(P);print('texels',Np)
x,y,z=P.T;ax=np.abs(x);nz=lambda f,o=4,s=0:fbm(P,f,o,s);foot=sst(11,8,y);sole=foot*sst(.25,.75,-NN[:,1])*sst(3.,1.2,y);front=sst(-.2,.35,NN[:,2])
E=lambda c,r:np.exp(-(((np.c_[ax,y,z]-np.array(c))/np.array(r))**2).sum(1))
mid=nz(2.4,3,2);fine=nz(10,3,3);mott=nz(.7,3,1);z0=np.zeros(Np)
# --- toe nails
nail=z0.copy();lun=z0.copy();nailH=z0.copy();cut=z0.copy();crease=z0.copy();tipm=z0.copy()
for (cx,cy,cz,wd,ln_) in((17.36,1.95,12.55,.72,1.25),(19.42,1.58,12.75,.44,.78),(20.90,1.5,12.05,.41,.70),(22.17,1.40,10.95,.38,.64),(23.38,1.32,9.45,.34,.52)):
    i=np.argmin(((np.c_[np.abs(V[nb:nn_,0]),V[nb:nn_,1:]]-[cx,cy+.2,cz])**2).sum(1));c=np.array([abs(V[nb+i,0]),V[nb+i,1],V[nb+i,2]]);n_=N[nb+i]*[np.sign(V[nb+i,0]),1,1]
    fwd=np.array([(cx-20)*0-.02,0,1.]);fwd-=n_*(fwd@n_);fwd/=np.linalg.norm(fwd);sd=np.cross(n_,fwd);r_=np.c_[ax,y,z]-c;a=(r_@fwd)/ln_*2;s_=(r_@sd)/wd;up=(NN*np.c_[np.sign(x),z0+1,z0+1])@n_;near=(np.linalg.norm(r_,axis=1)<2.2)
    m=near*sst(1.03,.9,np.abs(s_)+.12*sst(-.5,-1,a)*np.abs(s_))*sst(-1.02,-.9,a-.35*np.abs(s_)**3)*sst(1.05,.92,a+.25*np.abs(s_)**2.5)*sst(.15,.45,up);nail=np.maximum(nail,m);lun=np.maximum(lun,m*sst(-.45,-.8,a)*.7);nailH=np.maximum(nailH,m*sst(.70,.86,a))
    cut=np.maximum(cut,near*sst(.1,.4,up)*np.maximum(np.exp(-((np.abs(s_)-1.05)/.13)**2)*(np.abs(a)<1),np.exp(-((a+1.05)/.10)**2)*(np.abs(s_)<1)));tipm=np.maximum(tipm,near*sst(1.6,.4,np.linalg.norm(r_,axis=1)))
kn=E((17.35,2.6,10.9),(1.,.6,.5))+E((19.45,2.5,10.8),(.6,.5,.4))+E((21,2.3,10.1),(.6,.5,.4))+E((22.3,2.1,9.1),(.55,.5,.4));crease+=clip(kn)*np.exp(-((((z+.12*nz(2,2,92))/.17+.5)%1-.5)**2)/.03)*.6
# --- landmarks: knee caps, backs of the knees, navel, spine, chest
kj=rest['l_lowleg'];hp=rest['l_upleg'];knee=np.exp(-(((ax-abs(kj[0]))/5.)**2+((y-kj[1])/6)**2))*sst(.0,.5,NN[:,2]);kback=np.exp(-(((ax-abs(kj[0]))/5)**2+((y-kj[1])/4)**2))*sst(.0,.5,-NN[:,2]);print('knee',kj)
crease+=.45*kback*np.exp(-((((y+.25*nz(.8,2,93))/2.4+.5)%1-.5)**2)/.0025)+.35*knee*np.exp(-((((y+.35*nz(.7,2,94))/.9+.5)%1-.5)**2)/.012)
NY=104.2;navr=np.hypot(x/.62,(y-NY)/.80)*1.;nav=sst(1.25,.35,navr)*(z>0)*(NN[:,2]>.3);navrim=np.exp(-((navr-1.5)/.45)**2)*(z>0)*(NN[:,2]>.3)
ank=E((abs(rest['l_foot'][0])+4,7.6,-6.5),(1.6,1.6,1.8))+E((abs(rest['l_foot'][0])-4,8.4,-5.2),(1.6,1.6,1.8));heel=foot*sst(-9,-11,z)
spine=np.exp(-(x/1.1)**2)*sst(.2,.6,-NN[:,2])*sst(92,98,y)*sst(142,136,y);alba=np.exp(-(x/.8)**2)*sst(.3,.6,NN[:,2])*sst(NY+1.5,NY+5,y)*sst(124,118,y)
ch=sst(.1,.5,NN[:,2]);apx=v0[(np.abs(v0[:,0]-9.8)<1.8)&(np.abs(v0[:,1]-124.5)<2.2)&(v0[:,2]>0)];ap=apx[np.argmax(apx[:,2])];print('chest point',ap);rd=np.linalg.norm(np.c_[ax,y,z]-np.array([10.4,125.0,ap[2]]),axis=1)*(1+.05*nz(1.5,2,97));are=sst(1.55,.45,rd)*ch;nip=sst(.45,.12,rd)*ch
# veins on the feet and calves
q=np.c_[ax*.6,y*.35,z*.35]+.2*nz(.3,2,99)[:,None];vein=np.exp(-(np.abs(fbm(q,.8,2,100))/.040)**2)*(foot*(1-sole)*sst(10.5,8,z)*.8+.18*sst(60,30,y)*(1-foot)*sst(0,-.4,NN[:,2]))
bl=.36+.13*mott+.10*mid+.08*fine+.04*clip(knee)+.13*clip(kn)+.26*sole+.24*tipm*foot+.24*heel+.10*clip(ank)+.10*nav-.04*vein+.05*kback+.12*foot*(1-sole)*.3
me=.47+.06*mott+.07*mid+.05*fine+.04*nz(26,2,14)+.05*clip(knee)+.10*clip(kn)-.20*sole+.08*clip(ank)+.10*crease+.10*nav+.03*spine-.06*sst(100,60,y)*(1-clip(knee))*0
bl=bl*(1-nail)+nail*(.55-.22*lun-.42*nailH);me=me*(1-nail)+nail*(.20-.08*nailH)
wf=worley(P,1.7,31);fr=clip(1-wf[:,0]/(.08+.16*wf[:,2]))**.7*(wf[:,2]>.6);wm=worley(P,.11,77);mole=sst(1.0,.55,wm[:,0]/.11/(.10+.12*wm[:,2])*.11*9)*(wm[:,2]>.35);sh=sst(110,140,y)
ro=.70+.05*fine-.03*sole+.05*clip(knee)-.02*mid+.06*heel;ro=ro*(1-nail)+nail*.32
c1=worley(P,10,43);c2=worley(P,18,44);cell=c1[:,1]-c1[:,0];ce2=c2[:,1]-c2[:,0]
H=(.0075*np.minimum(cell,.35)/.35+.0045*np.minimum(ce2,.3)/.3)*(1-.5*sole)*(1+.6*clip(knee))-.030*crease+.009*vein+.004*nz(1.6,3,46)-.42*nav+.05*navrim-.14*spine-.055*alba+.035*are*(1+.3*nz(6,2,98))+.10*nip
H+=.0022*sole*np.sin(2*np.pi*(P@np.array([9,14,11.])+2.2*nz(.9,2,60)));H=H*(1-nail)+nail*.03-.030*cut*(1-nail)
def grad(g_,dt=np.float32):
    g=np.zeros((H_,W_),dt);g[M]=g_;k=(~M).astype(np.uint8);d,lab=cv2.distanceTransformWithLabels(k,cv2.DIST_L2,3,labelType=cv2.DIST_LABEL_PIXEL);f=np.zeros(lab.max()+1,dt);f[lab[M]]=g[M];return f[lab]
# --- match the low frequencies of the neighbours along the joins
rd_=lambda n:cv2.imread('/home/claude/site/data/'+n)[...,::-1].astype(np.float32)/255
ha=cv2.blur(rd_('head_a.jpg'),(41,41));hn=cv2.blur(rd_('head_n.jpg'),(41,41));aa=cv2.blur(rd_('arm_a.jpg'),(31,31));an=cv2.blur(rd_('arm_n.jpg'),(31,31))
smp=lambda im,u_:im[np.clip((u_[:,1]%1*im.shape[0]).astype(int),0,im.shape[0]-1),np.clip((u_[:,0]%1*im.shape[1]).astype(int),0,im.shape[1]-1)]
hv={int(v):k for k,v in enumerate(h['vmap'])};
import struct,json
def unpackpy(p):
    b=open(p,'rb').read();b=__import__('gzip').decompress(b) if b[:2]==b'\x1f\x8b' else b;n=struct.unpack('<I',b[:4])[0];H0=json.loads(b[4:4+n]);tt=dict(f32='f4',i16='i2',u16='u2',i32='i4',u32='u4',u8='u1',i8='i1');return {k:np.frombuffer(b,tt[a[0]],a[2],4+n+a[1]).reshape(a[3]) for k,a in H0['arrays'].items()}
ab=unpackpy('/home/claude/site/data/arms.bin');av={int(v):k for k,v in enumerate(ab['vmap'])}
ar=B['armr'];_s=np.nonzero((h['uvr'][:,1]>.455)&(h['uvr'][:,1]<.492))[0];hu=h['uvr'][_s];au=(ab['uv']/65535.)[[av[int(i)] for i in ar[:,0]]]
hA,hN=smp(ha,hu*2),smp(hn,hu*2);aA,aN=smp(aa,au),smp(an,au);tgt=np.r_[np.c_[hA,hN[:,2]],np.c_[.47+(aA[:,0]-.47)*1.5/1.9,.42+((aA[:,1]-.40)*1.25)/1.2,aA[:,2]+.07,np.interp(aN[:,2]*.55+.45,[.15,1],[.02,.42])*0+aN[:,2]]];pts=np.r_[h['V'][h['vmap'][_s]],B['V'][ar[:,1]]];print('ring head',hA.mean(0),'arm',aA.mean(0))
tk=cKDTree(P[::7]);own=np.c_[me,bl,ro,fao][::7];_,ii=tk.query(pts,k=160);mine=own[ii].mean(1);df=tgt-mine;print('join offsets',np.abs(df).mean(0));tr=cKDTree(pts);dd,ii=tr.query(P[y>110],k=24);ww=1/(dd+.25)**2;ww/=ww.sum(1,keepdims=True);of=(df[ii]*ww[...,None]).sum(1)*sst(22,0,dd[:,0])[:,None];q_=np.nonzero(y>110)[0]
for k,a in enumerate((me,bl,ro,fao)):a[q_]+=of[:,k]*(1 if k<2 else 0)
Pi=np.stack([grad(P[:,k]) for k in range(3)],2);du=np.linalg.norm((np.roll(Pi,-1,1)-np.roll(Pi,1,1))/2,axis=2);dv=np.linalg.norm((np.roll(Pi,-1,0)-np.roll(Pi,1,0))/2,axis=2);du=cv2.blur(np.clip(du,.01,.14),(9,9));dv=cv2.blur(np.clip(dv,.01,.14),(9,9));print('texel cm',np.median(du),np.median(dv))
g=grad(H);gx=(np.roll(g,-1,1)-np.roll(g,1,1))/2/du;gy=(np.roll(g,-1,0)-np.roll(g,1,0))/2/dv;e=np.clip((cv2.distanceTransform(M.astype(np.uint8),cv2.DIST_L2,3)-1)/2,0,1);k=1/np.sqrt(1+gx*gx+gy*gy)
def img(ch,name,q):
    im=np.stack([np.clip(np.round(c*255),0,255).astype(np.uint8) for c in ch],2);p='/home/claude/site/data/'+name;cv2.imwrite(p,im[...,::-1],[1,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]);print(name,os.path.getsize(p)//1024,'KB')
# body hair: shins, thighs, chest, a line below the navel
hd=clip(.75*sst(78,60,y)*sst(9,15,y)*(1-.6*kback)+.42*np.exp(-(((ax-5)/5.5)**2+((y-126)/4.5)**2))*ch*sst(136,131,y)+.6*np.exp(-(x/1.1)**2)*sst(NY+1,NY-2,y)*ch+.12*foot*(1-sole)*sst(6,9,z)*sst(12,10,z));HM=grad(hd);hs=np.zeros((H_,W_),np.float32);rg=np.random.default_rng(5);Y,X=np.nonzero((HM>.05)&M)
for i in rg.choice(len(X),70000):
    a,b_=Y[i],X[i]
    if rg.random()>HM[a,b_]:continue
    L_=rg.uniform(7,20);an_=np.pi/2+rg.normal(0,.35);pt=np.array([[b_+np.cos(an_+q*.4)*L_*q,a+np.sin(an_+q*.4)*L_*q] for q in np.linspace(0,1,4)]);cv2.polylines(hs,[np.int32(pt*16)],False,float(rg.uniform(.35,.9)),1,cv2.LINE_AA,4)
cav=fao*(1-.35*cut)*(1-.2*crease)*(1-.55*nav)
img([grad(clip(me)),grad(clip(bl)),grad(clip(ro))],'body_a.jpg',86);img([-gx*k*e*.5+.5,-gy*k*e*.5+.5,grad(clip(cav))],'body_n.jpg',87);img([hs,grad(clip(.40*fr*(.3+.7*sh)*sst(140,134,y)+mole*sst(140,136,y))),np.maximum(grad(nail),grad(clip(are)))],'body_c.jpg',84)
pickle.dump(dict(uB=uB,uQ=uQ,aoB=aoB,aoQ=aoQ),open(O+'bodyuv.pkl','wb'))
cv2.imwrite(O+'t.jpg',np.vstack([cv2.resize(cv2.imread('/home/claude/site/data/body_%s.jpg'%c),(1100,733),interpolation=cv2.INTER_AREA) for c in 'anc']))
