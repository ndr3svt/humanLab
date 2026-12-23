from meshlib import *
import pickle
h=pickle.load(open(O+'head.pkl','rb'));V,F=h['V'],h['F'];u=h['u'];n=len(V)
adj=sp.coo_matrix((np.ones(len(F)*6),(np.r_[F[:,0],F[:,1],F[:,2],F[:,1],F[:,2],F[:,0]],np.r_[F[:,1],F[:,2],F[:,0],F[:,0],F[:,1],F[:,2]])),shape=(n,n)).tocsr()
def rings(seed,k=40):
    r=np.full(n,99);r[seed]=0;cur=np.zeros(n,bool);cur[seed]=True
    for i in range(1,k):
        nx=(adj@cur.astype(float))>0;nx&=r==99;r[nx]=i;cur=nx
    return r
if __name__=='__main__':
    sv=L('sv0');X=V+sum(w*sv[k][u] for k,w in {0:-1.2,1:-1.1,2:-.6,3:-.4,20:-.3,24:-1.4,25:-.9,21:-.6,28:.9,35:.9,31:.7}.items())
    pal=np.array([[255,255,255]]*100,float)
    rm=rings(h['rims']['M']);re=np.minimum(rings(h['rims']['R']),rings(h['rims']['L']))
    cv=np.array([cv2.applyColorMap(np.uint8([[i*29%180]]),cv2.COLORMAP_HSV)[0,0] for i in range(100)],float)
    def col(r):
        c=np.full((n,3),190.);c[r%2==1]*=.72;m=r%5==0;c[m]=[60,60,255];c[r>35]=190;return c
    a=view(X,F,0,(0,155.3,10),7,900,760,col=col(rm));b=view(X,F,0,(-3.2,162.6,10),5,900,760,col=col(re));c=view(X,F,75,(0,155.3,10),7,500,760,col=col(rm))
    cv2.imwrite(O+'r.jpg',np.hstack([a,b,c]))
    print(X[h['rims']['R']].round(2)[::6])
