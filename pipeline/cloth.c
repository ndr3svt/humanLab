// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC cloth.c -o libcloth.so -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
// x: garment verts (n*3) in/out; B,N: collider verts+normals for every pose step (S*m*3)
// cand: candidate collider ids per vertex (cs offsets); thick per vertex; pin per vertex 0..1 with target track Q (S*n*3)
void sim(int n,float*x,int m,int S,const float*B,const float*N,const int*cs,const int*cand,const float*thick,const float*pin,const float*Q,
 int ne,const int*e,const float*l0,int nb,const int*be,const float*bl,float kb,float grav,int sub,int hold,float fric){
 float*v=calloc(3*n,4),*p=malloc(12*n);float*dx=malloc(12*n);float*cnt=malloc(4*n);
 float dt=1.f/(60*sub);int T=S+hold;
 for(int t=0;t<T;t++){int s=t<S?t:S-1;const float*b=B+(long)3*m*s,*nn=N+(long)3*m*s,*q=Q+(long)3*n*s;float damp=t<S?.985f:.97f;
  for(int k=0;k<sub;k++){
   #pragma omp parallel for
   for(int i=0;i<n;i++){v[3*i+1]-=grav*dt;for(int c=0;c<3;c++){v[3*i+c]*=damp;float d=v[3*i+c]*dt;if(d>1)d=1;if(d<-1)d=-1;p[3*i+c]=x[3*i+c]+d;}}
   for(int it=0;it<16;it++){
    // Jacobi-averaged distance constraints
    memset(dx,0,12*n);memset(cnt,0,4*n);
    for(int j=0;j<ne;j++){int a=e[2*j],c=e[2*j+1];float d0=p[3*a]-p[3*c],d1=p[3*a+1]-p[3*c+1],d2=p[3*a+2]-p[3*c+2];float l=sqrtf(d0*d0+d1*d1+d2*d2)+1e-9f;float r=(l-l0[j])/l;if(r<0)r*=.5f; r*=.5f;
      dx[3*a]-=r*d0;dx[3*a+1]-=r*d1;dx[3*a+2]-=r*d2;dx[3*c]+=r*d0;dx[3*c+1]+=r*d1;dx[3*c+2]+=r*d2;cnt[a]+=1;cnt[c]+=1;}
    for(int j=0;j<nb;j++){int a=be[2*j],c=be[2*j+1];float d0=p[3*a]-p[3*c],d1=p[3*a+1]-p[3*c+1],d2=p[3*a+2]-p[3*c+2];float l=sqrtf(d0*d0+d1*d1+d2*d2)+1e-9f;float r=(l-bl[j])/l*.5f*kb;
      dx[3*a]-=r*d0;dx[3*a+1]-=r*d1;dx[3*a+2]-=r*d2;dx[3*c]+=r*d0;dx[3*c+1]+=r*d1;dx[3*c+2]+=r*d2;cnt[a]+=kb;cnt[c]+=kb;}
    #pragma omp parallel for schedule(dynamic,256)
    for(int i=0;i<n;i++){float w=cnt[i]>0?1.7f/cnt[i]:0;float*P=p+3*i;for(int c=0;c<3;c++)P[c]+=dx[3*i+c]*w;
      if(pin[i]>0)for(int c=0;c<3;c++)P[c]+=(q[3*i+c]-P[c])*pin[i];
      if(it%5==4||it==15){float bd=1e9;int bi=-1;for(int k2=cs[i];k2<cs[i+1];k2++){int j=cand[k2];float a=P[0]-b[3*j],g=P[1]-b[3*j+1],h=P[2]-b[3*j+2];float d=a*a+g*g+h*h;if(d<bd){bd=d;bi=j;}}
       if(bi>=0){const float*o=b+3*bi,*u=nn+3*bi;float d=(P[0]-o[0])*u[0]+(P[1]-o[1])*u[1]+(P[2]-o[2])*u[2];float g=thick[i]-d;if(g>0){if(g>3)g=3;for(int c=0;c<3;c++){P[c]+=g*u[c];}
         if(it==15){for(int c=0;c<3;c++){float mv=P[c]-x[3*i+c];float bv=t<S&&t>0?(b[3*bi+c]-(b-3*m)[3*bi+c])/sub:0;P[c]-=(mv-bv)*fric;}}}}}
    }}
   #pragma omp parallel for
   for(int i=0;i<3*n;i++){v[i]=(p[i]-x[i])/dt;x[i]=p[i];}
  }}
 free(v);free(p);free(dx);free(cnt);}
