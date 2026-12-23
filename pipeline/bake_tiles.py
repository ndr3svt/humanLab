# tiling fabric relief (RG normal, B height) and a tiling noise map
from common import *
S=512;y,x=np.mgrid[0:S,0:S]/S;D='/home/claude/site/data/';rg=np.random.default_rng(1)
def pn(f,seed,o=4):  # periodic noise from random Fourier modes
    r=np.random.default_rng(seed);F=np.zeros((S,S),complex);k=np.fft.fftfreq(S)*S;KX,KY=np.meshgrid(k,k);K=np.hypot(KX,KY);A=np.where((K>.5),np.exp(-((np.log2(np.maximum(K,.5)/f))/(.35*o))**2)/np.maximum(K,1),0);n=np.fft.ifft2(np.fft.fft2(r.normal(size=(S,S)))*A).real;return n/n.std()
def save(h,name,k):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k;l=1/np.sqrt(1+gx*gx+gy*gy);h=(h-h.min())/(h.max()-h.min())
    im=np.stack([h,-gy*l*.5+.5,-gx*l*.5+.5],2);cv2.imwrite(D+name,(im*255).astype(np.uint8),[1,92,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]);print(name,os.path.getsize(D+name)//1024)
# jersey: 24 wales of interlocked V stitches
w=24;c=30;u=(x*w)%1;v=y*c;side=np.where(u<.5,u*2,2-u*2);ph=(v+side*.55)%1;h=np.sin(np.pi*np.clip(side,0,1))**.6*(.55+.45*np.sin(2*np.pi*ph))+.13*pn(60,2);save(h,'jersey.jpg',2.2)
# denim: 3/1 right-hand twill
n=48;a=np.floor(x*n);b=np.floor(y*n);t=(a+b)%4;warp=t!=0;fx=(x*n)%1;fy=(y*n)%1;h=np.where(warp,np.sin(np.pi*fx)**.7*(.75+.25*np.sin(np.pi*fy)),.45*np.sin(np.pi*fy)**.7)+.12*pn(70,3);save(h,'denim.jpg',1.5)
im=np.stack([pn(5,4),pn(16,5),pn(60,6)],2);cv2.imwrite(D+'noise.jpg',np.clip(im*40+128,0,255).astype(np.uint8),[1,92,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
