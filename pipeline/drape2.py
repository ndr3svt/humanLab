from garment import *
import time
C=pickle.load(open(O+'cut2.pkl','rb'));OLD=pickle.load(open(O+'drape.pkl','rb'));PO=dict(np.load(O+'poses.npz'));sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
WB=sp.lil_matrix((len(b0),127));
WB=sp.csr_matrix((SW0.ravel().astype(float),(np.repeat(np.arange(len(b0)),8),SI0.ravel())),shape=(len(b0),127))
seq=lambda key,S=26:[k for k in range(S)]
def track(p0,p1,S):  # eased pose path
    return [p0+(p1-p0)*sst(0,1,(i+1)/S) for i in range(S)]
import sys as _s
res={}
for name in _s.argv[1:]:
    T,M,KIND,x0=C[name]['T'],C[name]['M'],C[name]['kind'],C[name]['x0'];top=KIND=='top';sk_=KIND in('skirt','dress')
    n=M.shape[0];A=adjm(T,n);W=sp.diags(1/np.asarray(A.sum(1)).ravel())@A;y=x0[:,1];ax=np.abs(x0[:,0])
    N0=M@n0;N0/=np.linalg.norm(N0,axis=1,keepdims=True)
    arm=np.clip(M@np.maximum(ARM['l'],ARM['r']),0,1)
    be0=np.unique(bedges(T));neck=None;N1_=C[name].get('N')
    if N1_ is not None:N0=N1_
    if top or KIND=='dress':
        nk=C[name]['neckf'](x0);ex=['pinky','ring','middle','index','thumb']+([] if name=='sweater' else ['wrist','lowarm']);fatk=1.35 if name=='sweater' else 1.
        off=fatk*(.40+1.5*np.exp(-((y-104)/11)**2)*(1-arm)+.8*sst(100,88,y)+.35*sst(130,116,y)*(1-arm)+(1.0 if name!='tank' else .15)*sst(.45,.9,arm));thick=(.45 if name!='sweater' else .7)+0*y
        if name=='sweater':
            sa=C[name]['arm_s'];off=np.where(arm>.6,.9+.45*sst(10,30,sa)-.95*sst(43,47,sa),off);off=np.where(y<92,np.minimum(off,1.2),off)
        if KIND=='dress':off=np.where(y<112,.45+.25*sst(112,100,y),off);off=np.where(y<98,0,off)
        neck=nk;pin=.8*(1-sst(1.2,2.6,neck))
        if name=='sweater':pin=np.maximum(pin,.75*sst(44.5,47,sa)*(arm>.6))
        if name in('tank','dress'):pin=np.maximum(pin,.5*(1-sst(.8,2.0,C[name]['armf'](x0)))*(y>128))
        off=np.where(neck<2.5,np.minimum(off,.22+.09*neck),off)
    elif KIND=='skirt':
        off=0*y+.25;thick=.4+0*y;ex=['uparm','lowarm','wrist','pinky','ring','middle','index','thumb'];pin=.7*(1-sst(2.5,4.0,C[name]['band']-y))
    else:
        off=.42+.75*sst(97,86,y)+.75*sst(84,66,y);thick=.35+.15*sst(97,90,y);ex=['uparm','lowarm','wrist','pinky','ring','middle','index','thumb'];band=99.2+.04*x0[:,2]-y;pin=.6*(1-sst(3.0,4.5,band))
    # membrane: smooth, but never closer than the offset -> bridges the hollows
    bad=(SW0*np.isin(SI0,[J[q] for q in JN if any(k in q for k in ex)])).sum(1)>.5;ids=np.nonzero(~bad&(b0[:,1]<152)&(b0[:,1]>7.5))[0]
    x=x0+N0*off[:,None];be=np.unique(bedges(T));isb=np.zeros(n,bool);isb[be]=True;tr=cKDTree(b0[ids])
    WI=W.tolil();E_=bedges(T);nb={}
    for a,b in E_:nb.setdefault(a,[]).append(b);nb.setdefault(b,[]).append(a)
    for a,l in nb.items():WI.rows[a]=sorted(l);WI.data[a]=[1/len(l)]*len(l)
    WI=WI.tocsr();fe=isb[:,None]
    for it in range(8 if sk_ else 60):
        x=x+(WI@x-x)*np.where(fe,.25,.6)
        d,k=tr.query(x,k=4);k=ids[k];w=1/(d+.05)**2;w/=w.sum(1,keepdims=True);o=(b0[k]*w[...,None]).sum(1);nn=(n0[k]*w[...,None]).sum(1);nn/=np.linalg.norm(nn,axis=1,keepdims=True);h=((x-o)*nn).sum(1);x=x+nn*np.maximum(off*.96-h,0)[:,None]
    x=np.where(fe,x0+N0*off[:,None]+(x-(x0+N0*off[:,None]))*.5,x)
    if neck is not None:x=np.where((neck<2.2)[:,None],x0+N0*off[:,None],x)
    # skin weights: from the body under the cloth, diffused over the fabric
    w=np.asarray((M@WB).todense())
    if sk_:
        for s_ in 'lr':   # thighs only: helper, knee and shin joints are folded into the hip joint
            for q in JN:
                if q.startswith(s_+'_') and q!=s_+'_upleg' and any(k in q for k in('upleg','lowleg','foot','talo','sub','knee')):w[:,J[s_+'_upleg']]+=w[:,J[q]];w[:,J[q]]=0
        mw=w.reshape(n,-1).copy()
        for a_,b_ in((J['l_'+q[2:]],J['r_'+q[2:]]) for q in JN if q.startswith('l_') and ('l_'+q[2:]) in J and any(k in q for k in('upleg','lowleg'))):
            t_=mw[:,a_]+mw[:,b_];g_=sst(-11,11,x0[:,0]);low=sst(97,84,y);w[:,a_]=mw[:,a_]*(1-low)+low*t_*g_;w[:,b_]=mw[:,b_]*(1-low)+low*t_*(1-g_)
    op=np.zeros(n);op[be]=1
    for _ in range(14 if top or sk_ else 10):w=.4*w+.6*(W@w)
    si=np.argsort(-w,1)[:,:4];sw=np.take_along_axis(w,si,1);sw/=sw.sum(1,keepdims=True)
    ease=(np.where((M@np.maximum(ARM['l'],ARM['r']))>9,1,1.012).mean() if top else 1.015)
    Es,l0,Bq,bl=springs(T,x,ease);
    CR=b0
    if top:  # it also rests on the jeans
        jr=OLD['jeans'];jx=jr['M']@b0;jk=np.nonzero(jx[:,1]>80)[0];CR=np.r_[b0,jx[jk]];ids2=np.r_[ids[~((b0[ids,1]<98)&(np.maximum(ARM['l'],ARM['r'])[ids]<.3))],len(b0)+np.arange(len(jk))]
    else:ids2=ids
    cand,cs=candidates(x if sk_ else x0,CR,ids2,15. if sk_ else 8.5)
    L_,Lr=len(Es),None
    outs={};z=np.zeros(204);t0=time.time()
    LBS=lambda X,p:skin(X,si,sw,bonemats(p))[0]
    def go(xs,p0,p1,S=26,hold=50,key='S0'):
        ps=track(p0,p1,S);cols=[]
        for p in ps:
            Y=body_pose(p);Ny=vnormals(Y,f0)
            if top:
                q=min(1,len(cols)/20);tgt=jr['un'].get(key,jr['un']['S0']);jy=skin(jr['un']['S0']*(1-q)+tgt*q if key!='S0' else jr['un']['S0'],jr['si'],jr['sw'],bonemats(p))[0];jn=vnormals(jy,jr['T']);Y=np.r_[Y,jy[jk]];Ny=np.r_[Ny,jn[jk]]
            cols.append((Y,Ny))
        Q=np.stack([LBS(x,p) for p in ps]);return run(xs,T,l0,Es,Bq,bl,cols,cand,cs,thick,pin,Q,hold=hold,kb=.55 if name=='sweater' else .20 if sk_ else .28 if top else .35,fric=.30 if top else .15 if sk_ else .4,grav=130)
    s0=go(x,z,PO['S0'],40,80);outs['S0']=s0;print(name,'S0',time.time()-t0)
    for k in ('A','B','D','E','F','G','H'):
        if KIND in('pants','skirt') and k in 'ABH':continue
        outs[k]=go(s0,PO['S0'],PO[k],30,45,k)
    print(name,'all sims',time.time()-t0,'nan' if any(np.isnan(v).any() for v in outs.values()) else 'finite')
    un={}
    for k,X in outs.items():
        A_=skin(X,si,sw,bonemats(PO[k]))[1];un[k]=np.linalg.solve(A_[:,:,:3],(X-A_[:,:,3])[...,None])[...,0]
        e=np.linalg.norm(X[Es[:,0]]-X[Es[:,1]],axis=1)/l0;print('  strain',k,np.percentile(e,[5,50,95]).round(3))
    res[name]=dict(un=un,T=T,M=M,x=x,si=si,sw=sw,outs=outs,W=W,WI=WI,isb=isb)
    pickle.dump(res[name],open(O+'drape_%s.pkl'%name,'wb'))
def pic(nm,k,yaw,c,h,W_=300,H_=430):
    Y=body_pose(PO[k]);r=res[nm];kk=k if k in r['outs'] else 'S0';X=r['outs'][kk];V=np.vstack([Y,X]);return view(V,np.vstack([f0,r['T']+len(Y)]),yaw,(0,c+V[:,1].min(),2),h,W_,H_,col=np.vstack([np.tile([150,165,205.],(len(Y),1)),np.tile([215,200,120.],(len(X),1))]))
for nm in res:
    cv2.imwrite(O+'drape_%s.jpg'%nm,np.vstack([np.hstack([pic(nm,'S0',a,88,190) for a in(0,45,90,180)]+[pic(nm,k,35,88,190) for k in 'AB']),np.hstack([pic(nm,k,40,75,170) for k in 'DEFGH']+[pic(nm,'D',95,75,170)])]))
