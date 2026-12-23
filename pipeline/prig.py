import sys,types,importlib,torch,numpy as np
from meshlib import *
if 'mhr' not in sys.modules:
    pk=types.ModuleType('mhr');pk.__path__=['/home/claude/mhr_repo/MHR/mhr'];sys.path.insert(0,'/home/claude/mhr_repo/MHR');sys.modules['mhr']=pk
_tr=importlib.import_module('mhr._torch_rig');torch.set_num_threads(2)
R=rig();JN=[str(x) for x in R['joint_names']];J={n:i for i,n in enumerate(JN)};PN=[str(x) for x in R['parameter_names']][:204];P={n:i for i,n in enumerate(PN)}
PT=torch.from_numpy(R['parameter_transform'][:,:204].copy()).double()
sk=_tr._Skeleton(torch.from_numpy(R['joint_offsets']).double(),torch.from_numpy(R['joint_prerotations']).double(),torch.from_numpy(R['joint_parents']),torch.from_numpy(R['fk_indices']),[int(v) for v in R['fk_sizes']],JN)
IB=torch.from_numpy(R['inverse_bind_pose']).double()
LO=np.full(204,-1e3);HI=np.full(204,1e3)
for i,a,b in zip(R['limit_parameter_index'],R['limit_min'],R['limit_max']):
    if i<204:LO[i],HI[i]=a,b
def fk(p):  # (N,204) -> state (N,127,8)
    p=torch.as_tensor(p,dtype=torch.float64);p=p[None] if p.ndim==1 else p;return sk(p@PT.T)
def bonemats(p):
    s=_tr._state_multiply(fk(p),IB)[0].detach().numpy();from scipy.spatial.transform import Rotation as Ro
    M=np.zeros((127,3,4));M[:,:,:3]=Ro.from_quat(s[:,3:7]).as_matrix()*s[:,7:,None];M[:,:,3]=s[:,:3];return M
def activ(p):
    jp=(PT@torch.as_tensor(p,dtype=torch.float64)).numpy().reshape(127,7)[2:,3:6];c,s=np.cos(jp),np.sin(jp);cx,cy,cz=c.T;sx,sy,sz=s.T
    f=np.stack([cy*cz-1,cy*sz,-sy,-cx*sz+sx*sy*cz,cx*cz+sx*sy*sz-1,sx*cy],1).ravel()
    i=R['0.sparse_indices'];o=np.zeros(3000);np.add.at(o,i[0],R['0.sparse_weight']*f[i[1]]);return np.maximum(o,0)
BODY=[P[n] for n in PN[:68] if 'flexible' not in n]
def solve(tpos=None,dirs=None,x0=None,it=200,free=None,w0=2e-3):
    """tpos {joint:xyz}, dirs {(a,b):unit direction} -> parameters within limits"""
    p0=np.zeros(204) if x0 is None else x0.copy();idx=np.array(free if free is not None else [i for i in BODY if LO[i]<HI[i]-1e-3 or i<6])
    x=torch.zeros(len(idx),dtype=torch.float64,requires_grad=True);base=torch.from_numpy(p0);lo,hi=torch.from_numpy(LO[idx]),torch.from_numpy(HI[idx])
    o=torch.optim.LBFGS([x],max_iter=it,line_search_fn='strong_wolfe',history_size=30)
    def f():
        o.zero_grad();p=base.clone();q=base[idx]+x;p=p.index_copy(0,torch.from_numpy(idx),q);s=fk(p)[0,:,:3];L=0
        for k,v in (tpos or {}).items():L=L+((s[J[k]]-torch.tensor(v,dtype=torch.float64))**2).sum()*.05
        for (a,b),v in (dirs or {}).items():
            d=s[J[b]]-s[J[a]];d=d/d.norm();v=torch.tensor(v,dtype=torch.float64);v=v/v.norm();L=L+((d-v)**2).sum()*20
        L=L+w0*(x[idx>=0]**2).sum()+30*(torch.relu(lo-q)**2+torch.relu(q-hi)**2).sum();L.backward();return L
    l=o.step(f);p=p0.copy();p[idx]=np.clip((base[idx]+x).detach().numpy(),LO[idx],HI[idx]);return p
CLS=1.
def arms(dl,dr,fl=None,fr=None,**k):
    free=[P[s+n] for s in 'lr' for n in ('_uparm_twist','_uparm_ry','_uparm_rz','_elbow_bend','_clavicle_ry','_clavicle_rz')]
    lift=max(0.,dl[1]/np.linalg.norm(dl)+.75);k.setdefault('x0',np.zeros(204));k['x0']=k['x0'].copy()
    free=[i for i in free if 'clavicle' not in PN[i]]
    for s in 'lr':k['x0'][P[s+'_clavicle_ry']]=CLS*.28*lift
    d={('l_uparm','l_lowarm'):dl,('r_uparm','r_lowarm'):dr}
    if fl is not None:d[('l_lowarm','l_wrist')]=fl;d[('r_lowarm','r_wrist')]=fr
    return solve(dirs=d,free=free,**k)
DEFC=np.zeros(45)
for k,w in {0:-1.2,1:-1.1,2:-.6,3:-.4,20:-.3,24:-1.4,25:-.9,21:-.6,28:.9,35:.9,31:.7}.items():DEFC[k]=w
def skin(V,si,sw,M):
    A=np.einsum('nk,nkij->nij',sw,M[si]);return np.einsum('nij,nj->ni',A[:,:,:3],V)+A[:,:,3],A
