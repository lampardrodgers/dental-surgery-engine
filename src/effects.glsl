int pick; // Visual material ID for the current ray intersection.
#if defined(EXPLORE) || defined(MANUAL)
#ifdef MANUAL
const vec4 disease=vec4(0.,0.,0.,1.);
uniform sampler3D edits;
#else
const vec4 disease=vec4(0.);
#endif
const vec4 pathology=vec4(0.);
const vec3 treatment=vec3(0.);
const vec3 cusp=vec3(0.);
float fissure(vec3 p){return 0.;}
vec3 unchip(vec3 p){return p;}
float chamberFloor(){return 0.;}
bool canalGuide(){return false;}
bool emptyLumen(vec3 p){return false;}
float vesselCut(vec3 p){return -10.;}
vec4 operate(vec3 p,vec4 d,vec4 s){
#ifdef MANUAL
  vec3 coord=vec3(.5-p.z/15.6,.5+p.x/18.,.5-p.y/23.2);
  float brush=(texture(edits,coord).r*255.-128.)/128.;
  d.xyz=max(d.xyz,vec3(-brush));
#endif
  return d;
}
vec4 operateMarch(vec3 p,vec4 d,vec4 s){return operate(p,d,s);}
bool earlyShade(vec3 p,int id,float key,vec4 s,bool section,out vec3 outColor){outColor=vec3(0.);return false;}
vec3 illustrate(vec3 color,vec3 p,int id,float key,vec4 s,bool section){return color;}
#else
// Eliminate unrelated pathology, treatment and manual editing branches from
// the repeated distance, gradient and occlusion samples for each mode.
#if defined(ENDODONTICS) || defined(ENDO_SPLIT)
uniform vec3 endoState;
#define disease vec4(endoState.x,0.,1.,0.)
#define treatment vec3(endoState.yz,1.)
const vec4 pathology=vec4(0.);
const vec4 details=vec4(0.);
#elif defined(DISEASE)
uniform vec3 diseaseState;
#define disease vec4(diseaseState,0.)
uniform vec4 pathology;
const vec3 treatment=vec3(0.);
const vec4 details=vec4(0.);
#elif defined(RESTORE)
uniform vec2 restoreDisease;
#define disease vec4(restoreDisease,0.,0.)
uniform float restoreGum;
#define pathology vec4(0.,0.,0.,restoreGum)
uniform vec2 restoreTreatment;
#define treatment vec3(restoreTreatment,0.)
uniform vec4 details;
#else
uniform vec4 disease; // decay, fracture, inflammation, free edit field
uniform vec4 pathology; // wear, apical lesion, necrosis, periodontium
uniform vec3 treatment; // access type, resin, endodontic stage
uniform vec4 details; // cavity rinse, adhesive cure, core build-up, surface polish
#endif
#ifdef DISEASE
const vec3 extras=vec3(0.);
const vec4 sequence=vec4(0.);
const float luting=0.;
const vec4 work=vec4(0.);
const vec4 finishing=vec4(0.);
#else
uniform vec3 extras; // reduction, trial crown, calculus
uniform vec4 sequence; // base layer cure, air, temporary crown, subgingival deposits
uniform float luting;
uniform vec4 work; // independent bur zones, adhesive
uniform vec4 finishing; // cure, polish, chamber, crown
#endif
uniform vec4 entry,axis; // current surface point and radius, outward unit vector and length
uniform vec4 depthInfo; // enamel (or cementum), remaining wall, cavity floor, site type
uniform vec3 apex;
uniform vec2 radii;
uniform vec3 cusp; // tilted height, max y, detached fragment enabled
#if !defined(ENDODONTICS) && !defined(ENDO_SPLIT) && !defined(DISEASE) && !defined(RESTORE)
uniform sampler3D edits;
#endif
#if !defined(DISEASE) && !defined(RESTORE)
uniform vec4 pathX,pathZ,midX,midZ,endX,endZ,endY;
uniform vec4 cleaned,rinsed,dried,packedCanals;
uniform float numPaths;
#endif
float fissure(vec3 p){
  return p.x-radii.x*.528+.58*(p.y-7.5)+p.z*.19+.068*sin(7.*p.y+3.*p.z);
}
float wearPlane(vec3 p){
  float plane=mix(cusp.x+.015,min(6.46,cusp.x-2.25),pathology.x);
  return p.y-plane+.082*p.x+.05*p.z;
}
vec2 axial(vec3 p){
  vec3 q=entry.xyz-p;
  float t=dot(q,axis.xyz);
  return vec2(length(q-axis.xyz*t),t);
}
float roundMax(float a,float b,float r){
  float w=max(0.,r-abs(a-b));
  return max(a,b)+w*w/(4.*r);
}
#ifdef DISEASE
float chamberFloor(){return 0.;}
bool canalGuide(){return false;}
bool emptyLumen(vec3 p){return false;}
float vesselCut(vec3 p){return -10.;}
vec4 shapeTreatment(vec3 p,vec4 d,vec4 s,bool marching){return d;}
vec3 restoreColor(vec3 c,vec3 p,int id,float light,vec4 s,bool section){return c;}
#else
float access(vec3 p){
  vec2 v=axial(p);
  float w=entry.w*(treatment.x>1.5?1.19:1.);
  float floorDepth=treatment.x>1.5?axis.w:depthInfo.z;
  return roundMax(v.x-w,v.y-floorDepth,.48*w);
}
#ifdef RESTORE
float chamberFloor(){return 0.;}
bool canalGuide(){return false;}
bool emptyLumen(vec3 p){return false;}
float vesselCut(vec3 p){return -10.;}
#else
int channelAt(vec3 p){
  if(numPaths<1.5)return 0;
  // Quadratic interpolation of each canal at this height. Masks are still
  // bounded by the original pulp volume, including its measured curvature.
  vec4 t=clamp((2.35-p.y)/(2.35-endY),0.,1.);
  vec4 x=mix(pathX,endX,t)+4.*t*(1.-t)*(midX-.5*(pathX+endX));
  vec4 z=mix(pathZ,endZ,t)+4.*t*(1.-t)*(midZ-.5*(pathZ+endZ));
  vec4 dist=(p.x-x)*(p.x-x)+(p.z-z)*(p.z-z);
  int k=0;
  for(int i=1;i<4;i++)if(float(i)<numPaths&&dist[i]<dist[k])k=i;
  return k;
}
float chamberFloor(){return numPaths<1.5?1.76:.58;}
// During inspection, retain a faint outline of the instrumented lumen.
// It is visible only through translucent tissues and never enters the solid section.
bool canalGuide(){return treatment.z>.5&&alpha.x<.8&&finishing.z>=1.;}
bool hasPacking(){return max(max(packedCanals.x,packedCanals.y),max(packedCanals.z,packedCanals.w))>0.;}
#endif
float floorAt(){return treatment.x>1.5?axis.w:depthInfo.z;}
float prep(vec3 p){
  vec2 v=axial(p);
  float w=entry.w;
  if(treatment.x>1.5)return roundMax(v.x-1.19*w,v.y-axis.w*work.x,.48*w);
  // Three overlapping bur sweeps. The final boundary is the rounded cavity.
  float a=access(p);
  if(min(work.x,min(work.y,work.z))>=1.)return a;
  float x=axis.z<-.1?dot((p-entry.xyz).yz,vec2(axis.z,-axis.y)):p.x-entry.x;
  vec3 edge=abs(x+w*vec3(.575,0.,-.575))-.471*w;
  vec3 root=v.y-depthInfo.z*work.xyz;
  vec3 zones=max(edge,root);
  zones=mix(vec3(12.),zones,greaterThan(work.xyz,vec3(0.)));
  return max(a,min(min(zones.x,zones.y),zones.z));
}
float removal(vec3 p){
  if(treatment.x<.5||treatment.y>=1.)return 10.;
  vec3 de=p-entry.xyz;
  float rCut=floorAt()+1.3*entry.w+.95;
  if(dot(de,de)>rCut*rCut)return 10.;
  float hollow=prep(p);
  if(treatment.y>.0){
    float level=mix(floorAt(),-1.4,treatment.y);
    hollow=max(hollow,axial(p).y-level);
  }
  return hollow;
}
#ifndef RESTORE
float softCut(vec3 p){
  if(treatment.z<.5)return -10.;
  float d=-removal(p);
  float floorY=chamberFloor();
  if(finishing.z<1.||p.y>floorY+.27)return max(d,p.y-mix(7.4,floorY,finishing.z));
  int i=channelAt(p);
  float reach=mix(chamberFloor(),endY[i]-.36,cleaned[i]);
  return max(d,p.y-reach);
}
float deeper(vec3 p,int i,float t){return p.y-mix(chamberFloor(),endY[i]-.36,t);}
// A band of liquid advances with the rinse and retreats from the orifice
// as a paper point follows. The other canals retain their own fill levels.
float fluid(vec3 p,int i){
  return min(deeper(p,i,rinsed[i]),-deeper(p,i,dried[i]));
}
float vesselCut(vec3 p){
  return treatment.z>.5?softCut(p):-10.;
}
bool emptyLumen(vec3 p){
  if(!canalGuide())return false;
  if(p.y>=chamberFloor())return treatment.y<=0.;
  int i=channelAt(p);
  if(cleaned[i]<=0.||deeper(p,i,cleaned[i])<0.)return false;
  if(hasPacking())return deeper(p,i,packedCanals[i])<0.;
  return rinsed[i]<=0.||dried[i]>=1.||fluid(p,i)<0.;
}
#endif
float arcAt(vec3 p){
  return fract((atan(p.x,p.z+.00001)+1.35)/6.28318530718);
}
float swept(vec3 p,float t){
  float a=arcAt(p)*.948;
  return smoothstep(a,a+.052,t);
}
float porcelainSeat(){return smoothstep(.77,1.,finishing.w);}
float reduction(vec3 p){
  float progress=extras.x>=1.?1.:swept(p,extras.x);
  return .68*progress*(1.-porcelainSeat());
}
vec4 shapeTreatment(vec3 p,vec4 d,vec4 s,bool marching){
  float carved=treatment.x>.5?-removal(p):-10.;
  d.xyz=max(d.xyz,vec3(carved));
#ifndef RESTORE
  if(treatment.z>.5){
    float floorY=chamberFloor();
    if(p.y<floorY){
      if(marching && s.z>.13 && d.y>-.03){
        d.w=max(s.z-.093,s.x);
      }else{
        int k=channelAt(p);
        float shaped=deeper(p,k,cleaned[k]);
        float lumen=s.z-.093*smoothstep(0.,.45,shaped);
        d.y=max(d.y,-lumen);
        if(canalGuide()&&cleaned[k]>0.){
          // In the transparent overview the lumen, the solution and the
          // filling share one outer boundary. Only its material changes.
          d.w=max(lumen,s.x);
        }else{
          float tip=finishing.z<1.?p.y-mix(7.4,floorY,finishing.z):shaped;
          d.w=max(d.w,max(carved,tip));
          if(rinsed[k]>0.&&dried[k]<1.)
            d.w=min(d.w,max(max(lumen,s.x),-fluid(p,k)));
          if(packedCanals[k]>0.)
            d.w=min(d.w,max(max(lumen,s.x),-deeper(p,k,packedCanals[k])));
        }
      }
    }else if(canalGuide()&&treatment.y<=0.){
      d.w=max(s.x,min(s.z,access(p)));
    }else{
      d.w=max(d.w,max(carved,p.y-mix(7.4,floorY,finishing.z)));
      if(treatment.y>0.){
        float level=mix(floorY,7.,min(1.,treatment.y*2.));
        d.w=min(d.w,max(max(s.z,s.x),p.y-level));
      }
    }
  }
#endif
  if(extras.x>0.&&finishing.w<1.)d.xyz=max(d.xyz,vec3(min(p.y-2.18,reduction(p)+s.x)));
  return d;
}
vec3 restoreColor(vec3 c,vec3 p,int id,float light,vec4 s,bool section){
  // An opaque seated crown covers the external core. A cutaway can still
  // show the material inside it, without a blue patch on the porcelain.
  bool core=id<3&&details.z>0.&&p.y>2.1&&(section||finishing.w<.77||s.x<-.57);
  if(core&&fissure(p)>.0)pick=PICK_CORE;
  if(core&&fissure(p)>-.026)
    c=mix(c,vec3(.718,.917,.998)*(.81+.19*light),smoothstep(-.026,.036,fissure(p)));
  if(extras.x>0.&&id<3&&p.y>2.1&&finishing.w<1.){
    float amount=reduction(p);
    float edge=1.-smoothstep(.024,.084,abs(s.x+amount));
    if(edge>.25&&amount>.13)pick=PICK_PREPARED;
    c=mix(c,vec3(.965,.762,.423)*(.73+.27*light),edge*smoothstep(.0,.42,amount));
  }
  if(id>2)return c;
  if(treatment.x>.5){
    float a=access(p);
    if(treatment.y<1.&&abs(prep(p))<.065)pick=PICK_OPENING;
#ifndef RESTORE
    if(treatment.z>.5&&abs(s.z)<.175&&p.y<2.36&&cleaned[channelAt(p)]>.0&&treatment.y<.01)
      c=mix(c,vec3(.479,.252,.131),.56);
#endif
    if(treatment.x<1.5&&treatment.y==0.&&abs(a)<.162){
      vec2 wall=axial(p);
      float h=clamp(wall.y/depthInfo.z,0.,1.);
      if(details.x<1.&&abs(prep(p))<.047){
        float debris=smoothstep(.51,.77,noise(p*11.5))*(1.-smoothstep(.0,.81,details.x));
        c=mix(c,vec3(.49,.28,.16),debris*.42);
        float stream=smoothstep(.0,.14,details.x)*(1.-smoothstep(.78,1.,details.x));
        if(stream>.1)pick=PICK_WATER;
        float wave=.32+.15*cos(9.*wall.y-55.*details.x);
        c=mix(c,vec3(.2,.789,1.),stream*wave);
      }
      if(work.w>0.&&abs(a)<.103){
        float coated=smoothstep(.88*h,.88*h+.12,work.w);
        vec3 wet=mix(vec3(.015,.742,.678),vec3(.093,.823,.804),sequence.y);
        vec3 film=mix(wet,vec3(.492,.923,.913),details.y);
        float border=1.-smoothstep(.019,.096,abs(a));
        if(coated*border>.09)pick=PICK_BOND;
        c=mix(c,film*(.84+.16*light),coated*(section?border:.33*border));
      }
    }
    if(treatment.y>0.&&a<.025){
      pick=treatment.z>.5?PICK_CORE:PICK_RESTORATION;
      // Match the fill front used in removal(). A cured first increment
      // keeps its own shade when the next uncured layer arrives.
      float hard=finishing.x;
      if(treatment.z<.5){
        float seam=mix(floorAt(),-1.4,.48);
        hard=mix(hard,sequence.x,smoothstep(seam-.04,seam,axial(p).y));
      }
      vec3 resin=mix(vec3(.076,.739,.956),vec3(.924,.955,.99),hard);
      float line=smoothstep(-.149,-.008,a);
      if(section)resin=mix(resin,vec3(.18,.67,.898),line*.72);
      else if(hard<1.)resin=mix(resin,vec3(.63,.86,1.),.11*(1.-light));
      if(!section&&finishing.y>0.)resin=mix(resin,c,.73*finishing.y);
      c=mix(c,resin*(section?1.:.85+.15*light),1.-smoothstep(-.02,.029,a));
    }
  }
  if(details.w>0.&&p.y>2.2&&s.x>-.08&&!section){
    float shine=(1.-smoothstep(.46,1.22,abs(p.y-3.6)))*swept(p,details.w);
    c=mix(c,vec3(.943,.986,1.),.24*shine);
  }
  if(finishing.w>0.&&p.y>2.15&&s.x>-.69){
    float band=smoothstep(2.15,2.32,p.y)*smoothstep(-.69,-.57,s.x);
    if(band*porcelainSeat()>.34)pick=PICK_PORCELAIN;
    vec3 porcelain=mix(vec3(.943,.974,1.),vec3(.376,.823,.982),extras.y);
    porcelain=mix(porcelain,vec3(1.,.742,.473),sequence.z);
    if(section)porcelain=mix(porcelain,vec3(.185,.724,.882),1.-smoothstep(-.63,-.44,s.x));
    else porcelain=mix(porcelain,c,mix(.59,.13,max(extras.y,sequence.z)));
    c=mix(c,porcelain*(.91+.09*light),band*porcelainSeat());
    if(luting>.57&&section){
      float fill=smoothstep(.57,.99,luting)*porcelainSeat();
      float seam=(1.-smoothstep(.035,.103,abs(s.x+.595)))*fill;
      c=mix(c,vec3(.072,.724,.676),seam);
      if(seam>.4)pick=PICK_LUTING;
    }
  }
  return c;
}
#endif

// In the untreated progression the white spot is the footprint of the
// lesion. The opening develops *inside* that footprint. At any fixed depth
// the affected cross section only grows, including below the junction.
// Both fields depend on time alone so scrubbing and comparison are reversible.
float decay(vec3 p,float t,bool opening){
  vec2 v=axial(p);
  float w=entry.w;
  float enamel=depthInfo.x;
  float root=step(1.5,depthInfo.w);
  float depth=mix(.015,enamel,smoothstep(0.,.48,t));
  depth+=max(0.,depthInfo.y-enamel)*smoothstep(.43,1.07,t);
  float rim=1.-smoothstep(0.,max(.38,enamel),v.y);
  float spread=smoothstep(.32,.68,t)*smoothstep(enamel-.21*w,enamel+.22*w,v.y);
  float r=opening ? .23+.19*t+.10*rim+.19*root+.23*spread
                  : .38+.095*t+.38*rim+.16*root+.39*spread;
  float irregular=.034*sin(p.x*7.+p.z*4.)+.037*cos(p.z*5.2-p.y*4.6);
  // Fixed texture avoids breathing at the edge of a stationary patch.
  float radius=(w*r-irregular)*smoothstep(-.04,.22,t);
  // Round the advancing front without pulling the shoulder away from the DEJ.
  float bow=.57*min(w,v.x*v.x/w)*smoothstep(.26*enamel,enamel+.44*w,v.y);
  return roundMax(v.x-radius,v.y+bow-depth,.31*w);
}
// Invert a rigid displacement of the chipped cusp around a crown pivot. The
// moving piece samples the original tissue field at its original position.
vec3 unchip(vec3 p){
  float t=smoothstep(1.,2.,disease.y);
  vec3 pivot=vec3(radii.x*.64,cusp.y-1.4,1.);
  vec3 q=p-pivot-vec3(2.79*t,1.29*t-.43*t*t,.69*t);
  float a=.39*t;
  q.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xy;
  return q+pivot;
}
float gumLevel(vec3 p){
  float t=pathology.w;
  return 2.18+.22*cos(1.34*p.x+.15*p.z)+.06*p.z+.39*smoothstep(1.,2.,t)*(1.-smoothstep(2.,3.,t))-max(0.,t-2.)*1.17;
}
float surround(vec3 p,float s){
  float gy=gumLevel(p);
  vec2 a=radii+vec2(.85,.97);
  float radial=(length(p.xz/a)-1.)*min(a.x,a.y);
  float lip=1.14*exp(-pow(abs(p.y-gy+.7),2.));
  float shell=roundMax(radial+lip*.22,p.y-gy,.76);
  return max(roundMax(shell,-p.y-8.13,1.41),.044-s);
}
#ifndef DISEASE
float stone(vec3 p,float s){
  float uneven=.19*sin(3.*p.x+1.42*p.z)+.166*cos(p.z*3.1);
  float level=gumLevel(p)+.31;
  float remaining=1.-swept(p,1.-extras.z);
  return max(max(s-(.34+.13*uneven)*remaining,.016-s),abs(p.y-level)-.42+uneven);
}
#endif
float apicalZone(vec3 p){
  vec3 q=p-apex-vec3(0.,.26,.0);
  return length(q*vec3(.91,1.17,1.))-(1.89*pow(pathology.y,.75))+.068*sin(q.x*5.+q.y*1.3)*sin(q.z*5.);
}
vec4 operateImpl(vec3 p,vec4 d,vec4 s,bool marching){
  if(disease.x>.25){
    vec3 de=p-entry.xyz;
    float rMax=max(depthInfo.x,depthInfo.y)+2.2*entry.w+1.;
    if(dot(de,de)<rMax*rMax){
      float opening=smoothstep(.25,.4,disease.x);
      float bite=decay(p,disease.x*.82,true)+(.068+.78*(1.-opening))*entry.w;
      d.xyz=max(d.xyz,vec3(-bite));
    }
  }
  if(disease.y>1.){
    float loss=.71*fissure(p);
    if(details.z>0.)loss=min(loss,p.y-mix(1.85,cusp.y+.035,details.z));
    d.xyz=max(d.xyz,vec3(loss));
  }
  if(pathology.x>0.)d.xyz=max(d.xyz,vec3(wearPlane(p)));
  if(pathology.y>0.)d.z=min(d.z,max(apicalZone(p),.034-s.x));
  if(pathology.w>0.)d.z=min(d.z,surround(p,s.x));
#ifndef DISEASE
  if(extras.z>0.)d.z=min(d.z,stone(p,s.x));
#endif
  d=shapeTreatment(p,d,s,marching);
#if !defined(ENDODONTICS) && !defined(ENDO_SPLIT) && !defined(DISEASE) && !defined(RESTORE)
  if(disease.w>.5){
    vec3 coord=vec3(.5-p.z/15.6,.5+p.x/18.,.5-p.y/23.2);
    float brush=(texture(edits,coord).r*255.-128.)/128.;
    d.xyz=max(d.xyz,vec3(-brush));
  }
#endif
  return d;
}
vec4 operate(vec3 p,vec4 d,vec4 s){return operateImpl(p,d,s,false);}
vec4 operateMarch(vec3 p,vec4 d,vec4 s){return operateImpl(p,d,s,true);}
// Fast exit before noise/AO/specular when a replacement material completely
// determines the shaded color from `key` alone (bit-identical to illustrate).
bool earlyShade(vec3 p,int id,float key,vec4 s,bool section,out vec3 outColor){
  outColor=vec3(0.);
#if !defined(DISEASE) && !defined(RESTORE)
  if(treatment.z>.5 && id==3){
    if(p.y<chamberFloor()){
      int i=channelAt(p);
      if(packedCanals[i]>0.){
        pick=PICK_PACKING;
        outColor=mix(vec3(.787,.223,.037),vec3(1.,.659,.121),.24+.76*key);
        return true;
      }
      if(rinsed[i]>0.&&dried[i]<1.){
        pick=PICK_IRRIGANT;
        float wave=.5+.5*cos(5.5*p.y+64.*rinsed[i]+32.*dried[i]);
        outColor=mix(vec3(.015,.397,.866),vec3(.46,.978,1.),.15+.39*key+.39*wave);
        return true;
      }
    }else if(treatment.y>0.){
      pick=PICK_CORE;
      outColor=vec3(.844,.921,.978)*(.91+.09*key);
      return true;
    }
  }
#endif
  if(id==2 && s.x>.01){
#ifndef DISEASE
    if(extras.z>0.&&s.x>.012&&abs(stone(p,s.x))<.024&&p.y>gumLevel(p)){
      pick=PICK_STONE;
      outColor=vec3(.775,.57,.247)*(.75+.25*key)+.12*noise(p*22.);
      return true;
    }
#endif
    if(pathology.y>0.){
      pick=PICK_APICAL;
      float border=smoothstep(-1.3,.06,apicalZone(p));
      outColor=mix(vec3(.86,.15,.21),vec3(1.,.59,.29),border)*(.76+key*.25);
      return true;
    }
    if(pathology.w>0.){
      if(section && sequence.w>0.){
        float h=gumLevel(p)-p.y;
        // Leave the band in place while the instrument is clear of
        // the crown and moving to the other side (see debridement).
        float sweep=(p.x<0.?.64:0.)+.30*clamp(h/1.23,0.,1.);
        float width=(.35+.065*sin(12.*p.y+5.*p.x))*(1.-smoothstep(sweep,sweep+.06,1.-sequence.w));
        if(h>.03&&h<1.23&&s.x<width){
          pick=PICK_SUBGINGIVAL;
          outColor=vec3(.445,.208,.088)+.11*noise(18.*p);
          return true;
        }
      }
      float loss=max(0.,pathology.w-2.);
      float bone=1.-smoothstep(-.14,.04,p.y-.25+1.76*loss+.24*cos(p.x));
      pick=section&&bone>.5?PICK_BONE:PICK_GUM;
      float inflamed=smoothstep(1.,2.,pathology.w)*smoothstep(-1.8,.16,p.y-gumLevel(p));
      vec3 gum=mix(vec3(1.,.56,.64),vec3(.96,.127,.29),inflamed);
      vec3 boneTint=vec3(.992,.883,.714)-.17*smoothstep(.64,.79,noise(7.6*p));
      outColor=mix(gum,boneTint,section?bone:0.)*(.83+.19*key);
      return true;
    }
  }
  return false;
}
vec3 illustrate(vec3 color,vec3 p,int id,float key,vec4 s,bool section){
  if(id==3){

    if(disease.z>0.){
      float heat=smoothstep(-.88,.96,p.y-5.7+13.*disease.z)*smoothstep(0.,.22,disease.z);
      if(heat>.25)pick=PICK_INFLAMED;
      color=mix(color,vec3(.67+.22*key,.035,.17),heat*.95);
    }
    if(pathology.z>.36)pick=PICK_NECROTIC;
    color=mix(color,vec3(.38,.177,.21)*(.81+.26*key),pathology.z);
  }
  if(id>2)return restoreColor(color,p,id,key,s,section);
  if(disease.x>.0){
    float t=disease.x;
    float edge=decay(p,t,false)+.088*(noise(6.4*p)-.5);
    float onset=smoothstep(0.,.17,t);
    float dark=smoothstep(.19,.42,t);
    float f=onset*(1.-smoothstep(-.048,.116,edge));
    if(edge<.149&&onset>.038)pick=PICK_CARIES;
    vec3 tint=mix(vec3(.192,.065,.038),vec3(.67,.347,.125),smoothstep(-.52,.076,edge));
    tint=section?mix(tint,vec3(.73,.391,.127),.29):tint*(.55+.45*key);
    vec3 early=depthInfo.w>1.5?vec3(.69,.38,.15):vec3(1.,1.,.95);
    vec3 halo=mix(depthInfo.w>1.5?vec3(.9,.68,.45):vec3(.53,.691,.743),vec3(.855,.512,.193),dark);
    color=mix(color,halo,onset*.77*(1.-smoothstep(.034,.194+.068*dark,edge)));
    color=mix(color,mix(early,tint,dark)*(.81+.19*key)+.056*noise(p*27.),f);
  }
  if(disease.y>0. && p.y>2.2 && details.z<=0.){
    float progress=min(1.,disease.y);
    float line=fissure(p);
    float front=mix(cusp.y+.2,2.42,progress);
    float extent=smoothstep(front-.34,front+.38,p.y+.075*p.z);
    float crack=(1.-smoothstep(.015,.043+.067*progress,abs(line)))*extent;
    if(crack>.15||(disease.y>1.&&abs(line)<.06))pick=PICK_CRACK;
    color=mix(color,vec3(.25,.20,.29),crack*(1.-.93*smoothstep(1.,1.3,disease.y)));
    if(disease.y>1.&&abs(line)<.065)color*=.92+.11*noise(p*11.);
  }
  if(pathology.x>0.&&abs(wearPlane(p))<.032){
    pick=PICK_WEAR;
    color=mix(color,id==0?vec3(.91,.889,.817):vec3(.964,.671,.316),.48);
  }
  return restoreColor(color,p,id,key,s,section);
}
#endif
