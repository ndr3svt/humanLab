from common import *
from noise import *
W,H=1024,256;a=(np.arange(W)+.5)/W*2*np.pi;r=(np.arange(H)+.5)/H
A,R=np.meshgrid(a,r)
def polar(f,fr,s,o=4): return fbm(np.stack([np.cos(A)*f,np.sin(A)*f,R*fr],2).reshape(-1,3).astype(np.float64),1.,o,s).reshape(H,W)
warp=polar(3,2.2,1)*.10
A0=A;A=A+warp;f1=polar(16,1.0,2,4);f2=polar(38,1.4,3,3);f3=polar(7,1.6,4)
fib=np.clip(.46+1.25*f1+.9*f2+.35*f3,0,1)
col=np.exp(-((R-.42-.05*polar(2.5,0,5))/.05)**2);fib=np.clip(fib*(.82+.35*np.exp(-((R-.55)/.25)**2))+.22*col,0,1)
A=A0;cr=worley(np.stack([np.cos(A)*4.2,np.sin(A)*4.2,R*3.4],2).reshape(-1,3).astype(np.float64),1.,9)
cryp=(np.clip(1-cr[:,0]/(.18+.3*cr[:,2]),0,1)*(cr[:,2]>.62)).reshape(H,W)*np.exp(-((R-.58)/.18)**2)
z=np.clip(.5+.9*polar(3.5,1.5,12),0,1)
im=np.stack([z,cryp,fib],2);cv2.imwrite('/home/claude/site/data/iris.png',(np.clip(im,0,1)*255).astype(np.uint8))
# sclera veins: random walks
S=1024;v=np.zeros((S,S),np.float32);rng=np.random.default_rng(4)
def walk(p,d,w,n):
    for i in range(n):
        q=p+d*5;d=d+rng.normal(0,.16,2);d/=np.linalg.norm(d);t=np.zeros_like(v);k=max(1,int(round(w)))
        cv2.line(v,(int(p[0]*8),int(p[1]*8)),(int(q[0]*8),int(q[1]*8)),float(np.clip(.25+w*.18,0,1)),k,cv2.LINE_AA,3);p=q
        if rng.random()<.07 and w>.6:walk(p.copy(),np.array([d[0]*.8-d[1]*rng.choice([-.6,.6]),d[1]*.8+d[0]*rng.choice([-.6,.6])]),w*.6,n//2)
        w*=.992
for k in range(46):
    s=rng.choice([0,1]);p=np.array([S*(.04 if s==0 else .96),S*rng.uniform(.3,.7)]);walk(p,np.array([1. if s==0 else -1.,rng.normal(0,.25)]),rng.uniform(1,3.2),int(rng.uniform(25,75)))
v=cv2.GaussianBlur(v,(0,0),1.1);cv2.imwrite('/home/claude/site/data/sclera.jpg',(np.clip(v,0,1)*255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,88])
