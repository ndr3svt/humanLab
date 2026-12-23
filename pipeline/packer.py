import json,numpy as np,struct
def q16(a,axis0=False):
    a=np.asarray(a,np.float32)
    if axis0: s=np.maximum(np.abs(a).reshape(len(a),-1).max(1),1e-9)/32767;return np.round(a/s.reshape((-1,)+(1,)*(a.ndim-1))).astype(np.int16),s.astype(np.float32)
    s=max(float(np.abs(a).max()),1e-9)/32767;return np.round(a/s).astype(np.int16),np.float32(s)
def pack(path,arrs,meta={}):
    h={'meta':meta,'arrays':{}};off=0;bufs=[]
    for k,a in arrs.items():
        a=np.ascontiguousarray(a);
        t={'f4':'f32','i2':'i16','u2':'u16','i4':'i32','u4':'u32','u1':'u8','i1':'i8'}[a.dtype.str[1:]]
        pad=(-off)%4;bufs.append(b'\0'*pad);off+=pad
        h['arrays'][k]=[t,off,int(a.size),list(a.shape)];b=a.tobytes();bufs.append(b);off+=len(b)
    j=json.dumps(h,separators=(',',':')).encode();j+=b' '*((-len(j)-4)%4)
    with open(path,'wb') as o:o.write(struct.pack('<I',len(j)));o.write(j);[o.write(b) for b in bufs]
    return off
