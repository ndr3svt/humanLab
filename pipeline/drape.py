from garment import *
import time
C=pickle.load(open(O+'cut.pkl','rb'));PO=dict(np.load(O+'poses.npz'));sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
WB=sp.lil_matrix((len(b0),127));
WB=sp.csr_matrix((SW0.ravel().astype(float),(np.repeat(np.arange(len(b0)),8),SI0.ravel())),shape=(len(b0),127))
seq=lambda key,S=26:[k for k in range(S)]
def track(p0,p1,S):  # eased pose path
    return [p0+(p1-p0)*sst(0,1,(i+1)/S) for i in range(S)]
res={}
for name,T,M in(('jeans',C['T2'],C['M2']),('tee',C['T1'],C['M1'])):
    n=M.shape[0];x0=M@b0;A=adjm(T,n);W=sp.diags(1/np.asarray(A.sum(1)).ravel())@A;y=x0[:,1];ax=np.abs(x0[:,0])
    N0=M@n0;N0/=np.linalg.norm(N0,axis=1,keepdims=True)
    arm=np.clip(M@np.maximum(ARM['l'],ARM['r']),0,1)
    if name=='tee':
        off=.40+1.5*np.exp(-((y-104)/11)**2)*(1-arm)+.8*sst(100,88,y)+.35*sst(130,116,y)*(1-arm)+1.0*sst(.45,.9,arm);thick=.45+0*y;ex=['wrist','pinky','ring','middle','index','thumb','lowarm']
        neck=148.6-.36*(x0[:,2]-.4)+1.5*np.clip((np.abs(x0[:,0])-2.5)/4.5,0,1)**1.5-y;pin=.8*(1-sst(1.2,2.6,neck));off=np.where(neck<2.5,np.minimum(off,.22+.09*neck),off)
    else:
        off=.42+.35*sst(97,88,y)+.45*sst(80,60,y)+.85*sst(48,20,y)+1.0*sst(22,8,y);thick=.35+.15*sst(97,90,y);ex=['uparm','lowarm','wrist','pinky','ring','middle','index','thumb'];band=99.2+.04*x0[:,2]-y;pin=.6*(1-sst(3.0,4.5,band));neck=None
    # membrane: smooth, but never closer than the offset -> bridges the hollows
    bad=(SW0*np.isin(SI0,[J[q] for q in JN if any(k in q for k in ex)])).sum(1)>.5;ids=np.nonzero(~bad&(b0[:,1]<152)&((b0[:,1]>7.5) if name=='jeans' else True))[0]
    x=x0+N0*off[:,None];be=np.unique(bedges(T));isb=np.zeros(n,bool);isb[be]=True;tr=cKDTree(b0[ids])
    WI=W.tolil();E_=bedges(T);nb={}
    for a,b in E_:nb.setdefault(a,[]).append(b);nb.setdefault(b,[]).append(a)
    for a,l in nb.items():WI.rows[a]=sorted(l);WI.data[a]=[1/len(l)]*len(l)
    WI=WI.tocsr();fe=isb[:,None]
    for it in range(60):
        x=x+(WI@x-x)*np.where(fe,.25,.6)
        d,k=tr.query(x,k=4);k=ids[k];w=1/(d+.05)**2;w/=w.sum(1,keepdims=True);o=(b0[k]*w[...,None]).sum(1);nn=(n0[k]*w[...,None]).sum(1);nn/=np.linalg.norm(nn,axis=1,keepdims=True);h=((x-o)*nn).sum(1);x=x+nn*np.maximum(off*.96-h,0)[:,None]
    x=np.where(fe,x0+N0*off[:,None]+(x-(x0+N0*off[:,None]))*.5,x)
    if neck is not None:x=np.where((neck<2.2)[:,None],x0+N0*off[:,None],x)
    # skin weights: from the body under the cloth, diffused over the fabric
    w=np.asarray((M@WB).todense())
    op=np.zeros(n);op[be]=1
    for _ in range(14 if name=='tee' else 10):w=.4*w+.6*(W@w)
    si=np.argsort(-w,1)[:,:4];sw=np.take_along_axis(w,si,1);sw/=sw.sum(1,keepdims=True)
    ease=1.012 if name=='tee' else 1.02
    Es,l0,Bq,bl=springs(T,x,ease);
    CR=b0
    if name=='tee':  # the shirt also rests on the jeans
        jr=res['jeans'];jx=jr['M']@b0;jk=np.nonzero(jx[:,1]>80)[0];CR=np.r_[b0,jx[jk]];ids2=np.r_[ids[~((b0[ids,1]<98)&(np.maximum(ARM['l'],ARM['r'])[ids]<.3))],len(b0)+np.arange(len(jk))]
    else:
        sh=pickle.load(open(O+'shoe.pkl','rb'));km=(sh['parts']>=2)&(sh['parts']!=7);sv_=np.vstack([sh['V'][km],sh['V'][km]*[-1,1,1]]);swp=np.array([J[('r'+q[1:]) if q.startswith('l_') else q] for q in JN]);ssi=np.vstack([sh['si'][km],swp[sh['si'][km]]]);ssw=np.vstack([sh['sw'][km]]*2);mm=np.full(len(sh['V']),-1);mm[km]=np.arange(km.sum());fs=mm[sh['F']];fs=fs[(fs>=0).all(1)];sF=np.vstack([fs,fs[:,::-1]+km.sum()]);CR=np.r_[b0,sv_];ids2=np.r_[ids,len(b0)+np.arange(len(sv_))]
    cand,cs=candidates(x0,CR,ids2,8.5)
    L_,Lr=len(Es),None
    outs={};z=np.zeros(204);t0=time.time()
    LBS=lambda X,p:skin(X,si,sw,bonemats(p))[0]
    def go(xs,p0,p1,S=26,hold=50,key='S0'):
        ps=track(p0,p1,S);cols=[]
        for p in ps:
            Y=body_pose(p);Ny=vnormals(Y,f0)
            if name=='tee':
                q=min(1,len(cols)/20);tgt=jr['un'].get(key,jr['un']['S0']);jy=skin(jr['un']['S0']*(1-q)+tgt*q if key!='S0' else jr['un']['S0'],jr['si'],jr['sw'],bonemats(p))[0];jn=vnormals(jy,jr['T']);Y=np.r_[Y,jy[jk]];Ny=np.r_[Ny,jn[jk]]
            if name=='jeans':
                sy=skin(sv_,ssi,ssw,bonemats(p))[0];Y=np.r_[Y,sy];Ny=np.r_[Ny,vnormals(sy,sF)]
            cols.append((Y,Ny))
        Q=np.stack([LBS(x,p) for p in ps]);return run(xs,T,l0,Es,Bq,bl,cols,cand,cs,thick,pin,Q,hold=hold,kb=.28 if name=='tee' else .35,fric=.30 if name=='tee' else .4,grav=130)
    s0=go(x,z,PO['S0'],40,80);outs['S0']=s0;print(name,'S0',time.time()-t0)
    for k in ('A','B','D','E','F','G','H'):
        if name=='jeans' and k in 'ABH':continue
        outs[k]=go(s0,PO['S0'],PO[k],30,45,k)
    print(name,'all sims',time.time()-t0,'nan' if any(np.isnan(v).any() for v in outs.values()) else 'finite')
    un={}
    for k,X in outs.items():
        A_=skin(X,si,sw,bonemats(PO[k]))[1];un[k]=np.linalg.solve(A_[:,:,:3],(X-A_[:,:,3])[...,None])[...,0]
        e=np.linalg.norm(X[Es[:,0]]-X[Es[:,1]],axis=1)/l0;print('  strain',k,np.percentile(e,[5,50,95]).round(3))
    res[name]=dict(un=un,T=T,M=M,x=x,si=si,sw=sw,outs=outs,W=W,WI=WI,isb=isb)
pickle.dump(res,open(O+'drape.pkl','wb'))
def pic(k,yaw,c,h,W_=300,H_=430):
    Y=body_pose(PO[k]);V=[Y];Fs=[f0];cl=[np.tile([150,165,205.],(len(Y),1))];o=len(Y)
    for nm,cc in(('jeans',[130,95,70.]),('tee',[215,215,215.])):
        r=res[nm];kk=k if k in r['outs'] else 'S0';X=r['outs'][kk];V.append(X);Fs.append(r['T']+o);cl.append(np.tile(cc,(len(X),1)));o+=len(X)
    V=np.vstack(V);return view(V,np.vstack(Fs),yaw,(0,c+V[:,1].min(),2),h,W_,H_,col=np.vstack(cl))
rows=[np.hstack([pic('S0',a,88,190) for a in(0,45,90,180)]+[pic(k,35,88,190) for k in 'AB']),np.hstack([pic(k,40,75,170) for k in 'DEFGH']+[pic('D',95,75,170)])]
cv2.imwrite(O+'drape.jpg',np.vstack(rows))
