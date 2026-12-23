import numpy as np,re
from scipy.spatial.transform import Rotation as Ro
def load(path):
    t=open(path).read();h,m=t.split('MOTION');names=[];par=[];off=[];ch=[];st=[];cur=-1;end=False
    for ln in h.splitlines():
        w=ln.split()
        if not w:continue
        if w[0] in('ROOT','JOINT'):names.append(w[1]);par.append(cur);off.append(None);ch.append([]);pend=len(names)-1
        elif w[0]=='End':names.append(names[cur]+'_end');par.append(cur);off.append(None);ch.append([]);pend=len(names)-1
        elif w[0]=='{':st.append(cur);cur=pend
        elif w[0]=='}':cur=st.pop()
        elif w[0]=='OFFSET':off[cur]=[float(v) for v in w[1:]]
        elif w[0]=='CHANNELS':ch[cur]=w[2:]
    L=m.strip().splitlines();D=np.array([[float(v) for v in l.split()] for l in L[2:]]);off=np.array(off);n=len(D);k=0;G=[None]*len(names);X=np.zeros((n,len(names),3))
    for j,c in enumerate(ch):
        pos=np.tile(off[j],(n,1));rot=Ro.identity(n);ang=[];ax=''
        for q in c:
            if q.endswith('position'):pos[:,'XYZ'.index(q[0])]=D[:,k]
            else:ax+=q[0];ang.append(D[:,k])
            k+=1
        if ax:rot=Ro.from_euler(ax,np.stack(ang,1),degrees=True)      # intrinsic, in file order
        if par[j]<0:G[j]=rot;X[:,j]=pos
        else:G[j]=G[par[j]]*rot;X[:,j]=X[:,par[j]]+G[par[j]].apply(pos)
    return names,X,G
