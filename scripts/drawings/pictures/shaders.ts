// The painter's hand, for one icon at a time.
//
// SOLID looks at a solid model and RELIEF at a drawing raised off the sheet.
// Both lay matte mineral pigment in three washes, darker toward the edge,
// and never a shine. Then LINE follows the edges with a brush of ink, FLOW
// finds which way the color runs, and HAND goes over it all in strokes that
// lie along it, with the grain of the paper showing through.
import type { Model } from "./models";

export const VERT = `#version 300 es
  in vec2 aP;
  out vec2 vUv;
  void main(){
    vUv=aP*.5+.5;
    gl_Position=vec4(aP,0.,1.);
  }
`;

const NOISE = `#version 300 es
  precision highp float;
  precision highp int;
  float h1(vec2 p){
    uvec2 q = uvec2(ivec2(floor(p)) + 32768);
    q = 1103515245U * ((q >> 1U) ^ q.yx);
    return float(1103515245U * (q.x ^ (q.y >> 3U))) / float(0xffffffffU);
  }
  float vn(vec2 p){
    vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
    return mix(mix(h1(i), h1(i + vec2(1, 0)), u.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p, int o){
    float a = .5, s = 0., n = 0.;
    mat2 m = mat2(.8, .6, -.6, .8);
    for (int i = 0; i < o; i++) {
      s += a * vn(p);
      n += a;
      a *= .5;
      p = m * p * 2.03 + 17.3;
    }
    return s / n;
  }
`;

const vec = (values: number[]) =>
  `vec${values.length}(${values.map((v) => v.toFixed(3)).join(",")})`;

export const SOLID = (model: Model) => `${NOISE}
  uniform vec2 uRes;
  uniform sampler2D uT;
  in vec2 vUv;
  layout(location=0) out vec4 oC;
  layout(location=1) out vec4 oG;
  const float PI=3.14159265;
  mat2 rot(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,-s,s,c);
  }
  float smin(float a,float b,float k){
    float h=clamp(.5+.5*(b-a)/k,0.,1.);
    return mix(b,a,h)-k*h*(1.-h);
  }
  float smax(float a,float b,float k){
    return -smin(-a,-b,k);
  }
  float ball(vec3 p,float r){
    return length(p)-r;
  }
  float egg(vec3 p,vec3 r){
    float a=length(p/r),b=length(p/(r*r));
    return a*(a-1.)/b;
  }
  float cap(vec3 p,vec3 a,vec3 b,float r){
    vec3 q=p-a,d=b-a;
    return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r;
  }
  float rbox(vec3 p,vec3 b,float r){
    vec3 q=abs(p)-b+r;
    return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;
  }
  float box2(vec2 p,vec2 b,float r){
    vec2 q=abs(p)-b+r;
    return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
  }
  float cyl(vec3 p,float r,float h,float e){
    vec2 q=vec2(length(p.xz)-r,abs(p.y)-h)+e;
    return min(max(q.x,q.y),0.)+length(max(q,0.))-e;
  }
  float ring(vec3 p,float R,float r){
    return length(vec2(length(p.xz)-R,p.y))-r;
  }
  float slab(float d,float z,float h,float e){
    vec2 q=vec2(d,abs(z)-h)+e;
    return min(max(q.x,q.y),0.)+length(max(q,0.))-e;
  }
  float seg2(vec2 p,vec2 a,vec2 b){
    vec2 q=p-a,d=b-a;
    return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));
  }
  float blossom(vec2 p,float r){
    float a=atan(p.x,p.y),s=2.*PI/5.;
    a=mod(a+s*.5,s)-s*.5;
    vec2 q=length(p)*vec2(sin(a),cos(a));
    return length(q-vec2(0.,r*.60))-r*.44;
  }
  float star(vec2 p,float r){
    const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-k1.x,k1.y);
    p.x=abs(p.x);
    p-=2.*max(dot(k1,p),0.)*k1;
    p-=2.*max(dot(k2,p),0.)*k2;
    p.x=abs(p.x);
    p.y-=r;
    vec2 ba=.46*vec2(-k1.y,k1.x)-vec2(0,1);
    float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);
    return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);
  }
  vec2 mn(vec2 a,vec2 b){
    return a.x<b.x?a:b;
  }
  struct Stuff {
    vec3 a;
    float gl;
  };
  const vec3 CRIMSON=vec3(.690,.216,.153),GILT=vec3(.800,.604,.271),JADE=vec3(.129,.478,.404),IVORY=vec3(.925,.863,.725),HEMP=vec3(.780,.655,.447),WOOD=vec3(.435,.267,.173),VIOLET=vec3(.439,.314,.549),INDIGO=vec3(.169,.388,.541),ROSE=vec3(.831,.494,.514),CELADON=vec3(.624,.792,.706),INK=vec3(.094,.180,.200);
  void gilt(inout Stuff s){
    s.a=GILT;
    s.gl=1.;
  }
  void silk(inout Stuff s,vec3 c){
    s.a=c;
    s.gl=0.;
  }
  void wood(inout Stuff s,vec2 u){
    s.a=WOOD*mix(.86,1.18,step(.52,fbm(u*vec2(3.,30.),3)));
    s.gl=0.;
  }
  ${model.form}
${model.stuff}
  vec3 nrm(vec3 p){
    vec2 e=vec2(.0016,-.0016);
    return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);
  }
  float shade_(vec3 o,vec3 l){
    float r=1.,t=.03;
    for(int i=0;i<54;i++){
      float d=map(o+l*t).x;
      r=min(r,9.*d/t);
      t+=clamp(d,.014,.14);
      if(r<.01||t>3.) break;
    }
    return clamp(r,0.,1.);
  }
  float ao(vec3 p,vec3 n){
    float a=0.,w=1.;
    for(int i=1;i<6;i++){
      float h=.055*float(i);
      a+=(h-map(p+n*h).x)*w;
      w*=.74;
    }
    return clamp(1.-1.9*a,0.,1.);
  }
  const vec3 KEY=normalize(vec3(-.52,.80,.56));
  void main(){
    vec2 u=(vUv*2.-1.)*${model.zoom.toFixed(3)};
    u+=${vec(model.middle ?? [0, 0])};
    vec3 dir=normalize(${vec(model.eye)}),ro=dir*9.;
    vec3 f=-dir,r=normalize(cross(f,vec3(0,1,0))),q=cross(r,f);
    vec3 rd=normalize(f+(u.x*r+u.y*q)*.105),oo=ro+(u.x*r+u.y*q)*.055;
    float t=6.;
    float m=-1.;
    for(int i=0;i<300;i++){
      vec2 d=map(oo+rd*t);
      if(d.x<.0009){
        m=d.y;
        break;
      }
      t+=d.x*0.75;
      if(t>12.) break;
    }
    if(m<0.){
      oC=vec4(0.);
      oG=vec4(0.);
      return;
    }
    vec3 p=oo+rd*t,n=nrm(p);
    if(dot(n,rd)>0.) n=-n;
    Stuff s=Stuff(vec3(.6),0.);
    vec3 n0=n;
    skin(m,p,n,s);
    float o=ao(p,n0),sh=shade_(p+n0*.02,KEY),face_=max(dot(n0,-rd),0.);
    // matte pigment in three washes, darker toward the contour, never a shine
    float v=(dot(n,KEY)*.5+.5)*mix(.74,1.,sh)*mix(.66,1.,o)+(fbm(vUv*13.,4)-.5)*.13;
    vec3 low=mix(s.a*vec3(.56,.63,.68),INK,.10),high=mix(s.a,vec3(.984,.945,.839),s.gl>.5?.62:.34);
    vec3 c=mix(low,s.a,smoothstep(.40,.50,v));
    c=mix(c,high,smoothstep(.76,.83,v)*(s.gl>.5?1.:.75));
    c=mix(c,c*vec3(.66,.72,.76),smoothstep(.52,.12,face_)*.75);
    c=mix(c,INK,smoothstep(.42,.10,o)*.45);
    oC=vec4(clamp(c,0.,1.),1.);
    oC.a=.5+m/64.;
    oG=vec4(n0*.5+.5,clamp((t-7.)/4.,.01,1.));
  }
`;

export const RELIEF = `${NOISE}
  uniform sampler2D uH,uA;
  uniform vec2 uRes;
  in vec2 vUv;
  layout(location=0) out vec4 oC;
  layout(location=1) out vec4 oG;
  const vec3 INK=vec3(.094,.180,.200),KEY=normalize(vec3(-.50,.66,.62));
  float H(vec2 p){
    return texture(uH,p).r;
  }
  void main(){
    vec4 h=texture(uH,vUv),a=texture(uA,vUv);
    if(h.g<.5){
      oC=vec4(0.);
      oG=vec4(0.);
      return;
    }
    vec2 e=1.6/uRes;
    float dx=H(vUv+vec2(e.x,0.))-H(vUv-vec2(e.x,0.)),dy=H(vUv+vec2(0.,e.y))-H(vUv-vec2(0.,e.y));
    vec2 g=clamp(vec2(dx,dy)/(3.2/uRes.x),-3.2,3.2);
    float bump=fbm(vUv*26.,4);
    vec3 n=normalize(vec3(-g*.34,1.));
    vec2 lay=vUv-.5;
    float wash=dot(lay,normalize(vec2(-.6,.8)))*.26+(fbm(vUv*5.+h.b*3.7,4)-.5)*.30;
    float sh=1.;
    for(int i=1;i<26;i++){
      float t=float(i)*.0055;
      float up=H(vUv+KEY.xy*t)-(h.r+KEY.z*t*.62+.004);
      sh=min(sh,1.-smoothstep(0.,.018,up));
    }
    float o=0.;
    for(int k=0;k<28;k++){
      float w=float(k)*2.39996,r=.052*sqrt((float(k)+.5)/28.);
      o+=clamp((H(vUv+vec2(cos(w),sin(w))*r)-h.r)*9.,0.,1.);
    }
    o=clamp(1.-1.9*o/28.,0.,1.);
    bool gold=a.a>.75&&a.a<.95;
    vec3 A=a.rgb;
    float grain=fbm(vUv*vec2(70.,9.)+bump,3);
    if(a.a>.55&&a.a<.75) A*=mix(.90,1.10,smoothstep(.44,.58,grain));
    float v=(dot(n,KEY)*.5+.5)*mix(.74,1.,sh)*mix(.66,1.,o)+(fbm(vUv*13.,4)-.5)*.13+wash*.62-.035;
    vec3 low=mix(A*vec3(.56,.63,.68),INK,.10),high=mix(A,vec3(.984,.945,.839),gold?.60:.34);
    vec3 c=mix(low,A,smoothstep(.56,.70,v));
    c=mix(c,high,smoothstep(.885,.965,v)*(gold?.62:.50));
    c=mix(c,c*vec3(.66,.72,.76),smoothstep(.80,.45,n.z)*.55);
    c=mix(c,INK,smoothstep(.42,.10,o)*.35);
    oC=vec4(clamp(c,0.,1.),.5+h.b/64.);
    oG=vec4(n*.5+.5,clamp(.9-h.r*1.6,.01,1.));
  }
`;

export const LINE = `${NOISE}
  uniform sampler2D uS,uG;
  uniform vec2 uRes;
  uniform float uPen;
  in vec2 vUv;
  layout(location=0) out vec4 oC;
  void main(){
    vec4 c=texture(uS,vUv),g=texture(uG,vUv);
    vec2 px=1./uRes;
    float edge=0.;
    float w=uPen*(1.+.85*(fbm(vUv*6.,3)-.5)*2.)*(1.+.30*dot(normalize(vUv-.5+1e-4),normalize(vec2(1.,-1.))));
    float best=1e3;
    vec3 col=vec3(0.);
    for(int k=0;k<48;k++){
      float a=float(k)*2.39996,r=sqrt((float(k)+.5)/48.)*w;
      vec2 o=vec2(cos(a),sin(a))*r;
      vec4 s=texture(uS,vUv+o*px);
      if(s.a>0.&&r<best){
        best=r;
        col=s.rgb;
      }
      if(c.a>0.&&r<w*.42){
        if(s.a==0.) continue;
        vec4 h=texture(uG,vUv+o*px);
        float dz=h.a-g.a;
        if(dz>.012) edge=max(edge,smoothstep(.012,.03,dz));
        if(abs(s.a-c.a)>.008) edge=max(edge,.42);
      }
    }
    vec3 ink=vec3(.094,.180,.200);
    if(c.a>0.){
      oC=vec4(mix(c.rgb,mix(ink,c.rgb*.42,.55),edge*.92),1.);
      return;
    }
    if(best<w){
      oC=vec4(mix(ink,col*.40,.50),smoothstep(w,w-2.5,best));
      return;
    }
    oC=vec4(ink,0.);
  }
`;

export const FLOW = `${NOISE}
  uniform sampler2D uS;
  uniform vec2 uRes;
  in vec2 vUv;
  layout(location=0) out vec4 oC;
  vec3 at(vec2 o){
    return texture(uS,vUv+o/uRes).rgb;
  }
  void main(){
    vec3 s=vec3(0.);
    float n=0.;
    for(int j=-4;j<=4;j++) for(int i=-4;i<=4;i++){
      vec2 o=vec2(i,j)*1.5;
      float w=exp(-dot(o,o)/18.);
      vec3 x=(at(o+vec2(1.5,0))-at(o-vec2(1.5,0))),y=(at(o+vec2(0,1.5))-at(o-vec2(0,1.5)));
      s+=w*vec3(dot(x,x),dot(x,y),dot(y,y));
      n+=w;
    }
    oC=vec4(s/n,1.);
  }
`;

export const HAND = `${NOISE}
  uniform sampler2D uS,uF;
  uniform vec2 uRes;
  uniform float uSize;
  in vec2 vUv;
  layout(location=0) out vec4 oC;
  vec3 stroke(){
    vec3 t=texture(uF,vUv).xyz;
    float q=sqrt(max((t.x-t.z)*(t.x-t.z)+4.*t.y*t.y,0.)),l1=.5*(t.x+t.z+q),l2=.5*(t.x+t.z-q);
    vec2 v=vec2(l1-t.x,-t.y);
    v=length(v)>1e-7?normalize(v):vec2(0.,1.);
    float phi=-atan(v.y,v.x),A=l1+l2>1e-7?(l1-l2)/(l1+l2):0.;
    float a=uSize*clamp(1.+A,.1,2.),b=uSize*clamp(1./(1.+A),.1,2.),c=cos(phi),s=sin(phi);
    mat2 SR=mat2(.5/a,0.,0.,.5/b)*mat2(c,-s,s,c);
    int mx=int(sqrt(a*a*c*c+b*b*s*s)),my=int(sqrt(a*a*s*s+b*b*c*c));
    vec4 m[8];
    vec3 e[8];
    for(int k=0;k<8;k++){
      m[k]=vec4(0.);
      e[k]=vec3(0.);
    }
    for(int j=-my;j<=my;j++) for(int i=-mx;i<=mx;i++){
      vec2 p=SR*vec2(i,j);
      float d=dot(p,p);
      if(d>.25) continue;
      vec3 col=texture(uS,vUv+vec2(i,j)/uRes).rgb;
      float g=exp(-3.125*d);
      float an=atan(p.y,p.x);
      for(int k=0;k<8;k++){
        float u=d<1e-6?.125:pow(max(cos(an-float(k)*.785398),0.),4.);
        u*=g;
        m[k]+=vec4(col*u,u);
        e[k]+=col*col*u;
      }
    }
    vec4 o=vec4(0.);
    for(int k=0;k<8;k++){
      if(m[k].w<1e-6) continue;
      vec3 mean=m[k].rgb/m[k].w,var=abs(e[k]/m[k].w-mean*mean);
      float w=1./(1.+pow(5000.*(var.r+var.g+var.b),4.));
      o+=vec4(mean*w,w);
    }
    return o.w>0.?o.rgb/o.w:texture(uS,vUv).rgb;
  }
  void main(){
    vec4 s=texture(uS,vUv);
    vec3 c=mix(stroke(),s.rgb,.45);
    float l=dot(c,vec3(.3,.59,.11)),settle=fbm(vUv*9.+.6*fbm(vUv*5.,4),5)-.5,grain=fbm(vUv*uRes*.20,3)-.5;
    c*=1.+settle*.15+grain*.10*mix(1.,.5,l);
    oC=vec4(clamp(c,0.,1.),s.a);
  }
`;
