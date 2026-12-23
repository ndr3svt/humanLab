from prig import *
from bvh import load
from scipy.ndimage import gaussian_filter1d as gf
D_='/home/claude/cmu/repo/data/';T64=lambda a:torch.as_tensor(np.asarray(a),dtype=torch.float64)
REST=fk(np.zeros(204))[0].numpy();rp=REST[:,:3]
POSE=[P[n] for n in PN[:68] if LO[P[n]]<HI[P[n]]-1e-3 or P[n]<6];lo,hi=T64(LO[POSE]),T64(HI[POSE]);S0p=np.load(O+'poses.npz')['S0']
IBR=torch.from_numpy(R['inverse_bind_pose'][:,3:7]).double()
def qrot(q,v):return _tr._rotate_vector(q,v.expand(*q.shape[:-1],3))
def retarget(name,t0,t1,fps=30,it=160,contact=True,sm=1.,verbose=True):
    n,X,G=load(D_+name+'.bvh');Jc={a:i for i,a in enumerate(n)};Xt=X[0];Gt=[g[0] if g is not None else None for g in G]
    leg=sum(np.linalg.norm(Xt[Jc[a]]-Xt[Jc[b]]) for a,b in(('LeftUpLeg','LeftLeg'),('LeftLeg','LeftFoot')));s=83.7/leg
    a,b=1+int(t0*120),min(len(X),1+int(t1*120));idx=np.arange(a,b,120//fps);N=len(idx)
    from scipy.spatial.transform import Rotation as Ro
    def Dl(j):  # world delta from the T-pose, lightly filtered
        g=(G[Jc[j]]*Gt[Jc[j]].inv())[max(1,a-12):b+12];q=g.as_quat();q*=np.where(np.cumprod(np.r_[1,np.sign((q[1:]*q[:-1]).sum(1))]),1,1)[:,None] if 0 else 1
        sg=np.cumprod(np.r_[1,np.where((q[1:]*q[:-1]).sum(1)<0,-1,1)]);q=q*sg[:,None];q=gf(q,1.8,axis=0);off=a-max(1,a-12);return Ro.from_quat(q[off+(idx-a)])
    hips=gf(X[:,0]*s,1.5,axis=0)[idx];tgt=[]   # (kind, joint(s), vectors, weight)
    dirs=[];rots=[]
    def d(ja,jb,cj,v,w):dirs.append((J[ja],J[jb],T64(cj.apply(v)),w))
    u=lambda v:np.asarray(v,float)/np.linalg.norm(v)
    for S,c,sg in(('l','Left',1),('r','Right',-1)):
        c_=lambda x:c+x;Tv=lambda p,q:u(Xt[Jc[q]]-Xt[Jc[p]])
        d(S+'_uparm',S+'_lowarm',Dl(c+'Arm'),Tv(c+'Arm',c+'ForeArm'),3.);d(S+'_lowarm',S+'_wrist',Dl(c+'ForeArm'),Tv(c+'ForeArm',c+'Hand'),3.)
        hv=.75*Dl(c+'ForeArm').apply(Tv(c+'ForeArm',c+'Hand'))+.25*Dl(c+'Hand').apply([sg,0,0]);dirs.append((J[S+'_wrist'],J[S+'_middle1'],T64(hv/np.linalg.norm(hv,axis=1,keepdims=True)),1.2))
        av=.7*Dl(c+'ForeArm').apply([0,0,1])+.3*Dl(c+'Hand').apply([0,0,1]);dirs.append((J[S+'_pinky1'],J[S+'_index1'],T64(av/np.linalg.norm(av,axis=1,keepdims=True)),1.0))
        d(S+'_upleg',S+'_lowleg',Dl(c+'UpLeg'),[0,-1,0] if 0 else Tv(c+'UpLeg',c+'Leg')*[.35,1,1],4.);d(S+'_lowleg',S+'_foot',Dl(c+'Leg'),Tv(c+'Leg',c+'Foot')*[.35,1,1],4.)
        fv=Tv(c+'Foot',c+'ToeBase');yw=np.arctan2(fv[0],fv[2])*.6;hf=np.array([np.sin(yw),0,np.cos(yw)]);v=u(rp[J[S+'_ball']]-rp[J[S+'_foot']]);h=np.hypot(v[0],v[2])
        d(S+'_foot',S+'_ball',Dl(c+'Foot'),hf*h+[0,v[1],0],3.)
    for j,c,w in(('root','Hips',4.),('c_spine3','Spine1',2.5),('c_head','Head',2.)):rots.append((J[j],T64((Dl(c)*Ro.from_quat(REST[J[j],3:7])).as_quat()),w))
    # contacts from the source foot: low and slow
    con={}
    for S,c in(('l','Left'),('r','Right')):
        q={}
        for part,cj,hh in(('heel',c+'Foot',None),('toe',c+'ToeBase',None)):
            p=gf(X[:,Jc[cj]]*s,3,axis=0);vel=np.linalg.norm(np.gradient(p,axis=0),axis=1)*120;fl=np.percentile(p[1:,1],4);m=(vel<38)&(p[:,1]<fl+(5.5 if part=='heel' else 4.));m=gf(m.astype(float),4)>.5;q[part]=m[idx]
        con[S]=q
    x=torch.zeros(N,len(POSE),dtype=torch.float64);x0=T64(S0p[POSE])[None].repeat(N,1);x0[:,:3]=T64((hips-[0,0,0]))/10;hipy=np.median(hips[:,1])
    root0=rp[J['root']];x0[:,0]-=root0[0]/10;x0[:,1]-=root0[1]/10;x0[:,2]-=root0[2]/10
    yaw=np.unwrap(np.arctan2(*Dl('Hips').apply([0,0,1.])[:,[0,2]].T));
    # root rotation parameters are euler in the root joint frame: solve them first from the hips target
    base=torch.zeros(N,204,dtype=torch.float64);ix=torch.tensor(POSE)
    x0[:,3:6]=0
    x=x0.clone().requires_grad_(True);W=torch.ones(len(POSE),dtype=torch.float64)
    for q in('spine_twist0','spine_lean0','spine_bend0','spine_twist1','spine_lean1','spine_bend1'):W[POSE.index(P[q])]=2.
    ref=x0.detach().clone();nr=torch.tensor([i for i in range(len(POSE)) if i>5]);cl=[POSE.index(P[q]) for q in PN[:68] if 'clavicle' in q and P[q] in POSE];tw=[POSE.index(P[q]) for q in PN[:68] if ('twist' in q and 'spine' not in q) ]
    hT=T64(hips);cw=[0.];stage=0
    groups={}
    for S in 'lr':
        for part,jn in(('heel',S+'_foot'),('toe',S+'_ball')):
            m=con[S][part];g=[];i=0
            while i<N:
                if m[i]:
                    k=i
                    while k<N and m[k]:k+=1
                    if k-i>=2:g.append((i,k))
                    i=k
                else:i+=1
            groups[(jn,part)]=g
    for stage,(iters,wc,ws) in enumerate(((70,0.,.02),(it,1.,.02))):
        opt=torch.optim.LBFGS([x],max_iter=iters,line_search_fn='strong_wolfe',history_size=20,tolerance_change=1e-7)
        def f():
            opt.zero_grad();p=base.index_copy(1,ix,x);st=fk(p);pos=st[:,:,:3];L=0
            for a_,b_,v,w in dirs:
                e=pos[:,b_]-pos[:,a_];e=e/e.norm(dim=-1,keepdim=True);L=L+w*((e-v)**2).sum()
            for j,q,w in rots:L=L+w*2*(1-((st[:,j,3:7]*q).sum(-1))**2).sum()
            L=L+.004*(((pos[:,J['l_upleg']]+pos[:,J['r_upleg']])/2*T64([1,1,1])-(hT+T64([0,-6.4,.2]) ))**2).sum()*(1 if stage==0 else .35)
            q=x;L=L+30*(torch.relu(lo-q)**2+torch.relu(q-hi)**2)[:,6:].sum()+.004*(((q-ref)*W)[:,6:]**2).sum()+.6*(q[:,cl]**2).sum()*.3+.012*(q[:,tw]**2).sum()
            ac=q[2:]-2*q[1:-1]+q[:-2];L=L+sm*(1.5*(ac[:,6:]**2).sum()+3*(ac[:,3:6]**2).sum()+3*(ac[:,:3]**2).sum())
            if wc:
                for (jn,part),g in groups.items():
                    h0=7.39 if part=='heel' else 2.08
                    for i,k in g:
                        pp=pos[i:k,J[jn]];c=pp.mean(0,keepdim=True);L=L+wc*(.25*((pp[:,[0,2]]-c[:,[0,2]])**2).sum()+.12*((pp[:,1]-h0)**2).sum())
                # nothing below the floor
                for jn,h0 in(('l_foot',7.39),('r_foot',7.39),('l_ball',2.08),('r_ball',2.08)):L=L+.5*(torch.relu(h0-.1-pos[:,J[jn],1])**2).sum()
            L.backward();return L
        l=opt.step(f)
    out=np.zeros((N,204));out[:,POSE]=x.detach().numpy();out[:,POSE[6:]]=np.clip(out[:,POSE[6:]],LO[POSE[6:]],HI[POSE[6:]]);st=fk(out).detach().numpy()
    if verbose:
        dr=[]
        for (jn,part),g in groups.items():
            for i,k in g:pp=st[i:k,J[jn],:3];dr.append(np.linalg.norm((pp-pp.mean(0))[:,[0,2]],axis=1).max())
        err=[float((((st[:,b_,:3]-st[:,a_,:3])/np.linalg.norm(st[:,b_,:3]-st[:,a_,:3],axis=1,keepdims=True))*v.numpy()).sum(1).clip(-1,1).mean()) for a_,b_,v,w in dirs]
        print(name,t0,t1,'frames',N,'loss',round(float(l.detach()),2),'mean angle err deg',np.degrees(np.arccos(err)).round(1).tolist(),'contact drift cm max',round(max(dr),2) if dr else None,'min ball',st[:,J['l_ball'],1].min().round(2))
    return dict(p=out,con=np.stack([con['l']['heel'],con['l']['toe'],con['r']['heel'],con['r']['toe']],1),st=st,fps=fps)
if __name__=='__main__':
    c=retarget('007/07_01',.1,2.6);pickle_=__import__('pickle');pickle_.dump(c,open(O+'walk_raw.pkl','wb'))
    v1,f1=L('v1').astype(float),L('f1');si,sw=L('si1'),L('sw1');b=v1+np.einsum('k,kvd->vd',DEFC,L('sv1')[:45].astype(float));rows=[]
    for yw in(90,0):
        im=[]
        for k in np.linspace(0,len(c['p'])-1,12).astype(int):
            y,_=skin(b,si,sw,bonemats(c['p'][k]));r=c['st'][k,1,:3];im.append(view(y,f1,yw,(r[0],88,r[2]),186,150,280))
        rows.append(np.hstack(im))
    cv2.imwrite(O+'walk.jpg',np.vstack(rows));print(c['con'].astype(int).T)
