import sys;sys.path.insert(0,'/home/claude/work')
from common import *;from packer import *
from scipy.spatial import cKDTree
R=rig();S='/home/claude/site/data/';T='/home/claude/work/test/';os.makedirs(T,exist_ok=True)
jn=[str(x) for x in R['joint_names']];pn=[str(x) for x in R['parameter_names']][:204]
PT=R['parameter_transform'][:,:204];r,c=np.nonzero(PT)
lim=np.zeros((204,2),np.float32);lim[:,0]=-1e3;lim[:,1]=1e3
for i,a,b in zip(R['limit_parameter_index'],R['limit_min'],R['limit_max']):
    if i<204: lim[i]=(a,b)
si=R['0.sparse_indices'];sw=R['0.sparse_weight']
o=np.argsort(si[0],kind='stable');si=si[:,o];sw=sw[o]
pack(S+'rig.bin',dict(offs=R['joint_offsets'],prer=R['joint_prerotations'],par=R['joint_parents'].astype(np.int16),
  ib=R['inverse_bind_pose'],ptj=r.astype(np.uint16),ptp=c.astype(np.uint16),ptw=PT[r,c].astype(np.float32),lim=lim,
  nrow=np.searchsorted(si[0],np.arange(3001)).astype(np.uint32),ncol=si[1].astype(np.uint16),nw=sw.astype(np.float32)),
  dict(joints=jn,params=pn))
order_ok=all(R['joint_parents'][i]<i for i in range(127));print('parents before children',order_ok)
# ---- lod1 correctives as sparse vertex entries
cb=np.load(D+'lod1/lod1.npz')['corrective_blendshapes']   # lod1 only: 660 MB
thr=1e-4
rows=[];vi=[];dv=[];
for u in range(3000):
    m=np.abs(cb[u]).max(1)>thr;k=np.nonzero(m)[0];rows.append(len(k));vi.append(k);dv.append(cb[u][k])
del cb
rows=np.array(rows);vi=np.concatenate(vi);dv=np.concatenate(dv)
print('corr entries',len(vi),'active units',(rows>0).sum())
np.savez(O+'corr1.npz',rows=rows,vi=vi,dv=dv)
np.save(O+'v1.npy',lod(1,'base_shape'));np.save(O+'f1.npy',lod(1,'faces'));np.save(O+'uv1.npy',lod(1,'texcoords'));np.save(O+'uf1.npy',lod(1,'texcoord_faces'))
np.save(O+'sv1.npy',lod(1,'shape_vectors'));np.save(O+'si1.npy',lod(1,'skin_indices'));np.save(O+'sw1.npy',lod(1,'skin_weights'))
for k,n in(('base_shape','v0'),('faces','f0'),('texcoords','uv0'),('texcoord_faces','uf0'),('shape_vectors','sv0'),('skin_indices','si0'),('skin_weights','sw0')): np.save(O+n+'.npy',lod(0,k))
