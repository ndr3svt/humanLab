# bare feet: MHR's foot is sock-shaped, so five toes are sculpted here. A part of its own, joined to the leg at the ankle
from stitch import *
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
B=pickle.load(open(O+'body.pkl','rb'))
XB=np.array([15.55,18.62,20.28,21.70,23.0,24.75]);SL=np.array([.05,.03,.0,-.05,-.11,-.20])   # borders between the toes at z=10 and their slant
def toes(ax,z):
    b=XB+SL*(z[:,None]-10);k=np.clip((ax[:,None]>b).sum(1)-1,0,4);i=np.arange(len(z));lo,hi=b[i,k],b[i,k+1];c=(ax-(lo+hi)/2)/((hi-lo)/2);return k,np.clip(c,-1,1),(hi-lo)/2
LEN=np.array([3.0,2.35,2.1,1.95,1.75])
def sculpt(V):
    V=V.copy();ax=np.abs(V[:,0]);y,z=V[:,1],V[:,2];sg=np.sign(V[:,0]);fr=(y<6)&(z>4)
    xs=np.arange(15,26,.25);zf=np.array([z[fr&(np.abs(ax-a)<.35)].max() if (fr&(np.abs(ax-a)<.35)).any() else 6 for a in xs]);zf=np.convolve(np.pad(zf,2,'edge'),np.ones(5)/5,'valid')
    k,c,hw=toes(ax,z);b=XB+SL*0;cen=np.array([(XB[q]+XB[q+1])/2+(SL[q]+SL[q+1])/2*1.5 for q in range(5)]);tip=np.interp(cen,xs,zf)+np.array([.10,.32,.22,.10,.05]);front=np.interp(ax,xs,zf);root=tip[k]-LEN[k];al=(z-root)/LEN[k]           # 0 web, 1 tip
    w=fr*sst(-.12,.30,al);ed=np.where((k==0)&(c<0)|(k==4)&(c>0),.35,1.)           # the outer sides are already round
    r=np.sqrt(np.clip(1-np.abs(c)**2.3,0,1));mid=np.interp(al,[0,1],[1.25,.80])
    arch=1+.13*np.exp(-((al-.32)/.2)**2)-.12*np.exp(-((al-.62)/.14)**2)+.10*np.exp(-((al-.86)/.14)**2)
    up=y>mid;y1=np.where(up,mid+(y-mid)*(1-ed*w*(1-r)*.93)*(1+(arch-1)*w),mid-(mid-y)*(1-ed*w*(1-r)*.55))
    # rounder tips, pads that touch the ground
    nf=w*sst(1.5,.1,front-z);tipz=tip[k]-hw*1.0*(1-np.sqrt(np.clip(1-(np.abs(c)*.97)**2,0,1)));z1=z+nf*(tipz-front);y1=y1-w*sst(.45,.9,al)*(~up)*np.maximum(y-.12,0)*.75-up*nf*.10
    x1=ax-fr*w*c*hw*.05
    return np.c_[x1*sg,y1,z1],k,c,al,fr
if __name__=='__main__':
    y=v0[:,1];N1=len(V1);parts=[];CUT=10.6;rings=[l for l in loops_of(B['F']) if B['V'][l][:,1].max()<16];VS,kk,cc,al,fr=sculpt(v0)
    trr=cKDTree(B['V'][np.concatenate(rings)]);d,_=trr.query(v0);keep=(f0[:,0]>=0)&(y[f0]<CUT-.05).all(1)&(d[f0]>.35).all(1);F=f0[keep]
    A=sp.coo_matrix((np.ones(3*len(F)),(F.ravel(),np.roll(F,1,1).ravel())),shape=(len(v0),)*2);nc,lab=sp.csgraph.connected_components(A,directed=False);cnt=np.bincount(lab[F[:,0]]);F=F[cnt[lab[F[:,0]]]>1000];UF=uf0[np.nonzero(keep)[0]][cnt[lab[f0[keep][:,0]]]>1000]
    ls=loops_of(F);print('foot loops',[(len(l),v0[l].mean(0).round(1)) for l in ls]);cd=uvcand(F,UF);bcd=uvcand(L('f1'),L('uf1'));uv1=L('uv1')
    VV=v0;SS=[];pair=[];off=len(v0);extra=[];srcb=[]
    for r in rings:
        l=min(ls,key=lambda q:np.linalg.norm(v0[q].mean(0)-B['V'][r].mean(0)));S,qi=strip(v0,l,B['V'],r,n0);S=np.where(S>=len(v0),S-len(v0)+off,S)
        for b,q in enumerate(qi):cd[off+b]={len(uv0)+t for t in bcd[int(B['u'][q])]};srcb.append(q)
        off+=len(qi);extra.append(B['V'][qi]);SS.append(S)
    S=np.vstack(SS);UU=np.r_[uv0,uv1];US=strip_uv(S,cd,UU);F=np.r_[F,S];UF=np.r_[UF,US];Vr=np.vstack([v0]+extra);Vs=np.vstack([VS]+extra);u,mp=compact(F,len(Vr));F=mp[F];srcb=np.array(srcb);ring=np.c_[srcb,mp[len(v0):]]
    k0=SI0.shape[1];si=np.vstack([SI0,np.c_[B['SI'][srcb],np.zeros((len(srcb),max(0,k0-B['SI'].shape[1])),int)][:,:k0]])[u];sw=np.vstack([SW0,np.c_[B['SW'][srcb],np.zeros((len(srcb),max(0,k0-B['SW'].shape[1])))][:,:k0]])[u]
    V=Vs[u];Vr=Vr[u];u=np.arange(len(V))
    def refine(F,UF,V,Vr,UU,si,sw,sel):   # split the chosen triangles in four, their neighbours to fit
        E={};U2={};nV,nU=[V],[UU];W_=np.zeros((len(V),127));np.add.at(W_,(np.repeat(np.arange(len(V)),si.shape[1]),si.ravel()),sw.ravel());pv=[];pu=[]
        def me(a,b):
            k=(min(a,b),max(a,b))
            if k not in E:E[k]=len(V)+len(pv);pv.append(k)
            return E[k]
        def mu(a,b):
            k=(min(a,b),max(a,b))
            if k not in U2:U2[k]=len(UU)+len(pu);pu.append(k)
            return U2[k]
        mk=set();[mk.add((min(t[k],t[(k+1)%3]),max(t[k],t[(k+1)%3]))) for t in F[sel] for k in range(3)];of,ou=[],[]
        for t,q in zip(F,UF):
            m=[(min(t[k],t[(k+1)%3]),max(t[k],t[(k+1)%3])) in mk for k in range(3)];c=sum(m)
            if c==0:of.append(t);ou.append(q);continue
            if c==3:
                a,b,d=[me(t[k],t[(k+1)%3]) for k in range(3)];e,f,g=[mu(q[k],q[(k+1)%3]) for k in range(3)]
                of+=[(t[0],a,d),(a,t[1],b),(d,b,t[2]),(a,b,d)];ou+=[(q[0],e,g),(e,q[1],f),(g,f,q[2]),(e,f,g)];continue
            k=m.index(True) if c==1 else (m.index(False)+1)%3;t=np.roll(t,-k);q=np.roll(q,-k);a=me(t[0],t[1]);e=mu(q[0],q[1])
            if c==1:of+=[(t[0],a,t[2]),(a,t[1],t[2])];ou+=[(q[0],e,q[2]),(e,q[1],q[2])]
            else:b=me(t[1],t[2]);f=mu(q[1],q[2]);of+=[(t[0],a,t[2]),(a,b,t[2]),(a,t[1],b)];ou+=[(q[0],e,q[2]),(e,f,q[2]),(e,q[1],f)]
        pv=np.array(pv);pu=np.array(pu);av=lambda X,p:np.r_[X,(X[p[:,0]]+X[p[:,1]])/2];W_=av(W_,pv);i=np.argsort(-W_,1)[:,:8]
        return np.array(of),np.array(ou),av(V,pv),av(Vr,pv),av(UU,pu),i,np.take_along_axis(W_,i,1)
    ctr=V[F].mean(1);F,UF,V,Vr,UU,si,sw=refine(F,UF,V,Vr,UU,si,sw,(ctr[:,1]<5)&(ctr[:,2]-np.interp(np.abs(ctr[:,0]),[15,17.2,18.9,20.3,21.7,23,25.5],[10.6,10.5,10.2,9.75,8.95,7.85,5.9])>-1.2));u=np.arange(len(V));rF,vmap,uvr=uvsplit(F,UF,UU)
    A=adjm(F,len(V));W=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
    # pull the front of the foot onto round toes: a smooth union of the foot behind the web line and five chains of balls
    V0_=Vr[u];ax=np.abs(V[:,0]);toe=(V0_[:,2]>4.5)&(V0_[:,1]<6)
    TT=[ # root, knuckle, tip: x y z radius
     [(17.5,1.42,8.2,1.10),(17.38,1.45,10.9,1.10),(17.36,1.06,12.45,1.06)],
     [(19.55,1.55,8.2,.7),(19.55,1.72,10.7,.82),(19.42,.92,12.6,.81)],
     [(21.05,1.45,7.7,.66),(21.0,1.58,10.0,.78),(20.90,.88,11.9,.77)],
     [(22.45,1.32,6.9,.62),(22.32,1.42,9.0,.74),(22.17,.82,10.8,.73)],
     [(23.85,1.15,5.8,.6),(23.65,1.20,7.7,.70),(23.38,.76,9.3,.70)]]
    def cone(p,A,B):
        a,b=np.array(A[:3]),np.array(B[:3]);d=b-a;t=np.clip((p-a)@d/(d@d),0,1);q=p-a-t[:,None]*d;q=q*[1,1.0,1];return np.linalg.norm(q,axis=1)-(A[3]+(B[3]-A[3])*t)
    smin=lambda a,b,k:(lambda h:np.minimum(a,b)-h*h*k*.25)(np.maximum(k-np.abs(a-b),0)/k)
    lod=v0*[1,1,1];lm=(lod[:,0]>0)&(lod[:,1]<10);tf=cKDTree(lod[lm]);Lp,Ln=lod[lm],n0[lm]*0+vnormals(v0,f0)[lm]
    web=lambda p:p[:,2]-np.interp(p[:,0],[15,17.2,18.9,20.3,21.7,23,25.5],[11.0,10.9,10.55,10.05,9.3,8.2,6.2])
    def sdf(p):
        d,i=tf.query(p,k=4);w=1/(d+.02)**2;w/=w.sum(1,keepdims=True);body=((p[:,None]-Lp[i])*Ln[i]).sum(2);body=(body*w).sum(1)
        body=-smin(-body,-(web(p)),.9)                                    # the sole and instep end at the web line
        t=np.stack([smin(cone(p,q[0],q[1]),cone(p,q[1],q[2]),.35) for q in TT],1);tt=np.sort(t,1)[:,0]
        tt=np.maximum(tt,.02-p[:,1])
        return smin(body,tt,.85)
    X=np.c_[np.abs(V[:,0]),V[:,1:]];side_=np.sign(V[:,0]);ix=np.nonzero(toe&(web(X)>-3.2))[0];fw=sst(-3.2,-1.6,web(X))[ix]
    for it in range(110):
        lap=(W@X)-X;p=X[ix];e=.04;g=np.stack([(sdf(p+np.eye(3)[q]*e)-sdf(p-np.eye(3)[q]*e))/(2*e) for q in range(3)],1);g/=np.linalg.norm(g,axis=1,keepdims=True)+1e-9;d=sdf(p)
        l=lap[ix];l=l-g*(l*g).sum(1,keepdims=True);X[ix]=p+fw[:,None]*(np.clip(-d,-.25,.25)[:,None]*g*.8+l*.45)
    V=np.c_[X[:,0]*side_,X[:,1:]]
    pickle.dump(dict(V=V,V0=Vr,F=F,rF=rF,vmap=vmap,uvr=uvr,SI=si,SW=sw,ring=ring),open(O+'feet.pkl','wb'));print('feet verts',len(V),'render',len(vmap),'tris',len(F))
    f=F[(V[F][:,:,0]>0).all(1)]
    im=[view(V,f,yw,(20,2.5,8),14,620,620,pitch=p) for yw,p in((8,60),(8,20),(70,15),(-70,15))]
    cv2.imwrite(O+'feet.jpg',np.vstack([np.hstack(im[:2]),np.hstack(im[2:])]))
