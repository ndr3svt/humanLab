from retarget import *
import pickle
SEG=dict(walk=('007/07_01',.05,2.62),run=('009/09_01',0,1.23),start=('069/69_06',.35,2.3),sit=('013/13_01',2.75,6.0),stand=('013/13_01',7.0,9.0),pickup=('026/26_09',.55,4.1),jump=('016/16_01',.25,2.35),drink=('079/79_38',.55,4.5),stance=('079/79_38',0,.75),talk=('018/18_09',0,1.93))
raw={k:retarget(*v,sm=1. if k!='run' else .4) for k,v in SEG.items()};pickle.dump(raw,open(O+'clips_raw.pkl','wb'))
