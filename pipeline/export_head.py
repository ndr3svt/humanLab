import pickle
from meshlib import *
h=pickle.load(open(O+'head.pkl','rb'));u=h['u'];sv=L('sv0');z=np.load(O+'headcorr.npz');q=np.load(O+'headfields.npz')
b=lambda a:np.clip(np.round(np.asarray(a)*255),0,255).astype(np.uint8)
rimv=h['rims']
export('/home/claude/site/data/head.bin',h['V'],h['F'],h['rF'],h['vmap'],h['uvr'],sv[:45][:,u],sv[45:][:,u],(z['rows'],z['vi'],z['dv']),(L('si0')[u],L('sw0')[u]),
 extra=dict(rimR=rimv['R'].astype(np.uint16),rimL=rimv['L'].astype(np.uint16),rimM=rimv['M'].astype(np.uint16),wr=b(q['wr']),fld=b(np.stack([q['th']/5,q['ear'],q['lip'],np.exp(-(np.maximum(q['re']-4.5,0)/2.2)**2)*np.exp(-(np.maximum(1.5-q['re'],0)/3)**2)*np.where(h['V'][:,1]>162.32,1,.3)],1)),hr=b(np.stack([q['scalp'],q['brow'],q['beard'],np.clip(q['sc']/8+.5,0,1)],1)),re=np.clip(q['re'],0,255).astype(np.uint8)),cthr=2e-3)
