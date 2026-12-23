// gcc -O3 -march=native -ffast-math -shared -fPIC rast.c -o librast.so -lm
#include <math.h>
#include <string.h>
// verts: screen x,y,z (z smaller=closer). writes tri id + bary into buffers
void raster(const float*v,const int*f,int nf,int W,int H,int*tid,float*bc,float*zb){
 for(long i=0;i<(long)W*H;i++){tid[i]=-1;zb[i]=1e30f;}
 for(int t=0;t<nf;t++){const float*a=v+3*f[3*t],*b=v+3*f[3*t+1],*c=v+3*f[3*t+2];
  float d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(fabsf(d)<1e-12f)continue;
  int x0=floorf(fminf(a[0],fminf(b[0],c[0]))),x1=ceilf(fmaxf(a[0],fmaxf(b[0],c[0])));
  int y0=floorf(fminf(a[1],fminf(b[1],c[1]))),y1=ceilf(fmaxf(a[1],fmaxf(b[1],c[1])));
  if(x0<0)x0=0;if(y0<0)y0=0;if(x1>=W)x1=W-1;if(y1>=H)y1=H-1;
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float px=x+.5f,py=y+.5f;
   float w1=((px-a[0])*(c[1]-a[1])-(c[0]-a[0])*(py-a[1]))/d,w2=((b[0]-a[0])*(py-a[1])-(px-a[0])*(b[1]-a[1]))/d,w0=1-w1-w2;
   if(w0<-1e-5f||w1<-1e-5f||w2<-1e-5f)continue;float z=w0*a[2]+w1*b[2]+w2*c[2];long i=(long)y*W+x;
   if(z<zb[i]){zb[i]=z;tid[i]=t;bc[3*i]=w0;bc[3*i+1]=w1;bc[3*i+2]=w2;}}}}
