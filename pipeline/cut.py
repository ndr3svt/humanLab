from garment import *
y,x,z=b0[:,1],b0[:,0],b0[:,2]
hem=y*0
# tee
yc=148.6-.36*(z-.4)+1.5*np.clip((np.abs(x)-2.5)/4.5,0,1)**1.5
sl=np.full(len(b0),-9.)
for s,sg in(('l',1),('r',-1)):
    a,e=rest[s+'_uparm'],rest[s+'_lowarm'];d=(e-a);ln=np.linalg.norm(d);t=(b0-a)@d/ln/ln;w=ARM[s]>.35;sl[w]=(t[w]-.56)*ln
fr=[y-yc,sl,89.5+.02*z-y]
ok=np.ones(len(f0),bool)
F=f0[(f0[:,0]>=0)&(np.max([y[f0[:,k]] for k in range(3)],0)>80)&(np.min([y[f0[:,k]] for k in range(3)],0)<152)&(np.max([np.maximum(ARM['l'],ARM['r'])[f0[:,k]]*0+sl[f0[:,k]] for k in range(3)],0)<8)]
T1,M1=clip(F,[f/1. for f in fr],len(b0))
# jeans
fj=[y-(99.2+.04*z),6.6-y]
F=f0[(np.max([y[f0[:,k]] for k in range(3)],0)<104)&(np.max([np.maximum(ARM['l'],ARM['r'])[f0[:,k]] for k in range(3)],0)<.3)]
T2,M2=clip(F,fj,len(b0))
for n,T,M in(('tee',T1,M1),('jeans',T2,M2)):
    X=M@b0;E=np.linalg.norm(X[T[:,0]]-X[T[:,1]],axis=1);nb=bedges(T);nx={a:b for a,b in nb};loops=0;seen=set()
    for a in nx:
        if a in seen:continue
        loops+=1;c=a
        while c not in seen:seen.add(c);c=nx[c]
    print(n,'verts',len(X),'tris',len(T),'edge mean',E.mean().round(2),'p95',np.percentile(E,95).round(2),'boundary loops',loops)
pickle.dump(dict(T1=T1,M1=M1,T2=T2,M2=M2),open(O+'cut.pkl','wb'))
im=[view(M@b0,T,yw,(0,c,0),h,520,620,wire=True) for T,M,c,h in((T1,M1,115,75),(T2,M2,52,104)) for yw in(0,150)]
cv2.imwrite(O+'cut.jpg',np.hstack(im))
