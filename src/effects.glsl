uniform vec4 disease; // decay, fracture, inflammation, free edit field
uniform vec4 pathology; // wear, apical lesion, necrosis, periodontium
uniform vec3 treatment; // access type, resin, endodontic stage
uniform vec4 entry,axis; // current surface point and radius, outward unit vector and length
uniform vec4 depthInfo; // enamel (or cementum), remaining wall, cavity floor, site type
uniform vec3 apex;
uniform vec2 radii;
uniform sampler3D edits;
uniform float picking;
float fissure(vec3 p){
  return p.x-radii.x*.528+.58*(p.y-7.5)+p.z*.19+.068*sin(7.*p.y+3.*p.z);
}
float wearPlane(vec3 p){
  return p.y-9.74+pathology.x*3.29+.082*p.x+.05*p.z;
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
float access(vec3 p){
  vec2 v=axial(p);
  float w=entry.w*(treatment.x>1.5?1.19:1.);
  float floorDepth=treatment.x>1.5?axis.w:depthInfo.z;
  return roundMax(v.x-w,v.y-floorDepth,.48*w);
}
uniform vec4 work; // independent bur zones, adhesive
uniform vec4 finishing; // cure, polish, chamber, crown
uniform vec3 extras; // reduction, trial crown, calculus
uniform vec4 pathX,pathZ,midX,midZ,endX,endZ,endY;
uniform vec4 cleaned,rinsed,packedCanals;
uniform float numPaths;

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
float floorAt(){return treatment.x>1.5?axis.w:depthInfo.z;}
float prep(vec3 p){
  vec2 v=axial(p);
  float w=entry.w;
  if(treatment.x>1.5)return roundMax(v.x-1.19*w,v.y-axis.w*work.x,.48*w);
  // Three overlapping bur sweeps. The final boundary is the rounded cavity.
  float a=access(p);
  if(min(work.x,min(work.y,work.z))>=1.)return a;
  float x=(p.x-entry.x)*(axis.z<-.1?-1.:1.);
  vec3 edge=abs(x+w*vec3(.575,0.,-.575))-.471*w;
  vec3 root=v.y-depthInfo.z*work.xyz;
  vec3 zones=max(edge,root);
  zones=mix(vec3(12.),zones,greaterThan(work.xyz,vec3(0.)));
  return max(a,min(min(zones.x,zones.y),zones.z));
}
float removal(vec3 p){
  if(treatment.x<.5||treatment.y>=1.)return 10.;
  float hollow=prep(p);
  if(treatment.y>.0){
    float level=mix(floorAt(),-1.4,treatment.y);
    hollow=max(hollow,axial(p).y-level);
  }
  return hollow;
}
float chamberFloor(){return numPaths<1.5?1.76:.58;}
// During inspection, retain a faint outline of the instrumented lumen.
// It is visible only through translucent tissues and never enters the solid section.
bool canalGuide(){return treatment.z>.5&&alpha.x<.45&&finishing.z>=1.;}
bool hasPacking(){return max(max(packedCanals.x,packedCanals.y),max(packedCanals.z,packedCanals.w))>0.;}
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
float vesselCut(vec3 p){
  return treatment.z>.5?softCut(p):-10.;
}
vec4 shapeTreatment(vec3 p,vec4 d,vec4 s){
  if(treatment.x>.5)d.xyz=max(d.xyz,vec3(-removal(p)));
  if(treatment.z>.5){
    d.w=max(d.w,softCut(p));
    if(p.y<chamberFloor()){
      int k=channelAt(p);
      float shaped=deeper(p,k,cleaned[k]);
      // A thin enlarged band at cleaned walls lets the lumen remain visible.
      float lumen=s.z-.093*smoothstep(0.,.45,shaped);
      d.y=max(d.y,-lumen);
      float liquid=deeper(p,k,rinsed[k]);
      float fillLevel=mix(endY[k]-.39,chamberFloor(),packedCanals[k]);
      if(canalGuide()&&cleaned[k]>0.)d.w=min(d.w,max(lumen,s.x));
      if(rinsed[k]>0.&&!hasPacking())
        d.w=min(d.w,max(max(lumen,s.x),-liquid));
      if(packedCanals[k]>0.)
        d.w=min(d.w,max(max(lumen,s.x),p.y-fillLevel));
    }else if(treatment.y>0.){
      float level=mix(chamberFloor(),7.,min(1.,treatment.y*2.));
      d.w=min(d.w,max(max(s.z,s.x),p.y-level));
    }
  }
  if(extras.x>.5)d.xyz=max(d.xyz,vec3(min(p.y-2.18,.68+s.x)));
  return d;
}
bool emptyLumen(vec3 p){
  if(!canalGuide()||p.y>=chamberFloor())return false;
  int i=channelAt(p);
  if(cleaned[i]<=0.||deeper(p,i,cleaned[i])<0.)return false;
  if(hasPacking())return p.y>mix(endY[i]-.39,chamberFloor(),packedCanals[i]);
  return rinsed[i]<=0.||deeper(p,i,rinsed[i])<0.;
}
vec3 restoreColor(vec3 c,vec3 p,int id,float light,vec4 s,bool section){
  if(extras.x>.5&&id<3&&s.x<-.655&&p.y>2.1)return vec3(.965,.762,.423)*(.73+.27*light);
  if(treatment.z>.5&&id==3){
    if(p.y<chamberFloor()){
      int i=channelAt(p);
      if(packedCanals[i]>0.)return mix(vec3(.787,.223,.037),vec3(1.,.659,.121),.24+.76*light);
      if(rinsed[i]>0.)return mix(vec3(.066,.597,.916),vec3(.44,.964,1.),light);
    }else if(treatment.y>0.)return vec3(.844,.921,.978)*(.91+.09*light);
  }
  if(id>2)return c;
  if(treatment.x>.5){
    float a=access(p);
    if(treatment.z>.5&&abs(s.z)<.175&&p.y<2.36&&cleaned[channelAt(p)]>.0&&treatment.y<.01)
      c=mix(c,vec3(.479,.252,.131),.56);
    if(work.w>0.&&abs(a)<.093&&treatment.y==0.)
      c=mix(c,vec3(.044,.845,.747)*(.8+.2*light),work.w);
    if(treatment.y>0.&&a<.025){
      vec3 resin=mix(vec3(.076,.739,.956),vec3(.924,.955,.99),finishing.x);
      float line=smoothstep(-.149,-.008,a);
      if(section)resin=mix(resin,vec3(.18,.67,.898),line*.72);
      if(!section&&finishing.y>0.)resin=mix(resin,c,.73*finishing.y);
      c=mix(c,resin*(section?1.:.85+.15*light),1.-smoothstep(-.02,.029,a));
    }
  }
  if(finishing.w>0.&&p.y>2.15&&s.x>-.69){
    float band=smoothstep(2.15,2.32,p.y)*smoothstep(-.69,-.57,s.x);
    vec3 porcelain=extras.y>.5?vec3(.376,.823,.982):vec3(.943,.974,1.);
    if(section)porcelain=mix(porcelain,vec3(.185,.724,.882),1.-smoothstep(-.63,-.44,s.x));
    else porcelain=mix(porcelain,c,extras.y>.5?.13:.59);
    c=mix(c,porcelain*(.91+.09*light),band*finishing.w);
  }
  return c;
}

float decay(vec3 p,float t){
  vec2 v=axial(p);
  float w=entry.w;
  float enamel=depthInfo.x;
  float depth=mix(.01,enamel,smoothstep(.05,.48,t));
  depth+=max(.0,depthInfo.y-enamel)*smoothstep(.48,1.,t);
  float early=1.-smoothstep(.21,.34,t);
  float root=step(1.5,depthInfo.w);
  float r=w*(.31+.115*t+.39*early+.25*root);
  float irregular=.034*sin(p.x*7.+p.z*4.)+.037*cos(p.z*5.2-p.y*4.6);
  float neck=r*(1.+.24*cos(3.14*v.y/max(.24,enamel)));
  float throat=roundMax(v.x-neck,v.y-depth,.37*w);
  float spread=w*(.63+.19*t)*smoothstep(.34,.64,t);
  float reach=max(.18,(depth-enamel)*.61+.04*w);
  float shape=spread/reach;
  float bulb=(length(vec2(v.x,(v.y-depth+reach)*shape))-spread)/max(1.,shape);
  return min(throat,spread>.12?bulb:1.)+irregular;
}
float gumLevel(vec3 p){
  float t=pathology.w;
  return 2.18+.22*cos(1.34*p.x+.15*p.z)+.06*p.z+(t==2.?.39:0.)-max(0.,t-2.)*1.17;
}
float surround(vec3 p,float s){
  float gy=gumLevel(p);
  vec2 a=radii+vec2(.85,.97);
  float radial=(length(p.xz/a)-1.)*min(a.x,a.y);
  float lip=1.14*exp(-pow(abs(p.y-gy+.7),2.));
  float shell=roundMax(radial+lip*.22,p.y-gy,.76);
  return max(roundMax(shell,-p.y-8.13,1.41),.044-s);
}
float stone(vec3 p,float s){
  float uneven=.19*sin(3.*p.x+1.42*p.z)+.166*cos(p.z*3.1);
  float level=gumLevel(p)+.31;
  return max(max(s-.34-.13*uneven,.016-s),max(abs(p.y-level)-.42+uneven,p.x-radii.x*(2.35*extras.z-1.12)));
}
float apicalZone(vec3 p){
  vec3 q=p-apex-vec3(0.,.26,.0);
  return length(q*vec3(.91,1.17,1.))-(.51+pathology.y*1.38)+.068*sin(q.x*5.+q.y*1.3)*sin(q.z*5.);
}
vec4 operate(vec3 p,vec4 d,vec4 s){
  if(disease.x>.27){
    float bite=decay(p,disease.x*.82)+.093*entry.w;
    d.xyz=max(d.xyz,vec3(-bite));
  }
  if(disease.y>1.5)d.xyz=max(d.xyz,vec3(.71*fissure(p)));
  if(pathology.x>0.)d.xyz=max(d.xyz,vec3(wearPlane(p)));
  if(pathology.y>0.)d.z=min(d.z,max(apicalZone(p),.034-s.x));
  if(pathology.w>0.)d.z=min(d.z,surround(p,s.x));
  if(extras.z>0.)d.z=min(d.z,stone(p,s.x));
  d=shapeTreatment(p,d,s);
  if(disease.w>.5){
    vec3 coord=vec3(.5-p.z/15.6,.5+p.x/18.,.5-p.y/23.2);
    float brush=(texture(edits,coord).r*255.-128.)/128.;
    d.xyz=max(d.xyz,vec3(-brush));
  }
  return d;
}
vec3 illustrate(vec3 color,vec3 p,int id,float key,vec4 s,bool section){
  if(id==3){

    if(disease.z>0.){
      float heat=smoothstep(-.8,.8,p.y-5.7+13.*disease.z);
      color=mix(color,vec3(.67+.22*key,.035,.17),heat*.95);
    }
    if(pathology.z>.5)color=vec3(.38,.177,.21)*(.81+.26*key);
  }
  if(id>2)return restoreColor(color,p,id,key,s,section);
  if(extras.z>0.&&id==2&&s.x>.012&&abs(stone(p,s.x))<.024&&p.y>gumLevel(p))return vec3(.775,.57,.247)*(.75+.25*key)+.12*noise(p*22.);
  if(pathology.y>0.&&id==2&&s.x>.01){
    float border=smoothstep(-1.3,.06,apicalZone(p));
    return mix(vec3(.86,.15,.21),vec3(1.,.59,.29),border)*(.76+key*.25);
  }
  if(pathology.w>0.&&id==2&&s.x>.01){
    float loss=max(0.,pathology.w-2.);
    float bone=1.-smoothstep(-.14,.04,p.y-.25+1.76*loss+.24*cos(p.x));
    float inflamed=pathology.w>1.5?smoothstep(-1.8,.16,p.y-gumLevel(p)):0.;
    vec3 gum=mix(vec3(1.,.56,.64),vec3(.96,.127,.29),inflamed);
    vec3 boneTint=vec3(.992,.883,.714)-.17*smoothstep(.64,.79,noise(7.6*p));
    return mix(gum,boneTint,section?bone:0.)*(.83+.19*key);
  }
  if(disease.x>.0){
    float edge=decay(p,disease.x)+.088*(noise(6.4*p)-.5);
    float f=1.-smoothstep(-.048,.116,edge);
    vec3 tint=mix(vec3(.192,.065,.038),vec3(.67,.347,.125),smoothstep(-.52,.076,edge));
    if(disease.x<.27){
      tint=depthInfo.w>1.5?vec3(.69,.38,.15):vec3(1.,1.,.95);
      if(depthInfo.w<1.5)color=mix(color,vec3(.53,.691,.743),.74*(1.-smoothstep(.041,.194,edge)));
    }
    if(disease.x>.27){
      float halo=1.-smoothstep(.034,.263,edge);
      color=mix(color,vec3(.855,.512,.193),halo*.8);
      if(!section)tint*=.55+.45*key;
      else tint=mix(tint,vec3(.73,.391,.127),.29);
    }
    color=mix(color,tint*(.81+.19*key)+.056*noise(p*27.),f);
  }
  if(disease.y>.5 && p.y>3.5){
    float crack=abs(fissure(p));
    if(disease.y<1.5 || abs(s.x)<.024)
      color=mix(color,vec3(.25,.20,.29),1.-smoothstep(.026,.098,crack));
    else if(crack<.02)color*=.925+.102*noise(p*11.);
  }
  if(pathology.x>0.&&abs(wearPlane(p))<.032){
    color=mix(color,id==0?vec3(.91,.889,.817):vec3(.964,.671,.316),.48);
  }
  return restoreColor(color,p,id,key,s,section);
}
