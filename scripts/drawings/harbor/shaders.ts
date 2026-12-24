// The painter's hand, as shaders. RELIEF settles the finished ground, DRAG
// pulls noise down its slopes into the marks of a dry brush, VIEW finds what
// the painter sees in every spot of the sheet, and WASH paints it: ink, then
// color, then gold, a low light from one side, and mist at the last. In this
// tradition a fold is dark at its crest and gone at its foot.
const NOISE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uint uhash(uvec2 q){ q = 1103515245U * ((q >> 1U) ^ (q.yx)); uint n = 1103515245U * ((q.x) ^ (q.y >> 3U)); return n; }
float hash1(vec2 p){ return float(uhash(uvec2(ivec2(floor(p)) + 32768))) * (1.0 / float(0xffffffffU)); }
vec2 hash2(vec2 p){ return vec2(hash1(p), hash1(p + 71.0)); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash1(i), hash1(i+vec2(1,0)), u.x), mix(hash1(i+vec2(0,1)), hash1(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p, int oct){ float a=.5, s=0., n=0.; mat2 m = mat2(.8,.6,-.6,.8); for(int i=0;i<oct;i++){ s+=a*vnoise(p); n+=a; a*=.5; p=m*p*2.03+17.3; } return s/n; }
`;
export const RELIEF = (path: string) => `${NOISE}
uniform sampler2D uL0,uL1; uniform vec4 uBox,uWhole; in vec2 vUv; layout(location=0) out vec4 oH; layout(location=1) out vec4 oM;
${path}
vec4 cub(float x){ float x2=x*x,x3=x2*x; return vec4(-x3+3.*x2-3.*x+1.,3.*x3-6.*x2+4.,-3.*x3+3.*x2+3.*x+1.,x3)/6.; }
vec4 bic(sampler2D s,vec2 uv){ vec2 sz=vec2(textureSize(s,0)); uv=uv*sz-.5; vec2 f=fract(uv); uv-=f; vec4 X=cub(f.x),Y=cub(f.y); vec4 c=uv.xxyy+vec2(-.5,1.5).xyxy; vec4 S=vec4(X.xz+X.yw,Y.xz+Y.yw); vec4 o=(c+vec4(X.yw,Y.yw)/S)/sz.xxyy; float sx=S.x/(S.x+S.y), sy=S.z/(S.z+S.w); return mix(mix(textureLod(s,o.yw,0.),textureLod(s,o.xw,0.),sx),mix(textureLod(s,o.yz,0.),textureLod(s,o.xz,0.),sx),sy); }
vec2 wrp(vec2 p){ return p+.34*(vec2(fbm(p*1.3+2.,3),fbm(p*1.3+52.,3))-.5)+.10*(vec2(fbm(p*5.+2.,3),fbm(p*5.+52.,3))-.5); }
void main(){ vec2 p=mix(uBox.xy,uBox.zw,vUv); vec2 q=(wrp(p)-uWhole.xy)/(uWhole.zw-uWhole.xy); vec4 a=bic(uL0,q); float hue=bic(uL1,q).x; float h=a.x; float land=smoothstep(0.,.8,h);
  h+=land*(.20*(fbm(p*1.7,5)-.5)+.07*(1.-2.*abs(2.*fbm(p*5.,4)-1.))+.022*(1.-2.*abs(2.*fbm(p*17.,4)-1.)));
  float pd=1e3, ph=0., pt=0.; for(int i=0;i<NPATH-1;i++){ vec3 A=PATH[i], B=PATH[i+1]; vec2 ab=B.xz-A.xz; float t=clamp(dot(p-A.xz,ab)/dot(ab,ab),0.,1.); float d=length(p-A.xz-ab*t); if(d<pd){pd=d; ph=mix(A.y,B.y,t); pt=(float(i)+t)/float(NPATH-1);} }
  float w=mix(.036,.024,pt); h=min(h,mix(ph+pd*.22,h,smoothstep(.55,1.25,pd))); h=mix(h,ph,smoothstep(w*6.,w*1.3,pd)*.95); vec2 pv=p-PAV.xz; h=mix(h,PAV.y,smoothstep(1.35,.86,length(pv))*.98);
  oH=vec4(h,0,0,1); oM=vec4(smoothstep(w*1.25,w*.55,pd)*smoothstep(.02,.16,pt),hue,a.y,a.z); }`;
export const DRAG = `${NOISE}
uniform sampler2D uH; uniform vec4 uBox; uniform float uFine; in vec2 vUv; out vec4 o;
float H(vec2 p){ return textureLod(uH,(p-uBox.xy)/(uBox.zw-uBox.xy),0.).r; }
void main(){ vec2 p=mix(uBox.xy,uBox.zw,vUv); if(H(p)<-.3){ o=vec4(.5); return; } vec4 s=vec4(0); float n=0.; for(int k=-1;k<=1;k+=2){ vec2 q=p; for(int i=0;i<30;i++){ float e=.045; vec2 g=vec2(H(q+vec2(e,0))-H(q-vec2(e,0)),H(q+vec2(0,e))-H(q-vec2(0,e)))/(2.*e); float l=length(g); g/=max(l,.05); q+=g*float(k)*.020/uFine; float w=exp(-float(i*i)/300.); s+=w*vec4(vnoise(q*30.*uFine),vnoise(q*13.+9.),vnoise(q*62.*uFine+3.),fbm(q*6.+20.,3)); n+=w; } } s/=n; o=clamp((s-.5)*vec4(3.4,2.8,3.6,2.2)+.5,0.,1.); }`;
export const VIEW = `${NOISE}
uniform vec4 uBox,uNear; bool near_(vec2 p){ return p.x>uNear.x&&p.x<uNear.z&&p.y>uNear.y&&p.y<uNear.w; } vec2 Tn(vec2 p){ return (p-uNear.xy)/(uNear.zw-uNear.xy); } vec2 T(vec2 p){ return (p-uBox.xy)/(uBox.zw-uBox.xy); }
uniform sampler2D uH,uHn; float H(vec2 p){ return near_(p)?textureLod(uHn,Tn(p),0.).r:textureLod(uH,T(p),0.).r; }
uniform vec3 uCam; uniform vec4 uView;
in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float march(vec3 ro, vec3 rd, float t0, float tmax){ float t=t0, pt=t0, ph=1.;
  for(int i=0;i<2200;i++){ vec3 p=ro+rd*t; if(p.y>17.&&rd.y>0.) return -1.; float d=p.y-H(p.xz);
    if(d<0.){ float a=pt,b=t; for(int k=0;k<9;k++){ float m=.5*(a+b); vec3 q=ro+rd*m; if(q.y<H(q.xz)) b=m; else a=m; } return b; }
    pt=t; t+=max(.0009*t,.13*d); if(t>tmax) return -1.; } return -1.; }
void main(){ vec2 s=(vUv*2.-1.)*vec2(uView.y,uView.y/uView.z); float cp=cos(uView.x), sp=sin(uView.x);
  vec3 rd=normalize(vec3(s.x, s.y*cp+sp, cp-s.y*sp)); float cy=cos(uView.w), sy=sin(uView.w); rd.xz=mat2(cy,-sy,sy,cy)*rd.xz;
  float t=march(uCam,rd,2.,75.); float tw=rd.y<0.?-uCam.y/rd.y:1e9;
  o0=vec4(-1.,0,0,0); o1=vec4(-1.,0,0,0);
  if(t>0.&&t<tw){ vec3 p=uCam+rd*t; o0=vec4(t,p.x,p.z,1.); }
  else if(tw<75.){ vec3 p=uCam+rd*tw; o0=vec4(tw,p.x,p.z,2.);
    float k=1./(1.+tw*.05); vec2 r=vec2(fbm(p.xz*vec2(1.1,5.5),4)-.5, fbm(p.xz*vec2(1.3,7.5)+31.,4)-.5)*.11*k;
    vec3 rr=normalize(vec3(rd.x+r.x*.5,-rd.y*(1.)+r.y*.6,rd.z)); float t2=march(p+vec3(0,.01,0),rr,.02,60.); if(t2>0.){ vec3 q=p+rr*t2; o1=vec4(t2,q.x,q.z,q.y); } } }`;
export const WASH = `${NOISE}
uniform vec4 uBox,uNear; bool near_(vec2 p){ return p.x>uNear.x&&p.x<uNear.z&&p.y>uNear.y&&p.y<uNear.w; } vec2 Tn(vec2 p){ return (p-uNear.xy)/(uNear.zw-uNear.xy); } vec2 T(vec2 p){ return (p-uBox.xy)/(uBox.zw-uBox.xy); }
uniform sampler2D uH,uHn; float H(vec2 p){ return near_(p)?textureLod(uHn,Tn(p),0.).r:textureLod(uH,T(p),0.).r; }
uniform sampler2D uM,uD,uMn,uDn,u0,u1; uniform vec3 uCam; uniform vec4 uView; uniform vec2 uRes;
uniform vec3 cInk,cMal,cMalL,cAz,cAzL,cStone,cStoneL,cPale,cGold,cGoldHi,cMist,cSky0,cSky1,cSky2,cWat0,cWat1,cGlow; uniform vec4 uK; uniform vec2 uK2; uniform vec3 uK3; uniform vec2 uGlow; uniform vec3 uLit,cOrb; uniform vec4 uOrb;
in vec2 vUv; out vec4 oC;
float curv(vec2 p,float e){ float s=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854; s+=H(p+e*vec2(cos(a),sin(a))); } return (H(p)-s/8.)/e; }
vec2 A(vec2 uv){ return uv*vec2(uView.z,1.); }
vec3 orb(vec3 c,vec2 uv);
vec3 sky(vec2 uv){ float y=uv.y; vec3 c=mix(cSky2,cSky1,smoothstep(.36,.62,y)); c=mix(c,cSky0,smoothstep(.55,1.,y)); vec2 a=A(uv);
  vec2 q=a+.35*vec2(fbm(a*1.6,5),fbm(a*1.6+8.,5)); float w=fbm(q*vec2(1.5,3.2)+3.,7); c=mix(c,mix(cSky0,cMist,.55),smoothstep(.44,.70,w)*.34); c=mix(c,cSky0,smoothstep(.52,.36,w)*.3);
  float g=length((uv-uGlow)*vec2(uView.z,1.25)); return mix(c,cGlow,exp(-g*g*uK3.z)*.5); }
// The sun is a plain pale disc. The moon has its seas, and a thread of cloud across it.
vec3 orb(vec3 c,vec2 uv){ vec2 o=(uv-uOrb.xy)*vec2(uView.z,1.)/uOrb.z; float r=length(o); vec2 q=o+.25*vec2(fbm(o*2.+4.,4),fbm(o*2.+31.,4)); float sea=fbm(q*1.5+vec2(11.3,4.1),6), fine=fbm(q*9.,4);
  vec3 disc=mix(cOrb,cOrb*vec3(.84,.79,.70),smoothstep(.40,.66,sea)*.8*uK.w); disc*=1.+(fine-.5)*.10*uK.w; disc*=1.05-.13*r*r;
  float veil=smoothstep(.46,.74,fbm(vec2(o.x*.45,o.y*2.4)+2.,6))*smoothstep(.35,-1.,o.y); c=mix(c,cOrb,(exp(-r*r*.10)*.15+exp(-r*.9)*.34)*uOrb.w);
  return mix(c,disc,smoothstep(1.012,.985,r)*uOrb.w*(1.-.8*veil)*mix(smoothstep(-1.25,.5,o.y),1.,uK.w)); }
// Ink, then color, then gold: a fold is dark at its crest and gone at its foot.
vec3 pigment(vec2 p,float t,vec2 uv){ float h=H(p); bool nr=near_(p); vec2 tp=nr?Tn(p):T(p); vec4 m=nr?textureLod(uMn,tp,0.):textureLod(uM,tp,0.), d=nr?textureLod(uDn,tp,0.):textureLod(uD,tp,0.); float px=t*uView.y*2./uRes.x; vec2 a=A(uv);
  float e=max(.10,px*3.); vec2 g=vec2(H(p+vec2(e,0))-H(p-vec2(e,0)),H(p+vec2(0,e))-H(p-vec2(0,e)))/(2.*e);
  float big=fbm(a*5.+p*.35,6), med=fbm(a*17.+p*1.1,5), gran=fbm(a*150.,4);
  float side=smoothstep(-.35,.45,(g.x*.86+g.y*.25)/max(length(g),.3)+(med-.5)*.9);
  float near=smoothstep(34.,10.,t); float rel=clamp(mix(m.z,m.w,.55)+(big-.5)*.34,0.,1.), crest=clamp(m.z*.5+m.w*.5+(med-.5)*.3,0.,1.);
  float az=smoothstep(.1,.95,m.y)*(1.-smoothstep(1.1,1.8,m.y)), st=smoothstep(1.1,1.8,m.y); az=clamp(az+(big-.5)*1.5*(1.-st),0.,1.);
  vec3 body=mix(mix(cMal,cAz,az),cStone,st), lit=mix(mix(cMalL,cAzL,az),cStoneL,st);
  // the wash: wet, uneven, pooling at its own edges
  float load=mix(.30,.86,smoothstep(.12,.80,rel))*(.62+.76*big)*mix(.66,1.10,side); float pool=smoothstep(.05,.0,abs(med-.52))*.10+smoothstep(.55,.75,med)*.10; load=clamp(load+pool*(.4+rel),0.,1.);
  vec3 c=mix(cPale,lit,smoothstep(.02,.45,load)); c=mix(c,body,smoothstep(.40,.98,load)); c=mix(c,mix(cPale,cMist,.4+.5*uK.w),smoothstep(.38,.05,rel)*uK2.x);
  // the ink: dense at a crest, broken by the grain of the brush below it
  float tone=mix(.05,.78,side)*smoothstep(.22,1.,crest)+.34*smoothstep(.74,1.,crest)+st*.20*smoothstep(.2,.8,rel); tone*=.55+.95*big; tone*=mix(.42,1.,near);
  float dry=clamp(.44*d.x+.30*d.y+.12*d.z+.20*gran+(d.w-.5)*.45,0.,1.); float ink=smoothstep(dry-.10,dry+.26,tone*1.02);
  float deep=smoothstep(.55,1.05,tone+(med-.5)*.5);
  c=mix(c,mix(body,cInk,.62),ink*uK.x*.80); c=mix(c,cInk,deep*uK.x*.72*(.4+.6*st+.25*side));
  // hemp fiber strokes: short, thin and dark, laid over the dry wash in tufts
  float tuft=smoothstep(.44,.62,d.w*.6+big*.5)*smoothstep(.10,.42,rel)*near; float fib=smoothstep(.62,.72,d.z+.10*(gran-.5))*.75+smoothstep(.66,.76,d.x+.12*(gran-.5)); c=mix(c,mix(body,cInk,.75),clamp(fib,0.,1.)*tuft*(.30+.38*side)*uK.x);
  float lift=smoothstep(.38,.28,d.z)*smoothstep(.45,.62,d.y)*near*(1.-side)*smoothstep(.2,.6,rel); c=mix(c,mix(lit,cPale,.45),lift*.34);
  // moss dots, where the rock turns over
  vec2 md=a*300.; float dot1=smoothstep(.76,.84,vnoise(md))*smoothstep(.50,.66,fbm(a*13.+2.,4))*smoothstep(.45,.8,crest)*near; c=mix(c,cInk,dot1*.55*uK.x);
  // gold leaf along the spine of a fold
  float cv=curv(p,max(.075,px*2.2)); float gate=smoothstep(.50,.60,fbm(p*.36+vec2(4.,9.),3)); float brk=smoothstep(.36,.56,fbm(p*3.4+a*9.,4)); float vein=smoothstep(.14,.26,cv)*smoothstep(.55,.85,m.z)*gate*brk*smoothstep(30.,14.,t)*smoothstep(-10.4,-9.2,p.x)*smoothstep(8.8,7.8,p.x);
  c=mix(c,mix(cGold,cGoldHi,gran*1.3-.1),clamp(vein*uK.y,0.,.92));
  vec3 L=normalize(vec3(.62,.44,.30)); float shd=1.; for(int i=1;i<22;i++){ float q=float(i)*.05*(1.+float(i)*.06); shd=min(shd,.5+6.*(h+L.y/length(L.xz)*q-H(p+normalize(L.xz)*q))/(.35+q)); } shd=clamp(shd,0.,1.);
  vec3 nn=normalize(vec3(-g.x,1.,-g.y)); float sun=shd*smoothstep(.05,.80,dot(nn,L)+(med-.5)*.45+(d.x-.5)*.22);
  c*=mix(uLit.x,uLit.y,sun); c=mix(c,c*vec3(.90,.97,1.06),(1.-sun)*.6); c=mix(c,mix(c,cGlow,.5)*1.06,sun*smoothstep(.35,.95,rel)*uLit.z);
  // the path: worn stone with the light on it, laid in the same wash as the rock
  vec3 pc=mix(cGold,cGoldHi,.35+.6*med+.3*sun); pc=mix(pc,mix(lit,cPale,.5),mix(.34,.10,uK.w)); float worn=smoothstep(.20,.46,fbm(p*6.,5)+.10*(gran-.5)); c=mix(c,pc*mix(.70,1.08,sun),smoothstep(.24,.72,m.x+(gran-.5)*.3)*(.35+.60*worn));
  return c; }
vec3 haze(vec3 c,vec2 p,float h,float t,vec2 uv){ vec2 a=A(uv); float n=fbm(a*vec2(2.2,5.)+vec2(0.,1.6*fbm(a*2.6,4)),6);
  float far=1.-exp(-max(0.,t-14.)*.060*uK.z); float low=exp(-max(h,0.)*(1.15-.014*t))*(.30+.70*smoothstep(10.,24.,t))*(.10+1.55*smoothstep(.3,.7,n))*uK.z;
  float k=clamp(1.-(1.-far*.97)*(1.-clamp(low,0.,.97)),0.,1.); vec3 mc=mix(cMist,sky(vec2(uv.x,max(uv.y,.42))),.35+.4*smoothstep(1.,6.,h)); return mix(c,mc,k); }
void main(){ vec2 uv=vUv, px=1./uRes; vec2 a0=A(uv); vec2 bl=vec2(fbm(a0*120.,3),fbm(a0*120.+40.,3))-.5; vec2 juv=uv+px*uRes.x/2560.*bl*5.; vec4 a=texture(u0,juv); vec3 c;
  if(a.x<0.) c=orb(sky(uv),uv);
  else if(a.w<1.5){ float h=H(a.yz); c=pigment(a.yz,a.x,uv);
    // the outline: one stroke, thick then thin, that sometimes lifts
    float ed=0.; float wd=(.7+2.6*smoothstep(.35,.7,fbm(a0*9.,3)))*uRes.x/2560.; for(int i=0;i<8;i++){ float g=float(i)*.7854; vec4 b=texture(u0,juv+px*wd*vec2(cos(g),sin(g))); float bt=b.x<0.?90.:b.x; ed=max(ed,smoothstep(.03,.10,(bt-a.x)/a.x)); }
    float br=smoothstep(.36,.52,fbm(a0*30.,4)); c=mix(c,mix(cInk,cGold,smoothstep(.54,.60,fbm(a.yz*.40+5.,3))*.9*smoothstep(-10.4,-9.2,a.y)*smoothstep(8.8,7.8,a.y)),ed*br*.72*smoothstep(46.,16.,a.x));
    c=mix(c,cPale,smoothstep(.09,.0,h)*uK2.y); c=haze(c,a.yz,h,a.x,uv); }
  else { vec4 b=texture(u1,juv); float d=a.x; vec3 w=mix(cWat1,cWat0,smoothstep(8.,30.,d)); w=mix(w,sky(vec2(uv.x,.46+.22*smoothstep(30.,8.,d))),.42);
    vec3 rf=vec3(0); float rw=0.; for(int i=-3;i<=3;i++){ float o=float(i)/3.; vec2 q=juv+vec2((vnoise(vec2(uv.y*uRes.y*.35,float(i)))-.5)*.0022,o*(.0025+.011*smoothstep(0.,3.,b.x<0.?3.:b.w))); vec4 bb=texture(u1,q), aa=texture(u0,q); if(aa.w<1.5||bb.x<0.) continue; vec3 r=pigment(bb.yz,d+bb.x,uv); r=haze(r,bb.yz,H(bb.yz),d+bb.x,uv); float w_=smoothstep(6.5,.3,bb.w)*smoothstep(.01,.16,bb.w); rf+=r*w_; rw+=w_; }
    if(rw>0.){ rf/=rw; w=mix(w,mix(rf,cWat1,.16),clamp(rw/7.,0.,1.)*.80*(.72+.28*smoothstep(.3,.6,fbm(a0*vec2(3.,60.),4)))); }
    vec2 wp=a.yz; float calm=smoothstep(7.,17.,d); float st=fbm(wp*vec2(.34,4.2)+.5*fbm(wp*.7,3),4), st2=fbm(wp*vec2(.8,11.)+9.,3); w=mix(w,cPale,smoothstep(.50,.80,st)*mix(.30,.46,calm)*(1.-uK.w*.72)); w=mix(w,mix(cMal,cInk,.5),smoothstep(.62,.8,st2)*.15);
    w=mix(w,cPale,smoothstep(-.10,-.01,H(wp))*uK2.y*.8); float gx=(uv.x-uGlow.x)*uView.z; w=mix(w,cGlow,exp(-gx*gx*7.)*smoothstep(.50,.74,fbm(wp*vec2(1.5,22.)+3.,4))*.65); w*=mix(.90,1.,smoothstep(0.,.22,uv.y));
    // what the sun or the moon leaves on the water: a road of broken light
    float ox=abs(uv.x-uOrb.x)*uView.z, wd=uOrb.z*mix(1.25,.55,smoothstep(9.,34.,d)); float road=exp(-ox*ox/(wd*wd)); float chop=fbm(vec2(wp.x*1.6,wp.y*9.)+.8*fbm(wp*1.7,3),4); float glint=smoothstep(.66-.22*road,.78-.20*road,chop); w=mix(w,cOrb,road*(.10+.80*glint)*uOrb.w*mix(.75,1.,uK.w)*smoothstep(-.01,-.12,H(wp)));
    c=haze(w,wp,.55,d*1.05,uv); }
  // light through the pass, in wide faint shafts
  vec2 sv=(uv-uGlow)*vec2(uView.z,1.); float an=atan(sv.x,-sv.y); float shaft=smoothstep(.42,.72,fbm(vec2(an*3.2,.5),4))*exp(-length(sv)*2.4)*smoothstep(-.08,.10,-sv.y); if(a.x<0.||a.x>17.) c=mix(c,cGlow,shaft*uK3.z*.045);
  float lu=dot(c,vec3(.3,.59,.11)); c=mix(vec3(lu),c,uK3.x); c=mix(c,c*c*(3.-2.*c),uK3.y); oC=vec4(clamp(c,0.,1.),1.); }`;
export const VERT = `#version 300 es
in vec2 aP; out vec2 vUv; void main(){ vUv=aP*.5+.5; gl_Position=vec4(aP,0,1); }`;
