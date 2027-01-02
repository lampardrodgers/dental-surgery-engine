precision highp float;
precision highp sampler3D;
in vec2 uv;
layout(location=0) out vec4 frag;
layout(location=1) out vec4 surface;
uniform sampler3D model,bundles;
uniform sampler3D fiberPages;
uniform highp sampler2D envelope;

uniform vec3 fibers;
uniform vec3 eye,right,up,center;
uniform vec2 span,casePlane;
uniform vec4 plane,alpha,design,archCut;
uniform float compact,unroof,pxSize;
#ifdef ENDODONTICS
const float happy=0.,studio=1.,split=0.,bounded=1.;
#elif defined(ENDO_SPLIT)
const float happy=0.,studio=1.,bounded=1.;
uniform float split;
#elif defined(DISEASE) || defined(RESTORE) || defined(MANUAL)
const float happy=0.;
uniform float studio,split,bounded;
#else
uniform float happy,studio,split,bounded;
#endif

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
// MATERIAL_IDS
#ifndef ORAL
// EFFECTS
#endif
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
    float d=w*(1.28-.72*pow(clamp((2.35-p.y)/9.9,0.,1.),2.));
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
// Return the actual interval on the ray. Using the distance to a box as
// the step size also penalizes rays which run parallel to it and never
// enter it. That can exhaust the sample budget, leaving long empty lines.
vec2 interval(vec3 origin,vec3 inv,vec3 extent){
  vec3 a=(-extent-origin)*inv,b=(extent-origin)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  return vec2(max(max(lo.x,lo.y),lo.z),min(min(hi.x,hi.y),hi.z));
}
#ifdef ORAL
// ORAL_SCENE
#else
vec4 anatomyFrom(vec3 p,vec4 s,bool marching){
  float clip=sectionDist(p);
  vec4 d=marching?operateMarch(p,tissues(s),s):operate(p,tissues(s),s);
  if(cusp.z>.5 && disease.y>1.){
    vec3 q=unchip(p);
    vec3 detached=max(tissues(scan(q)).xyz,vec3(-.71*fissure(q)));
    d.xyz=min(d.xyz,detached);
  }
  d.xyz=max(d.xyz,vec3(clip));
  d.w=max(d.w,clip-(casePlane.x>2.5?0.:unroof*30.));
  return d;
}
vec4 anatomy(vec3 p){
  vec4 s=scan(p);
  if(bounded>.5 && s.x>.032){
    float shell=max(s.x,sectionDist(p));
    return vec4(vec3(shell),(unroof>.5 && casePlane.x<=2.5)?s.x:shell);
  }
  return anatomyFrom(p,s,false);
}
vec4 marchScene(vec3 p,float visibleW,out bool fastEmpty,out vec4 sCache){
  fastEmpty=false;
  if(split<.0001){
    vec4 s=scan(p);
    sCache=s;
    if(bounded>.5){
      float clip=sectionDist(p);
      if(s.x>.032){
        fastEmpty=true;
        float shell=max(s.x,clip);
        return vec4(vec3(shell),(unroof>.5 && casePlane.x<=2.5)?s.x:shell);
      }
      if(clip>.032 && !canalGuide()){
        float pulpMin=max(s.z-(treatment.z>.5?.093:0.),s.x);
        if(casePlane.x>2.5)pulpMin=max(pulpMin,clip);
        if(pulpMin>.032 || visibleW<=.001){
          fastEmpty=true;
          return vec4(vec3(clip),pulpMin);
        }
      }
    }
    return anatomyFrom(p,s,true);
  }
  sCache=vec4(0.);
  return vec4(anatomy(p-offset(0)).x,anatomy(p-offset(1)).y,
              anatomy(p-offset(2)).z,anatomy(p-offset(3)).w);
}
vec3 bundleWith(vec3 p,float sx){
  vec3 q=local(p);
  // Each 0.2-unit cell either gives a safe empty-space step or addresses
  // an 11³ brick with shared faces. Interpolate *inside* the chosen brick.
  vec3 cell=(q+vec3(6.4,8.4,4.2))*5.;
  ivec3 page=ivec3(floor(cell));
  if(any(lessThan(page,ivec3(0))) || any(greaterThanEqual(page,textureSize(fiberPages,0))))
    return vec3(.12);
  vec4 tile=texelFetch(fiberPages,page,0);
  if(tile.a>0.)return vec3(tile.a*.5);
  vec3 coord=(round(tile.rgb*255.)+.5+fract(cell)*10.)/vec3(textureSize(bundles,0));
  vec3 d=(texture(bundles,coord).rgb*255.-128.)*.001;
  if(studio>.5 && p.y< -5.7)d=max(d,vec3(sx+.015));
  if(treatment.z>.5)d=max(d,vec3(vesselCut(p)));
  return max(d,vec3(sectionDist(p)-(casePlane.x>2.5?0.:unroof*30.)));
}
vec3 bundle(vec3 p){
  return bundleWith(p,studio>.5 && p.y< -5.7 ? scan(p).x : 0.);
}
float distanceAt(vec3 p,int id){
  if(id>3)return bundle(p)[id-4];
  return anatomy(p)[id];
}
vec3 normalAt(vec3 p,int id){
  float h=(id>3?.020:id==3?.076:.105)*.6;
  const vec2 k=vec2(1.,-1.);
  return normalize(
    k.xyy*distanceAt(p+k.xyy*h,id)+
    k.yyx*distanceAt(p+k.yyx*h,id)+
    k.yxy*distanceAt(p+k.yxy*h,id)+
    k.xxx*distanceAt(p+k.xxx*h,id)+eye*.00001
  );
}
float occlusion(vec3 p,vec3 n,int id,bool section){
  if(id>3)return 1.;
  if(section && unroof<.5)return 1.;
  float ao=0.;
  vec4 mask=mix(vec4(2.),vec4(0.),greaterThan(alpha,vec4(.55)));
  bool fastCut=split==0. && bounded>.5 && treatment.z<.5;
  bool pulpVisible=unroof>.5 && casePlane.x<=2.5 && alpha.w>.55;
  for(int i=1;i<=5;i++){
    float r=float(i)*.14;
    vec3 q=p+r*n;
    if(fastCut){
      float clip=sectionDist(q);
      if(clip>=r){
        if(pulpVisible){
          vec4 qs=scan(q);
          float a=min(clip,max(qs.z,qs.x));
          ao+=clamp((r-a)/r,0.,1.)*.092;
        }
        continue;
      }
    }
    vec4 d=anatomy(q);
    float a=d[id];
    if(split==0.){
      d+=mask;
      a=min(min(d.x,d.y),min(d.z,d.w));
    }
    ao+=clamp((r-a)/r,0.,1.)*.092;
  }
  return 1.-ao;
}
float disc(vec2 p,vec2 r){
  float d=length(p/r);
  float w=max(.012,.75*pxSize/(design.y*min(r.x,r.y)));
  return 1.-smoothstep(1.-w,1.+w,d);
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
  float ew=max(.012,.75*pxSize/(design.y*.74));
  c=mix(c,iris,1.-smoothstep(1.-ew,1.+ew,d));
  c=mix(c,vec3(1.),disc(v-vec2(-.213,.292),vec2(.234)));
  c=mix(c,vec3(.87,.982,1.),disc(v-vec2(.252,-.21),vec2(.118)));
  c=mix(c,vec3(.86,.932,1.),disc(v-vec2(.19,.46),vec2(.067)));
  vec2 lip=q+vec2(0.,.31);
  float edge=length(lip/vec2(.81,.725))-1.;
  float curve=(lip.y+.135-.274*lip.x*lip.x)*1.7;
  float bite=max(edge,curve)+.15*pow(max(0.,1.-abs(edge-curve)/.6),2.);
  vec3 mouth=mix(vec3(.232,.105,.199),vec3(1.,.438,.56),disc(lip+vec2(.0,.70),vec2(.658,.335)));
  float mw=max(.012,1.1*pxSize/design.y);
  c=mix(c,mouth,1.-smoothstep(-mw,mw,bite));
  return c;
}
vec3 tissueNormal(vec3 p,int id,vec4 s,bool section){
  if(section && unroof<.5)return plane.xyz;
  // On an external hard-tissue surface use the continuous outer field directly.
  if(!section && id<3 && abs(s.x)<.02){
    const float h=.12*.6;
    const vec2 k=vec2(1.,-1.);
    return normalize(
      k.xyy*scan(p+k.xyy*h).x+
      k.yyx*scan(p+k.yyx*h).x+
      k.yxy*scan(p+k.yxy*h).x+
      k.xxx*scan(p+k.xxx*h).x+eye*.00001
    );
  }
  return normalAt(p,id);
}
vec3 shade(vec3 p,int id,vec3 n,vec4 s,bool section){
  vec3 light=normalize(-right*.67+up*.96+eye*.62);
  float key=max(dot(n,light),0.);
  vec3 fastColor;
  if(earlyShade(p,id,key,s,section,fastColor)){
    return min(fastColor,vec3(.91))+.09*(1.-exp(-max(fastColor-.91,vec3(0.))/.09));
  }
  float facing=clamp(dot(eye,n),0.,1.);
  float edge=pow(1.-facing,3.);
  vec3 albedo;
  float gloss=.16;
  if(id>3){
    albedo=id==4?vec3(1.,.12,.12):id==5?vec3(.15,.54,1.):vec3(1.,.79,.12);
    gloss=.32;
  }else if(id==3){
    float grain=noise(p*vec3(22.,5.,22.))-.5;
    float clouds=noise(p*1.65)-.5;
    albedo=mix(vec3(.86,.085,.21),vec3(1.,.405,.43),.52+clouds*.39+grain*.11);
    gloss=.30;
  }else{
    float grain=noise(p*vec3(22.,5.,22.))-.5;
    float fine=noise(p*61.)-.5;
    float clouds=noise(p*1.65)-.5;
    if(id==0){
      albedo=mix(vec3(1.,.955,.902),vec3(.97,.987,1.),smoothstep(3.2,8.8,p.y));
      albedo+=grain*.009+clouds*.014+fine*.012;
      gloss=.50;
    }else if(id==1){
      float interior=smoothstep(-.8,0.,s.z-.65);
      albedo=mix(vec3(1.,.812,.435),vec3(1.,.69,.33),1.-interior);
      albedo+=.013*grain+.017*fine+.015*clouds;
      if(section) albedo+=.004*sin(atan(p.x,p.y-3.)*420.+clouds*4.);
    }else{
      albedo=vec3(1.,.96,.892)+.009*grain+.018*fine+.016*clouds;
      gloss=.16;
    }
  }
  float fill=max(dot(n,normalize(right+.35*up+.23*eye)),0.);
  float ao=occlusion(p,n,id,section);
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
void traceRay(vec2 coord, ivec2 pixel){
  vec3 ro=center+right*((coord.x-.5)*span.x)+up*((coord.y-.5)*span.y)+eye*40.;
  vec3 rd=-eye;
  vec3 inv=(2.*step(vec3(0.),rd)-1.)/max(abs(rd),vec3(1e-7));
  vec3 r=vec3(8.25+23.4*split+3.*cusp.z,11.6+(compact>.5?11.:5.)*split,7.15+1.42*cusp.z);
  vec2 toothRange=interval(ro,inv,r);
  float t=toothRange.x,end=toothRange.y;
  vec2 fiberRange=interval(ro-offset(3)+vec3(0.,.96,0.),inv,vec3(6.,7.,5.6));
  if(bounded>.5){
    vec4 block=texelFetch(envelope,pixel>>4,0);
    vec4 range=40.+(block*255.-128.)*vec4(-.25,.25,-.25,.25);
    t=max(t,range.x);
    end=min(end,range.y);
    fiberRange.x=max(fiberRange.x,range.z);
    fiberRange.y=min(fiberRange.y,range.w);
  }
  if(unroof<.5 && split<.0001){
    float dn=dot(plane.xyz,rd);
    float d0=dot(plane.xyz,ro)-plane.w;
    if(abs(dn)<1e-6){
      if(d0>.004){frag=vec4(0.);surface=vec4(0.);gl_FragDepth=1.;return;}
    }else{
      float tPlane=-d0/dn;
      if(dn<0.)t=max(t,tPlane);
      else end=min(end,tPlane);
    }
  }
  if(t>end){frag=vec4(0.);surface=vec4(0.);gl_FragDepth=1.;return;}
  fiberRange.x=max(fiberRange.x,t);
  fiberRange.y=min(fiberRange.y,end);
  bool seeFibers=any(greaterThan(fibers,vec3(.001)))&&fiberRange.x<=fiberRange.y;
  gl_FragDepth=1.;
  vec4 acc=vec4(0.);
  surface=vec4(0.);
  float strongest=0.;
  vec4 visible=alpha;
  vec3 vessels=fibers;
  float prevT=t;
  for(int i=0;i<240;i++){
    if(t>end)break;
    vec3 p=ro+rd*t;
    bool fastEmpty=false;
    vec4 sCache;
    vec4 d=marchScene(p,visible.w,fastEmpty,sCache);
    d=mix(vec4(100.),d,greaterThan(visible,vec4(.001)));
    float stepDist=min(min(d.x,d.y),min(d.z,d.w));
    vec3 tubes=vec3(100.);
    float fiberClamp=100.;
    if(seeFibers&&t<=fiberRange.y){
      if(t>=fiberRange.x-.005){
        if(studio>.5 && split<.0001 && sCache.z>.25){
          stepDist=min(stepDist,sCache.z-.15);
        }else{
          tubes=mix(vec3(100.),split<.0001?bundleWith(p,sCache.x):bundle(p-offset(3)),greaterThan(vessels,vec3(.001)));
          stepDist=min(stepDist,min(tubes.x,min(tubes.y,tubes.z)));
        }
      }else fiberClamp=fiberRange.x-t;
    }
    if(stepDist<.004){
      int id=d.x==stepDist?0:d.y==stepDist?1:d.z==stepDist?2:3;
      if(tubes.x==stepDist)id=4;
      if(tubes.y==stepDist)id=5;
      if(tubes.z==stepDist)id=6;
      bool refined=false;
      if(abs(stepDist)>.0005 && t>prevT){
        t=clamp(t+stepDist,prevT,end);
        p=ro+rd*t;
        refined=true;
      }
      if(acc.a==0.)gl_FragDepth=t/80.;
      vec3 pos=p-offset(id);
      pick=id;
      vec4 localField=(split<.0001 && !refined)?sCache:scan(pos);
      bool section=abs(sectionDist(pos))<.012&&(id<3||unroof<.5);
      vec3 n=tissueNormal(pos,id,localField,section);
      float edge=clamp(1.-abs(dot(n,eye)),0.,1.);
      vec3 c;
      float opacity=id<4?visible[id]:vessels[id-4];
      // The translucent endodontic guides use their own two-color lighting.
      // Never run enamel noise/AO and a second set of normals just to discard them.
      float ghost=treatment.z>.5?1.-smoothstep(.42,.80,alpha.x):0.;
      if(id<3&&ghost>0.){
        c=mix(vec3(.415,.686,.919),vec3(.14,.372,.699),edge*edge);
        if(ghost<1.)c=mix(shade(pos,id,n,localField,section),c,ghost);
      }else if(id==3 && emptyLumen(pos)){
        pick=pos.y>=chamberFloor()?PICK_OPENING:PICK_LUMEN;
        opacity=ghost*(pos.y>=chamberFloor()?.068+.27*edge:.18+.72*edge);
        c=mix(vec3(.51,.765,.86),vec3(.1,.31,.54),edge);
      }else c=shade(pos,id,n,localField,section);
      if(id==3 && opacity>.5 && treatment.z<.5 ) {
        // Keep the pulp saturated while letting the smaller vessels read through it.
        c=mix(c,vec3(1.,.19,.21),.28*(1.-smoothstep(0.,.21,disease.z))*(1.-pathology.z));
      }
      if(opacity<1.&&id!=3){
        float weight=treatment.z>.5?smoothstep(.35,1.,opacity):smoothstep(.94,1.,opacity);
        opacity*=mix(.55+.45*edge*edge,1.,weight);
      }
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
      if(id<4)visible[id]=0.;
      else{
        vessels[id-4]=0.;
        if(!any(greaterThan(vessels,vec3(.001))))seeFibers=false;
      }
      if(!any(greaterThan(visible,vec4(.001))) && !seeFibers)break;
      t+=.008;
      prevT=t;
    }else{
      prevT=t;
      #ifdef EXPLORE
      float mult=fastEmpty?.92:.82;
      #else
      float mult=fastEmpty?.92:.74;
      #endif
      t+=min(fiberClamp,max(.005,stepDist*mult));
    }
  }
  frag=acc;
}

#ifdef DISEASE
uniform int changePass;
uniform vec2 sampleOffset;
uniform highp sampler2D comparison, previousSurface;

// The four bilinear corner samples also see just outside the tile.
// Always redraw high-contrast boundaries, including fine vessels.
bool hardEdge(vec2 p, vec2 size, vec4 prior){
  const float tile=float(CHANGE_TILE);
  vec2 corner=vec2(tile*.5);
  p=floor(p/tile)*tile+corner;
  vec4 a=texture(comparison,(p+corner)/size);
  vec4 b=texture(comparison,(p-corner)/size);
  vec4 c=texture(comparison,(p+vec2(corner.x,-corner.y))/size);
  vec4 d=texture(comparison,(p+vec2(-corner.x,corner.y))/size);
  vec4 contrast=max(max(abs(a-prior),abs(b-prior)),max(abs(c-prior),abs(d-prior)));
  return any(greaterThan(contrast,vec4(16./255.)));
}
bool nearChange(ivec2 pixel){
  // Expand a changed tile to the eight neighbours in four linear reads.
  vec2 one=1./vec2(textureSize(comparison,0));
  ivec2 tile=pixel/CHANGE_TILE;
  vec2 q=vec2(tile)*one;
  vec4 tests=vec4(texture(comparison,q).r,texture(comparison,q+one).r,
                  texture(comparison,q+vec2(one.x,0.)).r,texture(comparison,q+vec2(0.,one.y)).r);
  return any(greaterThan(tests,vec4(.05)))||texelFetch(comparison,tile,0).g>.5;
}
#endif
void main(){
  vec2 coord=uv;
  ivec2 pixel=ivec2(gl_FragCoord.xy);
#ifdef DISEASE
  if(changePass==2&&!nearChange(pixel))discard;
  if(changePass==1){
    // Probe the exact pixel in the native texture, including partial
    // tiles along the right and top edges.
    vec2 size=vec2(textureSize(comparison,0));
    vec2 p=min(vec2(pixel)*float(CHANGE_TILE)+sampleOffset+.5,size-.5);
    pixel=ivec2(p);
    coord=p/size;
  }
#endif
  traceRay(coord,pixel);
#ifdef DISEASE
  if(changePass==1){
    vec4 prior=texelFetch(comparison,pixel,0);
    float id=texelFetch(previousSurface,pixel,0).a;
    bool dirty=any(greaterThan(abs(prior-frag),vec4(.5/255.)))||abs(id-surface.a)>.001;
    bool edge=hardEdge(vec2(pixel)+.5,vec2(textureSize(comparison,0)),prior);
    frag=vec4(dirty?1.:0.,edge?1.:0.,0.,1.);
  }
#endif
}
#endif
