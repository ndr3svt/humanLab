from prig import *
fr=[P['r'+n] for n in('_uparm_twist','_uparm_ry','_uparm_rz','_elbow_bend','_lowarm_twist','_wrist_ry','_wrist_rz')];o={}
for k,fx in(('in',.22),('out',-.42)):
    x0=np.zeros(204);x0[P['r_clavicle_ry']]=.10;best=None
    for seed in range(8):
        rg=np.random.default_rng(seed);x=x0.copy()
        for i in fr:x[i]=rg.uniform(LO[i],HI[i])*.6
        p=solve(dirs={('r_uparm','r_lowarm'):(-.62,-.72,.30),('r_lowarm','r_wrist'):(fx,.93,.30),('r_wrist','r_middle1'):(fx*1.25,.95,.12),('r_pinky1','r_index1'):(.93,-fx,.25)},x0=x,free=fr,w0=1e-3,it=150);s=fk(p)[0,:,:3].numpy();d=lambda a,b:(s[J[b]]-s[J[a]])/np.linalg.norm(s[J[b]]-s[J[a]]);u=lambda v:np.array(v)/np.linalg.norm(v)
        e=[np.degrees(np.arccos(np.clip(d(a,b)@u(v),-1,1))) for (a,b),v in {('r_uparm','r_lowarm'):(-.62,-.72,.30),('r_lowarm','r_wrist'):(fx,.93,.30),('r_wrist','r_middle1'):(fx*1.25,.95,.12),('r_pinky1','r_index1'):(.93,-fx,.25)}.items()]
        if best is None or max(e)<best[0]:best=(max(e),p,e)
    print(k,np.round(best[2],1));o[k]=[round(float(best[1][i]),3) for i in fr]
print(o)
