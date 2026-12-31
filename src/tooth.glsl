precision highp float;
precision highp sampler3D;
in vec2 uv;
layout(location=0) out vec4 frag;
layout(location=1) out vec4 surface;
uniform sampler3D model,bundles;
uniform vec3 fibers;
uniform vec3 eye,right,up,center;
uniform vec2 span,casePlane;
uniform vec4 plane,alpha,design,archCut;
uniform float compact,happy,studio,split,unroof;

float hash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
  vec3 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
  return mix(mix(mix(hash(i),hash(i+x),u.x),mix(hash(i+y),hash(i+x+y),u.x),u.y),
    mix(mix(hash(i+z),hash(i+x+z),u.x),mix(hash(i+y+z),hash(i+1.),u.x),u.y),u.z);
}
// EFFECTS
vec3 local(vec3 p){return vec3(p.x*design.x,p.yz);}
float sectionDist(vec3 p){
  if(unroof<.5)return dot(plane.xyz,p)-plane.w;
  if(casePlane.x>2.5)return p.x-casePlane.y-plane.w;
  if(casePlane.x>1.5)return p.x-plane.w;
  float toFlat=casePlane.x>.5?smoothstep(-.4,2.96,p.y):0.;
  p=local(p);
  if(design.w>.5){
    float t=clamp((2.35-p.y)/9.45,0.,1.);
    vec2 z=mix(archCut.xz,archCut.yw,t);
    float h=mix(z.x,z.y,smoothstep(-1.85,1.85,p.x));
    h*=1.-smoothstep(2.3,5.6,p.y);
    return mix((p.z-h+.115-.17*max(0.,p.y-5.)-plane.w)*.79,p.z-plane.w,toFlat);
  }
  // Follow the curvature of the two near canals while leaving the back root intact.
  if(studio>.5){
    float w=1.-smoothstep(-2.,1.,p.x);
    float d=w*(1.28-.72*pow(clamp((2.35-(p.y<0.?p.y/.86:p.y))/9.9,0.,1.),2.));
    return mix((p.z-d+.14-.17*(p.y-5.+sqrt((p.y-5.)*(p.y-5.)+1.55))-plane.w)*.85,p.z-plane.w,toFlat);
  }
  float y=min(p.y,0.);
  float z=1.89-.54*p.y-.046*y*y-.068*p.x+.90*(.5*(p.y-4.3+sqrt((p.y-4.3)*(p.y-4.3)+.68)));
  return (p.z-z-plane.w)*.83;
}
vec3 offset(int id){
  if(compact>.5)return vec3((id==0||id>=3)?-8.:8.,(id<2?10.:-10.)-(id==0?4.:0.),0.)*split;
  return vec3(id==0?-23.4:id==1?-7.8:id==2?23.4:7.8,id==0?-5.:0.,0.)*split;
}
vec4 scan(vec3 p){
  p=local(p);
  vec3 coord=vec3(.5-p.z/13.,.5+p.x/15.,(10.9-p.y)/19.2);
  float outside=max(max(abs(p.x)-7.5,abs(p.z)-6.5),abs(p.y-1.3)-9.6);
  if(outside>0.)return vec4(vec3(outside+.535),0.);
  return (texture(model,coord)*255.-128.)*.00625;
}
vec4 tissues(vec4 s){
  float hard=max(s.x,-s.z);
  return vec4(max(hard,s.y),max(max(s.x+s.w,-s.y),-s.z),
              max(max(hard,-s.y),max(-s.x-s.w,.008-s.w)),max(s.z,s.x));
}
vec4 anatomy(vec3 p){
  vec4 s=scan(p);
  float clip=sectionDist(p);
  vec4 d=operate(p,tissues(s),s);
  if(cusp.z>.5 && disease.y>1.){
    vec3 q=unchip(p);
    vec3 detached=max(tissues(scan(q)).xyz,vec3(-.71*fissure(q)));
    d.xyz=min(d.xyz,detached);
  }
  d.xyz=max(d.xyz,vec3(clip));
  d.w=max(d.w,clip-(casePlane.x>2.5?0.:unroof*30.));
  return d;
}
vec4 scene(vec3 p){
  if(split<.0001)return anatomy(p);
  return vec4(anatomy(p-offset(0)).x,anatomy(p-offset(1)).y,
              anatomy(p-offset(2)).z,anatomy(p-offset(3)).w);
}
vec3 bundle(vec3 p){
  vec3 q=local(p);
  vec3 coord=vec3(124.-20.*q.z,125.+20.*q.x,122.-20.*q.y)/vec3(200.,256.,288.);
  vec3 d=(texture(bundles,coord).rgb*255.-128.)/340.;
  if(studio>.5 && p.y< -5.7)d=max(d,vec3(scan(p).x+.015));
  if(treatment.z>.5)d=max(d,vec3(vesselCut(p)));
  return max(d,vec3(sectionDist(p)-(casePlane.x>2.5?0.:unroof*30.)));
}
float distanceAt(vec3 p,int id){
  if(id>3)return bundle(p)[id-4];
  return anatomy(p)[id];
}
vec3 normalAt(vec3 p,int id){
  vec3 d=vec3(id>3?.029:id==3?.076:.105,0,0);
  return normalize(vec3(distanceAt(p+d,id)-distanceAt(p-d,id),
                        distanceAt(p+d.yxz,id)-distanceAt(p-d.yxz,id),
                        distanceAt(p+d.zyx,id)-distanceAt(p-d.zyx,id))+eye*.00001);
}
float occlusion(vec3 p,vec3 n,int id){
  if(id>3)return 1.;
  float ao=0.;
  for(int i=1;i<=5;i++){
    float r=float(i)*.14;
    vec4 d=anatomy(p+r*n);
    float a=d[id];
    if(split==0.){
      d+=mix(vec4(2.),vec4(0.),greaterThan(alpha,vec4(.55)));
      a=min(min(d.x,d.y),min(d.z,d.w));
    }
    ao+=clamp((r-a)/r,0.,1.)*.092;
  }
  return 1.-ao;
}
float disc(vec2 p,vec2 r){
  float d=length(p/r);
  return 1.-smoothstep(.965,1.035,d);
}
vec3 smile(vec3 c,vec3 p){
  vec2 q=(p.xy-vec2(0.,design.z))/design.y;
  vec2 mirror=vec2(abs(q.x),q.y);
  vec2 cheek=mirror-vec2(3.66,-.93);
  vec2 blush=cheek/vec2(.93,.525);
  c=mix(c,vec3(1.,.535,.616),.90*exp(-.93*pow(dot(blush,blush),1.38)));
  for(int i=-1;i<2;i++){
    vec2 streak=cheek-vec2(float(i)*.21,.015);
    streak.x-=.29*streak.y;
    c=mix(c,vec3(1.,.805,.778),.85*disc(streak,vec2(.047,.115)));
  }
  vec2 v=q-vec2(sign(q.x)*2.48,.045);
  float d=length(v/vec2(.74,.856));
  vec3 ink=vec3(.102,.095,.198);
  vec3 iris=mix(ink,vec3(.30,.427,.642),smoothstep(.16,.81,-v.y));
  iris=mix(iris,ink,smoothstep(.84,.97,d));
  iris+=.074*exp(-12.*dot(v-vec2(.17,-.52),v-vec2(.17,-.52)));
  c=mix(c,iris,1.-smoothstep(.965,1.017,d));
  c=mix(c,vec3(1.),disc(v-vec2(-.213,.292),vec2(.234)));
  c=mix(c,vec3(.87,.982,1.),disc(v-vec2(.252,-.21),vec2(.118)));
  c=mix(c,vec3(.86,.932,1.),disc(v-vec2(.19,.46),vec2(.067)));
  vec2 lip=q+vec2(0.,.31);
  float edge=length(lip/vec2(.81,.725))-1.;
  float curve=(lip.y+.135-.274*lip.x*lip.x)*1.7;
  float bite=max(edge,curve)+.15*pow(max(0.,1.-abs(edge-curve)/.6),2.);
  vec3 mouth=mix(vec3(.232,.105,.199),vec3(1.,.438,.56),disc(lip+vec2(.0,.70),vec2(.658,.335)));
  c=mix(c,mouth,1.-smoothstep(-.042,.013,bite));
  return c;
}
vec3 shade(vec3 p,int id){
  vec4 s=scan(p);
  bool section=abs(sectionDist(p))<.012&&(id<3||unroof<.5);
  vec3 n=section&&unroof<.5?plane.xyz:normalAt(p,id);
  if(!section && id<3 && abs(s.x)<.02) {
    vec3 x=vec3(.12,0.,0.), y=x.zxy,z=x.yzx;
    n=normalize(vec3(scan(p+x).x-scan(p-x).x,scan(p+y).x-scan(p-y).x,scan(p+z).x-scan(p-z).x));
  }
  float facing=clamp(dot(eye,n),0.,1.);
  float edge=pow(1.-facing,3.);
  float grain=noise(p*vec3(22.,5.,22.))-.5;
  float fine=noise(p*61.)-.5;
  float clouds=noise(p*1.65)-.5;
  vec3 albedo;
  float gloss=.16;
  if(id>3){
    albedo=id==4?vec3(1.,.12,.12):id==5?vec3(.15,.54,1.):vec3(1.,.79,.12);
    gloss=.32;
  }else if(id==0){
    albedo=mix(vec3(1.,.955,.902),vec3(.97,.987,1.),smoothstep(3.2,8.8,p.y));
    albedo+=grain*.009+clouds*.014+fine*.012;
    gloss=.50;
  }else if(id==1){
    float interior=smoothstep(-.8,0.,s.z-.65);
    albedo=mix(vec3(1.,.812,.435),vec3(1.,.69,.33),1.-interior);
    albedo+=.013*grain+.017*fine+.015*clouds;
    if(section) albedo+=.004*sin(atan(p.x,p.y-3.)*420.+clouds*4.);
  }else if(id==2){
    albedo=vec3(1.,.96,.892)+.009*grain+.018*fine+.016*clouds;
    gloss=.16;
  }else{
    albedo=mix(vec3(.86,.085,.21),vec3(1.,.405,.43),.52+clouds*.39+grain*.11);
    gloss=.30;
  }
  vec3 light=normalize(-right*.67+up*.96+eye*.62);
  float key=max(dot(n,light),0.);
  float fill=max(dot(n,normalize(right+.35*up+.23*eye)),0.);
  float ao=occlusion(p,n,id);
  vec3 illumination=vec3(.61,.632,.682)+vec3(.372,.355,.344)*key+vec3(.105,.11,.14)*fill;
  vec3 color=albedo*illumination;
  vec3 refl=reflect(-eye,n);
  vec3 h=normalize(eye+light);
  float highlight=pow(max(dot(n,h),0.),id==0?78.:45.);
  float strip=pow(max(dot(refl,normalize(.91*right+.27*up+.35*eye)),0.),34.);
  float rim=pow(max(dot(n,normalize(-right*.88+up*.32-.45*eye)),0.),3.);
  if(section){
    color=albedo*(.925+.08*key);
    if(id==0) color=mix(vec3(.815,.869,.925),vec3(.987,.989,1.),smoothstep(-.06,.65,-s.y));
    if(id==1) color*=.958+.042*smoothstep(0.,.33,s.y);
    color*=.94+.06*smoothstep(0.,.11,-min(s.x,0.));
  }else{
    color+=gloss*(highlight+.47*strip+.18*pow(max(dot(n,h),0.),10.));
    color+=vec3(.21,.24,.28)*rim+vec3(.12,.175,.22)*edge;
    if(id<=2)color=mix(color,vec3(.54,.645,.723),.67*pow(1.-facing,3.));
  }
  if(studio>.5 && !section && id<3) {
    float bounce=.19+.10*max(0.,-dot(up,n));
    color+=vec3(.95,.97,1.)*bounce*pow(facing,.72)*(1.-key);
    color+=vec3(.06,.06,.07)*smoothstep(.24,.99,facing);
    color=mix(color,vec3(.65,.77,.89),.72*pow(1.-facing,2.5));
  }
  if(studio>.5 && !section && id<3 && abs(s.x)<.022){
    // Soft frontal bounce and a pair of reflected studio panels.
    vec2 planeR=vec2(dot(refl,right),dot(refl,up));
    vec2 panel=(planeR-vec2(-.59,.48))/vec2(.26,.135);
    float glossSpot=exp(-dot(panel,panel)*1.48)*smoothstep(.1,.7,dot(refl,eye));
    color=mix(color,vec3(.955,.978,1.),.18+.075*facing);
    color+=vec3(.13,.14,.155)*glossSpot;
    if(id==1&&s.w<.012)color=vec3(.86,.875,.914);
  }
  if(studio>.5 && id==0 && !section && p.y>6.3){
    // Cooler enamel in concave grooves so relief stays legible from above.
    vec3 xx=vec3(.54,0.,0.);
    float rimHeight=-.25*(scan(p+xx).x+scan(p-xx).x+scan(p+xx.zyx).x+scan(p-xx.zyx).x);
    float valley=smoothstep(.016,.142,rimHeight)*smoothstep(.34,.91,n.y);
    color=mix(color,vec3(.66,.765,.88),valley*.56);
  }
  if(studio>.5 && id==3)color+=vec3(.08,.082,.105);
  color*=pow(ao,.80);
  if(happy>.5 && id==0 && p.z>1.16*design.y)color=smile(color,p);
  color=illustrate(color,p,id,key,s,section);
  return min(color,vec3(.91))+.09*(1.-exp(-max(color-.91,vec3(0.))/.09));
}
void main(){
  vec3 ro=center+right*((uv.x-.5)*span.x)+up*((uv.y-.5)*span.y)+eye*40.;
  vec3 rd=-eye;
  vec3 inv=1./(rd+vec3(.0000001));
  vec3 r=vec3(8.25+23.4*split+3.*cusp.z,11.6+(compact>.5?11.:5.)*split,7.15+1.42*cusp.z);
  vec3 o=ro;
  vec3 a=(-r-o)*inv,b=(r-o)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  float t=max(max(lo.x,lo.y),lo.z);
  float end=min(min(hi.x,hi.y),hi.z);
  gl_FragDepth=1.;
  vec4 acc=vec4(0.);
  surface=vec4(0.);
  float strongest=0.;
  vec4 visible=alpha;
  vec3 vessels=fibers;
  for(int i=0;i<285;i++){
    if(t>end)break;
    vec3 p=ro+rd*t;
    vec4 d=scene(p);
    d=mix(vec4(100.),d,greaterThan(visible,vec4(.001)));
    float stepDist=min(min(d.x,d.y),min(d.z,d.w));
    vec3 tubes=vec3(100.);
    if(any(greaterThan(vessels,vec3(.001)))){
      vec3 q=local(p-offset(3));
      float bound=max(abs(q.x)-6.,max(abs(q.z)-5.6,abs(q.y+.96)-7.0));
      if(bound<.01){
        tubes=mix(vec3(100.),bundle(p-offset(3)),greaterThan(vessels,vec3(.001)));
        stepDist=min(stepDist,min(tubes.x,min(tubes.y,tubes.z)));
      }else stepDist=min(stepDist,bound);
    }
    if(stepDist<.004){
      int id=d.x==stepDist?0:d.y==stepDist?1:d.z==stepDist?2:3;
      if(tubes.x==stepDist)id=4;
      if(tubes.y==stepDist)id=5;
      if(tubes.z==stepDist)id=6;
      if(acc.a==0.)gl_FragDepth=t/80.;
      vec3 pos=p-offset(id);
      pick=id;
      vec3 c=shade(pos,id);
      float opacity=id<4?visible[id]:vessels[id-4];
      if(id<3&&treatment.z>.5&&opacity<.45){
        float edge=1.-abs(dot(normalAt(pos,id),eye));
        c=mix(vec3(.415,.686,.919),vec3(.14,.372,.699),edge*edge);
      }
      if(id==3 && emptyLumen(pos)){
        pick=pos.y>=chamberFloor()?PICK_OPENING:PICK_LUMEN;
        float edge=1.-abs(dot(normalAt(pos,id),eye));
        opacity=pos.y>=chamberFloor()?.068+.27*edge:.18+.72*edge;
        c=mix(vec3(.51,.765,.86),vec3(.1,.31,.54),edge);
      }
      if(id==3 && opacity>.5 && treatment.z<.5 ) {
        // Keep the pulp saturated while letting the smaller vessels read through it.
        c=mix(c,vec3(1.,.19,.21),.28*(1.-smoothstep(0.,.21,disease.z))*(1.-pathology.z));
      }
      if(opacity<.99 && id!=3) opacity*=.55+.45*pow(1.-abs(dot(normalAt(pos,id),eye)),2.);
      if(id>3 && alpha.w<1. && alpha.w>.5 && acc.a<.99) {
        float passthrough=mix(1.,.46,smoothstep(.0,.45,opacity));
        acc*=passthrough;
        strongest*=passthrough;
      }
      // Store the dominant visible tissue (including vessels seen through
      // translucent pulp). The edit tool instead needs the first hard surface.
      float weight=(1.-acc.a)*opacity;
      // In the endodontic transparency view keep the open chamber and
      // prepared canals pickable through the ghosted outer shell.
      if((weight>strongest || (id==3&&canalGuide())) && (disease.w<.5||strongest==0.)){
        strongest=id==3&&canalGuide()?1.:weight;
        surface=vec4(pos/24.+.5,float(pick+1)/255.);
      }
      acc+=weight*vec4(c,1.);
      if(acc.a>.994)break;
      if(id<4)visible[id]=0.;else vessels[id-4]=0.;
      t+=.008;
    }else{
      t+=max(.005,stepDist*.66);
    }
  }
  frag=acc;
}
