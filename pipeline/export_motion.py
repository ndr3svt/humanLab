from retarget import *
import pickle
from scipy.spatial.transform import Rotation as Ro
raw=pickle.load(open(O+'clips_raw.pkl','rb'));bw=Ro.from_quat(REST[0,3:7]);pre=Ro.from_quat(R['joint_prerotations'][1])
RT=REST[1,:3]
def heading(st):
    f=st[:,J['l_upleg'],:3]-st[:,J['r_upleg'],:3];return np.unwrap(np.arctan2(-f[:,2],f[:,0]))
def reroot(p,st,yaw,pos):
    """move into the frame given per frame by heading yaw and ground position pos"""
    Q=Ro.from_rotvec(np.outer(-yaw,[0,1.,0]));q=Q*Ro.from_quat(st[:,1,3:7]);x=Q.apply(st[:,1,:3]-np.c_[pos[:,0],0*yaw,pos[:,1]]);o=p.copy()
    e=((bw*pre).inv()*q).as_euler('xyz');o[:,3:6]=np.unwrap(e,axis=0)
    loc=bw.inv().apply(x);rl=bw.inv().apply(RT);o[:,:3]=(loc-R['joint_offsets'][1])/10;s2=fk(o).detach().numpy()
    assert np.abs(s2[:,1,:3]-x).max()<1e-3 and np.abs((Ro.from_quat(s2[:,1,3:7])*q.inv()).magnitude()).max()<1e-3
    return o
out={}
def loop(nm,i0,N,bl):
    c=raw[nm];h=heading(c['st'])
    y0=h[i0:i0+N].mean();r=c['st'][:,1,[0,2]];v=(r[i0+N]-r[i0])/N;t=np.arange(len(h));pos=r[i0]+v*(t-i0)[:,None];y0=np.arctan2(v[0],v[1]);p=reroot(c['p'],c['st'],np.full(len(h),y0),pos);q=p[i0:i0+N].copy();con=c['con'][i0:i0+N].copy()
    for k in range(bl):   # cross-fade the end into the frames before the start
        a=i0+N-bl+k;w=(k+1)/(bl+1);w=w*w*(3-2*w);q[N-bl+k]=(1-w)*p[a]+w*p[a-N]
    sp=np.linalg.norm(v)*30;print(nm,'cycle',N,'frames speed',sp.round(1),'cm/s  seam jump',np.abs(q[0]-q[-1])[POSE].max().round(3));return dict(p=q,con=con,speed=sp,loop=1,yaw=np.zeros(N),track=np.zeros((N,2)))
def shot(nm,a=0,b=None,track=False):
    c=raw[nm];b=b or len(c['p']);h=heading(c['st']);h0=h[a:a+3].mean();r=c['st'][:,1,[0,2]];st=c['st'][a:b];p=c['p'][a:b];n=b-a
    if track:
        from scipy.ndimage import gaussian_filter1d as gf
        hs=gf(h[a:b],8);rs=gf(r[a:b],7,axis=0);q=reroot(p,st,hs,rs);cs=Ro.from_euler('y',-h0).apply(np.c_[rs[:,0]-rs[0,0],0*hs,rs[:,1]-rs[0,1]])[:,[0,2]];return dict(p=q,con=c['con'][a:b],speed=0,loop=0,yaw=hs-h0,track=cs)
    return dict(p=reroot(p,st,np.full(n,h0),np.tile(r[a],(n,1))),con=c['con'][a:b],speed=0,loop=0,yaw=np.zeros(n),track=np.zeros((n,2)))
w=raw['walk'];cl=w['con'][:,0].astype(int);hs=[i for i in range(1,len(cl)) if cl[i] and not cl[i-1]];print('left heel strikes',hs)
out['walk']=loop('walk',hs[0],hs[1]-hs[0],9)
# run cycle by autocorrelation of the pose
r=raw['run'];p=r['p'][:,POSE[6:]];best=min(range(18,27),key=lambda n:np.abs(p[n:]-p[:-n]).mean());by=r['st'][:,J['l_ball'],1];print('run period',best,'l_ball',by.round(0).astype(int).tolist(),'r_ball',r['st'][:,J['r_ball'],1].round(0).astype(int).tolist())
out['run']=loop('run',7,best,6)
def runcon(st):
    a=[];
    for S in 'lr':
        z=st[:,J[S+'_ball'],1];a+= [z<3.2,z<3.4]
    return np.stack(a,1)
srun=fk(out['run']['p']).detach().numpy();out['run']['con']=runcon(srun)
print('run contacts',out['run']['con'][:,1].astype(int).tolist(),out['run']['con'][:,3].astype(int).tolist())
out['start']=shot('start',12,None,True);out['sit']=shot('sit',4);out['stand']=shot('stand',0,50);out['pickup']=shot('pickup');out['jump']=shot('jump');out['drink']=shot('drink');out['talk']=loop('talk',4,46,8) if False else shot('talk',0,None,True)
# a calm symmetric stance from the frames before the jump
b=out['jump']['p'][:6].mean(0);m=b.copy()
for n in PN[:136]:
    if n.startswith('l_') and 'r_'+n[2:] in P:a=(b[P[n]]+b[P['r_'+n[2:]]])/2;m[P[n]]=.7*a+.3*b[P[n]];m[P['r_'+n[2:]]]=.7*a+.3*b[P['r_'+n[2:]]]
for n in('spine_twist0','spine_lean0','spine_twist1','spine_lean1','neck_twist','neck_lean','head_twist','head_lean'):m[P[n]]*=.3
s=fk(m)[0].numpy();print('stance feet',s[[J[q] for q in('l_foot','l_ball','r_foot','r_ball')],:3].round(1).tolist(),'elbow',m[P['l_elbow_bend']].round(2),'knee',m[P['l_knee_bend']].round(2))
out['stance']=dict(p=np.tile(m,(2,1)),con=np.ones((2,4),bool),speed=0,loop=1,yaw=np.zeros(2),track=np.zeros((2,2)))
ALL=np.concatenate([c['p'][:,POSE] for c in out.values()]);sc=np.abs(ALL).max(0)/32767;sc=np.maximum(sc,1e-7);meta=dict(params=POSE,clips={});o=0
for k,c in out.items():n=len(c['p']);meta['clips'][k]=dict(start=o,n=n,speed=float(c['speed']),loop=c['loop']);o+=n;print(k,n)
pack('/home/claude/site/data/motion.bin',dict(q=np.round(ALL/sc).astype(np.int16),s=sc.astype(np.float32),con=np.concatenate([c['con'] for c in out.values()]).astype(np.uint8),yaw=np.concatenate([c['yaw'] for c in out.values()]).astype(np.float32),track=np.concatenate([c['track'] for c in out.values()]).astype(np.float32)),meta)
for k in('sit','pickup','drink'):
    s=fk(out[k]['p']).detach().numpy();j=s[:,J['r_wrist'],:3];print(k,'r_wrist y',j[::8,1].round(0).astype(int).tolist(),'z',j[::8,2].round(0).astype(int).tolist(),'x',j[::8,0].round(0).astype(int).tolist(),'upleg y',s[::8,J['l_upleg'],1].round(0).astype(int).tolist(),'z',s[::8,J['l_upleg'],2].round(0).astype(int).tolist())
pickle.dump(out,open(O+'motion.pkl','wb'));print(os.path.getsize('/home/claude/site/data/motion.bin')//1024,'KB')
