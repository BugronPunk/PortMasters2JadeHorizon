// What the harbor trades and uses, as solid shapes.
//
// Each picture is a body and its materials. `form` is a distance to the
// nearest surface with the number of the part it belongs to, and `stuff`
// gives a part its color. The parts stand clear of each other: where two of
// them meet, one holds the other, and none runs through its neighbor.
//
// The keys are the pictographs the game writes. The few that stand for a
// place in the voyage rather than a named thing go by a word.

export type Model = {
  form: string;
  stuff: string;
  // Where it is seen from, how much of the frame it leaves empty, and what
  // stands in the middle.
  eye: [number, number, number];
  zoom: number;
  middle?: [number, number];
  // Characters written on it: the character, its place, its size.
  words?: [string, number, number, number][];
};

export const MODELS: Record<string, Model> = {
  // Hemp.
  "🧶": {
    eye: [0.18, 0.86, 1],
    zoom: 1.24,
    middle: [0.08, -0.15],
    form: `
      float coil(vec3 p,float R,float r,float ph){
        float a=atan(p.z,p.x);
        vec2 q=vec2(length(p.xz)-R,p.y);
        float b=atan(q.y,q.x);
        return length(q)-r+.030*(1.-abs(cos(1.5*(b+a*8.+ph)))*1.6);
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float k=min(coil(p-vec3(0.,-.46,0.),.74,.185,0.),min(coil(p-vec3(.015,-.17,0.),.72,.180,1.),coil(p-vec3(-.01,.11,.0),.70,.180,2.)));
        d=mn(d,vec2(k*.8,1.));
        for(int i=0;i<2;i++){
          vec3 c=p;
          c.xz*=rot(i==0?-.55:.55);
          c-=vec3(0.,-.17,.72);
          float band=abs(box2(c.zy,vec2(.225,.505),.20))-.022;
          d=mn(d,vec2(max(band,abs(c.x)-.060)*.8,2.));
        }
        float tl=min(cap(p,vec3(.75,-.48,.02),vec3(.80,-.51,.42),.135),cap(p,vec3(.80,-.51,.42),vec3(.98,-.53,.74),.125))+.022*(1.-abs(cos(17.*dot(p,normalize(vec3(.45,.30,.85))))));
        d=mn(d,vec2(min(d.x,tl),d.x<tl?d.y:1.));
        d=mn(d,vec2(cap(p,vec3(.98,-.53,.74),vec3(1.02,-.535,.81),.138),2.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          float a=atan(p.z,p.x);
          s.a=HEMP*mix(.90,1.08,step(.5,fbm(vec2(a*30.+p.y*18.,p.y*34.+length(p.xz)*20.),3)));
        } else silk(s,CRIMSON);
      }
    `,
  },
  // Silk.
  "👘": {
    eye: [-0.5, 0.42, 1],
    zoom: 1.24,
    middle: [0.03, -0.03],
    form: `
      float wav(vec2 q){
        float k=smoothstep(.45,-.75,q.y);
        return k*(.085*sin(q.x*6.2+1.2+q.y*1.6)+.035*sin(q.x*13.+q.y*3.));
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 r=p-vec3(0.,.42,-.10);
        float c=length(r.yz);
        d=mn(d,vec2(max(max(c-.36,-(c-.075)),abs(r.x)-.80)-.012,1.));
        d=mn(d,vec2(max(c-.085,abs(r.x)-.93),4.));
        d=mn(d,vec2(min(ball(r-vec3(.98,0,0),.125),ball(r+vec3(.98,0,0),.125)),3.));
        float hem=-.86+.05*sin(p.x*6.2+.6);
        float z=.26+.16*smoothstep(.3,-.9,p.y)+wav(p.xy)+.02;
        vec3 q=vec3(p.x,p.y,p.z-z);
        float x=abs(p.x+.05*sin(p.y*4.))-.74-.05*smoothstep(.2,-.8,p.y);
        float sheet=max(max(abs(q.z)-.022,x),max(p.y-.42,hem-p.y));
        d=mn(d,vec2(sheet*.62-.006,2.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          vec3 r=p-vec3(0.,.42,-.10);
          if(abs(r.x)>.795){
            float a=atan(r.y,r.z),c=length(r.yz);
            float k=abs(fract(c*15.-a/(2.*PI))-.5)*2.;
            silk(s,mix(CRIMSON*.62,vec3(.86,.50,.40),smoothstep(.15,.6,k)));
          } else {
            silk(s,CRIMSON);
            float e=abs(abs(r.x)-.68);
            if(e<.030) gilt(s);
          }
        }
        else if(m<2.5){
          silk(s,CRIMSON*mix(.92,1.12,fbm(p.xy*vec2(30.,4.),3)));
          vec2 q=p.xy;
          float hem=-.86+.05*sin(q.x*6.2+.6);
          float g=min(abs(q.y-hem-.17)-.022,min(abs(q.y-hem-.07)-.012,abs(abs(q.x+.05*sin(q.y*4.))-.66-.05*smoothstep(.2,-.8,q.y))-.018));
          vec2 c=q-vec2(-.02,-.16);
          float cl=min(min(abs(length(c-vec2(-.17,-.02))-.10),abs(length(c-vec2(.16,-.03))-.095)),abs(length(c-vec2(0.,.07))-.13));
          cl=max(cl,-min(min(length(c-vec2(-.17,-.02))-.085,length(c-vec2(.16,-.03))-.08),length(c-vec2(0.,.07))-.115));
          cl=min(cl,seg2(c,vec2(-.27,-.13),vec2(.27,-.13)))-.020;
          if(min(g,cl)<0.) {
            gilt(s);
          }
        } else if(m<3.5) gilt(s);
        else wood(s,p.yx);
      }
    `,
  },
  // Tea.
  "🍵": {
    eye: [0.15, 0.6, 1],
    zoom: 1.34,
    middle: [0, 0.24],
    form: `
      float leaf(vec3 p,float L,float W){
        float t=clamp(p.y/L,0.,1.);
        float w=W*pow(max(sin(PI*pow(t,1.02)),0.),1.45)+.006;
        vec3 q=p;
        q.z+=.22*t*t-.10*abs(p.x)/W*W*2.2;
        float d=max(abs(q.x)-w,abs(q.z)-.020);
        d=max(d,max(-p.y,p.y-L));
        return d*.6-.010;
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 b=p-vec3(0.,.28,0.);
        float a=atan(p.z,p.x);
        float petal=.020*pow(abs(cos(a*6.)),.5)*smoothstep(-.70,-.35,b.y)*smoothstep(-.05,-.28,b.y);
        float o=egg(b,vec3(.90,.80,.90))-petal;
        float i=egg(b,vec3(.835,.735,.835));
        float bowl=max(max(o,-i),b.y);
        d=mn(d,vec2(smin(bowl,1e3,.01)*.8-.012,1.));
        d=mn(d,vec2(max(ring(b-vec3(0.,.012,0.),.868,.036),-1.),2.));
        d=mn(d,vec2(cyl(p-vec3(0.,-.545,0.),.36,.085,.03),1.));
        d=mn(d,vec2(max(length(b.xz)-.84,abs(b.y+.13)-.012),3.));
        vec3 q=p-vec3(-.10,.10,.02);
        q.xy*=rot(-.66);
        q.yz*=rot(.06);
        d=mn(d,vec2(leaf(q,1.16,.27),4.));
        q=p-vec3(.02,.08,-.26);
        q.xy*=rot(.04);
        q.yz*=rot(.02);
        d=mn(d,vec2(leaf(q,1.26,.27),4.));
        q=p-vec3(.14,.10,-.08);
        q.xy*=rot(.70);
        q.yz*=rot(.06);
        d=mn(d,vec2(leaf(q,1.10,.26),4.));
        vec2 u=(p.xz-vec2(.14,.46))*rot(.35);
        float lv=max(length(u-vec2(0.,.20))-.27,length(u+vec2(0.,.20))-.27);
        d=mn(d,vec2(slab(lv,p.y-.185-.10*u.x*u.x,.012,.006)*.8,4.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          float a=atan(p.z,p.x),y=p.y-.28;
          float gl=abs(cos(a*6.));
          s.a=mix(CELADON,CELADON*.74,smoothstep(.42,.0,gl)*smoothstep(-.72,-.40,y)*smoothstep(-.02,-.30,y));
          s.a=mix(s.a,CELADON*.80,smoothstep(-.40,-.80,y));
          s.gl=1.;
        } else if(m<2.5) gilt(s);
        else if(m<3.5){
          s.a=mix(vec3(.36,.52,.26),vec3(.62,.70,.38),smoothstep(.9,.1,length(p.xz)));
          s.gl=1.;
        } else {
          s.a=vec3(.20,.50,.38);
          s.gl=1.;
        }
      }
    `,
  },
  // Linen Clothes.
  "👔": {
    eye: [-0.06, 0.12, 1],
    zoom: 1.17,
    middle: [0, -0.08],
    form: `
      float poly(vec2 p){
        vec2 v[8]=vec2[8](vec2(-.02,.74),vec2(.15,.78),vec2(.36,.68),vec2(1.02,.06),vec2(.72,-.34),vec2(.40,.02),vec2(.55,-.94),vec2(-.02,-.94));
        float d=dot(p-v[0],p-v[0]),s=1.;
        for(int i=0,j=7;i<8;j=i,i++){
          vec2 e=v[j]-v[i],w=p-v[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);
          d=min(d,dot(b,b));
          bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x);
          if(all(c)||all(not(c))) s*=-1.;
        }
        return s*sqrt(d);
      }
      float fold(vec2 q){
        float x=abs(q.x);
        float body=smoothstep(.46,.34,x);
        float sl=smoothstep(.40,.56,x);
        vec2 a=normalize(vec2(.66,-.62));
        float along=dot(vec2(x,q.y)-vec2(.36,.68),a);
        return body*smoothstep(-.10,-.80,q.y)*.045*sin(q.x*17.+1.)+body*smoothstep(.1,.5,q.y)*.012*sin(q.x*9.)+sl*.030*sin(along*2.+dot(vec2(x,q.y),vec2(.62,.66))*21.);
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec2 q=vec2(abs(p.x),p.y);
        float e=poly(q);
        float puff=.15*sqrt(clamp(-e/.30,0.,1.));
        float z=p.z-fold(p.xy)*.8;
        float body=slab(e-.02,z,.07+puff*.55,.06);
        d=mn(d,vec2(body*.7,1.));
        float zf=.09+puff*.55+fold(p.xy)*.8;
        float c1=seg2(p.xy,vec2(-.17,.80),vec2(.20,-.02));
        float c2=seg2(p.xy,vec2(.17,.80),vec2(.03,.42));
        d=mn(d,vec2(slab(c2-.060,p.z-zf+.02,.045,.02)*.7,2.));
        d=mn(d,vec2(slab(c1-.064,p.z-zf-.005,.050,.02)*.7,2.));
        vec2 a=normalize(vec2(.62,.66));
        float cuff=dot(q-vec2(1.02,.06),normalize(vec2(.80,-.60)));
        d=mn(d,vec2(max(slab(e-.045,z,.085+puff*.6,.05),max(-cuff-.12,.62-q.x))*.7,2.));
        float sash=abs(p.y+.10+.02*cos(p.x*3.))-.085;
        d=mn(d,vec2(slab(max(sash,abs(p.x)-.47),p.z-.02,.215,.05)*.7,3.));
        d=mn(d,vec2(rbox(p-vec3(.10,-.10,.255),vec3(.085,.095,.06),.05),3.));
        vec3 t=p-vec3(.06,-.20,.25);
        t.xy*=rot(-.13);
        d=mn(d,vec2(rbox(t-vec3(0.,-.25,0.),vec3(.055+.05*smoothstep(0.,-.45,t.y),.25,.02),.015)*.7,3.));
        t=p-vec3(.15,-.20,.25);
        t.xy*=rot(.22);
        d=mn(d,vec2(rbox(t-vec3(0.,-.20,0.),vec3(.05+.05*smoothstep(0.,-.4,t.y),.20,.02),.015)*.7,3.));
        d=mn(d,vec2(max(slab(e-.03,z,.075+puff*.55,.05),p.y+.84)*.7,2.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        float w=.5;
        if(m<1.5){
          s.a=IVORY*mix(.88,1.08,w)*mix(.86,1.1,fbm(p.xy*5.,3));
          s.gl=8.;
        } else if(m<2.5){
          s.a=vec3(.62,.42,.27)*mix(.9,1.1,w);
          s.gl=10.;
        } else silk(s,JADE);
      }
    `,
  },
  // Cotton Clothes.
  "👕": {
    eye: [-0.06, 0.12, 1],
    zoom: 1.16,
    middle: [0, -0.06],
    form: `
      float poly(vec2 p){
        vec2 v[8]=vec2[8](vec2(-.02,.70),vec2(.16,.76),vec2(.38,.68),vec2(1.00,.08),vec2(.74,-.26),vec2(.44,.02),vec2(.50,-.84),vec2(-.02,-.84));
        float d=dot(p-v[0],p-v[0]),s=1.;
        for(int i=0,j=7;i<8;j=i,i++){
          vec2 e=v[j]-v[i],w=p-v[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);
          d=min(d,dot(b,b));
          bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x);
          if(all(c)||all(not(c))) s*=-1.;
        }
        return s*sqrt(d);
      }
      float fold(vec2 q){
        float x=abs(q.x);
        float sl=smoothstep(.42,.58,x);
        return smoothstep(.46,.3,x)*(.022*sin(x*15.-q.y*3.)*smoothstep(.4,-.5,q.y))+sl*.026*sin(dot(vec2(x,q.y),vec2(.62,.66))*21.);
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec2 q=vec2(abs(p.x),p.y);
        float e=poly(q);
        float puff=.15*sqrt(clamp(-e/.30,0.,1.));
        float z=p.z-fold(p.xy)*.8;
        d=mn(d,vec2(slab(e-.02,z,.07+puff*.6,.06)*.7,1.));
        float zf=.10+puff*.6;
        float cuff=dot(q-vec2(1.00,.08),normalize(vec2(.80,-.60)));
        d=mn(d,vec2(max(slab(e-.045,z,.085+puff*.6,.05),max(-cuff-.13,.62-q.x))*.7,2.));
        d=mn(d,vec2(max(slab(e-.035,z,.08+puff*.6,.05),p.y+.70)*.7,4.));
        // a standing collar, a closed front, and three knotted buttons
        vec3 c=p-vec3(0.,.72,.02);
        d=mn(d,vec2(max(abs(length(c.xz*vec2(.82,1.))-.185)-.034,abs(c.y-.015+c.z*.25)-.10)*.8-.01,2.));
        d=mn(d,vec2(slab(max(abs(p.x)-.020,abs(p.y+.09)-.70),p.z-zf,.03,.012)*.8,4.));
        for(int i=0;i<3;i++){
          vec3 b=p-vec3(0.,.38-.34*float(i),zf+.035);
          float zz=b.z-0.;
          d=mn(d,vec2(min(cap(vec3(abs(b.x),b.y,zz),vec3(0.),vec3(.155,0.,-.01),.030),length(vec3(abs(b.x)-.175,b.y,zz))-.045),3.));
          d=mn(d,vec2(ball(b,.062),3.));
        }
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        float w=.5;
        if(m<1.5){
          s.a=INDIGO*mix(.88,1.1,w)*mix(.85,1.12,fbm(p.xy*5.,3));
          vec2 c=vec2(abs(p.x)-.27,p.y+.46);
          float r=min(abs(blossom(c,.12))-.010,length(c)-.022);
          if(r<0.) s.a=vec3(.80,.88,.89);
          s.gl=9.;
        } else if(m<2.5){
          s.a=vec3(.93,.93,.87)*mix(.92,1.06,w);
          s.gl=8.;
        } else if(m<3.5) gilt(s);
        else {
          s.a=INDIGO*.62;
          float v=abs(sin(p.x*15.))*.05;
          if(p.y<-.69&&abs(p.y+.785-v)<.017) s.a=vec3(.80,.88,.89);
        }
      }
    `,
  },
  // Brocade.
  "👗": {
    eye: [0.42, 0.8, 1],
    zoom: 1.14,
    middle: [0, -0.02],
    form: `
      float bolt(vec3 p,vec3 b){
        float d=rbox(p,b,.10);
        vec3 q=p;
        float l=.012*sin(q.y*90.)*smoothstep(b.z*.8,b.z,abs(q.z));
        return d+l;
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 a=p-vec3(0.,-.44,0.);
        d=mn(d,vec2(bolt(a,vec3(.86,.155,.62)),1.));
        a=p-vec3(.0,-.12,.01);
        a.xz*=rot(.05);
        d=mn(d,vec2(bolt(a,vec3(.83,.155,.60)),2.));
        a=p-vec3(0.,.20,0.);
        a.xz*=rot(-.04);
        d=mn(d,vec2(bolt(a,vec3(.85,.155,.61)),3.));
        float w=min(slab(max(abs(p.x)-.085,0.)-.001,0.,1.,.0),1e3);
        vec3 r=p-vec3(0.,-.12,0.);
        float rib=max(abs(rbox(r,vec3(.885,.505,.645),.11))-.014,abs(p.x-.0)-.085);
        d=mn(d,vec2(rib,4.));
        vec3 k=p-vec3(0.,.43,.02);
        vec3 l=vec3(abs(k.x),k.yz);
        l.xy*=rot(-.35);
        float bow=abs(length((l-vec3(.23,.02,0.)).xy*vec2(.72,1.35))-.135)-.018;
        d=mn(d,vec2(max(bow,abs(l.z)-.085)*.8-.008,4.));
        d=mn(d,vec2(rbox(k-vec3(0.,.02,0.),vec3(.075,.075,.10),.05),4.));
        return d;
      }
    `,
    stuff: `
      float peony(vec2 q){
        float d=1e3;
        for(int i=0;i<3;i++){
          float r=.30-.10*float(i);
          d=min(d,abs(blossom(q*rot(.63*float(i)),r))-.011);
        }
        d=min(d,length(q)-.030);
        return d;
      }
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<3.5){
          vec3 base=m<1.5?JADE:m<2.5?vec3(.72,.33,.38):VIOLET;
          silk(s,base*mix(.88,1.12,fbm(p.xz*vec2(40.,4.),3)));
          if(n.y>.6&&m>2.5){
            vec2 q=p.xz;
            vec2 a=vec2(abs(q.x)-.47,q.y);
            float g=min(peony(a),abs(box2(q,vec2(.77,.53),.06))-.012);
            vec2 z=vec2(abs(q.x)-.47,abs(q.y)-.44);
            if(g<0.){
              gilt(s);
            }
          } else {
            float x=abs(n.x)>.6?p.z:p.x;
            float u=m*1.1+x*7.;
            vec2 q=vec2(fract(u)-.5,(p.y-(m-2.)*.32+.12)*3.2);
            float g=min(abs(length(q)-.27)-.06,length(q)-.09);
            if(abs(q.y)<.34&&g<0.) {
              gilt(s);
              s.a*=.95;
            } else {
              float l=abs(fract(p.y*22.)-.5)*2.;
              s.a*=mix(.62,1.05,smoothstep(.1,.5,l));
            }
          }
        } else {
          silk(s,CRIMSON);
          float e=abs(abs(p.x)-.066);
          if(e<.010&&p.y<.42){
            gilt(s);
          }
        }
      }
    `,
  },
  // Sachet.
  "🌸": {
    eye: [0.1, 0.22, 1],
    zoom: 1.22,
    middle: [0, -0.04],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float a=atan(p.x,p.z);
        vec3 b=p-vec3(0.,-.18,0.);
        float g=.026*cos(a*14.)*smoothstep(-.10,.42,b.y);
        float body=egg(b,vec3(.70,.60,.50))-g;
        vec3 n=p-vec3(0.,.40,0.);
        float neck=length(n.xz*vec2(1.,1.25))-.19-.55*max(n.y-.03,0.)-.30*max(-n.y,0.)-.040*cos(a*9.)*smoothstep(0.,.22,n.y);
        neck=max(neck,abs(n.y-.06)-.21);
        body=smin(body,neck*.7,.10);
        d=mn(d,vec2(body*.72,1.));
        d=mn(d,vec2(max(length(n.xz)-.27+.04*cos(a*9.),abs(n.y-.262)-.012)*.7,5.));
        d=mn(d,vec2(min(length(vec2(length(n.xz*vec2(1.,1.25))-.215,n.y+.015))-.040,length(vec2(length(n.xz*vec2(1.,1.25))-.215,n.y-.055))-.036)*.8,2.));
        // a red loop to hang it by, a knot, and a tassel below
        vec3 l=p-vec3(0.,.83,-.02);
        d=mn(d,vec2(length(vec2(length(l.xy*vec2(1.15,.80))-.155,l.z))-.032,3.));
        d=mn(d,vec2(ball(p-vec3(0.,.38,.215),.080),3.));
        for(int i=-1;i<2;i+=2){
          float s=float(i);
          d=mn(d,vec2(cap(p,vec3(0.,.38,.22),vec3(.17*s,.10,.40),.026),3.));
          d=mn(d,vec2(ball(p-vec3(.17*s,.09,.41),.044),2.));
        }
        vec3 t=p-vec3(0.,-.84,0.);
        d=mn(d,vec2(ball(t-vec3(0.,.03,0.),.075),2.));
        float ta=atan(t.x,t.z);
        d=mn(d,vec2(max(length(t.xz)-.055-.16*clamp(-t.y,0.,.30)+.012*cos(ta*16.),abs(t.y+.17)-.15)*.7,3.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          silk(s,mix(ROSE*.90,ROSE*1.08,smoothstep(-.7,.4,p.y))*mix(.92,1.1,fbm(p.xy*vec2(5.,30.),3)));
          if(p.z>0.){
            vec2 q=p.xy-vec2(0.,-.24);
            float f=blossom(q,.27);
            float r=abs(length(q)-.375)-.020;
            if(r<0.){
              gilt(s);
            } else if(f<0.){
              s.a=mix(vec3(.95,.80,.76),vec3(.98,.95,.88),smoothstep(0.,-.09,f));
              float c=length(q);
              if(c<.052){
                gilt(s);
              } else if(c<.15){
                float st=abs(fract(atan(q.x,q.y)/(2.*PI)*15.)-.5);
                if(st<.13) s.a=GILT;
              }
            } else if(f<.022){
              gilt(s);
            }
          }
        } else if(m<2.5) gilt(s);
        else if(m<4.5) silk(s,CRIMSON);
        else silk(s,ROSE*.62);
      }
    `,
  },
  // Gold.
  "💰": {
    eye: [-0.2, 0.16, 1],
    zoom: 1.02,
    words: [
      ["宣", 256, 112, 118],
      ["和", 256, 400, 118],
      ["通", 400, 256, 118],
      ["寶", 112, 256, 118],
    ],
    form: `
      float glyphs(vec2 q){
        return texture(uT,q*.5/.92+.5).r;
      }
      vec2 map(vec3 p){
        float r=length(p.xy),h=box2(p.xy,vec2(.235),.02);
        float e=max(r-.92,-h);
        float z=abs(p.z);
        float rim=max(smoothstep(.80,.815,r),smoothstep(.075,.060,h));
        float hgt=.075+.050*rim;
        if(p.z>0.) hgt+=.034*smoothstep(.25,.75,glyphs(p.xy))*(1.-rim);
        return vec2(slab(e,p.z,hgt,.030)*.55,1.+rim*0.);
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        gilt(s);
        float r=length(p.xy),h=box2(p.xy,vec2(.235),.02);
        float rim=max(smoothstep(.80,.815,r),smoothstep(.075,.060,h));
        float g=texture(uT,p.xy*.5/.92+.5).r;
        s.a=mix(GILT*vec3(.80,.76,.72),GILT*1.04,max(rim,smoothstep(.3,.7,g)));
        s.a*=mix(.86,1.1,fbm(p.xy*7.,4));
        if(h<.0) s.a=GILT*.5;
      }
    `,
  },
  // The Emperor's decree, for the Assessment.
  assessment: {
    eye: [-0.16, 0.16, 1],
    zoom: 1.14,
    words: [["詔", 256, 196, 190]],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float b=.05*sin(p.y*3.+.6);
        d=mn(d,vec2(rbox(vec3(p.x,p.y,p.z-b),vec3(.62,.80,.022),.012)*.8,1.));
        for(int i=0;i<2;i++){
          float y=i==0?.82:-.82;
          vec3 q=p-vec3(0.,y,.05*sin(y*3.+.6));
          float c=length(q.yz);
          d=mn(d,vec2(max(c-.105,abs(q.x)-.66),1.));
          d=mn(d,vec2(max(c-.070,abs(q.x)-.80),2.));
          d=mn(d,vec2(egg(vec3(abs(q.x)-.82,q.yz),vec3(.075,.115,.115)),3.));
        }
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          s.a=vec3(.914,.741,.369);
          if(abs(p.y)<.72){
            float g=texture(uT,vec2(p.x/1.7+.5,p.y/1.7+.5)).r;
            float e=min(abs(abs(p.x)-.54),abs(abs(p.y)-.66));
            if(abs(p.x)<.55&&abs(p.y)<.67&&e<.012) s.a=vec3(.74,.50,.20);
            if(g>.5) s.a=INK;
            vec2 q=p.xy-vec2(.0,-.40);
            float r=box2(q,vec2(.165),.03);
            if(r<0.){
              s.a=CRIMSON;
              vec2 z=abs(q);
              if(abs(box2(q,vec2(.115),.0))<.014||(z.x<.012&&z.y<.11)||(abs(z.y-.045)<.012&&z.x<.075)) s.a=vec3(.97,.86,.70);
            }
          }
        } else if(m<2.5) wood(s,p.yx);
        else gilt(s);
      }
    `,
  },
  // A trade order.
  orders: {
    eye: [-0.16, 0.16, 1],
    zoom: 1.14,
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float b=.05*sin(p.y*3.+.6);
        d=mn(d,vec2(rbox(vec3(p.x,p.y,p.z-b),vec3(.62,.80,.022),.012)*.8,1.));
        for(int i=0;i<2;i++){
          float y=i==0?.82:-.82;
          vec3 q=p-vec3(0.,y,.05*sin(y*3.+.6));
          float c=length(q.yz);
          d=mn(d,vec2(max(c-.105,abs(q.x)-.66),1.));
          d=mn(d,vec2(max(c-.070,abs(q.x)-.80),2.));
          d=mn(d,vec2(egg(vec3(abs(q.x)-.82,q.yz),vec3(.075,.115,.115)),3.));
        }
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          s.a=vec3(.945,.902,.792);
          if(abs(p.y)<.72){
            for(int i=0;i<3;i++){
              float y=.42-.30*float(i);
              vec2 q=p.xy-vec2(-.36,y);
              if(length(q)<.092) s.a=JADE;
              if(min(seg2(q,vec2(-.045,0.),vec2(-.012,-.035)),seg2(q,vec2(-.012,-.035),vec2(.050,.040)))<.014) s.a=vec3(.97,.95,.88);
              float w=i==1?.30:.42;
              if(seg2(p.xy,vec2(-.16,y+.035),vec2(-.16+w+.12,y+.035))<.020||seg2(p.xy,vec2(-.16,y-.045),vec2(-.16+w,y-.045))<.016) s.a=vec3(.42,.46,.46);
            }
            vec2 q=p.xy-vec2(.33,-.47);
            if(length(q)<.165){
              s.a=CRIMSON;
              if(blossom(q,.13)<0.) s.a=vec3(.97,.86,.72);
              if(length(q)<.03) s.a=CRIMSON;
            }
          }
        } else if(m<2.5) wood(s,p.yx);
        else gilt(s);
      }
    `,
  },
  // Reputation.
  reputation: {
    eye: [-0.14, 0.12, 1],
    zoom: 1.1,
    middle: [0, -0.06],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 q=p-vec3(0.,.24,0.);
        float a=atan(q.x,q.y),r=length(q.xy);
        d=mn(d,vec2(slab(r-.66-.040*cos(a*14.),q.z,.10,.05)*.8,1.));
        d=mn(d,vec2(slab(r-.50,q.z-.08,.05,.02),2.));
        d=mn(d,vec2(slab(abs(r-.50)-.030,q.z-.10,.05,.02),1.));
        d=mn(d,vec2(slab(star(q.xy,.37),q.z-.12,.06,.02)*.8,3.));
        for(int i=0;i<2;i++){
          float s=i==0?-1.:1.;
          vec3 t=p-vec3(.20*s,-.20,-.08-.03*s);
          t.xy*=rot(-.30*s);
          float y=t.y+.36;
          float e=max(abs(t.x)-.185,abs(y)-.42);
          e=max(e,-(y+.42-.0)+.16*(1.-abs(t.x)/.185)*1.-.0);
          d=mn(d,vec2(slab(e,t.z-.02*sin(t.y*8.),.035,.012)*.7,4.));
        }
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) gilt(s);
        else if(m<2.5) s.a=JADE;
        else if(m<3.5) {
          gilt(s);
          s.a=vec3(.945,.820,.545);
        } else {
          silk(s,CRIMSON);
          float q=p.x>0.?1.:-1.;
          vec2 t=(p.xy-vec2(.20*q,-.20))*rot(-.30*q);
          if(abs(abs(t.x)-.125)<.016) s.a=vec3(.90,.70,.38);
        }
      }
    `,
  },
  // The Navigator's Compass.
  "🧭": {
    eye: [-0.22, 0.34, 1],
    zoom: 1.06,
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float r=length(p.xy);
        d=mn(d,vec2(slab(r-.92,p.z,.13,.06),1.));
        d=mn(d,vec2(max(slab(abs(r-.84)-.085,p.z-.12,.06,.03),-1.),1.));
        d=mn(d,vec2(slab(r-.76,p.z-.10,.04,.01),2.));
        vec2 q=p.xy*rot(-.62);
        vec2 a=vec2(abs(q.x),q.y);
        float nd=dot(vec2(a.x,abs(a.y))-vec2(.135,0.),normalize(vec2(.62,.135)));
        d=mn(d,vec2(slab(nd,p.z-.19,.035+.03*(1.-a.x/.135),.01)*.8,q.y>0.?3.:4.));
        d=mn(d,vec2(egg(p-vec3(0.,0.,.24),vec3(.095,.095,.06)),1.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) gilt(s);
        else if(m<2.5){
          s.a=vec3(.955,.918,.820);
          float r=length(p.xy),a=atan(p.x,p.y);
          float t=abs(fract(a/(2.*PI)*8.+.5)-.5)/8.*2.*PI*r;
          bool main_=abs(fract(a/(2.*PI)*4.+.5)-.5)<.1;
          if(r>.56&&r<.70&&t<(main_?.030:.016)) s.a=main_?CRIMSON:INK;
          if(abs(r-.50)<.012) s.a=JADE;
          float st=star(p.xy,.0);
          vec2 z=abs(p.xy);
          if(min(z.x+z.y*4.5,z.y+z.x*4.5)<.42&&r<.46) s.a=vec3(.70,.82,.76);
        } else if(m<3.5) s.a=CRIMSON;
        else s.a=INDIGO;
      }
    `,
  },
  // The Broker's crystal.
  "🔮": {
    eye: [0.1, 0.24, 1],
    zoom: 1.12,
    middle: [0, -0.04],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        d=mn(d,vec2(ball(p-vec3(0.,.24,0.),.66),1.));
        vec3 q=p-vec3(0.,-.46,0.);
        d=mn(d,vec2(max(length(q.xz)-.42+.55*abs(q.y+.02)-.10*smoothstep(.05,.14,q.y),abs(q.y)-.13)*.75,2.));
        d=mn(d,vec2(ring(q-vec3(0.,.10,0.),.47,.055),3.));
        d=mn(d,vec2(cyl(p-vec3(0.,-.70,0.),.56,.075,.04),2.));
        d=mn(d,vec2(ring(p-vec3(0.,-.64,0.),.55,.030),3.));
        for(int i=0;i<4;i++){
          vec3 f=p;
          f.xz*=rot(float(i)*PI*.5+.6);
          d=mn(d,vec2(egg(f-vec3(.48,-.80,0.),vec3(.12,.07,.12)),2.));
        }
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          vec2 q=p.xy-vec2(0.,.24);
          float w=fbm(q*2.6+vec2(1.5*fbm(q*3.,3),0.),4);
          s.a=mix(VIOLET,vec3(.64,.53,.72),smoothstep(.46,.54,w));
          s.a=mix(s.a,vec3(.90,.84,.86),smoothstep(.60,.66,w));
          vec2 t=q-vec2(.12,-.10);
          vec2 c=abs(t);
          if(c.x+c.y*5.<.17||c.y+c.x*5.<.17) s.a=vec3(.96,.84,.56);
        } else if(m<2.5) wood(s,p.xy);
        else gilt(s);
      }
    `,
  },
  // Borrowed Arrows.
  "🏹": {
    eye: [0.3, 0.22, 1],
    zoom: 1.29,
    middle: [0.02, 0.02],
    form: `
      vec2 arrow(vec3 p,float L){
        vec2 d=vec2(cap(p,vec3(0.),vec3(0.,L,0.),.026),2.);
        vec3 q=p-vec3(0.,L-.13,0.);
        float f=1e3;
        for(int i=0;i<3;i++){
          vec3 r=q;
          r.xz*=rot(float(i)*2.0944+.4);
          float w=.135*smoothstep(.20,.10,abs(r.y))-.05*(r.y);
          f=min(f,max(max(abs(r.z)-.010,r.x-w*.8),max(-r.x,abs(r.y)-.17)));
        }
        return mn(d,vec2(f*.6-.006,3.));
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 b=p-vec3(-.06,-.18,0.);
        b.xy*=rot(-.12);
        float a=atan(b.x,b.z);
        float r=.40+.05*cos(b.y*2.)-.07*exp(-pow((b.y-.30)/.07,2.))-.07*exp(-pow((b.y+.34)/.07,2.))+.10*smoothstep(.40,.74,b.y)+.10*smoothstep(-.42,-.74,b.y);
        d=mn(d,vec2(max(length(b.xz)-r+.014*abs(sin(a*22.)),abs(b.y)-.70-.03*sin(a*9.))*.6,1.));
        for(int i=0;i<2;i++){
          float y=i==0?.30:-.34;
          d=mn(d,vec2(length(vec2(length(b.xz)-.365,b.y-y))-.050,4.));
        }
        vec3 q=p-vec3(.12,.05,.20);
        q.yz*=rot(-.35);
        q.xy*=rot(.95);
        d=mn(d,arrow(q,1.02));
        q=p-vec3(.16,-.24,.24);
        q.yz*=rot(-.35);
        q.xy*=rot(1.30);
        d=mn(d,arrow(q,.98));
        q=p-vec3(-.02,.30,.10);
        q.yz*=rot(-.25);
        q.xy*=rot(.42);
        d=mn(d,arrow(q,.98));
        q=p-vec3(-.26,.12,.20);
        q.yz*=rot(-.35);
        q.xy*=rot(-.80);
        d=mn(d,arrow(q,.96));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          float a=atan(p.x+.06,p.z);
          s.a=mix(vec3(.80,.66,.36),vec3(.93,.82,.54),step(.5,fbm(vec2(a*24.,p.y*3.),3)));
        } else if(m<2.5) s.a=vec3(.52,.34,.22);
        else if(m<3.5) s.a=CRIMSON;
        else silk(s,JADE);
      }
    `,
  },
  // Silk Winds.
  "🌬️": {
    eye: [0.18, 0.52, 1],
    zoom: 1.12,
    middle: [0, -0.02],
    form: `
      float curl(vec2 p,vec2 c,float r,float x0,float s){
        p.y=(p.y-c.y)*s;
        float l=seg2(p,vec2(x0,-r),vec2(c.x,-r));
        vec2 q=vec2(p.x-c.x,p.y);
        float a=atan(q.x,-q.y);
        if(a<0.) a+=2.*PI;
        float R=r*(1.-.10*a);
        float arc=a<4.4?abs(length(q)-R):1e3;
        vec2 e=r*(1.-.44)*vec2(sin(4.4),-cos(4.4));
        arc=min(arc,length(q-e));
        return min(l,arc);
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float w=.035*sin(p.x*4.+p.z*2.);
        vec2 q=vec2(p.x,p.y+w);
        d=mn(d,vec2(slab(curl(q,vec2(.42,.56),.28,-.86,1.)-.030,p.z,.20,.012)*.65,1.));
        d=mn(d,vec2(slab(curl(q,vec2(.62,-.30),.22,-.98,-1.)-.030,p.z,.20,.012)*.65,2.));
        d=mn(d,vec2(slab(curl(q,vec2(.02,-.70),.19,-.76,-1.)-.028,p.z,.18,.012)*.65,3.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        silk(s,m<1.5?CRIMSON:m<2.5?JADE:vec3(.86,.60,.30));
        float z=m<1.5?abs(p.z+.05)-.26:m<2.5?abs(p.z-.10)-.24:abs(p.z-.16)-.20;
        if(m<2.5&&z>-.060&&z<-.025) s.a=vec3(.93,.78,.46);
      }
    `,
  },
  // Borrowed East Wind.
  "💨": {
    eye: [-0.1, 0.16, 1],
    zoom: 1.12,
    middle: [0.04, 0],
    form: `
      float body(vec2 p){
        float a=length(p-vec2(-.02,-.10))-.86;
        float b=length((p-vec2(.40,.06))*vec2(1.,1.06))-.56;
        float c=max(a,-b);
        c=max(c,-(p.y+.80));
        float base=smax(smax(p.y+.40+.10*sin(p.x*3.2+.8),-(p.y+.80),.10),abs(p.x)-.98,.16);
        return smin(c,base,.10);
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float e=body(p.xy);
        d=mn(d,vec2(slab(e,p.z,.26,.10)*.7,1.));
        float f=1e3;
        vec2 c[9]=vec2[9](vec2(.84,.16),vec2(.80,.36),vec2(.66,.55),vec2(.47,.70),vec2(.25,.78),vec2(.70,.10),vec2(.60,.22),vec2(.02,.79),vec2(.90,.02));
        for(int i=0;i<9;i++) f=smin(f,ball(p-vec3(c[i],.10),.140-.008*float(i)),.075);
        d=mn(d,vec2(f,2.));
        d=mn(d,vec2(min(ball(p-vec3(.52,-.02,.2),.050),min(ball(p-vec3(.68,-.16,.2),.040),ball(p-vec3(.42,.16,.2),.036))),2.));
        float s=1e3;
        for(int i=0;i<8;i++) s=smin(s,egg(p-vec3(-.80+.228*float(i),-.54+.04*sin(float(i)*2.),.30),vec3(.135,.120,.110)),.07);
        d=mn(d,vec2(s,2.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          float r=length((p.xy-vec2(.40,.06))*vec2(1.,1.06));
          float b=fract(r*7.5+.12*sin(p.y*7.));
          s.a=mix(INDIGO,vec3(.33,.60,.68),smoothstep(.62,.68,b));
          if(b>.86) s.a=vec3(.90,.95,.91);
        } else s.a=vec3(.945,.957,.918);
      }
    `,
  },
  // Barter, two rings that hold each other.
  "🤝": {
    eye: [-0.18, 0.3, 1],
    zoom: 1.14,
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 a=p-vec3(-.29,.06,0.);
        a.yz*=rot(-.46);
        d=mn(d,vec2(slab(abs(length(a.xy)-.50)-.115,a.z,.070,.05)*.9,1.));
        vec3 b=p-vec3(.29,-.04,0.);
        b.yz*=rot(.46);
        d=mn(d,vec2(slab(abs(length(b.xy)-.50)-.105,b.z,.070,.05)*.9,2.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          s.a=vec3(.34,.66,.54);
          vec3 a=p-vec3(-.29,.06,0.);
          a.yz*=rot(-.46);
          float r=length(a.xy),t=atan(a.x,a.y);
          if(abs(r-.50)<.10&&a.z>.0){
            vec2 q=vec2(fract(t/(2.*PI)*18.)-.5,(r-.50)*6.);
            if(length(q)<.24) s.a=vec3(.20,.50,.42);
          }
        } else {
          gilt(s);
          s.gl=0.;
          vec3 b=p-vec3(.29,-.04,0.);
          b.yz*=rot(.46);
          float r=length(b.xy);
          if(abs(abs(r-.50)-.050)<.010&&b.z>0.) s.a=GILT*.66;
        }
      }
    `,
  },
  // A pennant.
  "🚩": {
    eye: [-0.2, 0.18, 1],
    zoom: 1.12,
    middle: [0.02, 0.02],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        d=mn(d,vec2(cap(p,vec3(-.66,-.95,0.),vec3(-.66,.80,0.),.050),1.));
        d=mn(d,vec2(egg(p-vec3(-.66,.92,0.),vec3(.095,.125,.095)),2.));
        for(int i=0;i<2;i++) d=mn(d,vec2(cyl(p-vec3(-.66,i==0?.70:-.02,0.),.078,.040,.02),2.));
        float x=(p.x+.60)/1.55;
        float z=p.z-.16*sin(p.x*4.4+.8)*clamp(x*1.6,0.,1.);
        float y=p.y-.34-.05*sin(p.x*4.+1.);
        float e=max(max(abs(y)-.33,-x*1.55),x*1.55-1.52+.34*(1.-abs(y)/.33));
        d=mn(d,vec2(slab(e,z,.026,.010)*.55,3.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) wood(s,p.yx*vec2(.5,1.));
        else if(m<2.5) gilt(s);
        else {
          silk(s,CRIMSON);
          float y=p.y-.34-.05*sin(p.x*4.+1.);
          if(abs(abs(y)-.255)<.020) s.a=vec3(.93,.76,.42);
          vec2 q=vec2(p.x+.08,y);
          if(length(q)<.185) s.a=vec3(.96,.92,.82);
          if(length(q)<.125) s.a=vec3(.90,.66,.30);
        }
      }
    `,
  },
  // Weaver.
  "🧷": {
    eye: [0.12, 0.42, 1],
    zoom: 1.23,
    middle: [0.02, 0],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 q=p;
        q.xy*=rot(-.16);
        for(int i=0;i<2;i++) d=mn(d,vec2(cyl(q-vec3(-.08,i==0?.62:-.62,0.),.56,.095,.05),1.));
        vec3 t=q-vec3(-.08,0.,0.);
        float y=t.y*11.+atan(t.z,t.x)*.16;
        d=mn(d,vec2(cyl(t,.44+.03*cos(t.y*3.),.54,.02)-.020*abs(cos(y*PI)),2.));
        d=mn(d,vec2(cyl(q-vec3(-.08,.70,0.),.15,.05,.02),3.));
        vec3 A=vec3(.74,-.80,.72),v=vec3(-1.27,1.45,0.);
        float h=clamp(dot(p-A,v)/dot(v,v),0.,1.);
        vec3 e=p-A-v*h;
        float nd=length(e)-mix(.007,.040,smoothstep(0.,.40,h));
        vec2 u=vec2(dot(e.xy,normalize(vec2(1.45,1.27))),(h-.93)*1.93);
        nd=max(nd,-(length(u*vec2(1.,.26))-.017));
        d=mn(d,vec2(nd*.85,4.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) wood(s,p.xz);
        else if(m<2.5) silk(s,vec3(.20,.44,.58));
        else if(m<3.5) gilt(s);
        else s.a=vec3(.86,.88,.86);
      }
    `,
  },
  // Master of the needle.
  "✂️": {
    eye: [-0.1, 0.2, 1],
    zoom: 1.1,
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float r=length(p.xy);
        d=mn(d,vec2(slab(r-.80,p.z-.02*sin(p.x*7.)*sin(p.y*6.),.030,.01),1.));
        d=mn(d,vec2(slab(abs(r-.82)-.075,p.z,.095,.05),2.));
        d=mn(d,vec2(rbox(p-vec3(0.,.94,0.),vec3(.13,.085,.10),.03),3.));
        d=mn(d,vec2(cap(p,vec3(-.19,.94,0.),vec3(.19,.94,0.),.045),3.));
        vec3 A=vec3(-.04,.08,.03),B=vec3(.52,-.50,.36);
        vec3 v=B-A;
        float t=clamp(dot(p-A,v)/dot(v,v),0.,1.);
        d=mn(d,vec2((length(p-A-v*t)-mix(.006,.036,smoothstep(0.,.45,t)))*.9,4.));
        vec3 l=B;
        float th=1e3;
        for(int i=1;i<11;i++){
          float k=float(i)/10.;
          vec3 e=(1.-k)*(1.-k)*B+2.*k*(1.-k)*vec3(.86,-.16,.40)+k*k*vec3(.34,.34,.03);
          th=min(th,cap(p,l,e,.017));
          l=e;
        }
        d=mn(d,vec2(th,5.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          silk(s,VIOLET);
          vec2 q=p.xy-vec2(-.06,.10);
          float f=1e3;
          if(blossom(q,.46)<0.) s.a=vec3(.86,.62,.66);
          if(blossom(q*rot(.63),.32)<0.) s.a=vec3(.95,.82,.80);
          if(length(q)<.10) s.a=vec3(.93,.74,.38);
          float g=min(abs(blossom(q,.46)),abs(blossom(q*rot(.63),.32)));
          if(g<.014) s.a=vec3(.93,.74,.38);
          vec2 l=(p.xy-vec2(.28,-.40))*rot(.8);
          if(max(length(l-vec2(.16,0.))-.24,length(l+vec2(.16,0.))-.24)<0.) s.a=abs(l.x)<.010?vec3(.93,.74,.38):vec3(.28,.58,.48);
          l=(p.xy-vec2(-.44,-.36))*rot(-.8);
          if(max(length(l-vec2(.16,0.))-.24,length(l+vec2(.16,0.))-.24)<0.) s.a=abs(l.x)<.010?vec3(.93,.74,.38):vec3(.28,.58,.48);
        } else if(m<2.5) s.a=vec3(.74,.53,.33)*mix(.92,1.06,step(.5,fbm(vec2(atan(p.x,p.y)*3.,length(p.xy)*40.),3)));
        else if(m<3.5) gilt(s);
        else if(m<4.5) s.a=vec3(.88,.90,.88);
        else s.a=vec3(.93,.74,.38);
      }
    `,
  },
  // Sachet Maker.
  "💐": {
    eye: [-0.1, 0.16, 1],
    zoom: 1.14,
    form: `
      vec2 flower(vec3 p,float r,float a){
        p.xy*=rot(a);
        float l=length(p.xy);
        float z=p.z-.16*l*l/r;
        vec2 d=vec2(slab(blossom(p.xy,r),z,.045,.03)*.65,1.);
        d=mn(d,vec2(egg(p-vec3(0.,0.,.05),vec3(.20,.20,.14)*r),2.));
        for(int i=0;i<5;i++){
          float t=(float(i)+.5)*2.*PI/5.;
          vec3 q=p-vec3(sin(t)*r*.42,cos(t)*r*.42,.09);
          d=mn(d,vec2(ball(q,r*.055),2.));
        }
        return d;
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        d=mn(d,vec2(min(cap(p,vec3(-.86,-.78,-.12),vec3(-.12,-.22,-.10),.075),min(cap(p,vec3(-.12,-.22,-.10),vec3(.36,.34,-.10),.058),cap(p,vec3(.36,.34,-.10),vec3(.70,.92,-.10),.036)))-.008*sin(p.x*30.),3.));
        d=mn(d,vec2(min(cap(p,vec3(-.40,-.42,-.1),vec3(-.76,.10,-.1),.042),cap(p,vec3(.08,.02,-.1),vec3(.66,-.40,-.1),.040)),3.));
        d=mn(d,flower(p-vec3(-.22,.26,.06),.46,.2));
        d=mn(d,flower(p-vec3(.46,-.34,.06),.38,.9));
        d=mn(d,flower(p-vec3(-.52,-.46,.02),.27,.5));
        d=mn(d,vec2(min(egg(p-vec3(.70,.90,-.08),vec3(.10,.12,.10)),min(egg(p-vec3(.52,.42,.0),vec3(.12,.13,.11)),egg(p-vec3(-.80,.16,-.08),vec3(.10,.12,.10)))),4.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) s.a=vec3(.93,.72,.72);
        else if(m<2.5) s.a=vec3(.93,.76,.40);
        else if(m<3.5) wood(s,p.yx);
        else s.a=vec3(.78,.33,.36);
      }
    `,
  },
  // The Sea Chart.
  chart: {
    eye: [0, 0.26, 1],
    zoom: 1.12,
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float z=p.z-.06*cos(p.x*2.6)-.02*sin(p.y*5.);
        d=mn(d,vec2(rbox(vec3(p.xy,z),vec3(.86,.62,.022),.012)*.8,1.));
        for(int i=0;i<2;i++){
          float s=i==0?-1.:1.;
          vec3 q=p-vec3(.88*s,0.,.02);
          float c=length(q.xz);
          d=mn(d,vec2(max(c-.110,abs(q.y)-.66),2.));
          d=mn(d,vec2(max(c-.055,abs(q.y)-.78),3.));
          d=mn(d,vec2(egg(vec3(q.x,abs(q.y)-.80,q.z),vec3(.085,.065,.085)),4.));
        }
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          vec2 q=p.xy;
          s.a=vec3(.945,.890,.745);
          float land=fbm(q*1.9+3.1,4)+.32*abs(q.x)+.18*q.y;
          float c=land-.60;
          if(c>0.) s.a=vec3(.52,.74,.62);
          if(c>.09) s.a=vec3(.36,.62,.52);
          if(abs(c)<.012) s.a=vec3(.20,.42,.38);
          if(c<-.06&&fract(q.y*9.+.35*sin(q.x*16.))<.10&&fract(q.x*3.+floor(q.y*9.)*.37)<.42) s.a=vec3(.62,.76,.78);
          float r=abs(q.y-.10-.26*sin(q.x*3.4));
          if(q.x>-.52&&q.x<.46&&r<.026&&fract(q.x*7.5)<.62) s.a=CRIMSON;
          vec2 e=q-vec2(.54,.36);
          e*=rot(.785);
          if((abs(e.x)<.030&&abs(e.y)<.13)||(abs(e.y)<.030&&abs(e.x)<.13)) s.a=CRIMSON;
          if(length(q-vec2(-.56,-.14))<.070) s.a=INDIGO;
        } else if(m<2.5) s.a=vec3(.90,.82,.64);
        else if(m<3.5) wood(s,p.yx);
        else gilt(s);
      }
    `,
  },
  // The market basket.
  market: {
    eye: [0.2, 0.44, 1],
    zoom: 1.16,
    middle: [0, 0.02],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 b=p-vec3(0.,-.36,0.);
        float r=length(b.xz),a=atan(b.z,b.x);
        float R=.62+.20*(b.y+.40);
        float w=.030*sin(a*20.+PI*floor(b.y*9.))*cos(b.y*9.*PI*2.)*.5;
        float o=max(max(r-R-w,-(r-R+.07)),abs(b.y)-.40);
        d=mn(d,vec2(o*.7,1.));
        d=mn(d,vec2(max(r-R,abs(b.y+.34)-.05),1.));
        d=mn(d,vec2(ring(b-vec3(0.,.40,0.),.70,.060)-.012*sin(a*28.+atan(b.y-.40,r-.70)),2.));
        d=mn(d,vec2(ring(b-vec3(0.,-.40,0.),.55,.055),2.));
        float h=length(vec2(length(vec2(p.x,(p.y-.04)*.86))-.70,p.z))-.050;
        d=mn(d,vec2(max(h,-(p.y-.02)),2.));
        vec3 q=p-vec3(-.25,.10,.24);
        q.xy*=rot(-.12);
        d=mn(d,vec2(max(length(q.xz)-.175,abs(q.y)-.40)-.008,3.));
        q=p-vec3(.24,.05,.26);
        q.xy*=rot(.12);
        d=mn(d,vec2(max(length(q.xz)-.170,abs(q.y)-.38)-.008,4.));
        q=p-vec3(.0,.20,-.27);
        d=mn(d,vec2(max(length(q.xz)-.170,abs(q.y)-.42)-.008,5.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5){
          float a=atan(p.z,p.x);
          float c=sin(a*20.+PI*floor((p.y+.36)*9.));
          s.a=mix(vec3(.72,.50,.28),vec3(.88,.70,.44),smoothstep(-.2,.2,c));
        } else if(m<2.5) s.a=vec3(.60,.38,.22);
        else if(m<3.5){
          vec3 q=p-vec3(-.25,.10,.24);
          q.xy*=rot(-.12);
          silk(s,CRIMSON);
          float c=length(q.xz);
          if(q.y>.39){
            if(fract(c*13.)<.35) s.a=vec3(.93,.64,.52);
          } else if(abs(q.y-.28)<.022) s.a=vec3(.93,.76,.42);
        } else if(m<4.5){
          vec3 q=p-vec3(.24,.05,.26);
          q.xy*=rot(.12);
          silk(s,INDIGO);
          if(q.y>.37){
            if(fract(length(q.xz)*13.)<.35) s.a=vec3(.66,.82,.88);
          } else if(abs(q.y-.27)<.022) s.a=vec3(.90,.92,.88);
        } else {
          vec3 q=p-vec3(.0,.20,-.27);
          silk(s,JADE);
          if(q.y>.41){
            if(fract(length(q.xz)*13.)<.35) s.a=vec3(.62,.82,.70);
          } else if(abs(q.y-.31)<.022) s.a=vec3(.93,.76,.42);
        }
      }
    `,
  },
  // The shipyard's anchor.
  "⚓": {
    eye: [-0.22, 0.16, 1],
    zoom: 1.12,
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec2 q=vec2(abs(p.x),p.y);
        float sh=box2(p.xy-vec2(0.,.02),vec2(.075,.66),.03);
        float r=length(p.xy-vec2(0.,-.06));
        float arm=max(abs(r-.68)-.075-.03*(1.-q.x/.7),p.y+.20);
        float fl=dot(q-vec2(.70,-.02),vec2(0.));
        vec2 t=q-vec2(.655,-.20);
        t*=rot(-.52);
        float tip=max(max(-t.y-.10,dot(vec2(abs(t.x),t.y)-vec2(.19,-.10),normalize(vec2(.34,.19)))),-1.);
        d=mn(d,vec2(slab(min(sh,min(arm,tip)),p.z,.075,.035)*.8,1.));
        d=mn(d,vec2(length(vec2(length(p.xy-vec2(0.,.80))-.135,p.z))-.044,2.));
        d=mn(d,vec2(cap(p,vec3(-.42,.46,.02),vec3(.42,.46,.02),.082),3.));
        d=mn(d,vec2(min(cyl((p-vec3(-.42,.46,.02)).yxz,.100,.035,.02),cyl((p-vec3(.42,.46,.02)).yxz,.100,.035,.02)),2.));
        float rp=1e3;
        vec3 l=vec3(0.,.35,-.13);
        for(int i=1;i<33;i++){
          float k=float(i)/32.,w=PI+k*4.*PI;
          vec3 e=vec3(.128*sin(w),.35-.74*k,.128*cos(w));
          rp=min(rp,cap(p,l,e,.046));
          l=e;
        }
        d=mn(d,vec2((rp+.010*abs(sin((p.y*2.2+atan(p.x,p.z))*7.)))*.7,4.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) s.a=vec3(.25,.42,.50);
        else if(m<2.5) gilt(s);
        else if(m<3.5) wood(s,p.yx);
        else s.a=CRIMSON;
      }
    `,
  },
  // Porcelain Clay.
  "🧱": {
    eye: [0.55, 0.62, 1],
    zoom: 1.16,
    middle: [0, 0.02],
    words: [["土", 256, 256, 330]],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float w=.012*(fbm(p.xy*7.+p.z*5.,3)-.5);
        vec3 a=p-vec3(-.47,-.46,.10);
        a.xz*=rot(.10);
        d=mn(d,vec2(rbox(a,vec3(.43,.30,.44),.075)+w,1.));
        a=p-vec3(.50,-.47,.02);
        a.xz*=rot(-.16);
        d=mn(d,vec2(rbox(a,vec3(.42,.29,.43),.075)+w,2.));
        a=p-vec3(.02,.19,.02);
        a.xz*=rot(.32);
        d=mn(d,vec2(rbox(a,vec3(.44,.30,.44),.075)+w,3.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        s.a=vec3(.86,.84,.77)*mix(.90,1.05,fbm(p.xy*6.+p.z*4.,4));
        if(m<1.5) s.a*=vec3(.93,.95,.95);
        if(m>2.5){
          vec3 a=p-vec3(.02,.19,.02);
          a.xz*=rot(.32);
          if(a.z>.40&&box2(a.xy,vec2(.20),.035)<0.){
            vec2 u=a.xy/.40+.5;
            float t=texture(uT,u).r;
            s.a=mix(CRIMSON,vec3(.93,.86,.72),t);
          }
        }
      }
    `,
  },
  // Copper Ore.
  "⛏️": {
    eye: [0.3, 0.45, 1],
    zoom: 1.18,
    middle: [0, -0.02],
    form: `
      float rock(vec3 p,float r,float k){
        float d=length(p)-r;
        for(int i=0;i<9;i++){
          float f=float(i)+k;
          vec3 v=normalize(vec3(sin(f*2.7),cos(f*4.1),sin(f*1.3+1.)));
          d=max(d,dot(p,v)-r*(.74+.12*sin(f*5.)));
        }
        return d-.02*fbm(p.xy*9.+p.z*6.,3);
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        d=mn(d,vec2(rock(p-vec3(-.43,-.22,.0),.64,1.),1.));
        d=mn(d,vec2(rock(p-vec3(.58,-.44,.24),.46,4.),2.));
        d=mn(d,vec2(rock(p-vec3(.32,.46,-.16),.48,8.),3.));
        return d-.012;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        float g=fbm(p.xy*3.1+p.z*2.7+m*7.,4);
        s.a=mix(vec3(.70,.36,.20),vec3(.82,.52,.31),smoothstep(.45,.62,fbm(p.yz*5.+m,3)));
        s.a=mix(s.a,vec3(.18,.52,.42),smoothstep(.53,.57,g));
        if(abs(g-.545)<.012) gilt(s);
      }
    `,
  },
  // Celadon Ware.
  "🫖": {
    eye: [0.1, 0.36, 1],
    zoom: 1.18,
    middle: [0.03, 0.02],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 b=p-vec3(0.,-.18,0.);
        float a=atan(p.z,p.x);
        float pet=.022*pow(abs(cos(a*5.)),.5)*smoothstep(-.62,-.30,b.y)*smoothstep(.10,-.20,b.y);
        float body=egg(b,vec3(.66,.58,.66))-pet;
        body=smin(body,cyl(p-vec3(0.,.42,0.),.24,.18,.04),.16);
        body=smin(body,cyl(p-vec3(0.,-.74,0.),.36,.07,.03),.05);
        d=mn(d,vec2(body,1.));
        d=mn(d,vec2(ring(p-vec3(0.,.60,0.),.25,.035),2.));
        d=mn(d,vec2(egg(p-vec3(0.,.62,0.),vec3(.27,.14,.27)),1.));
        d=mn(d,vec2(ball(p-vec3(0.,.80,0.),.075),2.));
        float sp=1e3;
        for(int i=0;i<12;i++){
          float t=float(i)/12.,k=t+1./12.;
          vec3 e=vec3(.50+.50*t,-.26+.62*t*t+.14*t,0.),f=vec3(.50+.50*k,-.26+.62*k*k+.14*k,0.),v=f-e;
          float h=clamp(dot(p-e,v)/dot(v,v),0.,1.);
          sp=min(sp,length(p-e-v*h)-mix(.140,.052,t+h/12.));
        }
        vec3 h=p-vec3(-.52,.10,0.);
        float ha=max(ring(h.xzy,.36,.055),h.x-.30);
        d=mn(d,vec2(smin(smin(body,sp,.05),ha,.05),1.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m>1.5){
          gilt(s);
          return;
        }
        float a=atan(p.z,p.x),y=p.y+.18;
        s.a=CELADON*vec3(.86,.96,.93);
        s.a=mix(s.a,s.a*.72,smoothstep(.40,.0,abs(cos(a*5.)))*smoothstep(-.64,-.36,y)*smoothstep(.12,-.16,y)*step(length(p.xz),.70));
        float k=abs(fbm(p.xy*4.2+p.z*2.,2)-.5);
        s.a=mix(s.a,s.a*.80,smoothstep(.012,.0,k));
        if(abs(p.y+.02)<.018&&length(p.xz)<.640) gilt(s);
      }
    `,
  },
  // Bronze Mirror.
  "🪞": {
    eye: [0.22, 0.16, 1],
    zoom: 1.2,
    middle: [0, -0.05],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 q=p-vec3(0.,.16,0.);
        float r=length(q.xy),a=atan(q.y,q.x);
        float o=r-.80-.035*abs(cos(a*4.));
        d=mn(d,vec2(slab(o,q.z,.075,.03),1.));
        d=mn(d,vec2(slab(abs(r-.69)-.030,q.z-.085,.030,.015),2.));
        d=mn(d,vec2(slab(abs(r-.40)-.018,q.z-.080,.022,.01),2.));
        d=mn(d,vec2(ball(q-vec3(0.,0.,.09),.125),2.));
        vec2 f=q.xy;
        float s6=2.*PI/6.;
        float b=mod(a+s6*.5,s6)-s6*.5;
        vec2 u=r*vec2(sin(b),cos(b))-vec2(0.,.545);
        d=mn(d,vec2(slab(blossom(u,.105),q.z-.080,.024,.01),2.));
        d=mn(d,vec2(cap(p,vec3(.01,.06,.17),vec3(.06,-.60,.225),.030),3.));
        d=mn(d,vec2(ball(p-vec3(.065,-.67,.23),.078),4.));
        vec3 t=p-vec3(.07,-.90,.23);
        d=mn(d,vec2(max(length(t.xz)-.055-.05*smoothstep(.15,-.2,t.y),abs(t.y)-.17)*.8,3.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) s.a=mix(vec3(.47,.42,.27),vec3(.27,.50,.43),smoothstep(.48,.62,fbm(p.xy*3.6,4)));
        else if(m<2.5) s.a=vec3(.68,.56,.31);
        else if(m<3.5) silk(s,CRIMSON);
        else gilt(s);
      }
    `,
  },
  // Spices.
  "🌶️": {
    eye: [0.16, 0.62, 1],
    zoom: 1.18,
    middle: [0, -0.02],
    form: `
      float chili(vec3 p,float L){
        float t=clamp(p.x/L,0.,1.);
        vec3 q=p-vec3(t*L,.16*t*t,0.);
        return length(q)-.105*sqrt(max(1.-t*t,.02))-.012;
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 b=p-vec3(0.,-.22,0.);
        float a=atan(p.z,p.x);
        float sack=egg(b,vec3(.74,.60,.70))+.018*sin(a*11.+p.y*3.);
        sack=max(sack,b.y-.36);
        d=mn(d,vec2(sack,1.));
        d=mn(d,vec2(ring(p-vec3(0.,.15+.02*sin(a*7.),0.),.60,.095),2.));
        d=mn(d,vec2(max(egg(p-vec3(0.,.14,0.),vec3(.57,.42,.57))-.012*fbm(p.xz*20.,3),-p.y+.05),3.));
        vec3 q=p-vec3(-.74,-.68,.62);
        q.xz*=rot(-.34);
        d=mn(d,vec2(chili(q,.86),4.));
        d=mn(d,vec2(cap(q,vec3(-.06,.0,0.),vec3(-.22,.10,0.),.032),5.));
        q=p-vec3(.86,-.68,.52);
        q.x=-q.x;
        q.xz*=rot(-.46);
        d=mn(d,vec2(chili(q,.62),4.));
        d=mn(d,vec2(cap(q,vec3(-.06,.0,0.),vec3(-.20,.10,0.),.030),5.));
        vec3 h=p-vec3(.06,.585,.17);
        h.yz*=rot(-1.28);
        float s8=2.*PI/8.,an=atan(h.x,h.y);
        an=mod(an+s8*.5,s8)-s8*.5;
        vec2 u=length(h.xy)*vec2(sin(an),cos(an));
        d=mn(d,vec2(egg(vec3(u.x,u.y-.13,h.z),vec3(.045,.13,.05)),6.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<2.5){
          s.a=HEMP*mix(.88,1.08,step(.5,fract((p.x+p.y)*16.))*.5+step(.5,fract((p.x-p.y)*16.))*.5);
          if(m>1.5) s.a*=1.08;
        } else if(m<3.5) s.a=mix(vec3(.72,.34,.14),vec3(.84,.50,.18),smoothstep(.42,.62,fbm(p.xz*9.,4)));
        else if(m<4.5) silk(s,CRIMSON);
        else if(m<5.5) s.a=vec3(.27,.47,.26);
        else s.a=vec3(.42,.24,.15);
      }
    `,
  },
  // Pearls.
  "🦪": {
    eye: [0.12, 0.5, 1],
    zoom: 1.17,
    middle: [0, 0.06],
    form: `
      float shell(vec3 p,float k){
        float a=atan(p.x,-p.y-.62);
        float r=length(vec2(p.x,p.y+.62));
        float rib=.020*abs(sin(a*11.))*smoothstep(.2,.9,r);
        vec3 q=p;
        float o=egg(q,vec3(.88,.72,.36))-rib,i=egg(q-vec3(0.,0.,.06),vec3(.80,.64,.30));
        return max(max(o,-i),q.z)*.7;
      }
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        vec3 q=p-vec3(0.,-.34,.16);
        q.yz*=rot(1.42);
        d=mn(d,vec2(shell(q,1.),1.));
        q=p-vec3(0.,.24,-.30);
        q.yz*=rot(.24);
        d=mn(d,vec2(shell(q,1.),2.));
        d=mn(d,vec2(ball(p-vec3(0.,-.16,.30),.27),3.));
        d=mn(d,vec2(ball(p-vec3(-.38,-.24,.30),.115),3.));
        d=mn(d,vec2(ball(p-vec3(.37,-.25,.36),.095),3.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m>2.5){
          s.a=mix(vec3(.93,.90,.85),vec3(.80,.82,.88),smoothstep(.45,.60,fbm(p.xy*3.,3)));
          return;
        }
        vec3 q=p-(m<1.5?vec3(0.,-.34,.16):vec3(0.,.24,-.30));
        q.yz*=rot(m<1.5?1.42:.24);
        float in_=egg(q-vec3(0.,0.,.06),vec3(.80,.64,.30));
        float r=length(vec2(q.x,q.y+.62));
        if(in_<.02) s.a=mix(vec3(.88,.80,.78),vec3(.66,.78,.78),smoothstep(.4,.62,fbm(q.xy*2.6+r,3)));
        else s.a=mix(vec3(.40,.47,.49),vec3(.62,.62,.57),step(.5,fract(r*6.5)));
      }
    `,
  },
  // Foreign Balm.
  "🧴": {
    eye: [0.14, 0.24, 1],
    zoom: 1.14,
    middle: [0, -0.04],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        float a=atan(p.z,p.x);
        vec3 b=p-vec3(0.,-.34,0.);
        float g=.018*cos(a*10.)*smoothstep(-.5,-.1,b.y)*smoothstep(.5,.1,b.y);
        float body=egg(b,vec3(.68,.56,.68))-g;
        body=smin(body,cyl(p-vec3(0.,.30,0.),.18,.22,.03),.14);
        d=mn(d,vec2(body,1.));
        d=mn(d,vec2(ring(p-vec3(0.,.50,0.),.20,.045),2.));
        d=mn(d,vec2(ring(p-vec3(0.,.16,0.),.245,.036),2.));
        d=mn(d,vec2(cyl(p-vec3(0.,-.86,0.),.40,.06,.03),2.));
        d=mn(d,vec2(egg(p-vec3(0.,.72,0.),vec3(.17,.20,.17)),3.));
        d=mn(d,vec2(ball(p-vec3(0.,.93,0.),.055),2.));
        vec3 h=p;
        h.x=abs(h.x)-.37;
        h.y-=.17;
        float ha=max(ring(h.xzy,.20,.036),-h.x-.21);
        d=mn(d,vec2(ha,2.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m>1.5&&m<2.5){
          gilt(s);
          return;
        }
        if(m>2.5){
          silk(s,CRIMSON);
          return;
        }
        float a=atan(p.x,p.z);
        s.a=INDIGO*vec3(1.05,1.08,1.05);
        vec2 u=vec2(a*.62,p.y+.32);
        float v=abs(length(vec2(u.x,u.y))-.27)-.016;
        v=min(v,blossom(u,.13));
        u.x=abs(u.x)-.58;
        v=min(v,abs(length(u)-.13)-.014);
        if(v<0.) gilt(s);
      }
    `,
  },
  // Pearl String.
  "📿": {
    eye: [0.06, 0.22, 1],
    zoom: 1.15,
    middle: [0, -0.02],
    form: `
      vec2 map(vec3 p){
        vec2 d=vec2(1e3,0.);
        const vec3 c[17]=vec3[17](vec3(0.2485,-0.3416,-0.0319),vec3(0.4571,-0.2463,-0.0488),vec3(0.6257,-0.0897,-0.0443),vec3(0.7211,0.1178,-0.0169),vec3(0.7158,0.3447,0.0204),vec3(0.6115,0.5481,0.0459),vec3(0.4376,0.6986,0.0479),vec3(0.2263,0.7878,0.0294),vec3(-0.0000,0.8171,-0.0000),vec3(-0.2263,0.7878,-0.0294),vec3(-0.4376,0.6986,-0.0479),vec3(-0.6115,0.5481,-0.0459),vec3(-0.7158,0.3447,-0.0204),vec3(-0.7211,0.1178,0.0169),vec3(-0.6257,-0.0897,0.0444),vec3(-0.4571,-0.2463,0.0488),vec3(-0.2485,-0.3416,0.0319));
        for(int i=0;i<17;i++) d=mn(d,vec2(ball(p-c[i],.112),(i==3||i==8||i==13)?2.:1.));
        d=mn(d,vec2(ball(p-vec3(0.,-0.3771,0.),.135),3.));
        vec3 t=p-vec3(0.,-0.6971,0.);
        d=mn(d,vec2(max(length(t.xz)-.065-.075*smoothstep(.2,-.25,t.y)+.008*sin(atan(t.z,t.x)*9.),abs(t.y)-.20)*.8,2.));
        return d;
      }
    `,
    stuff: `
      void skin(float m,vec3 p,inout vec3 n,inout Stuff s){
        if(m<1.5) s.a=mix(vec3(.93,.90,.86),vec3(.76,.78,.88),smoothstep(.45,.62,fbm(p.xy*2.6,3)));
        else if(m<2.5) silk(s,CRIMSON);
        else gilt(s);
      }
    `,
  },
};
