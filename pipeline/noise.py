import numpy as np
from numba import njit,prange
@njit(inline='always')
def h3(x,y,z,s):
    n=(x*374761393+y*668265263+z*2147483647+s*1274126177)&0xffffffff
    n=((n^(n>>13))*1274126177)&0xffffffff;n^=n>>16;return n
@njit(inline='always')
def r01(n,k):
    n=((n+k*2654435761)&0xffffffff);n=((n^(n>>15))*2246822519)&0xffffffff;n=((n^(n>>13))*3266489917)&0xffffffff;return ((n^(n>>16))&0xffffff)/16777216.0
@njit(parallel=True,fastmath=True)
def vnoise(P,f,seed):
    N=len(P);o=np.zeros(N,np.float32)
    for i in prange(N):
        x=P[i,0]*f;y=P[i,1]*f;z=P[i,2]*f;X=int(np.floor(x));Y=int(np.floor(y));Z=int(np.floor(z));x-=X;y-=Y;z-=Z
        u=x*x*x*(x*(x*6-15)+10);v=y*y*y*(y*(y*6-15)+10);w=z*z*z*(z*(z*6-15)+10);s=0.
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    n=h3(X+a,Y+b,Z+c,seed);gx=r01(n,1)*2-1;gy=r01(n,2)*2-1;gz=r01(n,3)*2-1
                    s+=(gx*(x-a)+gy*(y-b)+gz*(z-c))*(u if a else 1-u)*(v if b else 1-v)*(w if c else 1-w)
        o[i]=s*1.5
    return o
def fbm(P,f,oct=4,seed=0,g=.5):
    o=np.zeros(len(P),np.float32);a=1.;t=0
    for k in range(oct):o+=a*vnoise(P,f*2**k,seed+k*17);t+=a;a*=g
    return o/t
@njit(parallel=True,fastmath=True)
def worley(P,f,seed,jit=.9):
    """returns F1, F2, id-random of the nearest cell"""
    N=len(P);F=np.zeros((N,3),np.float32)
    for i in prange(N):
        x=P[i,0]*f;y=P[i,1]*f;z=P[i,2]*f;X=int(np.floor(x));Y=int(np.floor(y));Z=int(np.floor(z));d1=9.;d2=9.;id=0.
        for a in range(-1,2):
            for b in range(-1,2):
                for c in range(-1,2):
                    n=h3(X+a,Y+b,Z+c,seed);dx=X+a+.5+jit*(r01(n,1)-.5)-x;dy=Y+b+.5+jit*(r01(n,2)-.5)-y;dz=Z+c+.5+jit*(r01(n,3)-.5)-z
                    d=dx*dx+dy*dy+dz*dz
                    if d<d1:d2=d1;d1=d;id=r01(n,4)
                    elif d<d2:d2=d
        F[i,0]=np.sqrt(d1);F[i,1]=np.sqrt(d2);F[i,2]=id
    return F
