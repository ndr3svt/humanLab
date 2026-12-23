from meshlib import *
v,f,uv,uf,sv=L('v1'),L('f1'),L('uv1'),L('uf1'),L('sv1');rF,vmap,uvr=uvsplit(f,uf,uv)
export('/home/claude/work/test/body.bin',v,f,rF,vmap,uvr,sv[:45],sv[45:],sparse_corr(),(L('si1'),L('sw1')),cthr=5e-4)
