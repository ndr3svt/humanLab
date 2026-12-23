# reference output from Meta's own PyTorch MHR for 20 random poses
import sys;sys.path.insert(0,'/home/claude/mhr_repo/MHR')
import importlib,types,torch,numpy as np
from meshlib import *
pk=types.ModuleType('mhr');pk.__path__=['/home/claude/mhr_repo/MHR/mhr'];sys.modules['mhr']=pk
torch.manual_seed(0)
_model=importlib.import_module('mhr._model')
os.makedirs('/home/claude/dl/flat',exist_ok=True)
for a,b in(('common/rig.npz','rig.npz'),('lod1/lod1.npz','lod1.npz')):
    if not os.path.exists('/home/claude/dl/flat/'+b):os.symlink(D+a,'/home/claude/dl/flat/'+b)
m=_model.MHR.from_files('/home/claude/dl/flat',device='cpu',lod=1)
R=rig();rng=np.random.default_rng(7);P=np.zeros((20,204),np.float32)
lo=np.zeros(204);hi=np.zeros(204)
for i,a,b in zip(R['limit_parameter_index'],R['limit_min'],R['limit_max']):
    if i<204:lo[i],hi[i]=a,b
for k in range(20):P[k]=rng.uniform(lo,hi)*rng.uniform(.4,1)
P[:,:3]=rng.uniform(-3,3,(20,3));P[:,3:6]=rng.uniform(-1.5,1.5,(20,3))
I=rng.normal(0,.8,(20,45)).astype(np.float32);E=np.clip(rng.uniform(-1,1,(20,72)),0,1).astype(np.float32)
with torch.no_grad():V,S=m(torch.from_numpy(I),torch.from_numpy(P),torch.from_numpy(E));V0,_=m(torch.from_numpy(I),torch.from_numpy(P),torch.from_numpy(E),apply_correctives=False)
print('corrective size max cm',float((V-V0).norm(dim=-1).max()))
np.concatenate([P.ravel(),I.ravel(),E.ravel(),V.numpy().ravel(),S.numpy().ravel()]).astype(np.float32).tofile('/home/claude/work/test/ref.f32')
