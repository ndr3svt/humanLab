# occlusion of the undressed body in the relaxed stance
from garment import *
import trimesh,embreex
PO=dict(np.load(O+'poses.npz'));rng=np.random.default_rng(1);Y=body_pose(PO['S0']);N=vnormals(Y,f0);lo=Y[:,1].min();fl=np.array([[-200,lo,-200],[200,lo,-200],[200,lo,200],[-200,lo,200.]]);m=trimesh.Trimesh(np.r_[Y,fl],np.r_[f0,np.array([[0,2,1],[0,3,2]])+len(Y)],process=False)
d=rng.normal(size=(150,3));d/=np.linalg.norm(d,axis=1,keepdims=True);o=np.zeros(len(Y));w=np.zeros(len(Y))
for k in d:
    D=np.where(((N@k)<0)[:,None],-k,k);c=np.abs(N@k)*(1+.5*D[:,1]);hit=np.zeros(len(Y),bool);l,ri,_=m.ray.intersects_location(Y+N*.2,D,multiple_hits=False);hit[ri]=np.linalg.norm(l-Y[ri],axis=1)<35;o+=c*~hit;w+=c
ao=o/w;A=adjm(f0,len(Y));W=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
for _ in range(3):ao=.5*ao+.5*(W@ao)
# where two parts only touch in this pose (arm on ribs, thigh on thigh) keep it light: it would stay dark when they part
ao=np.maximum(ao,.45);np.save(O+'aobare.npy',ao);print(np.percentile(ao,[1,10,50,90]))
