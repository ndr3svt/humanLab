from garment import *
import itertools
def loops_of(T):
    nx={a:b for a,b in bedges(T)};out=[]
    while nx:
        s=next(iter(nx));o=[s];c=nx.pop(s)
        while c!=s:o.append(c);c=nx.pop(c)
        out.append(np.array(o))
    return out

def strip(PV,top,Qv,qi,nrm):
    """triangles between two closed loops (indices top into PV, qi into Qv, returned as len(PV)+k), and the order of the second loop"""
    P=PV[top];Q=Qv[qi];k=np.argmin(((Q-P[0])**2).sum(1));qi=np.roll(qi,-k);Q=Qv[qi]
    if ((np.roll(P,-3,0)[0]-P[0])@(np.roll(Q,-3,0)[0]-Q[0]))<0:qi=np.roll(qi[::-1],1);Q=Qv[qi]
    n,m=len(P),len(Q);S=[];N1=len(PV)
    C=np.linalg.norm(P[np.arange(n+1)%n][:,None]-Q[np.arange(m+1)%m][None],axis=2);D=np.full((n+1,m+1),1e18);D[0,0]=0;B=np.zeros((n+1,m+1),int)
    for a in range(n+1):
        for b in range(m+1):
            if a and D[a-1,b]+C[a,b]**2<D[a,b]:D[a,b]=D[a-1,b]+C[a,b]**2;B[a,b]=1
            if b and D[a,b-1]+C[a,b]**2<D[a,b]:D[a,b]=D[a,b-1]+C[a,b]**2;B[a,b]=2
    a,b=n,m
    while a or b:
        if B[a,b]==1:S.append((top[a%n],top[(a-1)%n],N1+b%m));a-=1
        else:S.append((top[a%n],N1+(b-1)%m,N1+b%m));b-=1
    S=np.array(S);VV=np.r_[PV,Q];fn=np.cross(VV[S[:,1]]-VV[S[:,0]],VV[S[:,2]]-VV[S[:,0]])
    if (fn*nrm[[t[0] for t in S]]).sum()<0:S=S[:,::-1]
    return S,qi
def strip_uv(S,cand,UU):
    return np.array([min(itertools.product(*[list(cand[int(v)]) for v in t]),key=lambda c:sum(((UU[c[a]]-UU[c[b]])**2).sum() for a,b in((0,1),(1,2),(2,0)))) for t in S])
def uvcand(F,U,off=0,o2=0,into=None):
    c={} if into is None else into
    for f_,t_ in zip(F.ravel(),U.ravel()):c.setdefault(int(f_)+off,set()).add(int(t_)+o2)
    return c
