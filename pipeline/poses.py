from prig import *
def legs(p,l,r):  # hip flex, knee flex (rad) by direction solving
    free=[P[s+n] for s in 'lr' for n in ('_upleg_ry','_upleg_rz','_upleg_twist','_knee_bend','_foot_bend')]
    d={}
    for s,(h,k,ab) in (('l',l),('r',r)):
        sg=1 if s=='l' else -1;d[(s+'_upleg',s+'_lowleg')]=(sg*ab,-np.cos(h),np.sin(h));d[(s+'_lowleg',s+'_foot')]=(sg*ab*.6,-np.cos(h-k),np.sin(h-k));d[(s+'_foot',s+'_ball')]=(sg*.18,-.38,.93)
    return solve(dirs=d,x0=p,free=free)
dn=lambda s,a=.20,f=.02:(s*a,-1,f)
S0=arms(dn(1,.15),dn(-1,.15),(.06,-1,.24),(-.06,-1,.24));S0=legs(S0,(.03,.05,.085),(.03,.05,.085))
A=arms((1,.10,.05),(-1,.10,.05),(1,.1,.15),(-1,.1,.15));A=legs(A,(.03,.05,.085),(.03,.05,.085))
B=arms((.25,-.05,1),(-.25,-.05,1),(.0,.05,1),(.0,.05,1));B=legs(B,(.03,.05,.085),(.03,.05,.085))
Dp=legs(S0.copy(),(1.5,1.5,.16),(1.5,1.5,.16));E_=legs(S0.copy(),(.62,.30,.08),(.62,.30,.08));F_=legs(S0.copy(),(-.32,.75,.08),(-.32,.75,.08))
G=S0.copy();G[P['spine_bend0']]=.75;G[P['spine_bend1']]=.45
H=S0.copy();H[P['spine_twist0']]=.35;H[P['spine_twist1']]=.45
np.savez(O+'poses.npz',S0=S0,A=A,B=B,D=Dp,E=E_,F=F_,G=G,H=H)
if __name__=='__main__':
    v,f,sv,si,sw=L('v1').astype(float),L('f1'),L('sv1'),L('si1'),L('sw1');rows,vi,dv=sparse_corr();u=np.repeat(np.arange(3000),rows);b=v+np.einsum('k,kvd->vd',DEFC,sv[:45]);im=[]
    for n,p in dict(S0=S0,A=A,B=B,D=Dp,E=E_,F=F_,G=G,H=H).items():
        a=activ(p);x=b.copy();np.add.at(x,vi,dv*a[u][:,None]);y,_=skin(x,si,sw,bonemats(p));im.append(np.hstack([view(y,f,t,(0,y[:,1].min()+88,0),190,210,340) for t in(15,80)]));cv2.putText(im[-1],n,(5,20),0,.6,(0,255,255),1)
    cv2.imwrite(O+'poses.jpg',np.vstack([np.hstack(im[:4]),np.hstack(im[4:])]))
    print({n:round(float(S0[P[n]]),2) for n in PN[:68] if abs(S0[P[n]])>.02})
