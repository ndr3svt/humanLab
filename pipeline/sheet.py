import sys;from prig import *;import pickle
raw=pickle.load(open(O+'clips_raw.pkl','rb'));v1,f1=L('v1').astype(float),L('f1');si,sw=L('si1'),L('sw1');b=v1+np.einsum('k,kvd->vd',DEFC,L('sv1')[:45].astype(float));rows=[]
for nm in sys.argv[2:]:
    c=raw[nm]
    f=c['st'][:,J['l_upleg'],:3]-c['st'][:,J['r_upleg'],:3];yw=np.degrees(np.arctan2(-f[0,2],f[0,0]))
    im=[]
    for k in np.linspace(0,len(c['p'])-1,12).astype(int):y,_=skin(b,si,sw,bonemats(c['p'][k]));r=c['st'][k,1,:3];im.append(view(y,f1,yw+78,(r[0],86,r[2]),190,150,215))
    rows.append(np.hstack(im));cv2.putText(rows[-1],nm,(4,16),0,.5,(0,255,255),1)
cv2.imwrite(sys.argv[1],np.vstack(rows))
