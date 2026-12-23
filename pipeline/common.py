import numpy as np,ctypes,cv2,os
D='/home/claude/dl/ex/';O='/home/claude/work/out/';os.makedirs(O,exist_ok=True)
_l=ctypes.CDLL('/home/claude/work/librast.so')
P=lambda a:a.ctypes.data_as(ctypes.c_void_p)
def raster(v,f,W,H):
    v=np.ascontiguousarray(v,np.float32);f=np.ascontiguousarray(f,np.int32)
    t=np.empty((H,W),np.int32);b=np.zeros((H,W,3),np.float32);z=np.empty((H,W),np.float32)
    _l.raster(P(v),P(f),len(f),W,H,P(t),P(b),P(z));return t,b,z
def vnormals(v,f):
    n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);o=np.zeros_like(v)
    for k in range(3):np.add.at(o,f[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
def view(v,f,yaw=0,center=(0,85,0),h=180,W=500,H=900,col=None,pitch=0,wire=False,flat=False):
    a=np.radians(yaw);p=np.radians(pitch);R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]])
    R=np.array([[1,0,0],[0,np.cos(p),-np.sin(p)],[0,np.sin(p),np.cos(p)]])@R
    q=(v-np.array(center))@R.T;s=H/h
    sv=np.stack([W/2+q[:,0]*s,H/2-q[:,1]*s,-q[:,2]],1)
    t,b,z=raster(sv,f,W,H);n=vnormals(v,f)@R.T
    m=t>=0;T=f[t[m]];B=b[m]
    N=(n[T]*B[...,None]).sum(1);N/=np.linalg.norm(N,axis=1,keepdims=True)
    L=np.array([.4,.5,.75]);L/=np.linalg.norm(L)
    s=.18+.8*np.clip(N@L,0,1)+.1*np.clip(-N[:,0],0,1)
    s=np.where(N[:,2]<-.05,.0,s)
    img=np.full((H,W,3),40,np.uint8);c=np.array([200,190,185.]) if col is None else (col[T]*B[...,None]).sum(1)
    img[m]=np.clip(s[:,None]*c,0,255)
    if wire: 
        e=(B.min(1)<.06);k=img[m];k[e]=(k[e]*.5).astype(np.uint8);img[m]=k
    return img
def rig():
    r=np.load(D+'common/rig.npz');return {k:r[k] for k in r.files}
def lod(n,k):
    with np.load(D+f'lod{n}/lod{n}.npz') as z:return z[k]
