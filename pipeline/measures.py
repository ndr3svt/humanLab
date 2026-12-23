# real measurements as linear functions of the 45 identity coefficients (landmarks on the MHR surface)
from prig import *
import json
v1,f1,sv=L('v1').astype(float),L('f1'),L('sv1')[:45].astype(float);v0,sv0=L('v0').astype(float),L('sv0')[:45].astype(float)
A=(L('sw1')*np.isin(L('si1'),[J[n] for n in JN if any(k in n for k in('uparm','lowarm','wrist','pinky','ring','middle','index','thumb'))])).sum(1)
def girth(y,mask,tilt=0,cx=0):   # convex girth at height y, with its gradient
    from scipy.spatial import ConvexHull
    m=np.nonzero((np.abs(v1[:,1]-y)<1.1)&mask)[0];h=m[ConvexHull(v1[m][:,[0,2]]).vertices];g=lambda V:np.linalg.norm(np.diff(np.r_[V[h],V[h[:1]]][:,[0,2]],axis=0),axis=1).sum()
    return g(v1),np.array([(g(v1+.5*s)-g(v1-.5*s)) for s in sv])
def near(p,V=v0):return int(np.argmin(((V-np.array(p))**2).sum(1)))
def dist(a,b,ax=None):
    d=v0[a]-v0[b];f=lambda V:abs(V[a][ax]-V[b][ax]) if ax is not None else np.linalg.norm(V[a]-V[b]);return f(v0),np.array([(f(v0+.5*s)-f(v0-.5*s)) for s in sv0])
def lin(i,ax,j=None):return (v0[i,ax]-(v0[j,ax] if j is not None else 0)),sv0[:,i,ax]-(sv0[:,j,ax] if j is not None else 0)
T=A<.3;leg=T&(v1[:,0]>0)
z0=lambda x,y,zmin=6:near([x,y,14 if zmin>0 else 0])
def front(x,y):m=np.nonzero((np.abs(v0[:,0]-x)<.35)&(np.abs(v0[:,1]-y)<.35))[0];return int(m[np.argmax(v0[m,2])])
def side(y,z,r=.5):m=np.nonzero((np.abs(v0[:,1]-y)<r)&(np.abs(v0[:,2]-z)<r)&(v0[:,0]>0)&(v0[:,0]<7.6))[0];return int(m[np.argmax(v0[m,0])])
def mir(i):return near(v0[i]*[-1,1,1])
M={}
vol=lambda V:(np.einsum('ij,ij->i',V[f1[:,0]],np.cross(V[f1[:,1]],V[f1[:,2]])).sum()/6)
M['weight']=(vol(v1)*1.0e-3,np.array([(vol(v1+.5*s)-vol(v1-.5*s))*1.0e-3 for s in sv]))
M['chest']=girth(126,T);M['waist']=girth(106,T);M['hips']=girth(90,T);M['thigh']=girth(74,leg);
def neck():   # girth square to the neck, just under the jaw
    from scipy.spatial import ConvexHull
    best=None
    for h in np.arange(144,153,.5):
        for tl in np.radians([10,20,30,40]):
            c=np.array([0,h,(h-147)*.45-.5]);n=np.array([0,np.cos(tl),np.sin(tl)]);e2=np.cross(n,[1,0,0]);d=v1-c;m=np.nonzero((np.abs(d@n)<.9)&T&(np.linalg.norm(d,axis=1)<10.5))[0]
            if len(m)<30:continue
            P=lambda V:np.stack([V[m][:,0],(V[m]-c)@e2],1);H=m[ConvexHull(P(v1)).vertices];g=lambda V:np.linalg.norm(np.diff(np.r_[V[H],V[H[:1]]],axis=0),axis=1).sum()
            if best is None or g(v1)<best[0]:best=(g(v1),h,tl,H,g)
    print('neck slice at',best[1],'tilt',np.degrees(best[2]));return best[0],np.array([best[4](v1+.5*s)-best[4](v1-.5*s) for s in sv])
M['neck']=neck()
sh=near([20.5,143,-3.2]);M['shoulders']=dist(sh,mir(sh),0)
def armg():
    a,e=rest['l_uparm'],rest['l_lowarm'];d=(e-a)/np.linalg.norm(e-a);t=(v1-a)@d;m=np.nonzero((np.abs(t-13)<1.3)&(A>.6)&(v1[:,0]>0))[0];c=v1[m].mean(0);f=lambda V:2*np.pi*np.linalg.norm((V[m]-V[m].mean(0))-((V[m]-V[m].mean(0))@d)[:,None]*d,axis=1).mean();return f(v1),np.array([f(v1+.5*s)-f(v1-.5*s) for s in sv])
rest={n:REST_ for n,REST_ in zip(JN,fk(np.zeros(204))[0,:,:3].numpy())}
M['arms']=armg()
nose=front(0,159.9);chin=front(0,152.4);glab=front(0,164.2);sub=front(0,157.4);brow=front(3.2,164.6)
c=side(158.6,8);M['faceWidth']=dist(c,mir(c),0);c=side(154.3,6.5);M['jawWidth']=dist(c,mir(c),0);c=front(1.9,152.8);M['chinWidth']=dist(near([2.6,152.6,11.9]),mir(near([2.6,152.6,11.9])),0)
M['faceLength']=lin(glab,1,front(0,151.7));M['chinOut']=lin(chin,2,glab)
al=near([2.05,158.7,13.0]);M['noseWidth']=dist(al,mir(al),0);M['noseLength']=lin(front(0,163.2),1,sub);M['noseOut']=lin(nose,2,sub);M['noseBridge']=lin(front(0,162.6),2,near([3.2,161.2,11.9]))
import pickle
h=pickle.load(open(O+'head.pkl','rb'));u=h['u'];rl,rr,rm=[u[h['rims'][k]] for k in 'LRM']
cen=lambda r:(v0[r].mean(0)[0],sv0[:,r,0].mean(1));a,b=cen(rl),cen(rr);M['eyeSpacing']=(a[0]-b[0],a[1]-b[1])
def ext(r,ax):hi=r[np.argmax(v0[r,ax])];lo=r[np.argmin(v0[r,ax])];return v0[hi,ax]-v0[lo,ax],sv0[:,hi,ax]-sv0[:,lo,ax]
M['eyeHeight']=ext(rl,1);M['eyeWidth']=ext(rl,0);co=near([4.64,162.1,11.05]),near([1.98,162.1,11.76]);M['eyeTilt']=lin(co[0],1,co[1])
mc=near([2.7,155.5,12.6]);M['mouthWidth']=dist(mc,mir(mc),0)
from rings import rings
q=np.load(O+'headfields.npz')['lip'];V=h['V'];mid=(np.abs(V[:,0])<.25)&(q>.5)&(V[:,2]>12.8);ids=np.nonzero(mid)[0];top,bot=u[ids[np.argmax(V[ids,1])]],u[ids[np.argmin(V[ids,1])]];M['lipFullness']=lin(top,1,bot);M['lipOut']=lin(front(0,155.0),2,sub)
M['browHeight']=lin(brow,1,near([3.2,162.8,12.1]));M['browRidge']=lin(brow,2,near([3.2,162.8,12.1]));M['foreheadHeight']=lin(front(0,170.),2,glab)
ea=near([8.85,161.5,1.2]);M['earSize']=lin(near([8.2,163.3,1.5]),1,near([7.3,156.6,2.6]));M['earOut']=dist(ea,mir(ea),0)
_a,_b,_c=[6035,6158,6159],[6286,6403,6404],[5701,5702];M['form']=(v1[_a,2].mean()-.7*v1[_b,2].mean()-.3*v1[_c,2].mean(),sv[:,_a,2].mean(1)-.7*sv[:,_b,2].mean(1)-.3*sv[:,_c,2].mean(1))   # chest shape: decides whether a top is needed
out={}
for k,(m,g) in M.items():
    if k!='weight' and m<0:m=m
    sd=np.linalg.norm(g);out[k]=dict(m=round(float(m),3),g=[round(float(x),4) for x in g]);d=m+g@DEFC;print(f'{k:14s} mean {m:7.2f} sd {sd:5.2f} default {d:7.2f}')
json.dump(out,open('/home/claude/site/data/measures.json','w'),separators=(',',':'))
