# gzip the binary data for shipping (the page unpacks it); reruns are harmless
import gzip,glob,os
for p in sorted(glob.glob('/home/claude/site/data/*.bin')):
    b=open(p,'rb').read()
    if b[:2]!=b'\x1f\x8b':open(p,'wb').write(gzip.compress(b,9,mtime=0));print(os.path.basename(p),len(b)//1024,'->',os.path.getsize(p)//1024,'KB')
# the shipped texture coordinates must be the ones the maps were baked with
import json,struct,pickle,numpy as np
U=pickle.load(open('/home/claude/work/out/bodyuv.pkl','rb'))
for f,k in(('body','uB'),('feet','uQ')):
    b=gzip.decompress(open(f'/home/claude/site/data/{f}.bin','rb').read());n=struct.unpack('<I',b[:4])[0];a=json.loads(b[4:4+n])['arrays']['uv'];q=np.frombuffer(b,'u2',a[2],4+n+a[1]).reshape(-1,2)/65535.;e=np.abs(q-np.clip(U[k],0,1)).max();print(f,'uv check',round(float(e),6));assert e<1e-4,'stale export of '+f
