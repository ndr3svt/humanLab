# gzip the binary data for shipping (the page unpacks it); reruns are harmless
import gzip,glob,os
for p in sorted(glob.glob('/home/claude/site/data/*.bin')):
    b=open(p,'rb').read()
    if b[:2]!=b'\x1f\x8b':open(p,'wb').write(gzip.compress(b,9,mtime=0));print(os.path.basename(p),len(b)//1024,'->',os.path.getsize(p)//1024,'KB')
